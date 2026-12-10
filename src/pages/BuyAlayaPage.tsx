import React, { useState, useRef } from 'react';
import {
  Lock,
  CalendarCheck,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ShieldCheck,
  X,
  Loader2,
} from 'lucide-react';
import alayaUnitPhoto from '../assets/images/alaya_smart_box_hero_1793812160975.jpg';
import { useLanguage } from '../i18n/LanguageContext';

/**
 * Optional backend endpoint for demo enquiries (e.g. '/api/demo-requests' or Formspree URL).
 * Leave empty until backend integration is connected so the UI never pretends requests were sent.
 */
const DEMO_FORM_ENDPOINT =
  ((typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_DEMO_ENDPOINT) ||
    '').trim();

const INSTITUTION_TYPES = [
  'School',
  'College',
  'Hospital',
  'Mall',
  'Hotel',
  'Government Institution',
  'Other',
] as const;

interface DemoFormState {
  institutionName: string;
  contactPerson: string;
  institutionType: string;
  email: string;
  phoneNumber: string;
  city: string;
}

const INITIAL_FORM_STATE: DemoFormState = {
  institutionName: '',
  contactPerson: '',
  institutionType: '',
  email: '',
  phoneNumber: '',
  city: '',
};

type SubmissionResult =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'sent'; referenceId: string; snapshot: DemoFormState }
  | { kind: 'local_preview'; snapshot: DemoFormState; reason: string }
  | { kind: 'error'; message: string };

