import { Fragment, createElement } from 'react';
import { create } from 'zustand';
import { ARABIC, FROM_SERVER } from './arabic.js';

/* The interface in English and Arabic. The English text is its own key: say('Log in'). Whatever is missing from
 * arabic.js stays English instead of going blank. The language of the device decides until somebody presses the
 * button; public/start.js sets it on the page before the first paint. What hosts and players write is never translated. */

const KEY = 'arena-language';
const PLACE = /\{(\w+)\}/g;
const root = globalThis.document?.documentElement; // there is none in the tests

export const useLanguage = create(() => ({ language: root?.lang === 'ar' ? 'ar' : 'en' }));
export const isArabic = () => useLanguage.getState().language === 'ar';
/** The direction of the interface. A question has its own: see direction.js. */
export const pageDir = () => (isArabic() ? 'rtl' : 'ltr');

/** App.jsx draws everything anew when the language changes, so a component only has to call say(). */
function apply(language) {
  root.lang = language;
  root.dir = language === 'ar' ? 'rtl' : 'ltr';
  useLanguage.setState({ language });
}

export function toggleLanguage() {
  const language = isArabic() ? 'en' : 'ar';
  try { localStorage.setItem(KEY, language); } catch { /* it just is not remembered */ }
  apply(language);
}
globalThis.window?.addEventListener('storage', ({ key, newValue }) => { if (key === KEY && newValue) apply(newValue); }); // changed in another tab

/** Invisible marks around a name: a Latin one inside an Arabic sentence would otherwise pull the words beside it to its other side. */
const isolated = (value) => (typeof value === 'string' ? `\u2068${value}\u2069` : value);
const fill = (line, values) => line.replace(PLACE, (_, name) => (isArabic() ? isolated(values[name]) : values[name]));

/** `text` in the language of the interface. say('Next in {left}s', { left: 5 }) fills in the places. */
export function say(text, values) {
  const line = isArabic() ? ARABIC[text] ?? text : text;
  return values ? fill(line, values) : line;
}

/** The same for places that hold elements: sayWith('Hey, {name}', { name: <bdi>Mina</bdi> }). */
export const sayWith = (text, nodes) => say(text).split(PLACE).map((part, i) => (i % 2 ? createElement(Fragment, { key: part }, nodes[part]) : part));

let sentences = null;
/** What the server says with places in it, as patterns that find out what a finished sentence was made of. */
const patterns = () => {
  sentences ||= Object.entries(FROM_SERVER).filter(([text]) => text.includes('{')).map(([text, line]) => {
    const plain = text.replace(/[.*+?^$()[\]\\|/]/g, '\\$&');
    return [new RegExp(`^${plain.replace(PLACE, '(?<$1>.+)')}$`, 'su'), line];
  });
  return sentences;
};

/** A finished English message, of the server or an error of our own: 'Mina added 10 seconds' is found as '{name} added 10 seconds'.
 * Errors stay English until they are drawn, so that they follow the language too. */
export function relay(message) {
  if (!isArabic() || !message) return message;
  const whole = FROM_SERVER[message] || ARABIC[message];
  if (whole) return whole;
  for (const [pattern, line] of patterns()) {
    const found = message.match(pattern);
    if (found) return fill(line, found.groups);
  }
  return message;
}
