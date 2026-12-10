import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { handleAlayaChat, handleUiTranslate, extractCleanGeminiError } from './api/_gemini.ts';
import { validateDemoRequest } from './api/demo-requests.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const REGION_BASE_URLS: Record<string, string> = {
  in: 'https://openapi.tuyain.com',
  eu: 'https://openapi.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
};

const EMPTY_BODY_SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

interface TuyaTokenCache {
  accessToken: string;
  expiresAt: number;
}

interface DispatchRecord {
  id: string;
  timestamp: string;
  action: 'mop' | 'dock';
  triggerSource: 'auto_wet' | 'manual' | 'auto_timer';
  mode: 'tuya_scene' | 'tuya_device' | 'dry_run';
  ok: boolean;
  message: string;
}

let tokenCache: TuyaTokenCache | null = null;
let cachedDeviceFunctions: Map<string, string[]> | null = null;
const dispatchHistory: DispatchRecord[] = [];
let pendingAutoDockTimer: ReturnType<typeof setTimeout> | null = null;
let autoDockAt: number | null = null;
let lastAutoTimerDockAt = 0;

function clearAutoDockTimer() {
  if (pendingAutoDockTimer) {
    clearTimeout(pendingAutoDockTimer);
    pendingAutoDockTimer = null;
  }
  autoDockAt = null;
}

function getAutoDockRemainingSec(): number {
  if (!autoDockAt) return 0;
  return Math.max(0, Math.ceil((autoDockAt - Date.now()) / 1000));
}

function getTuyaConfig() {
  const accessId = (process.env.TUYA_ACCESS_ID || '').trim();
  const accessSecret = (process.env.TUYA_ACCESS_SECRET || '').trim();
  const deviceId = (process.env.TUYA_DEVICE_ID || '').trim();
  const homeId = (process.env.TUYA_HOME_ID || '').trim();
  const sceneId = (process.env.TUYA_SCENE_ID || '').trim();
  const regionKey = (process.env.TUYA_REGION || 'in').trim().toLowerCase();
  const baseUrl = REGION_BASE_URLS[regionKey] || REGION_BASE_URLS.in;

  const hasAuth = Boolean(accessId && accessSecret);
  const hasScene = Boolean(hasAuth && homeId && sceneId);
  const hasDevice = Boolean(hasAuth && deviceId);

  return {
    accessId,
    accessSecret,
    deviceId,
    homeId,
    sceneId,
    region: regionKey,
    baseUrl,
    hasAuth,
    hasScene,
    hasDevice,
    configured: hasScene || hasDevice,
    mode: hasScene ? ('scene' as const) : hasDevice ? ('device' as const) : ('unconfigured' as const),
  };
}

function sha256Hex(content: string): string {
  if (!content) return EMPTY_BODY_SHA256;
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function hmacSha256Upper(secret: string, payload: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex')
    .toUpperCase();
}

async function getTuyaAccessToken(): Promise<string> {
  const cfg = getTuyaConfig();
  if (!cfg.hasAuth) {
    throw new Error('TUYA_ACCESS_ID and TUYA_ACCESS_SECRET are not configured');
  }

  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt > now + 60_000) {
    return tokenCache.accessToken;
  }

  const t = String(now);
  const urlPath = '/v1.0/token?grant_type=1';
  const stringToSign = ['GET', EMPTY_BODY_SHA256, '', urlPath].join('\n');
  const sign = hmacSha256Upper(cfg.accessSecret, `${cfg.accessId}${t}${stringToSign}`);

  const response = await fetch(`${cfg.baseUrl}${urlPath}`, {
    method: 'GET',
    headers: {
      client_id: cfg.accessId,
      sign,
      t,
      sign_method: 'HMAC-SHA256',
    },
  });

  const data = (await response.json()) as {
    success?: boolean;
    msg?: string;
    code?: number;
    result?: { access_token?: string; expire_time?: number };
  };

  if (!data.success || !data.result?.access_token) {
    throw new Error(`Tuya auth failed (${data.code || response.status}): ${data.msg || 'Unknown error'}`);
  }

  const expireSeconds = Number(data.result.expire_time || 7200);
  tokenCache = {
    accessToken: data.result.access_token,
    expiresAt: now + expireSeconds * 1000,
  };

  return tokenCache.accessToken;
}

