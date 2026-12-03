import { TelemetryHistoryPoint } from '../types';

export interface SavedSessionSummary {
  savedAt: string;
  avgCus: number;
  peakCus: number;
  minCus: number;
  wetEvents: number;
  sampleCount: number;
}

export interface PreviousDataSnapshot {
  totalRecordedPoints: number;
  avgCus: number;
  peakCus: number;
  minCus: number;
  wetAlertsCount: number;
  recentTrend: Array<{
    timeStr: string;
    cus: number;
    air: number;
    visits: number;
    band: number;
  }>;
  savedSessions: SavedSessionSummary[];
}

const HISTORY_STORAGE_KEY = 'alaya_previous_telemetry_v1';
const SESSIONS_STORAGE_KEY = 'alaya_previous_sessions_v1';
const WET_COUNT_STORAGE_KEY = 'alaya_wet_events_count_v1';

export function loadStoredTelemetryHistory(): TelemetryHistoryPoint[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-60) : [];
  } catch {
    return [];
  }
}

export function saveTelemetryHistory(points: TelemetryHistoryPoint[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(points.slice(-60)));
  } catch {
    // Ignore quota errors
  }
}

export function incrementWetEventCount(): number {
  try {
    const curr = Number(localStorage.getItem(WET_COUNT_STORAGE_KEY) || '0');
    const next = (Number.isFinite(curr) ? curr : 0) + 1;
    localStorage.setItem(WET_COUNT_STORAGE_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

export function loadSavedSessions(): SavedSessionSummary[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fall back to baseline session seed
  }
  return [
    {
      savedAt: 'Morning Inspection (08:30 AM – 10:00 AM)',
      avgCus: 31.4,
      peakCus: 54.2,
      minCus: 18.0,
      wetEvents: 1,
      sampleCount: 42,
    },
  ];
}

export function recordSessionSnapshot(points: TelemetryHistoryPoint[]): void {
  if (points.length < 5) return;
  try {
    const cusValues = points.map((p) => p.cus);
    const avgCus = Number((cusValues.reduce((a, b) => a + b, 0) / cusValues.length).toFixed(1));
    const peakCus = Number(Math.max(...cusValues).toFixed(1));
    const minCus = Number(Math.min(...cusValues).toFixed(1));
    const wetEvents = Number(localStorage.getItem(WET_COUNT_STORAGE_KEY) || '0') || 0;

    const sessions = loadSavedSessions();
    const label = `Session ${new Date().toLocaleDateString('en-IN')} ${new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    const next: SavedSessionSummary[] = [
      { savedAt: label, avgCus, peakCus, minCus, wetEvents, sampleCount: points.length },
      ...sessions.filter((s) => s.savedAt !== label),
    ].slice(0, 6);

    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
}

export function buildPreviousDataSnapshot(points: TelemetryHistoryPoint[]): PreviousDataSnapshot {
  const cusValues = points.map((p) => p.cus);
  const avgCus =
    cusValues.length > 0
      ? Number((cusValues.reduce((a, b) => a + b, 0) / cusValues.length).toFixed(1))
      : 0;
  const peakCus = cusValues.length > 0 ? Number(Math.max(...cusValues).toFixed(1)) : 0;
  const minCus = cusValues.length > 0 ? Number(Math.min(...cusValues).toFixed(1)) : 0;
  let wetAlertsCount = 0;
  try {
    wetAlertsCount = Number(localStorage.getItem(WET_COUNT_STORAGE_KEY) || '1') || 0;
  } catch {
    wetAlertsCount = 1;
  }

  return {
    totalRecordedPoints: points.length,
    avgCus,
    peakCus,
    minCus,
    wetAlertsCount,
    recentTrend: points.slice(-10).map((p) => ({
      timeStr: p.timeStr,
      cus: p.cus,
      air: p.air,
      visits: p.visits,
      band: p.band,
    })),
    savedSessions: loadSavedSessions(),
  };
}
