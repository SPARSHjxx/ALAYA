import { handleUiTranslate, extractCleanGeminiError } from './_gemini.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const targetLanguageName = String(body.targetLanguageName || '').trim();
    const targetLanguageNative = String(body.targetLanguageNative || '').trim();
    const strings = body.strings && typeof body.strings === 'object' ? body.strings : {};

    if (!targetLanguageName) {
      res.status(400).json({ ok: false, error: 'targetLanguageName is required' });
      return;
    }

    const translations = await handleUiTranslate({
      targetLanguageName,
      targetLanguageNative: targetLanguageNative || targetLanguageName,
      strings,
    });

    res.status(200).json({ ok: true, translations });
  } catch (err: any) {
    const clean = extractCleanGeminiError(err);
    res.status(clean.status).json({ ok: false, error: clean.message });
  }
}
