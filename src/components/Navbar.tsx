import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check, Loader2, Search } from 'lucide-react';
import { ConnectionStatus } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface NavbarProps {
  activeTab: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy' | 'buy-alaya';
  onNavigate: (tab: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy' | 'buy-alaya') => void;
  connectionStatus: ConnectionStatus;
  currentBand: 0 | 1 | 2;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onNavigate,
  connectionStatus,
  currentBand,
}) => {
  const { langCode, currentLanguage, languages, setLanguage, t, isTranslating } = useLanguage();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [langQuery, setLangQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navItems: Array<{
    id: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy' | 'buy-alaya';
    label: string;
  }> = [
    { id: 'home', label: t('navHome') },
    { id: 'dashboard', label: t('navDashboard') },
    { id: 'report', label: t('navReport') },
    { id: 'how-it-works', label: t('navHowItWorks') },
    { id: 'privacy', label: t('navPrivacy') },
    { id: 'buy-alaya', label: t('navBuyAlaya') },
  ];

  const filteredLanguages = languages.filter((item) => {
    const q = langQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.nativeName.toLowerCase().includes(q) ||
      item.shortCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="sticky top-3 sm:top-4 z-50 w-full px-3 sm:px-6 pointer-events-none transition-all duration-300">
      <header className="pointer-events-auto max-w-7xl mx-auto floating-navbar rounded-2xl sm:rounded-full px-4 sm:px-6 py-2.5 sm:py-3 transition-all duration-300">
        <div className="flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2F86FF] rounded-full shrink-0 whitespace-nowrap"
          >
            <div className="w-8 h-8 rounded-full bg-[#101C40] border border-[#2F86FF]/60 flex items-center justify-center text-[#2F86FF] font-heading font-black text-sm shadow-[0_0_10px_rgba(47,134,255,0.3)] group-hover:border-[#C6F432] group-hover:text-[#C6F432] transition-colors">
              A
            </div>
            <span className="font-heading font-black text-lg tracking-wider text-white group-hover:text-[#90C1FF] transition-colors whitespace-nowrap">
              ALAYA
            </span>
          </button>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#C6F432] bg-[#2F86FF]/20 border border-[#2F86FF]/50 shadow-[0_0_15px_rgba(47,134,255,0.25)]'
                      : 'text-[#9AA3B5] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Indian Languages Switcher, Traffic Light Motif & Connection Status */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Indian Languages Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                aria-expanded={langMenuOpen}
                aria-label="Select Indian Language"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#0A1433]/90 hover:bg-[#101C40] border border-[#2F86FF]/40 hover:border-[#C6F432]/60 text-xs font-mono text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isTranslating ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#C6F432] animate-spin shrink-0" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-[#2F86FF] shrink-0" />
                )}
                <span className="font-bold text-[#C6F432]">{currentLanguage.shortCode}</span>
                <span className="hidden xl:inline text-[11px] text-[#9AA3B5] max-w-[80px] truncate">
                  {currentLanguage.nativeName}
                </span>
                <ChevronDown
                  className={`w-3 h-3 text-[#9AA3B5] transition-transform ${
                    langMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {langMenuOpen && (
                <div className="absolute right-0 mt-2.5 w-80 sm:w-96 rounded-2xl bg-[#0A1433]/98 border border-[#2F86FF]/45 shadow-2xl p-3 z-50 backdrop-blur-xl">
                  <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-white/10">
                    <span className="text-xs font-heading font-bold text-white">
                      {t('langMenuTitle')}
                    </span>
                    <span className="text-[11px] font-mono text-[#C6F432]">
                      {currentLanguage.nativeName}
                    </span>
                  </div>

                  {/* Quick Filter */}
                  <div className="relative mb-2.5">
                    <Search className="w-3.5 h-3.5 text-[#9AA3B5] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder={t('langSearchPlaceholder')}
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#060B1C] border border-[#2F86FF]/30 focus:border-[#2F86FF] text-xs text-white placeholder-[#9AA3B5]/70 outline-none"
                    />
                  </div>

                  {/* All 22 Scheduled Indian Languages + English */}
                  <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1">
                    {filteredLanguages.map((item) => {
                      const selected = item.code === langCode;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => {
                            setLanguage(item.code);
                            setLangMenuOpen(false);
                            setLangQuery('');
                          }}
                          className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#2F86FF]/25 border border-[#C6F432]/60 text-white'
                              : 'bg-[#101C40]/60 hover:bg-[#101C40] border border-transparent text-[#9AA3B5] hover:text-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {item.nativeName}
                            </div>
                            <div className="text-[10px] font-mono text-[#9AA3B5] truncate">
                              {item.name}
                            </div>
                          </div>
                          {selected && <Check className="w-3.5 h-3.5 text-[#C6F432] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Traffic Light Motif */}
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0A1433]/90 border border-[#2F86FF]/40 rounded-full shadow-inner"
              title={`Hygiene Status: ${
                currentBand === 0
                  ? 'Clean (Green)'
                  : currentBand === 1
                  ? 'Plan a Clean (Amber)'
                  : 'Clean Now (Red)'
              }`}
              aria-label="Hygiene Traffic Light Indicator"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                  currentBand === 0
                    ? 'bg-[#3BB54A] shadow-[0_0_10px_#3BB54A] scale-110'
                    : 'bg-[#3BB54A]/30'
                }`}
              />
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                  currentBand === 1
                    ? 'bg-[#F5B301] shadow-[0_0_10px_#F5B301] scale-110'
                    : 'bg-[#F5B301]/30'
                }`}
              />
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                  currentBand === 2
                    ? 'bg-[#E0525A] shadow-[0_0_12px_#E0525A] scale-125'
                    : 'bg-[#E0525A]/30'
                }`}
              />
            </div>

            {/* Quick Hardware Action / Dashboard CTA */}
            <button
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-full bg-[#2F86FF]/15 text-[#2F86FF] hover:bg-[#2F86FF] hover:text-white border border-[#2F86FF]/40 shadow-[0_0_15px_rgba(47,134,255,0.15)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-[#C6F432] animate-pulse'
                    : connectionStatus === 'simulated'
                    ? 'bg-[#2F86FF]'
                    : 'bg-[#9AA3B5]'
                }`}
              />
              {connectionStatus === 'connected'
                ? t('statusLive')
                : connectionStatus === 'simulated'
                ? t('statusSimulator')
                : t('statusOffline')}
            </button>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="flex md:hidden items-center justify-around pt-2 mt-2 border-t border-[#2F86FF]/20 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`px-2 py-1 text-[11px] font-semibold whitespace-nowrap rounded-lg transition-colors shrink-0 ${
                  isActive ? 'text-[#C6F432] bg-[#2F86FF]/20 font-bold' : 'text-[#9AA3B5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>
    </div>
  );
};
