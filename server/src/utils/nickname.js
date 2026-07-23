const BANNED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot', 'asshole', 'dick', 'pussy', 'slut', 'whore', 'rape', 'nazi'];

export function checkNickname(raw) {
  const name = String(raw || '').trim().slice(0, 20);
  if (name.length < 2) return { ok: false, reason: 'Nickname too short' };
  const low = name.toLowerCase().replace(/[^a-z]/g, '');
  if (BANNED.some((w) => low.includes(w))) return { ok: false, reason: 'Inappropriate nickname' };
  if (/(.)\1{4,}/.test(name)) return { ok: false, reason: 'Nickname too repetitive' };
  return { ok: true, name };
}
