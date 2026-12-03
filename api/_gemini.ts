import { GoogleGenAI, Type } from '@google/genai';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets (or .env).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AlayaChatContext {
  languageName?: string;
  languageNative?: string;
  connectionStatus?: string;
  telemetry?: Record<string, unknown>;
  previousData?: {
    totalRecordedPoints?: number;
    avgCus?: number;
    peakCus?: number;
    minCus?: number;
    wetAlertsCount?: number;
    recentTrend?: Array<{ timeStr: string; cus: number; air: number; visits: number; band: number }>;
    savedSessions?: Array<{
      savedAt: string;
      avgCus: number;
      peakCus: number;
      wetEvents: number;
      sampleCount: number;
    }>;
  };
  reports?: Array<{
    id: string;
    categoryLabel: string;
    location: string;
    time: string;
    status: string;
    notes?: string;
  }>;
  vacuumDispatches?: Array<{
    timestamp: string;
    action: string;
    triggerSource: string;
    ok: boolean;
    message: string;
  }>;
  recentLogs?: Array<{ timestamp: string; rawText: string; type: string }>;
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function isTransientError(err: any): boolean {
  const raw = String(err?.message || err || '');
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 503 ||
    status === 429 ||
    status === 502 ||
    status === 504 ||
    /"code"\s*:\s*(503|429|502|504)/.test(raw) ||
    /UNAVAILABLE|high demand|RESOURCE_EXHAUSTED|overloaded|timed out|ECONNRESET|fetch failed/i.test(raw)
  );
}

export function extractCleanGeminiError(err: any): { status: number; message: string } {
  const raw = String(err?.message || err || 'Chatbot request failed').trim();

  if (/GEMINI_API_KEY|API_KEY_INVALID|PERMISSION_DENIED|API key not valid/i.test(raw)) {
    return {
      status: 403,
      message: 'GEMINI_API_KEY is missing or invalid. Please check Settings > Secrets.',
    };
  }

  let parsedMsg = '';
  let parsedCode = Number(err?.status || err?.code || 0);

  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart));
      if (parsed?.error) {
        parsedCode = Number(parsed.error.code || parsedCode || 0);
        parsedMsg = String(parsed.error.message || '').trim();
      }
    } catch {
      // Non-JSON error text
    }
  }

  if (parsedCode === 503 || /UNAVAILABLE|high demand/i.test(raw)) {
    return {
      status: 503,
      message:
        parsedMsg ||
        'Gemini AI servers are temporarily busy (503). Please try again in a few seconds.',
    };
  }

  if (parsedCode === 429 || /RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      message:
        parsedMsg ||
        'AI request rate limit reached temporarily (429). Please wait a moment and try again.',
    };
  }

  return {
    status: parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500,
    message: parsedMsg || raw,
  };
}

