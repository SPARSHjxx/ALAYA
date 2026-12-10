import React, { useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  Gauge,
  BellRing,
  ClipboardCheck,
  School,
  Cross,
  Building2,
  Landmark,
} from 'lucide-react';
import { SITE_CONTENT } from '../config/siteContent';
import { BuyAlayaSection } from '../components/BuyAlayaSection';
import { BookDemoSection } from '../components/BookDemoSection';
import heroUnitPhoto from '../assets/images/alaya_hero_unit_1796930463473.jpg';

interface HomePageProps {
  onNavigate: (tab: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy') => void;
  onScrollToSection: (sectionId: string) => void;
}

const FEATURE_ICONS = {
  'camera-free': EyeOff,
  cus: Gauge,
  alerts: BellRing,
  verification: ClipboardCheck,
} as const;

const SECTOR_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  education: School,
  healthcare: Cross,
  commercial: Building2,
  public: Landmark,
};

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onScrollToSection,
}) => {
  const [heroImageError, setHeroImageError] = useState(false);

  return (
    <div className="w-full">
      {/* =========================================================================
          1. HERO SECTION (#home)
         ========================================================================= */}
      <section
        id="home"
        className="max-w-6xl mx-auto px-4 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Core Proposition + Primary Book a Demo CTA */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <span className="text-xs sm:text-sm font-medium text-indigo-300 tracking-wide mb-3 block">
              {SITE_CONTENT.hero.eyebrow}
            </span>

            <h1 className="font-heading font-bold text-4xl sm:text-5xl text-white leading-[1.12] tracking-tight mb-5">
              {SITE_CONTENT.hero.headline}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
              {SITE_CONTENT.hero.description}
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onScrollToSection('book-a-demo')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-indigo-950/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <span>{SITE_CONTENT.hero.primaryCtaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onScrollToSection('buy-alaya')}
                className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl bg-[#0D152E] hover:bg-[#131E42] border border-white/15 text-slate-200 hover:text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {SITE_CONTENT.hero.secondaryCtaLabel}
              </button>
            </div>
          </div>

          {/* Right Column: Clean Architectural Hardware Showcase */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="flex-1 rounded-2xl overflow-hidden bg-[#0D152E] border border-indigo-400/20 shadow-xl flex flex-col">
              <div className="relative flex-1 min-h-[260px] bg-[#080E22]">
                {!heroImageError ? (
                  <img
                    src={heroUnitPhoto}
                    alt="ALAYA Smart Hygiene Unit installed on an institutional washroom wall"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0D152E] to-[#080E22]">
                    <div className="w-28 h-20 rounded-xl border border-indigo-400/35 bg-[#101936] flex flex-col justify-between p-4 shadow-md">
                      <div className="h-1.5 w-full rounded bg-indigo-400/60" />
                      <div className="space-y-1">
                        <div className="h-1 w-full rounded bg-white/15" />
                        <div className="h-1 w-4/5 rounded bg-white/15" />
                      </div>
                    </div>
                    <span className="mt-4 text-xs text-slate-300 font-medium">
                      ALAYA Smart Hygiene Unit
                    </span>
                  </div>
                )}
              </div>
              <div className="px-5 py-3.5 border-t border-white/10 bg-[#0B1228]">
                <p className="text-xs text-slate-300">
                  {SITE_CONTENT.hero.unitCaption}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. ABOUT & WHY ALAYA? (#about)
         ========================================================================= */}
      <section
        id="about"
        className="max-w-6xl mx-auto px-4 sm:px-8 py-20 border-t border-white/10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 mb-14">
          <div className="lg:col-span-5">
            <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
              {SITE_CONTENT.about.eyebrow}
            </span>
            <h2 className="font-heading font-bold text-3xl sm:text-4xl text-white">
              {SITE_CONTENT.about.heading}
            </h2>
          </div>
          <div className="lg:col-span-7 flex items-center">
            <p className="text-[15px] sm:text-base text-slate-300 leading-relaxed">
              {SITE_CONTENT.about.summary}
            </p>
          </div>
        </div>

        {/* Why ALAYA? 4 Feature Cards */}
        <div className="pt-10 border-t border-white/10">
          <div className="max-w-2xl mb-8">
            <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
              {SITE_CONTENT.whyAlaya.eyebrow}
            </span>
            <h3 className="font-heading font-bold text-2xl sm:text-3xl text-white">
              {SITE_CONTENT.whyAlaya.heading}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SITE_CONTENT.whyAlaya.cards.map((card) => {
              const Icon = FEATURE_ICONS[card.id];
              return (
                <div
                  key={card.id}
                  className="rounded-2xl bg-[#0D152E] border border-white/10 hover:border-indigo-400/35 p-6 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 mb-5">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h4 className="font-heading font-semibold text-lg text-white mb-2.5">
                      {card.title}
                    </h4>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-white/10 text-xs text-slate-400">
                    {card.detail}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =========================================================================
          3. HOW IT WORKS (#how-it-works)
         ========================================================================= */}
      <section
        id="how-it-works"
        className="max-w-6xl mx-auto px-4 sm:px-8 py-20 border-t border-white/10"
      >
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
            {SITE_CONTENT.howItWorks.eyebrow}
          </span>
          <h2 className="font-heading font-bold text-3xl sm:text-4xl text-white">
            {SITE_CONTENT.howItWorks.heading}
          </h2>
          <p className="mt-3 text-[15px] sm:text-base text-slate-300 leading-relaxed">
            {SITE_CONTENT.howItWorks.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {SITE_CONTENT.howItWorks.steps.map((step) => (
            <div
              key={step.number}
              className="rounded-2xl bg-[#0D152E] border border-white/10 p-6 flex flex-col justify-between"
            >
              <div>
                <span className="text-sm font-mono font-semibold text-indigo-300 block mb-3 tabular-nums">
                  {step.number}
                </span>
                <h3 className="font-heading font-semibold text-lg text-white mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Quiet Hardware & Telemetry Links (preserves full interactive prototype tools) */}
        <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-slate-400">
            Inspect the live sensor dashboard, wiring documentation, or washroom reporting flow:
          </p>
          <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm font-medium">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-indigo-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Live Hardware Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('how-it-works')}
              className="text-indigo-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Technical Architecture
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="text-indigo-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              QR Issue Reporting
            </button>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-indigo-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Privacy Architecture
            </button>
          </div>
        </div>
      </section>

      {/* =========================================================================
          4. OUR IMPACT (#our-impact)
         ========================================================================= */}
      <section
        id="our-impact"
        className="max-w-6xl mx-auto px-4 sm:px-8 py-20 border-t border-white/10"
      >
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-medium tracking-wide text-indigo-300 block mb-2">
            {SITE_CONTENT.ourImpact.eyebrow}
          </span>
          <h2 className="font-heading font-bold text-3xl sm:text-4xl text-white">
            {SITE_CONTENT.ourImpact.heading}
          </h2>
          <p className="mt-3 text-[15px] sm:text-base text-slate-300 leading-relaxed">
            {SITE_CONTENT.ourImpact.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {SITE_CONTENT.ourImpact.sectors.map((sector) => {
            const SectorIcon = SECTOR_ICONS[sector.id] || Building2;
            return (
              <div
                key={sector.id}
                className="rounded-2xl bg-[#0D152E] border border-white/10 p-6 flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0 mt-0.5">
                  <SectorIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-semibold text-lg text-white mb-1.5">
                    {sector.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {sector.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =========================================================================
          5. BUY ALAYA SECTION (#buy-alaya) — Coming Soon / Disabled Purchase
         ========================================================================= */}
      <BuyAlayaSection onBookDemo={() => onScrollToSection('book-a-demo')} />

      {/* =========================================================================
          6. BOOK A DEMO SECTION (#book-a-demo) — Primary Call To Action
         ========================================================================= */}
      <BookDemoSection />
    </div>
  );
};