async function tuyaRequest<T = any>(
  method: 'GET' | 'POST',
  urlPath: string,
  bodyObj?: Record<string, unknown>
): Promise<{ success: boolean; result?: T; msg?: string; code?: number }> {
  const cfg = getTuyaConfig();
  const accessToken = await getTuyaAccessToken();
  const t = String(Date.now());
  const bodyStr = bodyObj ? JSON.stringify(bodyObj) : '';
  const contentHash = sha256Hex(bodyStr);
  const stringToSign = [method, contentHash, '', urlPath].join('\n');
  const sign = hmacSha256Upper(
    cfg.accessSecret,
    `${cfg.accessId}${accessToken}${t}${stringToSign}`
  );

  const headers: Record<string, string> = {
    client_id: cfg.accessId,
    access_token: accessToken,
    sign,
    t,
    sign_method: 'HMAC-SHA256',
  };

  if (bodyStr) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${cfg.baseUrl}${urlPath}`, {
    method,
    headers,
    body: bodyStr || undefined,
  });

  return (await response.json()) as {
    success: boolean;
    result?: T;
    msg?: string;
    code?: number;
  };
}

async function getDeviceFunctions(deviceId: string): Promise<Map<string, string[]>> {
  if (cachedDeviceFunctions) return cachedDeviceFunctions;

  const res = await tuyaRequest<{
    functions?: Array<{ code?: string; values?: string }>;
  }>('GET', `/v1.0/iot-03/devices/${encodeURIComponent(deviceId)}/functions`);

  const fnMap = new Map<string, string[]>();
  if (res.success && Array.isArray(res.result?.functions)) {
    for (const fn of res.result.functions) {
      if (!fn.code) continue;
      let range: string[] = [];
      if (fn.values) {
        try {
          const parsed = JSON.parse(fn.values) as { range?: unknown };
          if (Array.isArray(parsed.range)) {
            range = parsed.range.map(String);
          }
        } catch {
          // Non-JSON or empty values
        }
      }
      fnMap.set(fn.code, range);
    }
    cachedDeviceFunctions = fnMap;
  }

  return fnMap;
}

function recordHistory(entry: Omit<DispatchRecord, 'id' | 'timestamp'>) {
  const item: DispatchRecord = {
    id: crypto.randomUUID().slice(0, 8).toUpperCase(),
    timestamp: new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    ...entry,
  };
  dispatchHistory.unshift(item);
  if (dispatchHistory.length > 10) {
    dispatchHistory.pop();
  }
  return item;
}

async function executeDockCommand(source: 'manual' | 'auto_timer') {
  clearAutoDockTimer();
  const cfg = getTuyaConfig();

  if (!cfg.configured || !cfg.deviceId) {
    const entry = recordHistory({
      action: 'dock',
      triggerSource: source,
      mode: 'dry_run',
      ok: true,
      message: cfg.configured
        ? 'Scene-only mode active; configure TUYA_DEVICE_ID for Return-to-Dock.'
        : 'Dry-run Return-to-Dock logged (Tuya keys not yet configured).',
    });
    return { ok: true, configured: cfg.configured, dryRun: true, entry };
  }

  const fnMap = await getDeviceFunctions(cfg.deviceId);
  const commands: Array<{ code: string; value: unknown }> = [];

  if (fnMap.has('switch_charge')) {
    commands.push({ code: 'switch_charge', value: true });
  } else if (fnMap.has('mode')) {
    commands.push({ code: 'mode', value: 'chargego' });
  } else if (fnMap.has('work_mode')) {
    commands.push({ code: 'work_mode', value: 'chargego' });
  } else if (fnMap.has('power_go')) {
    commands.push({ code: 'power_go', value: false });
  } else if (fnMap.has('switch_go')) {
    commands.push({ code: 'switch_go', value: false });
  } else {
    commands.push({ code: 'switch_charge', value: true });
  }

  const cmdRes = await tuyaRequest(
    'POST',
    `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/commands`,
    { commands }
  );

  if (!cmdRes.success) {
    throw new Error(`Tuya dock command error (${cmdRes.code}): ${cmdRes.msg}`);
  }

  const entry = recordHistory({
    action: 'dock',
    triggerSource: source,
    mode: 'tuya_device',
    ok: true,
    message:
      source === 'auto_timer'
        ? 'Auto-Dock timer finished -> Agaro Alpha Pro returning to dock.'
        : 'Return-to-Dock command sent to Agaro Alpha Pro.',
  });
  if (source === 'auto_timer') {
    lastAutoTimerDockAt = Date.now();
  }
  return { ok: true, configured: true, dryRun: false, entry };
}

async function createServer() {
  const app = express();
  app.use(express.json());

  // 1. Vacuum configuration status (never exposes secrets)
  app.get('/api/vacuum/config', (_req, res) => {
    const cfg = getTuyaConfig();
    res.json({
      configured: cfg.configured,
      mode: cfg.mode,
      region: cfg.region,
      hasDeviceId: Boolean(cfg.deviceId),
      hasSceneId: Boolean(cfg.homeId && cfg.sceneId),
      history: dispatchHistory,
    });
  });

  // 2. Live status from Tuya Cloud (if configured)
  app.get('/api/vacuum/status', async (_req, res) => {
    const cfg = getTuyaConfig();
    if (!cfg.configured) {
      res.json({
        configured: false,
        mode: 'unconfigured',
        online: false,
        battery: null,
        vacuumState: 'standby_dry_run',
        history: dispatchHistory,
      });
      return;
    }

    if (!cfg.deviceId) {
      res.json({
        configured: true,
        mode: cfg.mode,
        online: true,
        battery: null,
        vacuumState: 'scene_ready',
        history: dispatchHistory,
      });
      return;
    }

    try {
      const [infoRes, statusRes] = await Promise.all([
        tuyaRequest<{ online?: boolean; name?: string }>(
          'GET',
          `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}`
        ),
        tuyaRequest<Array<{ code: string; value: unknown }>>(
          'GET',
          `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/status`
        ),
      ]);

      const dpMap = new Map<string, unknown>();
      if (statusRes.success && Array.isArray(statusRes.result)) {
        for (const dp of statusRes.result) {
          dpMap.set(dp.code, dp.value);
        }
      }

      const battery =
        (dpMap.get('electricity_left') as number | undefined) ??
        (dpMap.get('battery_percentage') as number | undefined) ??
        null;

      const vacuumState =
        (dpMap.get('status') as string | undefined) ??
        (dpMap.get('work_mode') as string | undefined) ??
        (dpMap.get('mode') as string | undefined) ??
        'standby';

      res.json({
        configured: true,
        mode: cfg.mode,
        online: infoRes.result?.online ?? true,
        deviceName: infoRes.result?.name || 'Agaro Alpha Pro',
        battery,
        vacuumState,
        autoDockRemainingSec: getAutoDockRemainingSec(),
        history: dispatchHistory,
      });
    } catch (err: any) {
      res.status(502).json({
        configured: true,
        mode: cfg.mode,
        online: false,
        autoDockRemainingSec: getAutoDockRemainingSec(),
        error: err.message || 'Failed to read Tuya device status',
        history: dispatchHistory,
      });
    }
  });

  // 3. Trigger Mop on Wet Floor (or manual test) with optional auto-dock timer
  app.post('/api/vacuum/mop', async (req, res) => {
    const triggerSource: 'auto_wet' | 'manual' =
      req.body?.triggerSource === 'auto_wet' ? 'auto_wet' : 'manual';
    const rawDuration = Number(req.body?.durationSec);
    const durationSec = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.min(600, Math.round(rawDuration)) : 0;
    const cfg = getTuyaConfig();

    clearAutoDockTimer();

    const scheduleAutoDock = () => {
      if (durationSec <= 0) return;
      autoDockAt = Date.now() + durationSec * 1000;
      pendingAutoDockTimer = setTimeout(async () => {
        try {
          await executeDockCommand('auto_timer');
        } catch (err: any) {
          recordHistory({
            action: 'dock',
            triggerSource: 'auto_timer',
            mode: 'tuya_device',
            ok: false,
            message: err.message || 'Auto-dock timer failed',
          });
        }
      }, durationSec * 1000);
    };

    // Dry-run mode when Tuya credentials aren't added yet
    if (!cfg.configured) {
      scheduleAutoDock();
      const entry = recordHistory({
        action: 'mop',
        triggerSource,
        mode: 'dry_run',
        ok: true,
        message:
          durationSec > 0
            ? `Dry-run mop started (${durationSec}s auto-dock timer armed).`
            : 'Dry-run dispatch logged. Add Tuya keys in .env to run physical vacuum.',
      });
      res.json({
        ok: true,
        configured: false,
        dryRun: true,
        autoDockRemainingSec: getAutoDockRemainingSec(),
        entry,
        history: dispatchHistory,
      });
      return;
    }

    try {
      // Preferred: Trigger user's Smart Life Tap-to-Run Scene (safest for Mop-Only mode)
      if (cfg.hasScene) {
        const sceneRes = await tuyaRequest(
          'POST',
          `/v1.0/homes/${encodeURIComponent(cfg.homeId)}/scenes/${encodeURIComponent(cfg.sceneId)}/trigger`
        );
        if (!sceneRes.success) {
          throw new Error(`Tuya scene error (${sceneRes.code}): ${sceneRes.msg}`);
        }
        scheduleAutoDock();
        const entry = recordHistory({
          action: 'mop',
          triggerSource,
          mode: 'tuya_scene',
          ok: true,
          message:
            durationSec > 0
              ? `Smart Life Mop Scene started (auto-dock in ${durationSec}s).`
              : 'Agaro Alpha Pro Smart Life Mop Scene triggered via Tuya Cloud.',
        });
        res.json({
          ok: true,
          configured: true,
          dryRun: false,
          autoDockRemainingSec: getAutoDockRemainingSec(),
          entry,
          history: dispatchHistory,
        });
        return;
      }

      // Direct Device Command mode: inspect supported DPs & allowed enum ranges
      const fnMap = await getDeviceFunctions(cfg.deviceId);
      const commands: Array<{ code: string; value: unknown }> = [];

      const pickEnum = (code: string, preferred: string[]) => {
        if (!fnMap.has(code)) return null;
        const range = fnMap.get(code) || [];
        if (range.length === 0) return preferred[0];
        return preferred.find((val) => range.includes(val)) || null;
      };

      const suctionVal = pickEnum('suction', ['closed', 'off', 'gentle', 'low', 'quiet']);
      if (suctionVal) {
        commands.push({ code: 'suction', value: suctionVal });
      }

      const cisternVal = pickEnum('cistern', ['low', 'middle', 'normal']);
      if (cisternVal) {
        commands.push({ code: 'cistern', value: cisternVal });
      }

      const modeVal = pickEnum('mode', ['mop', 'smart']);
      if (modeVal) {
        commands.push({ code: 'mode', value: modeVal });
      } else {
        const workModeVal = pickEnum('work_mode', ['mop', 'smart']);
        if (workModeVal) {
          commands.push({ code: 'work_mode', value: workModeVal });
        }
      }

      if (fnMap.has('power_go')) {
        commands.push({ code: 'power_go', value: true });
      } else if (fnMap.has('switch_go')) {
        commands.push({ code: 'switch_go', value: true });
      }

      // Fallback standard Tuya sweeper command if functions lookup returned empty
      if (commands.length === 0) {
        commands.push({ code: 'power_go', value: true });
      }

      const cmdRes = await tuyaRequest(
        'POST',
        `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/commands`,
        { commands }
      );

      if (!cmdRes.success) {
        throw new Error(`Tuya device command error (${cmdRes.code}): ${cmdRes.msg}`);
      }

      scheduleAutoDock();
      const entry = recordHistory({
        action: 'mop',
        triggerSource,
        mode: 'tuya_device',
        ok: true,
        message:
          durationSec > 0
            ? `Agaro Alpha Pro mopping (${durationSec}s auto-dock scheduled).`
            : `Agaro Alpha Pro started via Tuya Cloud (${commands.map((c) => c.code).join(', ')}).`,
      });
      res.json({
        ok: true,
        configured: true,
        dryRun: false,
        autoDockRemainingSec: getAutoDockRemainingSec(),
        entry,
        history: dispatchHistory,
      });
    } catch (err: any) {
      clearAutoDockTimer();
      const entry = recordHistory({
        action: 'mop',
        triggerSource,
        mode: cfg.hasScene ? 'tuya_scene' : 'tuya_device',
        ok: false,
        message: err.message || 'Failed to command Agaro Alpha Pro',
      });
      res.status(502).json({
        ok: false,
        configured: true,
        autoDockRemainingSec: 0,
        error: entry.message,
        entry,
        history: dispatchHistory,
      });
    }
  });

  // 4. Return Agaro Alpha Pro to Charging Dock
  app.post('/api/vacuum/dock', async (req, res) => {
    const cfg = getTuyaConfig();
    const source: 'manual' | 'auto_timer' =
      req.body?.triggerSource === 'auto_timer' ? 'auto_timer' : 'manual';

    if (source === 'auto_timer' && Date.now() - lastAutoTimerDockAt < 6000) {
      res.json({
        ok: true,
        configured: cfg.configured,
        dryRun: !cfg.configured,
        deduplicated: true,
        autoDockRemainingSec: 0,
        entry: dispatchHistory[0],
        history: dispatchHistory,
      });
      return;
    }

    try {
      const result = await executeDockCommand(source);
      res.json({
        ...result,
        autoDockRemainingSec: 0,
        history: dispatchHistory,
      });
    } catch (err: any) {
      const entry = recordHistory({
        action: 'dock',
        triggerSource: 'manual',
        mode: 'tuya_device',
        ok: false,
        message: err.message || 'Dock command failed',
      });
      res.status(502).json({
        ok: false,
        configured: cfg.configured,
        autoDockRemainingSec: 0,
        error: entry.message,
        entry,
        history: dispatchHistory,
      });
    }
  });

  // 5. ALAYA Assistant Chatbot endpoint (Gemini API server-side proxy)
  app.post('/api/chat', async (req, res) => {
    try {
      const message = String(req.body?.message || '').trim();
      if (!message) {
        res.status(400).json({ ok: false, error: 'Message is required' });
        return;
      }
      const reply = await handleAlayaChat({
        message,
        history: Array.isArray(req.body?.history) ? req.body.history : [],
        context: req.body?.context || {},
      });
      res.json({ ok: true, reply });
    } catch (err: any) {
      const clean = extractCleanGeminiError(err);
      res.status(clean.status).json({ ok: false, error: clean.message });
    }
  });

  // 6. Indian Languages Live UI Translation endpoint (Gemini API server-side proxy)
  app.post('/api/translate', async (req, res) => {
    try {
      const targetLanguageName = String(req.body?.targetLanguageName || '').trim();
      const targetLanguageNative = String(req.body?.targetLanguageNative || '').trim();
      const strings =
        req.body?.strings && typeof req.body.strings === 'object' ? req.body.strings : {};
      if (!targetLanguageName) {
        res.status(400).json({ ok: false, error: 'targetLanguageName is required' });
        return;
      }
      const translations = await handleUiTranslate({
        targetLanguageName,
        targetLanguageNative: targetLanguageNative || targetLanguageName,
        strings,
      });
      res.json({ ok: true, translations });
    } catch (err: any) {
      const clean = extractCleanGeminiError(err);
      res.status(clean.status).json({ ok: false, error: clean.message });
    }
  });

  // 7. Janitor ntfy.sh Server Relay
  app.post('/api/ntfy', async (req, res) => {
    try {
      const rawTopic = String(req.body?.topic || '').trim();
      const cleanTopic = rawTopic.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const title = String(req.body?.title || 'ALAYA Washroom Alert').slice(0, 120);
      const message = String(req.body?.message || '').trim().slice(0, 500);
      const priority = req.body?.priority === 'urgent' ? 5 : 4;
      const tags = String(req.body?.tags || 'warning')
        .split(',')
        .map((t) => t.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
        .filter(Boolean);

      if (!cleanTopic || !message) {
        res.status(400).json({ ok: false, error: 'Valid ntfy topic and message are required' });
        return;
      }

      const upstream = await fetch('https://ntfy.sh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          title,
          message,
          priority,
          tags,
        }),
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(502).json({
          ok: false,
          error: `ntfy.sh returned HTTP ${upstream.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`,
        });
        return;
      }

      res.json({ ok: true, topic: cleanTopic });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to relay alert to ntfy.sh' });
    }
  });

  // 8. Demo Booking Requests (validated + saved to data/demo-requests.json)
  const demoStoragePath = path.resolve(__dirname, 'data', 'demo-requests.json');
  const readStoredDemoRequests = (): Array<Record<string, unknown>> => {
    try {
      if (fs.existsSync(demoStoragePath)) {
        const raw = fs.readFileSync(demoStoragePath, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // Ignore read errors
    }
    return [];
  };
  const inMemoryDemoRequests: Array<Record<string, unknown>> = readStoredDemoRequests();

  app.get('/api/demo-requests', (_req, res) => {
    res.json({
      ok: true,
      count: inMemoryDemoRequests.length,
      requests: inMemoryDemoRequests.slice(0, 25),
    });
  });

  app.post('/api/demo-requests', async (req, res) => {
    const check = validateDemoRequest(req.body);
    if (!check.valid || !check.data) {
      res.status(400).json({ ok: false, error: check.error });
      return;
    }

    const record = {
      id: `DEMO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      ...check.data,
    };

    inMemoryDemoRequests.unshift(record);
    if (inMemoryDemoRequests.length > 200) {
      inMemoryDemoRequests.pop();
    }

    try {
      fs.mkdirSync(path.dirname(demoStoragePath), { recursive: true });
      fs.writeFileSync(demoStoragePath, JSON.stringify(inMemoryDemoRequests, null, 2), 'utf8');
    } catch {
      // Keep in-memory copy if disk is read-only
    }

    const webhookUrl = process.env.DEMO_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        });
      } catch {
        // Optional webhook failure should not fail booking confirmation
      }
    }

    res.status(201).json({
      ok: true,
      id: record.id,
      createdAt: record.createdAt,
      message: 'Thank you for your interest in ALAYA! Our team will contact you soon.',
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ALAYA server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start ALAYA server:', err);
  process.exit(1);
});
