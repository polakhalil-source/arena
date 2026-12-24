import clsx from 'clsx';
import { toggleLanguage, useLanguage } from '../lib/i18n.js';

/** Says where it leads in that language itself, so that somebody who cannot read this one finds the way out. */
export function LanguageButton({ className }) {
  const arabic = useLanguage((s) => s.language === 'ar');
  const [lang, short, label] = arabic ? ['en', 'EN', 'English'] : ['ar', 'ع', 'العربية'];
  return (
    <button type="button" onClick={toggleLanguage} lang={lang} className={clsx('btn-icon text-lg font-extrabold leading-none', className)} aria-label={label} title={label}>
      <span aria-hidden>{short}</span>
    </button>
  );
}
