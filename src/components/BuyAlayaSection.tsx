import React, { useState } from 'react';
import { Check, Lock, ArrowRight } from 'lucide-react';
import { SITE_CONTENT } from '../config/siteContent';
import productUnitPhoto from '../assets/images/alaya_product_unit_1796930463396.jpg';

interface BuyAlayaSectionProps {
  onBookDemo: () => void;
}

export const BuyAlayaSection: React.FC<BuyAlayaSectionProps> = ({ onBookDemo }) => {
  const [imageError, setImageError] = useState(false);
  const content = SITE_CONTENT.buyAlaya;

  return (
    <section
      id="buy-alaya"
      className="max-w-6xl mx-auto px-4 sm:px-8 py-20 border-t border-white/10"
    >
      <div className="max-w-2xl mb-10">
        <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
          {content.eyebrow}
        </span>
        <h2 className="font-heading font-bold text-3xl sm:text-4xl text-white">
          {content.heading}
        </h2>
      </div>

      <div className="rounded-2xl bg-[#0D152E] border border-indigo-400/20 overflow-hidden shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Product Image Container */}
          <div className="lg:col-span-5 bg-[#080E22] border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between">
            <div className="relative w-full aspect-[4/3] lg:h-full lg:aspect-auto overflow-hidden">
              {!imageError ? (
                <img
                  src={productUnitPhoto}
                  alt={content.productName}
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0D152E] via-[#091024] to-[#131C3F]">
                  <div className="w-24 h-32 rounded-xl border border-indigo-400/35 bg-[#0D152E] flex flex-col items-center justify-between p-4 shadow-lg">
                    <div className="w-2.5 h-2.5 rounded-full bg-indigo-400 self-end" />
                    <div className="w-full space-y-1.5">
                      <div className="h-1 rounded bg-white/15 w-full" />
                      <div className="h-1 rounded bg-white/15 w-4/5 mx-auto" />
                      <div className="h-1 rounded bg-white/15 w-full" />
                    </div>
                  </div>
                  <span className="mt-4 text-xs text-slate-300 font-medium">
                    {content.productName}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Product Specification & Disabled Pre-Launch Purchase Area */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-heading font-bold text-2xl sm:text-3xl text-white">
                  {content.productName}
                </h3>
                <span className="inline-flex items-center px-3 py-1 rounded-md bg-indigo-500/20 border border-indigo-400/45 text-xs font-semibold tracking-wider text-indigo-200 whitespace-nowrap shrink-0">
                  {content.comingSoonBadge}
                </span>
              </div>

              <p className="text-[15px] sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {content.productDescription}
              </p>

              {/* Pricing Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-[#080E22] border border-white/10">
                  <div className="text-xs font-medium text-slate-400">
                    {content.hardwarePriceLabel}
                  </div>
                  <div className="mt-1 font-heading font-bold text-2xl sm:text-3xl text-white font-mono tabular-nums">
                    {content.hardwarePrice}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {content.hardwarePriceNote}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#080E22] border border-white/10">
                  <div className="text-xs font-medium text-slate-400">
                    {content.subscriptionLabel}
                  </div>
                  <div className="mt-1 font-heading font-bold text-2xl sm:text-3xl text-indigo-200 font-mono tabular-nums">
                    {content.subscriptionPrice}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {content.subscriptionNote}
                  </div>
                </div>
              </div>

              {/* Included Capabilities */}
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                {content.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Disabled Buy Action + Pre-launch Notice */}
            <div className="pt-6 border-t border-white/10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-slate-400 font-semibold text-sm cursor-not-allowed opacity-85 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{content.disabledButtonLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onBookDemo}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span>{SITE_CONTENT.demoForm.buttonLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-400 leading-relaxed">
                {content.launchNotice}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
