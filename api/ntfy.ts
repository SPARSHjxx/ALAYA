export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const rawTopic = String(body.topic || '').trim();
    const cleanTopic = rawTopic.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const title = String(body.title || 'ALAYA Washroom Alert').slice(0, 120);
    const message = String(body.message || '').trim().slice(0, 500);
    const priority = body.priority === 'urgent' ? 5 : 4;
    const tags = String(body.tags || 'warning')
      .split(',')
      .map((t) => t.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
      .filter(Boolean);

    if (!cleanTopic || !message) {
      res.status(400).json({ ok: false, error: 'Valid ntfy topic and message are required' });
      return;
    }

    const upstream = await fetch('https://ntfy.sh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: cleanTopic,
        title,
        message,
        priority,
        tags,
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      res.status(502).json({
        ok: false,
        error: `ntfy.sh returned HTTP ${upstream.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`,
      });
      return;
    }

    res.status(200).json({ ok: true, topic: cleanTopic });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to relay alert to ntfy.sh' });
  }
}
