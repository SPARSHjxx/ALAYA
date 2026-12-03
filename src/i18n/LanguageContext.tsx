import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  INDIAN_LANGUAGES,
  IndianLanguageOption,
  EN_UI_STRINGS,
  PRESET_TRANSLATIONS,
  UiTranslationKey,
} from './indianLanguages';

interface LanguageContextValue {
  langCode: string;
  currentLanguage: IndianLanguageOption;
  languages: IndianLanguageOption[];
  setLanguage: (code: string) => void;
  t: (key: UiTranslationKey) => string;
  isTranslating: boolean;
}

const STORAGE_LANG_KEY = 'alaya_ui_language';
const STORAGE_CACHE_PREFIX = 'alaya_i18n_cache_';

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [langCode, setLangCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      if (saved && INDIAN_LANGUAGES.some((l) => l.code === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'en';
  });

  const [dynamicMap, setDynamicMap] = useState<Record<string, Partial<Record<UiTranslationKey, string>>>>(
    {}
  );
  const [isTranslating, setIsTranslating] = useState(false);

  const currentLanguage =
    INDIAN_LANGUAGES.find((l) => l.code === langCode) || INDIAN_LANGUAGES[0];

  const loadOrFetchTranslations = useCallback(async (targetLang: IndianLanguageOption) => {
    if (targetLang.code === 'en') return;

    const preset = PRESET_TRANSLATIONS[targetLang.code] || {};
    let cached: Partial<Record<UiTranslationKey, string>> = {};
    try {
      const raw = localStorage.getItem(STORAGE_CACHE_PREFIX + targetLang.code);
      if (raw) {
        cached = JSON.parse(raw);
      }
    } catch {
      cached = {};
    }

    const mergedExisting = { ...preset, ...cached };
    const missingKeys = (Object.keys(EN_UI_STRINGS) as UiTranslationKey[]).filter(
      (k) => !mergedExisting[k]
    );

    if (Object.keys(cached).length > 0) {
      setDynamicMap((prev) => ({
        ...prev,
        [targetLang.code]: mergedExisting,
      }));
    }

    if (missingKeys.length === 0) return;

    const payloadStrings: Record<string, string> = {};
    for (const k of missingKeys) {
      payloadStrings[k] = EN_UI_STRINGS[k];
    }

    setIsTranslating(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguageName: targetLang.name,
          targetLanguageNative: targetLang.nativeName,
          strings: payloadStrings,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && data?.translations) {
        const nextLangMap = { ...mergedExisting, ...data.translations };
        try {
          localStorage.setItem(STORAGE_CACHE_PREFIX + targetLang.code, JSON.stringify(nextLangMap));
        } catch {
          // Ignore storage quota
        }
        setDynamicMap((prev) => ({
          ...prev,
          [targetLang.code]: nextLangMap,
        }));
      }
    } catch {
      // Fall back gracefully to preset/English if offline
    } finally {
      setIsTranslating(false);
    }
  }, []);

  useEffect(() => {
    loadOrFetchTranslations(currentLanguage);
  }, [currentLanguage, loadOrFetchTranslations]);

  const setLanguage = useCallback((code: string) => {
    if (!INDIAN_LANGUAGES.some((l) => l.code === code)) return;
    setLangCode(code);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, code);
    } catch {
      // Ignore storage error
    }
  }, []);

  const t = useCallback(
    (key: UiTranslationKey): string => {
      if (langCode === 'en') return EN_UI_STRINGS[key];
      const dynamicVal = dynamicMap[langCode]?.[key];
      if (dynamicVal) return dynamicVal;
      const presetVal = PRESET_TRANSLATIONS[langCode]?.[key];
      if (presetVal) return presetVal;
      return EN_UI_STRINGS[key];
    },
    [langCode, dynamicMap]
  );

  return (
    <LanguageContext.Provider
      value={{
        langCode,
        currentLanguage,
        languages: INDIAN_LANGUAGES,
        setLanguage,
        t,
        isTranslating,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
