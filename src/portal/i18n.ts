import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en.ts';
import { hi } from './hi.ts';

declare module 'i18next' {
    interface CustomTypeOptions { defaultNS: 'texts'; resources: { texts: typeof en } }
}

const KEY = 'neurobridge-language';
const saved = localStorage.getItem(KEY) ?? navigator.language.slice(0, 2);
i18n.use(initReactI18next).init({
    lng: saved === 'hi' ? 'hi' : 'en', fallbackLng: 'en', defaultNS: 'texts',
    resources: { en: { texts: en }, hi: { texts: hi } }, interpolation: { escapeValue: false }
});
const apply = (language: string) => {
    localStorage.setItem(KEY, language);
    document.documentElement.lang = language;
};
apply(i18n.language);
i18n.on('languageChanged', apply);

export const formatDate = (value: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
    new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', options).format(new Date(value));
export default i18n;
