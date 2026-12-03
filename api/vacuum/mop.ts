import { getDeviceFunctions, getTuyaConfig, makeEntry, tuyaRequest } from '../_tuya.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const triggerSource: 'auto_wet' | 'manual' =
    body.triggerSource === 'auto_wet' ? 'auto_wet' : 'manual';
  const rawDuration = Number(body.durationSec);
  const durationSec =
    Number.isFinite(rawDuration) && rawDuration > 0 ? Math.min(600, Math.round(rawDuration)) : 0;

  const cfg = getTuyaConfig();

  if (!cfg.configured) {
    const entry = makeEntry(
      'mop',
      triggerSource,
      'dry_run',
      true,
      durationSec > 0
        ? `Dry-run mop started (${durationSec}s auto-dock timer armed). Add Tuya keys in Vercel Env Vars.`
        : 'Dry-run dispatch logged. Add TUYA_ACCESS_ID, TUYA_ACCESS_SECRET & TUYA_DEVICE_ID in Vercel Environment Variables.'
    );
    res.status(200).json({
      ok: true,
      configured: false,
      dryRun: true,
      autoDockRemainingSec: durationSec,
      entry,
      history: [entry],
    });
    return;
  }

  try {
    if (cfg.hasScene) {
      const sceneRes = await tuyaRequest(
        cfg,
        'POST',
        `/v1.0/homes/${encodeURIComponent(cfg.homeId)}/scenes/${encodeURIComponent(cfg.sceneId)}/trigger`
      );
      if (!sceneRes.success) {
        throw new Error(`Tuya scene error (${sceneRes.code}): ${sceneRes.msg}`);
      }
      const entry = makeEntry(
        'mop',
        triggerSource,
        'tuya_scene',
        true,
        durationSec > 0
          ? `Smart Life Mop Scene started (auto-dock in ${durationSec}s).`
          : 'Agaro Alpha Pro Smart Life Mop Scene triggered via Tuya Cloud.'
      );
      res.status(200).json({
        ok: true,
        configured: true,
        dryRun: false,
        autoDockRemainingSec: durationSec,
        entry,
        history: [entry],
      });
      return;
    }

    const fnMap = await getDeviceFunctions(cfg);
    const commands: Array<{ code: string; value: unknown }> = [];

    const pickEnum = (code: string, preferred: string[]) => {
      if (!fnMap.has(code)) return null;
      const range = fnMap.get(code) || [];
      if (range.length === 0) return preferred[0];
      return preferred.find((val) => range.includes(val)) || null;
    };

    const suctionVal = pickEnum('suction', ['closed', 'off', 'gentle', 'low', 'quiet']);
    if (suctionVal) commands.push({ code: 'suction', value: suctionVal });

    const cisternVal = pickEnum('cistern', ['low', 'middle', 'normal']);
    if (cisternVal) commands.push({ code: 'cistern', value: cisternVal });

    const modeVal = pickEnum('mode', ['mop', 'smart']);
    if (modeVal) {
      commands.push({ code: 'mode', value: modeVal });
    } else {
      const workModeVal = pickEnum('work_mode', ['mop', 'smart']);
      if (workModeVal) commands.push({ code: 'work_mode', value: workModeVal });
    }

    if (fnMap.has('power_go')) {
      commands.push({ code: 'power_go', value: true });
    } else if (fnMap.has('switch_go')) {
      commands.push({ code: 'switch_go', value: true });
    }

    if (commands.length === 0) {
      commands.push({ code: 'power_go', value: true });
    }

    const cmdRes = await tuyaRequest(
      cfg,
      'POST',
      `/v1.0/iot-03/devices/${encodeURIComponent(cfg.deviceId)}/commands`,
      { commands }
    );

    if (!cmdRes.success) {
      throw new Error(`Tuya device command error (${cmdRes.code}): ${cmdRes.msg}`);
    }

    const entry = makeEntry(
      'mop',
      triggerSource,
      'tuya_device',
      true,
      durationSec > 0
        ? `Agaro Alpha Pro mopping (${durationSec}s auto-dock scheduled).`
        : `Agaro Alpha Pro started via Tuya Cloud (${commands.map((c) => c.code).join(', ')}).`
    );

    res.status(200).json({
      ok: true,
      configured: true,
      dryRun: false,
      autoDockRemainingSec: durationSec,
      entry,
      history: [entry],
    });
  } catch (err: any) {
    const entry = makeEntry(
      'mop',
      triggerSource,
      cfg.hasScene ? 'tuya_scene' : 'tuya_device',
      false,
      err.message || 'Failed to command Agaro Alpha Pro'
    );
    res.status(502).json({
      ok: false,
      configured: true,
      autoDockRemainingSec: 0,
      error: entry.message,
      entry,
      history: [entry],
    });
  }
}
