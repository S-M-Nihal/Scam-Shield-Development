import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import te from './te.json';
import hi from './hi.json';

export type SupportedLang = 'en' | 'te' | 'hi';

const STORAGE_KEY = 'scam_shield_lang';

function resolveInitialLang(): SupportedLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)?.toLowerCase();
    if (saved === 'en' || saved === 'te' || saved === 'hi') return saved;
  } catch {
    // Ignore storage access errors in restricted webviews
  }
  return 'en';
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    te: { translation: te },
    hi: { translation: hi },
  },
  lng: resolveInitialLang(),
  fallbackLng: 'en',
  supportedLngs: ['en', 'te', 'hi'],
  nonExplicitSupportedLngs: true,
  interpolation: {
    escapeValue: false,
  },
});

i18n.on('languageChanged', (lng) => {
  const base = lng.split('-')[0] as SupportedLang;
  try {
    if (base === 'en' || base === 'te' || base === 'hi') {
      localStorage.setItem(STORAGE_KEY, base);
    }
  } catch {
    // Ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = base;
  }
});

export default i18n;