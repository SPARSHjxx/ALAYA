import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface Alaya3DMascotProps {
  /** 0 = Clean (Green), 1 = Plan (Amber), 2 = Urgent (Red) */
  band?: 0 | 1 | 2;
  /** Enable pointer drag-to-rotate */
  interactive?: boolean;
  /** Compact framing for small launcher badge */
  compact?: boolean;
  className?: string;
}

const MASCOT_HTML_PATH = '/assets/aistudio/ALAYA_3D_Mascot_98cdef8c.html';

interface MascotAssets {
  texImg: HTMLImageElement;
  depImg: HTMLImageElement;
}

let cachedAssetsPromise: Promise<MascotAssets> | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode 3D mascot image asset'));
    img.src = src;
  });
}

function loadMascotAssets(): Promise<MascotAssets> {
  if (cachedAssetsPromise) return cachedAssetsPromise;
  cachedAssetsPromise = (async () => {
    const res = await fetch(MASCOT_HTML_PATH);
    if (!res.ok) {
      throw new Error(`Failed to load ${MASCOT_HTML_PATH} (${res.status})`);
    }
    const html = await res.text();
    const texMatch = html.match(/var\s+TEX\s*=\s*"([^"]+)"/);
    const depMatch = html.match(/var\s+DEP\s*=\s*"([^"]+)"/);
    if (!texMatch?.[1] || !depMatch?.[1]) {
      throw new Error('Could not find TEX/DEP data in mascot HTML');
    }
    const [texImg, depImg] = await Promise.all([
      loadImage(texMatch[1]),
      loadImage(depMatch[1]),
    ]);
    return { texImg, depImg };
  })().catch((err) => {
    cachedAssetsPromise = null;
    throw err;
  });
  return cachedAssetsPromise;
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

