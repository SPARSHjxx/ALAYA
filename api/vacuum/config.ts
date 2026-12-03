import { getTuyaConfig } from '../_tuya.js';

export default function handler(_req: any, res: any) {
  const cfg = getTuyaConfig();
  res.status(200).json({
    configured: cfg.configured,
    mode: cfg.mode,
    region: cfg.region,
    hasDeviceId: Boolean(cfg.deviceId),
    hasSceneId: Boolean(cfg.homeId && cfg.sceneId),
    history: [],
  });
}