async function generateWithFallback(
  ai: GoogleGenAI,
  request: {
    contents: any;
    config?: Record<string, any>;
  }
) {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: PRIMARY_MODEL, delayMs: 700 },
    { model: FALLBACK_MODEL, delayMs: 400 },
    { model: FALLBACK_MODEL, delayMs: 1100 },
  ];

  let lastErr: any = null;
  for (const step of attempts) {
    if (step.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delayMs));
    }
    try {
      return await ai.models.generateContent({
        model: step.model,
        contents: request.contents,
        config: request.config,
      });
    } catch (err: any) {
      lastErr = err;
      if (!isTransientError(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

export async function handleAlayaChat(params: {
  message: string;
  history?: ChatTurn[];
  context?: AlayaChatContext;
}) {
  const ai = getGeminiClient();
  const ctx = params.context || {};
  const langLabel = ctx.languageNative
    ? `${ctx.languageName || 'English'} (${ctx.languageNative})`
    : ctx.languageName || 'English';

  const systemInstruction = `You are the friendly ALAYA Hygiene Assistant Chatbot ("ALAYA Guide").
ALAYA stands for "AI-enabled Lavatory & Hygiene Assistant" ("clean restrooms, predicted" — "Measures the room, not the person").

Your 3 core jobs:
1. HOW TO USE ALAYA:
   - Connecting Hardware: Open Live Dashboard in Chrome/Edge on desktop -> click "Connect ALAYA box" -> pick Arduino Uno port (115200 baud Web Serial API). Or click "Start Demo Simulator" if no hardware is attached.
   - Filing Issues: Go to the Report tab (or door QR code) -> pick Odour, Wet Floor, or Sanitation Needed -> add location & submit anonymously (0 cameras, 0 logins). It immediately updates the Live Dashboard queue & CUS score.
   - Agaro Alpha Pro Auto-Mop: When the floor probe transitions DRY -> WET (wet=1), ALAYA automatically dispatches the Agaro Alpha Pro via Tuya Cloud for the selected duration (default 10s) and then returns it to dock.
   - Privacy: Zero cameras, zero microphones, zero biometrics — strictly environmental sensing (MQ-135 VOC gas, PIR footfall, floor conductivity).

2. EXPLAINING ALAYA / CUS SCORE (Cleanliness & Urgency Score, 0-100):
   - Formula: CUS = 0.25*Air + 0.20*Reports + 0.15*Time + 0.15*Visits + 0.15*Floor_wet + 0.10*Baseline.
   - Band 0 (0.0 – 39.9, GREEN): Clean — restroom nominal.
   - Band 1 (40.0 – 69.9, AMBER): Plan a Clean — predictive alert before conditions worsen.
   - Band 2 (70.0 – 100.0, RED): Clean Now — urgent maintenance or wet hazard detected.
   - Chemical Verification: During cleaning, MQ-135 sniffs for genuine disinfectant VOC vapor curves (alcohol/chlorine) for 45+ seconds so paper register ticks without chemicals are rejected.

3. LIVE & PREVIOUS DATA ANALYSIS:
   - Use ONLY the exact JSON telemetry, previousData history, reports, vacuumDispatches, and recentLogs supplied below. Never invent numbers or timestamps.
   - If the user asks about "previous data", history, trends, past reports, or past vacuum runs, summarize the actual values from previousData, reports, vacuumDispatches, and recentLogs clearly with numbers and timestamps.

LANGUAGE & STYLE RULES:
- Preferred UI language right now: ${langLabel}. Respond in ${langLabel} (or match the user's message language if they clearly ask in another language like Hinglish/Hindi).
- Keep replies concise, helpful, and structured with short bullet points (under 140 words unless detailed data is requested).
- Do not mention model names or system internals.

CURRENT LIVE & PREVIOUS SYSTEM DATA (JSON):
${JSON.stringify(
  {
    connectionStatus: ctx.connectionStatus,
    liveTelemetry: ctx.telemetry,
    previousData: ctx.previousData,
    reports: ctx.reports,
    vacuumDispatches: ctx.vacuumDispatches,
    recentLogs: (ctx.recentLogs || []).slice(0, 10),
  },
  null,
  2
)}`;

  const contents = [
    ...(params.history || [])
      .slice(-8)
      .map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
    {
      role: 'user' as const,
      parts: [{ text: params.message }],
    },
  ];

  const response = await generateWithFallback(ai, {
    contents,
    config: {
      systemInstruction,
    },
  });

  const text = (response.text || '').trim();
  if (!text) {
    throw new Error('Empty response received from Gemini');
  }
  return text;
}

export async function handleUiTranslate(params: {
  targetLanguageName: string;
  targetLanguageNative: string;
  strings: Record<string, string>;
}): Promise<Record<string, string>> {
  const ai = getGeminiClient();
  const entries = Object.entries(params.strings);
  if (entries.length === 0) return {};

  const response = await generateWithFallback(ai, {
    contents: `Translate the following JSON array of UI strings from English into ${params.targetLanguageName} (${params.targetLanguageNative}).
Keep brand name "ALAYA", numbers, units ("115200 baud", "CUS", "₹2,000"), and technical acronyms ("MQ-135", "PIR", "VOC", "QR") clear and natural in the target script.
Input: ${JSON.stringify(entries.map(([key, value]) => ({ key, value })))}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            key: { type: Type.STRING },
            value: { type: Type.STRING },
          },
          required: ['key', 'value'],
        },
      },
    },
  });

  const rawJson = (response.text || '[]').trim();
  const parsed = JSON.parse(rawJson) as Array<{ key: string; value: string }>;
  const out: Record<string, string> = {};
  for (const item of parsed) {
    if (item && typeof item.key === 'string' && typeof item.value === 'string') {
      out[item.key] = item.value;
    }
  }
  return out;
}
