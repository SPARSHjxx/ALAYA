import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Building2,
  ShieldCheck,
  Clock3,
} from 'lucide-react';
import { INSTITUTION_TYPES, SITE_CONTENT } from '../config/siteContent';

interface FormState {
  institutionName: string;
  contactPerson: string;
  institutionType: string;
  email: string;
  phone: string;
  city: string;
  message: string;
}

const INITIAL_FORM: FormState = {
  institutionName: '',
  contactPerson: '',
  institutionType: '',
  email: '',
  phone: '',
  city: '',
  message: '',
};

type SubmissionStatus =
  | { state: 'idle' }
  | { state: 'submitting' }
  | { state: 'confirmed'; referenceId: string }
  | { state: 'backend_unavailable'; detail: string }
  | { state: 'error'; error: string };

export const BookDemoSection: React.FC = () => {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [status, setStatus] = useState<SubmissionStatus>({ state: 'idle' });
  const [copiedSummary, setCopiedSummary] = useState(false);
  const content = SITE_CONTENT.demoForm;

  const updateField = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (status.state === 'error') {
      setStatus({ state: 'idle' });
    }
  };

  const validateClientForm = (): string | null => {
    if (!form.institutionName.trim()) return 'Please enter your Institution Name.';
    if (!form.contactPerson.trim()) return 'Please enter the Contact Person name.';
    if (!form.institutionType) return 'Please select an Institution Type.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      return 'Please enter a valid Email Address.';
    }
    const digits = form.phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return 'Please enter a valid Phone Number.';
    }
    if (!form.city.trim()) return 'Please enter your City.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateClientForm();
    if (validationError) {
      setStatus({ state: 'error', error: validationError });
      return;
    }

    setStatus({ state: 'submitting' });

    try {
      const response = await fetch(content.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          institutionName: form.institutionName.trim(),
          contactPerson: form.contactPerson.trim(),
          institutionType: form.institutionType,
          email: form.email.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          message: form.message.trim(),
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await response.json().catch(() => null) : null;

      if (response.ok && data?.ok) {
        setStatus({
          state: 'confirmed',
          referenceId: String(data.id || `DEMO-${Date.now().toString(36).toUpperCase()}`),
        });
        setForm(INITIAL_FORM);
        return;
      }

      if (response.status === 404 || response.status === 405 || !isJson) {
        setStatus({
          state: 'backend_unavailable',
          detail:
            'No live demo intake backend is active on this static deployment yet, so your request was not transmitted.',
        });
        return;
      }

      setStatus({
        state: 'error',
        error: data?.error || `Submission failed (HTTP ${response.status}). Please try again.`,
      });
    } catch {
      setStatus({
        state: 'backend_unavailable',
        detail:
          'Unable to reach the demo intake backend right now, so your request has not been sent yet.',
      });
    }
  };

  const handleCopyDetails = async () => {
    const summary = [
      'ALAYA Demo Request',
      `Institution Name: ${form.institutionName}`,
      `Contact Person: ${form.contactPerson}`,
      `Institution Type: ${form.institutionType}`,
      `Email: ${form.email}`,
      `Phone: ${form.phone}`,
      `City: ${form.city}`,
      form.message.trim() ? `Message: ${form.message.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section
      id="book-a-demo"
      className="max-w-6xl mx-auto px-4 sm:px-8 py-20 border-t border-white/10"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Guidance Column */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
              {content.eyebrow}
            </span>
            <h2 className="font-heading font-bold text-3xl sm:text-4xl text-white">
              {content.heading}
            </h2>
            <p className="mt-4 text-[15px] sm:text-base text-slate-300 leading-relaxed">
              {content.subtitle}
            </p>
          </div>

          <div className="space-y-4 pt-2 border-t border-white/10">
            <div className="flex items-start gap-3">
              <Building2 className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Tailored for Multi-Washroom Facilities
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5 leading-relaxed">
                  Walk through unit placement, housekeeping workflows, and Cleanliness &amp; Urgency Score thresholds for your campus or building.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Privacy-First Hardware Demonstration
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5 leading-relaxed">
                  Inspect how ALAYA monitors air quality, floor moisture, and footfall without cameras or biometric capture.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock3 className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Pre-Launch Pilot Planning
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5 leading-relaxed">
                  Prepare deployment sizing and pricing estimates ahead of commercial unit rollout.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0D152E] border border-indigo-400/20 p-6 sm:p-8 shadow-xl">
          {status.state === 'confirmed' ? (
            <div className="py-10 px-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-heading font-bold text-2xl text-white">
                Demo Request Received
              </h3>
              <p className="text-base text-slate-200 max-w-md mx-auto leading-relaxed">
                {content.confirmationMessage}
              </p>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                Reference ID: {status.referenceId}
              </div>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setStatus({ state: 'idle' })}
                  className="px-5 py-2.5 rounded-xl bg-[#080E22] hover:bg-slate-800 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Submit Another Request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-institution-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Institution Name <span className="text-indigo-300">*</span>
                  </label>
                  <input
                    id="demo-institution-name"
                    name="institutionName"
                    type="text"
                    required
                    value={form.institutionName}
                    onChange={(e) => updateField('institutionName', e.target.value)}
                    placeholder="e.g., Delhi Public School"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="demo-contact-person"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Contact Person <span className="text-indigo-300">*</span>
                  </label>
                  <input
                    id="demo-contact-person"
                    name="contactPerson"
                    type="text"
                    required
                    value={form.contactPerson}
                    onChange={(e) => updateField('contactPerson', e.target.value)}
                    placeholder="Full name & role"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-institution-type"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Institution Type <span className="text-indigo-300">*</span>
                  </label>
                  <select
                    id="demo-institution-type"
                    name="institutionType"
                    required
                    value={form.institutionType}
                    onChange={(e) => updateField('institutionType', e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white"
                  >
                    <option value="" disabled className="bg-[#080E22] text-slate-400">
                      Select institution type
                    </option>
                    {INSTITUTION_TYPES.map((type) => (
                      <option key={type} value={type} className="bg-[#080E22] text-white">
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="demo-city"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    City <span className="text-indigo-300">*</span>
                  </label>
                  <input
                    id="demo-city"
                    name="city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="e.g., Bengaluru, New Delhi, Pune"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="demo-email"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Email Address <span className="text-indigo-300">*</span>
                  </label>
                  <input
                    id="demo-email"
                    name="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="facilities@institution.org"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="demo-phone"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Phone Number <span className="text-indigo-300">*</span>
                  </label>
                  <input
                    id="demo-phone"
                    name="phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="demo-message"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Additional Message <span className="text-slate-500">(optional)</span>
                </label>
                <textarea
                  id="demo-message"
                  name="message"
                  rows={3}
                  value={form.message}
                  onChange={(e) => updateField('message', e.target.value)}
                  placeholder="Approximate number of washrooms, facility priorities, or preferred demo timing..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#080E22] border border-white/15 focus:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-sm text-white placeholder-slate-500 resize-y"
                />
              </div>

              {status.state === 'error' && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs sm:text-sm text-rose-200 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                  <span>{status.error}</span>
                </div>
              )}

              {status.state === 'backend_unavailable' && (
                <div
                  role="status"
                  className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs sm:text-sm text-amber-100 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold text-white">Backend Not Connected</p>
                      <p className="text-amber-100/90 leading-relaxed">{status.detail}</p>
                      <p className="text-xs text-slate-300">
                        To enable live form delivery on static hosting, set{' '}
                        <code className="px-1 py-0.5 rounded bg-black/30 font-mono text-[11px]">
                          VITE_DEMO_ENDPOINT
                        </code>{' '}
                        (or edit <code className="px-1 py-0.5 rounded bg-black/30 font-mono text-[11px]">demoForm.endpoint</code> in{' '}
                        <code className="px-1 py-0.5 rounded bg-black/30 font-mono text-[11px]">src/config/siteContent.ts</code>).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyDetails}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#080E22] hover:bg-slate-800 border border-white/15 text-xs font-medium text-white cursor-pointer"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied Request Details</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-indigo-300" />
                          <span>Copy Request Details</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  type="submit"
                  disabled={status.state === 'submitting'}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 shadow-lg shadow-indigo-950/50"
                >
                  {status.state === 'submitting' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>{content.buttonLabel}</span>
                  )}
                </button>

                <span className="text-xs text-slate-400">
                  All fields marked * are required
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
