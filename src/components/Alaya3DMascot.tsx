import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface Alaya3DMascotProps {
  /** 0 = Clean (Green), 1 = Plan (Amber), 2 = Urgent (Red) */
  band?: 0 | 1 | 2;
  /** Enable pointer drag-to-rotate */
  interactive?: boolean;
  /** Compact framing for small launcher badge */
  compact?: boolean;
  className?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Alaya3DMascot: React.FC<Alaya3DMascotProps> = ({
  band = 0,
  interactive = true,
  compact = false,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<0 | 1 | 2>(band);

  useEffect(() => {
    bandRef.current = band;
  }, [band]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(48, container.clientWidth || (compact ? 64 : 360));
    const height = Math.max(48, container.clientHeight || (compact ? 64 : 190));

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = interactive ? 'none' : 'auto';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const cam = new THREE.PerspectiveCamera(compact ? 35 : 38, width / height, 0.1, 100);
    if (compact) {
      cam.position.set(0.35, 2.7, 9.6);
      cam.lookAt(0.2, 2.3, 0);
    } else {
      cam.position.set(0.6, 3.25, 11.2);
      cam.lookAt(0.35, 2.2, 0);
    }

    // Warm/cool studio rig matching the ALAYA 3D mascot look
    const hemi = new THREE.HemisphereLight(0xffffff, 0x2a4f6e, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 0.85);
    keyLight.position.set(4, 8, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7fffe0, 0.45);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    // Subtle soft teal/aqua circular halo behind mascot
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x2f86ff,
      transparent: true,
      opacity: compact ? 0.14 : 0.12,
    });
    const bgHalo = new THREE.Mesh(new THREE.CircleGeometry(4.4, 48), haloMat);
    bgHalo.position.set(0.35, 2.4, -3.5);
    scene.add(bgHalo);

    const mascotGroup = new THREE.Group();
    scene.add(mascotGroup);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [haloMat];

    const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
      geometries.push(geo);
      return geo;
    };
    const trackMat = <T extends THREE.Material>(mat: T): T => {
      materials.push(mat);
      return mat;
    };

    const std = (color: number, roughness = 0.3, metalness = 0.05) =>
      trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    const basic = (color: number, extra?: THREE.MeshBasicMaterialParameters) =>
      trackMat(new THREE.MeshBasicMaterial({ color, ...extra }));

    const porc = std(0xffffff, 0.18, 0.06);
    const grey = std(0xdde6ee, 0.45, 0.04);
    const navy = std(0x12304a, 0.28, 0.12);

    const upVec = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
      tmpDir.subVectors(b, a);
      const len = tmpDir.length();
      const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r, len, 18)), mat);
      mesh.position.copy(a).addScaledVector(tmpDir, 0.5);
      mesh.quaternion.setFromUnitVectors(upVec, tmpDir.clone().normalize());
      return mesh;
    };

    // Soft ground contact shadow
    const shadowMat = basic(0x000000, { transparent: true, opacity: 0.26, depthWrite: false });
    const shadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(2.3, 40)), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    shadow.scale.set(1.3, 1, 1);
    mascotGroup.add(shadow);

    // Base & Bowl
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 1.05, 0.55, 28)), grey);
    base.position.y = 0.28;
    mascotGroup.add(base);

    const bowl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.3, 36, 26)), porc);
    bowl.scale.set(1, 0.78, 1.15);
    bowl.position.y = 1.0;
    mascotGroup.add(bowl);

    const seat = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.05, 0.2, 18, 40)), grey);
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(1, 1.2, 1);
    seat.position.set(0, 1.68, 0.45);
    mascotGroup.add(seat);

    const water = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.88, 32)),
      std(0x8fd3f0, 0.1, 0.15)
    );
    water.rotation.x = -Math.PI / 2;
    water.scale.set(1, 1.2, 1);
    water.position.set(0, 1.62, 0.45);
    mascotGroup.add(water);

    // Tank & Lid
    const tank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 2.5, 1.2)), porc);
    tank.position.set(0, 2.85, -0.2);
    mascotGroup.add(tank);

    const lid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.26, 1.4)), grey);
    lid.position.set(0, 4.2, -0.2);
    mascotGroup.add(lid);

    // Three Hygiene Traffic Lights (Green, Amber, Red)
    const lightColors = [0x34c759, 0xffb020, 0xe5484d];
    const lightMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const lightMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: lightColors[i],
          emissive: lightColors[i],
          emissiveIntensity: 0.45,
          roughness: 0.2,
          metalness: 0.1,
        })
      );
      const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 18, 14)), lightMat);
      bulb.position.set(-0.4 + i * 0.4, 4.46, 0.2);
      mascotGroup.add(bulb);
      lightMeshes.push(bulb);
    }

    // Smart Screen Face
    const scr = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 1.7, 0.08)), navy);
    scr.position.set(0, 2.85, 0.42);
    mascotGroup.add(scr);

    const cyanMat = basic(0x7fffe0);
    const whiteMat = basic(0xffffff);
    const eyeGeo = trackGeo(new THREE.SphereGeometry(1, 20, 14));
    const eyeHiGeo = trackGeo(new THREE.SphereGeometry(0.035, 10, 8));
    [-0.42, 0.42].forEach((x) => {
      const eye = new THREE.Mesh(eyeGeo, cyanMat);
      eye.scale.set(0.13, 0.2, 0.05);
      eye.position.set(x, 3.12, 0.5);
      mascotGroup.add(eye);

      const hi = new THREE.Mesh(eyeHiGeo, whiteMat);
      hi.position.set(x + 0.03, 3.2, 0.55);
      mascotGroup.add(hi);
    });

    const smile = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.34, 0.045, 12, 28, Math.PI)),
      cyanMat
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, 2.78, 0.5);
    mascotGroup.add(smile);

    const pinkMat = basic(0xff8fa3);
    const cheekGeo = trackGeo(new THREE.CircleGeometry(0.1, 16));
    [-0.72, 0.72].forEach((x) => {
      const cheek = new THREE.Mesh(cheekGeo, pinkMat);
      cheek.position.set(x, 2.65, 0.47);
      mascotGroup.add(cheek);
    });

    // Verified Hygiene Checkmark Badge
    const badge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 28)),
      std(0x34c759, 0.35, 0.05)
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.95, 1.5);
    mascotGroup.add(badge);

    const tick1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.2, 0.03)), whiteMat);
    tick1.rotation.z = 0.75;
    tick1.position.set(-0.07, 0.9, 1.55);
    mascotGroup.add(tick1);

    const tick2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.36, 0.03)), whiteMat);
    tick2.rotation.z = -0.7;
    tick2.position.set(0.07, 0.96, 1.55);
    mascotGroup.add(tick2);

    // Left Arm + Wooden Mop
    const armMat = std(0xf4f7fa, 0.35, 0.02);
    const handGeo = trackGeo(new THREE.SphereGeometry(0.22, 18, 14));
    const makeHand = (p: THREE.Vector3) => {
      const h = new THREE.Mesh(handGeo, armMat);
      h.position.copy(p);
      return h;
    };

    const leftHandPos = new THREE.Vector3(-2.05, 1.1, 0.5);
    mascotGroup.add(limb(new THREE.Vector3(-1.25, 2.5, 0), leftHandPos, 0.11, armMat));
    mascotGroup.add(makeHand(leftHandPos));

    const woodMat = std(0x8b5e3c, 0.68, 0.02);
    mascotGroup.add(
      limb(new THREE.Vector3(-2.2, 3.7, 0.5), new THREE.Vector3(-2.0, 0.4, 0.5), 0.07, woodMat)
    );

    const mopHead = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.95, 0.26, 0.55)),
      std(0xf2c94c, 0.55, 0.02)
    );
    mopHead.position.set(-1.98, 0.33, 0.5);
    mascotGroup.add(mopHead);

    const bristleMat = std(0xffe08a, 0.75, 0.0);
    const bristleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.05, 0.3, 10));
    for (let j = 0; j < 5; j++) {
      const strand = new THREE.Mesh(bristleGeo, bristleMat);
      strand.position.set(-2.34 + j * 0.18, 0.1, 0.5);
      mascotGroup.add(strand);
    }

    // Waving Right Arm
    const waveArm = new THREE.Group();
    waveArm.position.set(1.25, 2.7, 0);
    const rightHandPos = new THREE.Vector3(0.95, 1.05, 0.3);
    waveArm.add(limb(new THREE.Vector3(0, 0, 0), rightHandPos, 0.11, armMat));
    waveArm.add(makeHand(rightHandPos));
    mascotGroup.add(waveArm);

    // Zero-Camera Privacy Badge
    const signGroup = new THREE.Group();
    signGroup.position.set(3.1, 1.9, 0.3);
    const redSignMat = basic(0xe5484d);
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.55, 0.07, 14, 34)), redSignMat);
    signGroup.add(ring);

    const camBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.5, 0.34, 0.1)),
      std(0x6b7280, 0.5, 0.25)
    );
    signGroup.add(camBody);

    const slash = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 10)),
      redSignMat
    );
    slash.rotation.z = -0.78;
    slash.position.z = 0.08;
    signGroup.add(slash);
    mascotGroup.add(signGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, cam);
    }

    // Pointer Drag Controls
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let tiltX = 0;
    const canvas = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      mascotGroup.rotation.y += (e.clientX - lastX) * 0.012;
      tiltX = THREE.MathUtils.clamp(tiltX + (e.clientY - lastY) * 0.005, -0.35, 0.35);
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerUp = () => {
      dragging = false;
      if (interactive) canvas.style.cursor = 'grab';
    };

    if (interactive) {
      canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
    }

    // Responsive resizing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(48, Math.floor(entry.contentRect.width));
        const h = Math.max(48, Math.floor(entry.contentRect.height));
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const startTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const t = (performance.now() - startTime) / 1000;

      if (!dragging) {
        const targetRotY = Math.sin(t * 0.7) * 0.45;
        mascotGroup.rotation.y += (targetRotY - mascotGroup.rotation.y) * 0.03;
        tiltX += (0 - tiltX) * 0.04;
      }

      mascotGroup.rotation.x = tiltX;
      mascotGroup.position.y = Math.abs(Math.sin(t * 2)) * 0.05;
      waveArm.rotation.z = Math.sin(t * 5) * 0.3;

      // Sync active ALAYA hygiene band on the 3 top lights
      const activeBand = bandRef.current;
      for (let i = 0; i < lightMeshes.length; i++) {
        const mat = lightMeshes[i].material as THREE.MeshStandardMaterial;
        const isActive = i === activeBand;
        mat.emissiveIntensity = isActive ? 1.35 + Math.sin(t * 4) * 0.25 : 0.2;
        lightMeshes[i].scale.setScalar(isActive ? 1.15 : 0.9);
      }

      renderer.render(scene, cam);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      if (interactive) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
      }
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [compact, interactive]);

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full select-none ${className}`}
      aria-label="Interactive 3D ALAYA washroom mascot"
    />
  );
};
