import { getDeviceFunctions, getTuyaConfig, makeEntry, tuyaRequest } from '../_tuya.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const source: 'manual' | 'auto_timer' =
    body.triggerSource === 'auto_timer' ? 'auto_timer' : 'manual';

  const cfg = getTuyaConfig();

  if (!cfg.configured || !cfg.deviceId) {
    const entry = makeEntry(
      'dock',
      source,
      'dry_run',
      true,
      cfg.configured
        ? 'Scene-only mode active; configure TUYA_DEVICE_ID for Return-to-Dock.'
        : 'Dry-run Return-to-Dock logged (Tuya keys not yet configured).'
    );
    res.status(200).json({
      ok: true,
      configured: cfg.configured,
      dryRun: true,
      autoDockRemainingSec: 0,
      entry,
      history: [entry],
    });
    return;
  }

  try {
    const fnMap = await getDeviceFunctions(cfg);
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
      cfg,
      'POST',
      `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/commands`,
      { commands }
    );

    if (!cmdRes.success) {
      throw new Error(`Tuya dock command error (${cmdRes.code}): ${cmdRes.msg}`);
    }

    const entry = makeEntry(
      'dock',
      source,
      'tuya_device',
      true,
      source === 'auto_timer'
        ? 'Auto-Dock timer finished -> Agaro Alpha Pro returning to dock.'
        : 'Return-to-Dock command sent to Agaro Alpha Pro.'
    );

    res.status(200).json({
      ok: true,
      configured: true,
      dryRun: false,
      autoDockRemainingSec: 0,
      entry,
      history: [entry],
    });
  } catch (err: any) {
    const entry = makeEntry(
      'dock',
      source,
      'tuya_device',
      false,
      err.message || 'Dock command failed'
    );
    res.status(502).json({
      ok: false,
      configured: cfg.configured,
      autoDockRemainingSec: 0,
      error: entry.message,
      entry,
      history: [entry],
    });
  }
}
