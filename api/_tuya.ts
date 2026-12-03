import crypto from 'node:crypto';

const REGION_BASE_URLS: Record<string, string> = {
  in: 'https://openapi.tuyain.com',
  eu: 'https://openapi.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
};

const EMPTY_BODY_SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export interface TuyaConfig {
  accessId: string;
  accessSecret: string;
  deviceId: string;
  homeId: string;
  sceneId: string;
  region: string;
  baseUrl: string;
  hasAuth: boolean;
  hasScene: boolean;
  hasDevice: boolean;
  configured: boolean;
  mode: 'scene' | 'device' | 'unconfigured';
}

export function getTuyaConfig(): TuyaConfig {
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
    mode: hasScene ? 'scene' : hasDevice ? 'device' : 'unconfigured',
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

let tokenCache: { accessToken: string; expiresAt: number } | null = null;
let cachedFunctions: Map<string, string[]> | null = null;

export async function getTuyaAccessToken(cfg: TuyaConfig): Promise<string> {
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
    throw new Error(
      `Tuya auth failed (${data.code || response.status}): ${data.msg || 'Unknown error'}`
    );
  }

  const expireSeconds = Number(data.result.expire_time || 7200);
  tokenCache = {
    accessToken: data.result.access_token,
    expiresAt: now + expireSeconds * 1000,
  };

  return tokenCache.accessToken;
}

export async function tuyaRequest<T = any>(
  cfg: TuyaConfig,
  method: 'GET' | 'POST',
  urlPath: string,
  bodyObj?: Record<string, unknown>
): Promise<{ success: boolean; result?: T; msg?: string; code?: number }> {
  const accessToken = await getTuyaAccessToken(cfg);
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

export async function getDeviceFunctions(cfg: TuyaConfig): Promise<Map<string, string[]>> {
  if (cachedFunctions) return cachedFunctions;

  const res = await tuyaRequest<{
    functions?: Array<{ code?: string; values?: string }>;
  }>(cfg, 'GET', `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/functions`);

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
          // Ignore non-JSON values
        }
      }
      fnMap.set(fn.code, range);
    }
    cachedFunctions = fnMap;
  }

  return fnMap;
}

export function makeEntry(
  action: 'mop' | 'dock',
  triggerSource: 'auto_wet' | 'manual' | 'auto_timer',
  mode: 'tuya_scene' | 'tuya_device' | 'dry_run',
  ok: boolean,
  message: string
) {
  return {
    id: crypto.randomUUID().slice(0, 8).toUpperCase(),
    timestamp: new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    action,
    triggerSource,
    mode,
    ok,
    message,
  };
}