const BAND_COLORS: Record<0 | 1 | 2, number> = {
  0: 0x3bb54a,
  1: 0xf5b301,
  2: 0xe0525a,
};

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
    const height = Math.max(48, container.clientHeight || (compact ? 64 : 210));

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
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = interactive ? 'none' : 'auto';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(
      compact ? 29 : aspect < 0.7 ? 40 : 28,
      aspect,
      0.1,
      100
    );
    camera.position.set(0, 0, compact ? 15.8 : 16.6);

    // Compensate for Three.js modern physical light units (r155+ PI scaling) + clean studio fill
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe8f4ff, 1.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
    dirLight.position.set(2, 3, 7);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0xb8f3ff, 0.55);
    rimLight.position.set(-3, 2, 4);
    scene.add(rimLight);

    const pivot = new THREE.Group();
    pivot.position.z = -0.6;
    scene.add(pivot);

    // Ground shadow + subtle hygiene band ring
    const shadowGeo = new THREE.CircleGeometry(1.75, 40);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050918,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1, 0.55, 1);
    shadow.position.y = -3.95;
    scene.add(shadow);

    const bandRingGeo = new THREE.RingGeometry(1.45, 1.72, 48);
    const bandRingMat = new THREE.MeshBasicMaterial({
      color: BAND_COLORS[bandRef.current],
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bandRing = new THREE.Mesh(bandRingGeo, bandRingMat);
    bandRing.rotation.x = -Math.PI / 2;
    bandRing.scale.set(1, 0.55, 1);
    bandRing.position.y = -3.93;
    scene.add(bandRing);

    const geometries: THREE.BufferGeometry[] = [shadowGeo, bandRingGeo];
    const materials: THREE.Material[] = [shadowMat, bandRingMat];
    const textures: THREE.Texture[] = [];

    let disposed = false;

    loadMascotAssets()
      .then(({ texImg, depImg }) => {
        if (disposed) return;

        const depCanvas = document.createElement('canvas');
        depCanvas.width = depImg.width;
        depCanvas.height = depImg.height;
        const ctx = depCanvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(depImg, 0, 0);
        const dd = ctx.getImageData(0, 0, depCanvas.width, depCanvas.height).data;
        const dw = depCanvas.width;
        const dh = depCanvas.height;

        const ASPECT = 0.75;
        const h = 7.6;
        const w = h * ASPECT;
        const SX = dw - 1;
        const SY = dh - 1;

        const planeGeo = new THREE.PlaneGeometry(w, h, SX, SY);
        const pos = planeGeo.attributes.position;
        for (let j = 0; j <= SY; j++) {
          for (let i = 0; i <= SX; i++) {
            const v = dd[(j * dw + i) * 4] / 255;
            pos.setZ(j * (SX + 1) + i, v * 1.25);
          }
        }
        planeGeo.computeVertexNormals();
        geometries.push(planeGeo);

        const tex = new THREE.Texture(texImg);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
        tex.needsUpdate = true;
        textures.push(tex);

        const frontMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.48,
          roughness: 0.45,
          metalness: 0.02,
          alphaTest: 0.5,
          side: THREE.FrontSide,
        });
        const backMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(0xdbe3f5),
          emissiveIntensity: 0.3,
          roughness: 0.6,
          metalness: 0.02,
          alphaTest: 0.5,
          side: THREE.BackSide,
          color: 0xdbe3f5,
        });
        materials.push(frontMat, backMat);

        const frontMesh = new THREE.Mesh(planeGeo, frontMat);
        const backMesh = new THREE.Mesh(planeGeo, backMat);
        pivot.add(frontMesh);
        pivot.add(backMesh);

        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }
      })
      .catch(() => {
        // Ignore transient asset fetch errors
      });

    // Pointer Drag Controls matching the mascot HTML interaction
    let drag = false;
    let lx = 0;
    let ly = 0;
    let ry = 0;
    let rx = 0;
    const MAXY = 1.25;
    const canvas = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      drag = true;
      lx = e.clientX;
      ly = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drag) return;
      ry += (e.clientX - lx) * 0.01;
      rx += (e.clientY - ly) * 0.005;
      lx = e.clientX;
      ly = e.clientY;
      ry = Math.max(-MAXY, Math.min(MAXY, ry));
      rx = Math.max(-0.25, Math.min(0.25, rx));
    };

    const onPointerUp = () => {
      drag = false;
      if (interactive) canvas.style.cursor = 'grab';
    };

    if (interactive) {
      canvas.style.cursor = 'grab';
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(48, Math.floor(entry.contentRect.width));
        const h = Math.max(48, Math.floor(entry.contentRect.height));
        const nextAspect = w / h;
        camera.aspect = nextAspect;
        camera.fov = compact ? 29 : nextAspect < 0.7 ? 40 : 28;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startTime = performance.now();
    let frameId = 0;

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

    const loop = () => {
      if (disposed) return;
      const t = (performance.now() - startTime) / 1000;

      if (!drag) {
        ry *= 0.985;
        rx *= 0.95;
      }
      const sway = reduceMotion
        ? 0
        : Math.sin(t * 0.7) * 0.28 * Math.min(1, Math.max(0, 1 - Math.abs(ry) * 2));
      pivot.rotation.y = ry + sway;
      pivot.rotation.x = rx;
      pivot.position.y = reduceMotion ? 0 : Math.sin(t * 1.8) * 0.06;
      shadow.scale.x = 1 - (reduceMotion ? 0 : Math.sin(t * 1.8) * 0.04);

      bandRingMat.color.setHex(BAND_COLORS[bandRef.current]);
      bandRingMat.opacity = reduceMotion ? 0.5 : 0.38 + Math.sin(t * 2.5) * 0.14;

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(loop);
      } else {
        frameId = window.requestAnimationFrame(loop);
      }
    };

    loop();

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
      textures.forEach((tex) => tex.dispose());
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
      aria-label="3D ALAYA mascot. Drag to rotate."
    />
  );
};
