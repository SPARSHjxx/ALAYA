import { INSTITUTION_TYPES } from '../src/config/siteContent.ts';

export interface DemoRequestPayload {
  institutionName: string;
  contactPerson: string;
  institutionType: string;
  email: string;
  phone: string;
  city: string;
  message?: string;
}

export function validateDemoRequest(body: unknown): {
  valid: boolean;
  error?: string;
  data?: DemoRequestPayload;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request payload.' };
  }

  const raw = body as Record<string, unknown>;
  const institutionName = String(raw.institutionName || '').trim().slice(0, 140);
  const contactPerson = String(raw.contactPerson || '').trim().slice(0, 120);
  const institutionType = String(raw.institutionType || '').trim();
  const email = String(raw.email || '').trim().slice(0, 160);
  const phone = String(raw.phone || '').trim().slice(0, 32);
  const city = String(raw.city || '').trim().slice(0, 100);
  const message = String(raw.message || '').trim().slice(0, 1200);

  if (!institutionName) {
    return { valid: false, error: 'Institution Name is required.' };
  }
  if (!contactPerson) {
    return { valid: false, error: 'Contact Person is required.' };
  }
  if (!INSTITUTION_TYPES.includes(institutionType as any)) {
    return { valid: false, error: 'Please select a valid Institution Type.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { valid: false, error: 'Please enter a valid Email Address.' };
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    return { valid: false, error: 'Please enter a valid Phone Number.' };
  }
  if (!city) {
    return { valid: false, error: 'City is required.' };
  }

  return {
    valid: true,
    data: {
      institutionName,
      contactPerson,
      institutionType,
      email,
      phone,
      city,
      message,
    },
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const check = validateDemoRequest(req.body);
  if (!check.valid || !check.data) {
    res.status(400).json({ ok: false, error: check.error });
    return;
  }

  const id = `DEMO-${Date.now().toString(36).toUpperCase()}`;
  const receivedAt = new Date().toISOString();

  // Optional webhook forwarding when configured in serverless environment
  const webhookUrl = process.env.DEMO_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, receivedAt, ...check.data }),
      });
    } catch {
      // Do not crash response if optional webhook fails
    }
  }

  res.status(201).json({
    ok: true,
    id,
    receivedAt,
    message: 'Thank you for your interest in ALAYA! Our team will contact you soon.',
  });
}
