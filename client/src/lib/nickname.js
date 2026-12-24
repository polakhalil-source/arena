// Checked word by word. Searching the name with its spaces removed turned away real people:
// "Mina Zidan" contains "nazi". Keep in step with server/src/utils/nickname.js.
const ANYWHERE = /fuck|bitch|cunt|nigger|faggot|asshole|pussy|whore|bullshit|dickhead/;
const AT_START = /^shit/;
const WHOLE_WORD = /^(nazi|rape|rapist|dick|slut)s?$/;

function isOffensive(name) {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const spelledOut = words.filter((w) => w.length === 1).join(''); // "f u c k"
  return [...words, spelledOut].some((w) => ANYWHERE.test(w) || AT_START.test(w) || WHOLE_WORD.test(w));
}

export function checkNickname(raw) {
  const name = [...String(raw ?? '').normalize('NFC').replace(/[\u0000-\u001F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 20).join('').trim();
  if ([...name].length < 2) return { ok: false, reason: 'Nickname is too short (at least 2 characters)' };
  if (isOffensive(name)) return { ok: false, reason: 'Please pick a friendlier name' };
  if (/(.)\1{4,}/u.test(name)) return { ok: false, reason: 'Nickname is too repetitive' };
  return { ok: true, name };
}
