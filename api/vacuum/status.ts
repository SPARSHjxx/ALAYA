import { getTuyaConfig, tuyaRequest } from '../_tuya.js';

export default async function handler(_req: any, res: any) {
  const cfg = getTuyaConfig();

  if (!cfg.configured) {
    res.status(200).json({
      configured: false,
      mode: 'unconfigured',
      region: cfg.region,
      online: false,
      battery: null,
      vacuumState: 'standby_dry_run',
      autoDockRemainingSec: 0,
      history: [],
    });
    return;
  }

  if (!cfg.deviceId) {
    res.status(200).json({
      configured: true,
      mode: cfg.mode,
      region: cfg.region,
      online: true,
      battery: null,
      vacuumState: 'scene_ready',
      autoDockRemainingSec: 0,
      history: [],
    });
    return;
  }

  try {
    const [infoRes, statusRes] = await Promise.all([
      tuyaRequest<{ online?: boolean; name?: string }>(
        cfg,
        'GET',
        `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}`
      ),
      tuyaRequest<Array<{ code: string; value: unknown }>>(
        cfg,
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

    res.status(200).json({
      configured: true,
      mode: cfg.mode,
      region: cfg.region,
      online: infoRes.result?.online ?? true,
      deviceName: infoRes.result?.name || 'Agaro Alpha Pro',
      battery,
      vacuumState,
      autoDockRemainingSec: 0,
      history: [],
    });
  } catch (err: any) {
    res.status(502).json({
      configured: true,
      mode: cfg.mode,
      region: cfg.region,
      online: false,
      autoDockRemainingSec: 0,
      error: err.message || 'Failed to read Tuya device status',
      history: [],
    });
  }
}