export const BuyAlayaPage: React.FC = () => {
  const { currentLanguage } = useLanguage();
  const [imageError, setImageError] = useState(false);
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [form, setForm] = useState<DemoFormState>(INITIAL_FORM_STATE);
  const [result, setResult] = useState<SubmissionResult>({ kind: 'idle' });
  const [copied, setCopied] = useState(false);

  const formSectionRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);

  const handleOpenDemoForm = () => {
    setShowDemoForm(true);
    setResult({ kind: 'idle' });
    requestAnimationFrame(() => {
      setTimeout(() => {
        formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        firstInputRef.current?.focus();
      }, 60);
    });
  };

  const updateField = (field: keyof DemoFormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (result.kind === 'error') {
      setResult({ kind: 'idle' });
    }
  };

  const validateForm = (): string | null => {
    if (!form.institutionName.trim()) return 'Please enter Institution Name.';
    if (!form.contactPerson.trim()) return 'Please enter Contact Person.';
    if (!form.institutionType) return 'Please select Institution Type.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      return 'Please enter a valid Email address.';
    }
    const digits = form.phoneNumber.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return 'Please enter a valid Phone Number.';
    }
    if (!form.city.trim()) return 'Please enter City.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setResult({ kind: 'error', message: validationErr });
      return;
    }

    const snapshot: DemoFormState = {
      institutionName: form.institutionName.trim(),
      contactPerson: form.contactPerson.trim(),
      institutionType: form.institutionType,
      email: form.email.trim(),
      phoneNumber: form.phoneNumber.trim(),
      city: form.city.trim(),
    };

    if (!DEMO_FORM_ENDPOINT) {
      setResult({
        kind: 'local_preview',
        snapshot,
        reason:
          'No backend endpoint is configured yet, so this enquiry was captured locally and not transmitted to a server.',
      });
      setForm(INITIAL_FORM_STATE);
      return;
    }

    setResult({ kind: 'submitting' });
    try {
      const response = await fetch(DEMO_FORM_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(snapshot),
      });

      const data = await response.json().catch(() => null);
      if (response.ok) {
        setResult({
          kind: 'sent',
          referenceId: String(data?.id || `DEMO-${Date.now().toString(36).toUpperCase()}`),
          snapshot,
        });
        setForm(INITIAL_FORM_STATE);
        return;
      }

      setResult({
        kind: 'error',
        message:
          data?.error ||
          `Submission failed (HTTP ${response.status}). Backend did not accept the request.`,
      });
    } catch {
      setResult({
        kind: 'local_preview',
        snapshot,
        reason:
          'Configured backend endpoint could not be reached, so your enquiry was saved locally and not transmitted.',
      });
    }
  };

  const handleCopySnapshot = async (snapshot: DemoFormState) => {
    const summary = [
      'ALAYA Demo Enquiry',
      `Institution Name: ${snapshot.institutionName}`,
      `Contact Person: ${snapshot.contactPerson}`,
      `Institution Type: ${snapshot.institutionType}`,
      `Email: ${snapshot.email}`,
      `Phone Number: ${snapshot.phoneNumber}`,
      `City: ${snapshot.city}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      className="max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-10"
      dir={currentLanguage.rtl ? 'rtl' : 'ltr'}
    >
      {/* Page Header */}
      <div className="text-center max-w-2xl mx-auto">
        <span className="text-xs uppercase font-mono tracking-widest text-[#2F86FF] font-semibold">
          Hardware &amp; Subscription
        </span>
        <h1 className="font-heading font-black text-3xl sm:text-5xl text-white mt-2">
          Buy ALAYA
        </h1>
        <p className="text-sm sm:text-base text-[#9AA3B5] mt-2">
          Pre-launch institutional hardware availability and live demonstration requests.
        </p>
      </div>

      {/* 1. Product Section & 2. Availability */}
      <div className="alaya-card p-6 sm:p-8 shadow-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* ALAYA Product Image */}
          <div className="lg:col-span-5">
            <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-[#0A1433] border border-[#2F86FF]/35">
              {!imageError ? (
                <img
                  src={alayaUnitPhoto}
                  onError={() => {
                    if (!imageError) setImageError(true);
                  }}
                  alt="ALAYA Smart Hygiene Unit"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#0A1433]">
                  <ShieldCheck className="w-10 h-10 text-[#2F86FF] mb-2" />
                  <span className="font-heading font-bold text-sm text-white">
                    ALAYA Smart Hygiene Unit
                  </span>
                  <span className="text-xs font-mono text-[#9AA3B5] mt-1">
                    Camera-Free Wall Sensor Unit
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Product Details, Pricing & Actions */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              {/* Clear COMING SOON Label */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5B301]/15 border border-[#F5B301]/50 text-xs font-mono font-bold tracking-wider text-[#F5B301]">
                COMING SOON
              </div>

              <h2 className="font-heading font-black text-2xl sm:text-3xl text-white">
                ALAYA Smart Hygiene Unit
              </h2>

              <p className="text-sm sm:text-base text-[#9AA3B5] leading-relaxed">
                A camera-free smart washroom monitoring system.
              </p>
            </div>

            {/* Pricing Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30">
                <span className="text-xs font-mono uppercase text-[#9AA3B5] block">
                  Hardware Price
                </span>
                <span className="font-heading font-black text-2xl sm:text-3xl text-white tabular-nums mt-1 block">
                  ₹3,499
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30">
                <span className="text-xs font-mono uppercase text-[#9AA3B5] block">
                  Annual Subscription
                </span>
                <span className="font-heading font-black text-2xl sm:text-3xl text-[#C6F432] tabular-nums mt-1 block">
                  ₹2,999/year
                </span>
              </div>
            </div>

            {/* Disabled Buy Button + Prominent Book a Demo Button */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-heading font-bold text-sm text-[#9AA3B5] bg-[#0A1433] border border-white/15 cursor-not-allowed opacity-70 whitespace-nowrap"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>Buy Now – Coming Soon</span>
              </button>

              <button
                type="button"
                onClick={handleOpenDemoForm}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-heading font-bold text-sm text-white bg-[#2F86FF] hover:bg-[#2570d8] shadow-[0_0_25px_rgba(47,134,255,0.4)] transition-all cursor-pointer whitespace-nowrap"
              >
                <CalendarCheck className="w-4 h-4 shrink-0" />
                <span>Book a Demo</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Book a Demo Form (Opens when clicking "Book a Demo") */}
      {showDemoForm && (
        <div ref={formSectionRef} className="alaya-card p-6 sm:p-8 space-y-6 border-[#2F86FF]/60">
          <div className="flex items-start justify-between gap-4 border-b border-[#2F86FF]/20 pb-4">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-[#C6F432] font-semibold">
                Demo Enquiry
              </span>
              <h2 className="font-heading font-bold text-2xl text-white mt-1">
                Book a Demo
              </h2>
              <p className="text-xs sm:text-sm text-[#9AA3B5] mt-1">
                Share your institution details to schedule a live walkthrough of the ALAYA Smart Hygiene Unit.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowDemoForm(false)}
              aria-label="Close demo enquiry form"
              className="p-2 rounded-lg text-[#9AA3B5] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {result.kind === 'sent' ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#C6F432]/20 border border-[#C6F432] text-[#C6F432] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="font-heading font-bold text-2xl text-white">
                Demo Request Sent
              </h3>
              <p className="text-sm text-[#9AA3B5] max-w-md mx-auto">
                Thank you for your interest in ALAYA. Your demo request ({result.referenceId}) was submitted to the configured backend.
              </p>
              <button
                type="button"
                onClick={() => setResult({ kind: 'idle' })}
                className="px-5 py-2.5 rounded-xl bg-[#0A1433] border border-[#2F86FF]/40 text-xs font-heading font-semibold text-white hover:border-[#2F86FF] cursor-pointer"
              >
                Submit Another Request
              </button>
            </div>
          ) : result.kind === 'local_preview' ? (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#F5B301]/10 border border-[#F5B301]/40 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-[#F5B301] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="font-heading font-bold text-base text-white">
                    Enquiry Recorded Locally — Not Sent Yet
                  </h3>
                  <p className="text-xs sm:text-sm text-[#9AA3B5] leading-relaxed">
                    {result.reason}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#060B1C] border border-[#2F86FF]/30 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">Institution Name</span>
                  <span className="text-white font-semibold">{result.snapshot.institutionName}</span>
                </div>
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">Contact Person</span>
                  <span className="text-white font-semibold">{result.snapshot.contactPerson}</span>
                </div>
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">Institution Type</span>
                  <span className="text-white font-semibold">{result.snapshot.institutionType}</span>
                </div>
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">City</span>
                  <span className="text-white font-semibold">{result.snapshot.city}</span>
                </div>
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">Email</span>
                  <span className="text-white font-semibold">{result.snapshot.email}</span>
                </div>
                <div>
                  <span className="text-[#9AA3B5] block text-[10px] uppercase">Phone Number</span>
                  <span className="text-white font-semibold">{result.snapshot.phoneNumber}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopySnapshot(result.snapshot)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A1433] border border-[#2F86FF]/40 text-xs font-heading font-semibold text-white hover:border-[#C6F432] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-[#C6F432]" />
                      <span>Copied Details</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#2F86FF]" />
                      <span>Copy Enquiry Details</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setResult({ kind: 'idle' })}
                  className="px-4 py-2.5 rounded-xl bg-[#0A1433] border border-white/15 text-xs font-heading font-semibold text-[#9AA3B5] hover:text-white cursor-pointer"
                >
                  New Enquiry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="buy-institution-name"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    Institution Name *
                  </label>
                  <input
                    ref={firstInputRef}
                    id="buy-institution-name"
                    type="text"
                    required
                    value={form.institutionName}
                    onChange={(e) => updateField('institutionName', e.target.value)}
                    placeholder="e.g., Modern Public School"
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white placeholder-[#9AA3B5]/50 focus:outline-none focus:border-[#2F86FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="buy-contact-person"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    Contact Person *
                  </label>
                  <input
                    id="buy-contact-person"
                    type="text"
                    required
                    value={form.contactPerson}
                    onChange={(e) => updateField('contactPerson', e.target.value)}
                    placeholder="Full name"
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white placeholder-[#9AA3B5]/50 focus:outline-none focus:border-[#2F86FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="buy-institution-type"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    Institution Type *
                  </label>
                  <select
                    id="buy-institution-type"
                    required
                    value={form.institutionType}
                    onChange={(e) => updateField('institutionType', e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white focus:outline-none focus:border-[#2F86FF] cursor-pointer"
                  >
                    <option value="" disabled>
                      Select institution type
                    </option>
                    {INSTITUTION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="buy-city"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    City *
                  </label>
                  <input
                    id="buy-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="e.g., New Delhi"
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white placeholder-[#9AA3B5]/50 focus:outline-none focus:border-[#2F86FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="buy-email"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    Email *
                  </label>
                  <input
                    id="buy-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="name@institution.org"
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white placeholder-[#9AA3B5]/50 focus:outline-none focus:border-[#2F86FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="buy-phone"
                    className="block text-xs font-heading font-bold uppercase tracking-wider text-white mb-2"
                  >
                    Phone Number *
                  </label>
                  <input
                    id="buy-phone"
                    type="tel"
                    required
                    value={form.phoneNumber}
                    onChange={(e) => updateField('phoneNumber', e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-4 py-3 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 text-sm text-white placeholder-[#9AA3B5]/50 focus:outline-none focus:border-[#2F86FF] font-mono tabular-nums"
                  />
                </div>
              </div>

              {result.kind === 'error' && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#E0525A]/15 border border-[#E0525A]/50 text-xs sm:text-sm text-white flex items-center gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-[#E0525A] shrink-0" />
                  <span>{result.message}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  type="submit"
                  disabled={result.kind === 'submitting'}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl font-heading font-bold text-sm text-white bg-[#2F86FF] hover:bg-[#2570d8] shadow-[0_0_20px_rgba(47,134,255,0.4)] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {result.kind === 'submitting' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Request</span>
                  )}
                </button>

                <span className="text-xs font-mono text-[#9AA3B5]">
                  {DEMO_FORM_ENDPOINT
                    ? 'Connected to demo request endpoint'
                    : 'Preview mode: configure VITE_DEMO_ENDPOINT to enable live server submission'}
                </span>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
