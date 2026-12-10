import React, { useState, useEffect } from 'react';
import { Menu, X } from 'lucide-react';
import { NavSectionId, SITE_CONTENT } from '../config/siteContent';

interface NavbarProps {
  activeTab: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy';
  onSelectSection: (sectionId: NavSectionId | 'book-a-demo') => void;
}

export const AlayaLogoMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="1.5"
      y="1.5"
      width="33"
      height="33"
      rx="9"
      fill="#0D152E"
      stroke="rgba(129, 140, 248, 0.55)"
      strokeWidth="1.5"
    />
    <path
      d="M18 8.5L25.5 26.5H22.1L20.4 22.3H15.6L13.9 26.5H10.5L18 8.5ZM16.65 19.5H19.35L18 15.8L16.65 19.5Z"
      fill="#FFFFFF"
    />
    <circle cx="26.5" cy="9.5" r="2" fill="#818CF8" />
  </svg>
);

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onSelectSection }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('home');

  useEffect(() => {
    if (activeTab !== 'home') {
      setActiveSection('');
      return;
    }

    const sectionIds = SITE_CONTENT.navigation.links.map((item) => item.id);
    const handleScroll = () => {
      const scrollY = window.scrollY + 120;
      let current: string = 'home';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollY) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab]);

  const handleNavClick = (sectionId: NavSectionId | 'book-a-demo') => {
    setMobileMenuOpen(false);
    onSelectSection(sectionId);
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-[#060B1C]/90 backdrop-blur-md border-b border-white/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <AlayaLogoMark className="w-8 h-8 shrink-0" />
          <span className="font-heading font-bold text-lg tracking-tight text-white">
            {SITE_CONTENT.brand.name}
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-7" aria-label="Main Navigation">
          {SITE_CONTENT.navigation.links.map((item) => {
            const isCurrent = activeTab === 'home' && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded ${
                  isCurrent ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-indigo-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Drawer Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('book-a-demo')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            {SITE_CONTENT.navigation.primaryCtaLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/15 bg-[#0D152E] text-slate-200 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#080E22] px-4 py-4 space-y-2">
          {SITE_CONTENT.navigation.links.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleNavClick('book-a-demo')}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {SITE_CONTENT.navigation.primaryCtaLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
