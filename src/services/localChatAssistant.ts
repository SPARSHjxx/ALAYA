import {
  AlayaTelemetry,
  ConnectionStatus,
  TelemetryHistoryPoint,
  ActiveReportItem,
  EventLogEntry,
  VacuumIntegrationState,
} from '../types';
import { buildPreviousDataSnapshot } from './historyStore';

interface LocalAssistantInput {
  query: string;
  languageName: string;
  connectionStatus: ConnectionStatus;
  telemetry: AlayaTelemetry;
  history: TelemetryHistoryPoint[];
  reports: ActiveReportItem[];
  vacuumState: VacuumIntegrationState;
  recentLogs: EventLogEntry[];
}

export function buildLocalAlayaReply(input: LocalAssistantInput): string {
  const { query, connectionStatus, telemetry, history, reports, vacuumState } = input;
  const q = query.toLowerCase();
  const prev = buildPreviousDataSnapshot(history);
  const activeReports = reports.filter((r) => r.status === 'active');

  const bandLabel =
    telemetry.band === 2 ? 'RED (Clean Now)' : telemetry.band === 1 ? 'YELLOW (Plan Clean)' : 'GREEN (Clean)';

  const isHinglish = /\b(kya|kaise|kitna|batao|bata|hai|ho|karna|karen|mera|humara|pichla|abhi|score|bhai)\b/i.test(
    query
  );

  // 1. Previous data / history / trend queries
  if (
    /\b(previous|history|past|trend|record|session|earlier|pichla|purana|data|chart)\b/i.test(q)
  ) {
    const latestPoints = prev.recentTrend
      .slice(-3)
      .map((p) => `${p.timeStr}: CUS ${p.cus}, Air ${p.air}%`)
      .join(' | ');

    if (isHinglish) {
      return [
        `📊 **Previous Telemetry Summary (${prev.totalRecordedPoints} recorded points):**`,
        `• Average CUS: **${prev.avgCus}** | Peak: **${prev.peakCus}** | Min: **${prev.minCus}**`,
        `• Wet Floor Events: **${prev.wetAlertsCount}** | Connection: **${connectionStatus}**`,
        latestPoints ? `• Recent Readings: ${latestPoints}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    return [
      `📊 **Previous Data Summary (${prev.totalRecordedPoints} points recorded):**`,
      `• Average CUS: **${prev.avgCus}** | Peak CUS: **${prev.peakCus}** | Lowest: **${prev.minCus}**`,
      `• Wet Floor Events Logged: **${prev.wetAlertsCount}** | Mode: **${connectionStatus}**`,
      latestPoints ? `• Latest Trend: ${latestPoints}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // 2. Score / CUS explanation / live score
  if (/\b(cus|score|formula|band|red|yellow|amber|green|cleanliness|live|status|abhi|air|gas|wet)\b/i.test(q)) {
    if (isHinglish) {
      return [
        `🎯 **Live CUS Score: ${telemetry.cus.toFixed(1)}/100 — ${bandLabel}**`,
        `• Air Quality: **${Math.round(telemetry.air)}%** | Gas: **${telemetry.gas}** | Floor: **${telemetry.wet === 1 ? 'WET' : 'DRY'}** | Visits: **${telemetry.visits}**`,
        `• Next Cleaning Window: **${telemetry.mins} mins** | Active Reports: **${activeReports.length}**`,
        `• Formula: \`0.25*Air + 0.20*Reports + 0.15*Time + 0.15*Visits + 0.15*Floor_wet + 0.10*Baseline\``,
      ].join('\n');
    }

    return [
      `🎯 **Current CUS Score: ${telemetry.cus.toFixed(1)}/100 — ${bandLabel}**`,
      `• Air Quality: **${Math.round(telemetry.air)}%** | VOC Gas: **${telemetry.gas}** | Floor: **${telemetry.wet === 1 ? 'WET' : 'DRY'}** | Visits: **${telemetry.visits}**`,
      `• Predicted Next Clean: **${telemetry.mins} mins** | Active Issues: **${activeReports.length}**`,
      `• Scoring Weights: 25% Air + 20% Reports + 15% Time + 15% Visits + 15% Floor Wet + 10% Baseline`,
    ].join('\n');
  }

  // 3. Reports / complaints
  if (/\b(report|complaint|issue|incident|qr|feedback|shikayat)\b/i.test(q)) {
    if (activeReports.length === 0) {
      return isHinglish
        ? '✅ Abhi koi unresolved student complaint nahi hai! Sab washrooms clear hain.'
        : '✅ There are currently **0 unresolved complaints**. All washrooms look clear.';
    }
    const list = activeReports
      .slice(0, 4)
      .map((r) => `• **#${r.id}** — ${r.categoryLabel} (${r.location}, ${r.time})`)
      .join('\n');
    return `📋 **Active Anonymous Reports (${activeReports.length}):**\n${list}`;
  }

  // 4. Robot mop / ESP32 / Agaro
  if (/\b(esp32|robot|mop|vacuum|agaro|tuya|bluetooth|ble|ultrasonic|clean)\b/i.test(q)) {
    return isHinglish
      ? [
          `🤖 **ALAYA Auto-Mop & ESP32 Robot Guide:**`,
          `• **ESP32 BLE Robot:** Dashboard par **Connect ESP32 (BLE)** ya **START CLEANING** dabayein (` +
            '`ALAYA-MOP-ESP32`' +
            `, 120s autonomous obstacle avoidance). Emergency mein **STOP** dabayein.`,
          `• **Agaro Alpha Pro (Tuya):** Jab floor sensor DRY -> WET hota hai, Agaro automatically mop dispatch karta hai. Current state: **${vacuumState.vacuumState}**.`,
        ].join('\n')
      : [
          `🤖 **ALAYA Smart Mop Control:**`,
          `• **ESP32 BLE Robot:** Click **Connect ESP32 (BLE)** or **START CLEANING** in the Dashboard to pair \`ALAYA-MOP-ESP32\` and run a 2-minute autonomous clean.`,
          `• **Agaro Alpha Pro (Tuya):** Triggers automatically on WET floor transitions (Current state: **${vacuumState.vacuumState}**).`,
        ].join('\n');
  }

  // 5. Alerts / ntfy / janitor notification
  if (/\b(ntfy|sms|alert|notify|notification|janitor|phone|mobile)\b/i.test(q)) {
    return isHinglish
      ? [
          `🔔 **Janitor Phone Alert (Free ntfy App):**`,
          `• Phone mein free **ntfy** app install karein aur ek topic subscribe karein (e.g. \`alaya-janitor-alert-01\`).`,
          `• Dashboard ke **Janitor Phone Alert (ntfy)** card mein wahi topic daalein. CUS Score **Yellow (40+)** ya **Red (70+)** hote hi phone par push alert chala jayega!`,
        ].join('\n')
      : [
          `🔔 **Janitor Mobile Alerts (ntfy):**`,
          `• Install the free **ntfy** app on the janitor's phone and subscribe to your topic name.`,
          `• Match that exact topic in the Dashboard **Janitor Phone Alert** panel to get automatic alerts whenever CUS hits Yellow (40+) or Red (70+).`,
        ].join('\n');
  }

  // 6. Privacy / cameras
  if (/\b(privacy|camera|cam|mic|microphone|gdpr|safe|track)\b/i.test(q)) {
    return isHinglish
      ? '🛡️ **Privacy First:** ALAYA mein **0 cameras, 0 microphones aur 0 login** hai. Sirf environmental sensors (MQ-135 gas, PIR count, floor probe) use hote hain — *"Measures the room, not the person."* '
      : '🛡️ **Privacy-First Architecture:** ALAYA uses **zero cameras, zero microphones, and zero logins** — only non-invasive room sensors (MQ-135 gas, PIR visits, floor conductivity).';
  }

  // 7. How to use / connect hardware / general help fallback
  if (isHinglish) {
    return [
      `👋 **ALAYA Guide (Live Snapshot — CUS ${telemetry.cus.toFixed(1)}, ${bandLabel}):**`,
      `• **Hardware Connect:** Dashboard mein **Connect ALAYA Box** (Chrome/Edge USB 115200 baud) ya **Start Demo Simulator** click karein.`,
      `• **Auto-Mop & Alerts:** ESP32 Bluetooth robot ya Agaro mop control karein, aur ntfy app se janitor phone alerts bhejein.`,
      `• Aap mujhse *"CUS score"*, *"previous data"*, *"reports"*, ya *"ESP32 connect"* pooch sakte ho!`,
    ].join('\n');
  }

  return [
    `👋 **ALAYA Assistant (Live CUS: ${telemetry.cus.toFixed(1)}/100 · ${bandLabel}):**`,
    `• **Live Hardware / Simulator:** Open the **Dashboard** and click **Connect ALAYA Box** (Web Serial) or **Start Demo Simulator**.`,
    `• **Anonymous Reports:** Use the **Report** tab or door QR tag to log issues without logins or cameras.`,
    `• **Auto-Mop & Alerts:** Control the **ESP32 BLE Robot** / **Agaro Mop** and configure free **ntfy** janitor alerts.`,
    `• Try asking about **current CUS score**, **previous data**, **active reports**, **ESP32 robot**, or **privacy**.`,
  ].join('\n');
}
