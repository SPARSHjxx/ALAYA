/**
 * ALAYA Website Content & Configuration
 * ---------------------------------------------------------------------------
 * Edit all page copy, pricing, demo endpoint, contact placeholders, and social
 * links in this single file. Every visible section on the landing page reads
 * directly from `SITE_CONTENT`.
 */

export type NavSectionId =
  | 'home'
  | 'about'
  | 'how-it-works'
  | 'our-impact'
  | 'buy-alaya'
  | 'contact';

export const INSTITUTION_TYPES = [
  'School',
  'College',
  'Hospital',
  'Mall',
  'Hotel',
  'Government Institution',
  'Other',
] as const;

export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export interface FeatureCardContent {
  id: 'camera-free' | 'cus' | 'alerts' | 'verification';
  title: string;
  description: string;
  detail: string;
}

export interface HowItWorksStep {
  number: string;
  title: string;
  description: string;
}

export interface ImpactSector {
  id: string;
  title: string;
  description: string;
}

export const SITE_CONTENT = {
  brand: {
    name: 'ALAYA',
    fullName: 'AI-enabled Lavatory & Hygiene Assistant',
    tagline: 'Every washroom deserves to be a clean washroom.',
  },

  navigation: {
    links: [
      { id: 'home' as NavSectionId, label: 'Home' },
      { id: 'about' as NavSectionId, label: 'About' },
      { id: 'how-it-works' as NavSectionId, label: 'How It Works' },
      { id: 'our-impact' as NavSectionId, label: 'Our Impact' },
      { id: 'buy-alaya' as NavSectionId, label: 'Buy ALAYA' },
      { id: 'contact' as NavSectionId, label: 'Contact' },
    ],
    primaryCtaLabel: 'Book a Demo',
  },

  hero: {
    eyebrow: 'AI-enabled Lavatory & Hygiene Assistant',
    headline: 'Smart, camera-free washroom hygiene for modern institutions.',
    description:
      'ALAYA monitors washroom air quality, surface moisture, and usage patterns in real time to predict cleaning needs before complaints happen and verify every cleaning round.',
    primaryCtaLabel: 'Book a Demo',
    secondaryCtaLabel: 'Explore Hardware',
    unitCaption: 'ALAYA Smart Hygiene Unit · Wall-mounted environmental node · Zero cameras',
  },

  about: {
    eyebrow: 'About ALAYA',
    heading: 'Built to replace guesswork schedules and unverified checklists.',
    summary:
      'Institutional washrooms often rely on fixed cleaning timetables or manual paper logs on the door. High-traffic rooms deteriorate long before scheduled rounds, while low-traffic rooms waste staff effort. ALAYA measures actual washroom conditions continuously—protecting user dignity with zero optical cameras.',
  },

  whyAlaya: {
    eyebrow: 'Why ALAYA?',
    heading: 'Four core capabilities designed for real washroom operations.',
    cards: [
      {
        id: 'camera-free',
        title: 'Camera-Free Monitoring',
        description:
          'Uses non-intrusive air quality, usage, and surface moisture sensors—never cameras, microphones, or personal tracking.',
        detail: 'Measures environmental conditions only',
      },
      {
        id: 'cus',
        title: 'Cleanliness & Urgency Score (CUS)',
        description:
          'Combines odor levels, floor wetness, and footfall into a single clear readiness score so housekeeping knows where to act first.',
        detail: 'Unified Green, Amber & Red priority bands',
      },
      {
        id: 'alerts',
        title: 'Predictive Cleaning Alerts',
        description:
          'Detects worsening washroom trends early and dispatches timely notifications to facility staff before conditions become unusable.',
        detail: 'Condition-driven dispatch instead of fixed guesswork',
      },
      {
        id: 'verification',
        title: 'Cleaning Verification',
        description:
          'Confirms genuine cleaning activity through post-service environmental changes rather than unverified manual sign-off sheets.',
        detail: 'Accountable, tamper-resistant service records',
      },
    ] as FeatureCardContent[],
  },

  howItWorks: {
    eyebrow: 'How It Works',
    heading: 'From wall-mounted sensing to verified clean washrooms.',
    subtitle:
      'One compact node per washroom integrates seamlessly into existing housekeeping workflows without disrupting staff or visitors.',
    steps: [
      {
        number: '01.',
        title: 'Install & Monitor',
        description:
          'Mount the compact ALAYA Smart Hygiene Unit inside the washroom. Built-in environmental sensors continuously track air odor gases, floor moisture, and footfall.',
      },
      {
        number: '02.',
        title: 'Compute Cleanliness & Urgency Score',
        description:
          'Sensor readings combine into the Cleanliness & Urgency Score (CUS), updating clear Green, Amber, and Red urgency levels in real time.',
      },
      {
        number: '03.',
        title: 'Send Predictive Alerts',
        description:
          'When odor buildup, floor wetness, or sustained traffic pushes a washroom toward Amber or Red, housekeeping teams receive an actionable alert with the exact location.',
      },
      {
        number: '04.',
        title: 'Verify Genuine Cleaning',
        description:
          'After housekeeping cleans the washroom, environmental sensors confirm cleaning agent and air-recovery shifts—closing the ticket with verified completion.',
      },
    ] as HowItWorksStep[],
  },

  ourImpact: {
    eyebrow: 'Our Impact',
    heading: 'Designed for the everyday hygiene realities of Indian institutions.',
    subtitle:
      'High footfall, humid conditions, and limited maintenance bandwidth demand reliable monitoring built specifically for Indian facilities.',
    sectors: [
      {
        id: 'education',
        title: 'Schools & Colleges',
        description:
          'Helps campus administrators keep student washrooms clean during peak break windows while strictly respecting student privacy with zero cameras.',
      },
      {
        id: 'healthcare',
        title: 'Hospitals & Clinics',
        description:
          'Supports sanitation supervisors in prioritizing busy outpatient and waiting-area washrooms and spotting wet floor slip hazards early.',
      },
      {
        id: 'commercial',
        title: 'Malls, Offices & Hotels',
        description:
          'Replaces uniform hourly checks with demand-based housekeeping allocation across multi-floor commercial properties.',
      },
      {
        id: 'public',
        title: 'Public & Government Institutions',
        description:
          'Built with rugged, straightforward hardware suited for retrofitting existing public washroom infrastructure cleanly and affordably.',
      },
    ] as ImpactSector[],
  },

  buyAlaya: {
    eyebrow: 'Hardware & Platform',
    heading: 'Buy ALAYA',
    comingSoonBadge: 'COMING SOON',
    productName: 'ALAYA Smart Hygiene Unit',
    productDescription:
      'A camera-free smart washroom monitoring system that predicts cleaning needs and verifies cleaning activity.',
    hardwarePriceLabel: 'Hardware Price',
    hardwarePrice: '₹3,499',
    hardwarePriceNote: 'Per monitoring unit (one-time)',
    subscriptionLabel: 'Annual Subscription',
    subscriptionPrice: '₹2,999/year',
    subscriptionNote: 'Dashboard, CUS analytics, predictive alerts & cleaning verification',
    disabledButtonLabel: 'Buy Now – Coming Soon',
    launchNotice: 'We are preparing to launch ALAYA. Stay connected for updates on availability.',
    highlights: [
      'Wall-mounted camera-free sensor enclosure',
      'Live Cleanliness & Urgency Score (CUS) tracking',
      'Predictive housekeeping alerts & verification logs',
      'Prepared for straightforward institutional retrofits',
    ],
  },

  demoForm: {
    eyebrow: 'Schedule a Walkthrough',
    heading: 'Book a Demo',
    subtitle:
      'See how ALAYA fits your campus, hospital, commercial property, or public facility. Share your details and our team will coordinate a tailored demonstration.',
    buttonLabel: 'Book a Demo',
    confirmationMessage: 'Thank you for your interest in ALAYA! Our team will contact you soon.',
    /**
     * Backend integration target:
     * - Uses Express route `/api/demo-requests` when served with `server.ts`.
     * - Override via `VITE_DEMO_ENDPOINT` in `.env` (or replace directly below)
     *   for static deployments (e.g., Formspree, Web3Forms, or custom CRM webhook).
     */
    endpoint:
      ((typeof import.meta !== 'undefined' &&
        (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_DEMO_ENDPOINT) ||
        '/api/demo-requests'),
  },

  footer: {
    slogan: 'Every washroom deserves to be a clean washroom.',
    contact: {
      heading: 'Contact Information',
      emailPlaceholder: 'hello@alaya-hygiene.example',
      phonePlaceholder: '+91 00000 00000',
      addressPlaceholder: 'New Delhi, India (Address placeholder)',
    },
    social: {
      heading: 'Connect',
      instagramLabel: 'Instagram',
      instagramPlaceholderUrl: 'https://instagram.com/alaya-placeholder',
      linkedinLabel: 'LinkedIn',
      linkedinPlaceholderUrl: 'https://linkedin.com/company/alaya-placeholder',
    },
    copyrightNote: 'ALAYA Hygiene Technologies',
  },
} as const;
