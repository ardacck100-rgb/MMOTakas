import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import tr from './tr';
import en from './en';

export const LANGUAGES = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
] as const;

const deviceLang = getLocales()[0]?.languageCode ?? 'tr';

void i18n.use(initReactI18next).init({
  resources: { tr: { translation: tr }, en: { translation: en } },
  lng: LANGUAGES.some((l) => l.code === deviceLang) ? deviceLang : 'tr',
  fallbackLng: 'tr',
  interpolation: { escapeValue: false }, // React zaten kaçışlıyor
  returnNull: false,
});

export default i18n;
