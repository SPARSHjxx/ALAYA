import { handleAlayaChat, extractCleanGeminiError } from './_gemini.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const message = String(body.message || '').trim();
    if (!message) {
      res.status(400).json({ ok: false, error: 'Message is required' });
      return;
    }

    const reply = await handleAlayaChat({
      message,
      history: Array.isArray(body.history) ? body.history : [],
      context: body.context || {},
    });

    res.status(200).json({ ok: true, reply });
  } catch (err: any) {
    const clean = extractCleanGeminiError(err);
    res.status(clean.status).json({ ok: false, error: clean.message });
  }
}
