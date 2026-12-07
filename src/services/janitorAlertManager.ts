import { AlayaTelemetry, JanitorAlertConfig, JanitorAlertRecord } from '../types';

export const DEFAULT_JANITOR_ALERT_CONFIG: JanitorAlertConfig = {
  enabled: true,
  triggerMinBand: 1, // Default: Alert on BOTH Yellow (CUS 40-69) and Red (CUS 70-100)
  washroomLabel: 'Ground Floor Washroom',
  ntfyTopic: 'alaya-janitor-alert-01',
};

export function loadJanitorAlertConfig(): JanitorAlertConfig {
  try {
    const raw = localStorage.getItem('alaya_janitor_alert_config');
    if (!raw) return DEFAULT_JANITOR_ALERT_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : true,
      triggerMinBand: parsed?.triggerMinBand === 2 ? 2 : 1,
      washroomLabel:
        typeof parsed?.washroomLabel === 'string' && parsed.washroomLabel.trim()
          ? parsed.washroomLabel
          : DEFAULT_JANITOR_ALERT_CONFIG.washroomLabel,
      ntfyTopic:
        typeof parsed?.ntfyTopic === 'string' && parsed.ntfyTopic.trim()
          ? parsed.ntfyTopic
          : DEFAULT_JANITOR_ALERT_CONFIG.ntfyTopic,
    };
  } catch {
    return DEFAULT_JANITOR_ALERT_CONFIG;
  }
}

export function saveJanitorAlertConfig(config: JanitorAlertConfig): void {
  try {
    localStorage.setItem('alaya_janitor_alert_config', JSON.stringify(config));
  } catch {
    // Ignore storage error
  }
}

export function playJanitorAlertBeep(band: 0 | 1 | 2): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = band === 2 ? 880 : 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context restriction
  }
}

export async function dispatchJanitorAlert(
  config: JanitorAlertConfig,
  telemetry: AlayaTelemetry,
  source: 'auto_yellow' | 'auto_red' | 'test'
): Promise<JanitorAlertRecord> {
  const bandLabel =
    telemetry.band === 2 ? 'RED (URGENT)' : telemetry.band === 1 ? 'YELLOW (PLAN)' : 'GREEN';
  const cusRounded = Math.round(telemetry.cus);
  const label = config.washroomLabel.trim() || 'ALAYA Washroom';
  const bodyMsg = `ALAYA ${bandLabel}: ${label} CUS Score is ${cusRounded}/100. Air: ${Math.round(
    telemetry.air
  )}%, Floor: ${telemetry.wet === 1 ? 'WET' : 'DRY'}. Please inspect & clean.`;

  const baseRecord = {
    id: `ALT-${Date.now().toString().slice(-6)}`,
    timestamp: new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    band: telemetry.band,
    cus: cusRounded,
    channel: 'ntfy' as const,
    source,
  };

  const title = `ALAYA ${telemetry.band === 2 ? 'RED' : 'YELLOW'} ALERT (CUS ${cusRounded})`;
  const priority = telemetry.band === 2 ? 'urgent' : 'high';
  const tags = telemetry.band === 2 ? 'rotating_light,warning' : 'warning';

  try {
    const cleanTopic = config.ntfyTopic.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanTopic) {
      throw new Error('Enter your ntfy topic name first (e.g. alaya-washroom-01).');
    }

    const params = new URLSearchParams({ title, priority, tags });
    const directUrl = `https://ntfy.sh/${encodeURIComponent(cleanTopic)}?${params.toString()}`;

    let sent = false;
    let lastErrMsg = '';

    // 1. Try server-side /api/ntfy relay first (works reliably on AI Studio & Vercel even if ISP/adblocker filters browser calls)
    try {
      const proxyRes = await fetch('/api/ntfy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          title,
          priority,
          tags,
          message: bodyMsg,
        }),
      });
      const proxyText = await proxyRes.text().catch(() => '');
      let proxyJson: any = null;
      try {
        proxyJson = proxyText ? JSON.parse(proxyText) : null;
      } catch {
        proxyJson = null;
      }
      if (proxyRes.ok && proxyJson?.ok) {
        sent = true;
      } else if (proxyJson?.error) {
        lastErrMsg = proxyJson.error;
      }
    } catch {
      // Fall back to direct browser publish below
    }

    // 2. Fallback: Direct zero-preflight simple POST to ntfy.sh (works on static GitHub Pages / Netlify / Shared URL)
    if (!sent) {
      try {
        const res = await fetch(directUrl, {
          method: 'POST',
          body: bodyMsg,
        });
        if (res.ok) {
          sent = true;
        } else {
          lastErrMsg = `ntfy.sh returned HTTP ${res.status}`;
        }
      } catch (directErr: any) {
        lastErrMsg = directErr?.message || lastErrMsg || 'Direct ntfy.sh request blocked';
      }
    }

    if (!sent) {
      throw new Error(lastErrMsg || 'Unable to reach ntfy.sh');
    }

    playJanitorAlertBeep(telemetry.band);
    return {
      ...baseRecord,
      ok: true,
      message: `Sent alert to phone topic "${cleanTopic}"`,
    };
  } catch (err: any) {
    return {
      ...baseRecord,
      ok: false,
      message: err?.message || 'ntfy alert failed',
    };
  }
}
