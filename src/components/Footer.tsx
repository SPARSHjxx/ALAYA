import React from 'react';
import { Mail, Phone, MapPin, Instagram, Linkedin } from 'lucide-react';
import { NavSectionId, SITE_CONTENT } from '../config/siteContent';
import { AlayaLogoMark } from './Navbar';

interface FooterProps {
  onSelectSection: (sectionId: NavSectionId | 'book-a-demo') => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectSection }) => {
  const { brand, footer, navigation } = SITE_CONTENT;

  return (
    <footer
      id="contact"
      className="w-full border-t border-white/10 bg-[#050918] py-14 px-4 sm:px-8 mt-8"
    >
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <AlayaLogoMark className="w-8 h-8 shrink-0" />
              <span className="font-heading font-bold text-lg text-white">
                {brand.name}
              </span>
            </div>
            <p className="text-sm font-medium text-indigo-200">
              {footer.slogan}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              {brand.fullName}. Built for clean, privacy-safe institutional washroom operations across India.
            </p>
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-400">
              Navigation
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              {navigation.links.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => onSelectSection('book-a-demo')}
                  className="text-indigo-300 hover:text-white transition-colors cursor-pointer font-medium"
                >
                  {navigation.primaryCtaLabel}
                </button>
              </li>
            </ul>
          </div>

          {/* Contact Placeholders & Configurable Social Links */}
          <div className="md:col-span-4 space-y-4">
            <h3 className="text-xs font-semibold tracking-wide text-slate-400">
              {footer.contact.heading}
            </h3>

            <div className="space-y-2.5 text-sm text-slate-300">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-indigo-300 shrink-0" />
                <a
                  href={`mailto:${footer.contact.emailPlaceholder}`}
                  className="hover:text-white transition-colors break-all"
                >
                  {footer.contact.emailPlaceholder}
                </a>
              </div>

              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-indigo-300 shrink-0" />
                <span className="font-mono tabular-nums">
                  {footer.contact.phonePlaceholder}
                </span>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <span>{footer.contact.addressPlaceholder}</span>
              </div>
            </div>

            <div className="pt-2">
              <div className="text-xs font-semibold tracking-wide text-slate-400 mb-2">
                {footer.social.heading}
              </div>
              <div className="flex items-center gap-4 text-sm text-slate-300">
                <a
                  href={footer.social.instagramPlaceholderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="ALAYA on Instagram"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Instagram className="w-4 h-4 text-indigo-300" />
                  <span>{footer.social.instagramLabel}</span>
                </a>
                <a
                  href={footer.social.linkedinPlaceholderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="ALAYA on LinkedIn"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Linkedin className="w-4 h-4 text-indigo-300" />
                  <span>{footer.social.linkedinLabel}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            &copy; {new Date().getFullYear()} {footer.copyrightNote}
          </span>
          <span>{brand.fullName}</span>
        </div>
      </div>
    </footer>
  );
};
