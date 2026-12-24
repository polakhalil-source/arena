import { COUNTED, TEAMS } from './arabic.js';
import { isArabic, say } from './i18n.js';

/** Whole numbers the way people read them: 12,340. */
export const whole = (n = 0) => Math.round(n).toLocaleString('en-US');

/** What somebody has just been given: +200. The marks keep the plus in front of it in an Arabic line. */
export const gain = (n) => (isArabic() ? `\u2066+${whole(n)}\u2069` : `+${whole(n)}`);

const arabicForm = new Intl.PluralRules('ar'); // one, two, a few, many: each has its own form
/** "1 player", "12 players". */
export const counted = (n, word) => (isArabic() ? COUNTED[word][arabicForm.select(n)].replace('#', whole(n)) : `${whole(n)} ${word}${n === 1 ? '' : 's'}`);

/** The word after a number of points that stands by itself. */
export const pts = (n) => (isArabic() && arabicForm.select(n) === 'few' ? 'نقاط' : say('pts'));

/** Teams come from the server with an English colour for a name. */
export const teamName = ({ name }) => (isArabic() && TEAMS[name]) || name;
