import { idOf, sealedIdOf } from './ids.js';

export function calculateScore({ type, correct, partial = 1, responseMs, timeLimitSec, basePoints, streak, multiplier = 1 }) {
  if (!correct && !(partial > 0)) return 0;
  const mult = Math.max(1, Math.floor(Number(multiplier)) || 1);
  if (type === 'draw' || type === 'poll') {
    // Participation-based: flat points * partial, no speed bonus, no streak
    return Math.max(0, Math.round(basePoints * partial * mult));
  }
  const limit = Math.max(1, timeLimitSec) * 1000;
  const t = Math.min(Math.max(0, responseMs), limit);
  const speedFactor = 0.5 + 0.5 * (1 - t / limit);
  const streakBonus = 1 + Math.min(0.5, streak * 0.1);
  return Math.max(0, Math.round(basePoints * speedFactor * streakBonus * partial * mult));
}

export function calculateXp({ correctAnswers, isWinner }) {
  return 100 + correctAnswers * 50 + (isWinner ? 200 : 0);
}

export function levelFromXp(xp) {
  let level = 1;
  while (250 * Math.pow(level, 1.5) <= xp) level += 1;
  return level;
}

// Phone keyboards rarely produce hamzas, final ya or ta marbuta the way they were written in
// the quiz, and add invisible marks and full stops of their own. Unless the author asks for an
// exact match, all of these spellings are the same answer.
const fold = (v) => v
  .toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // diacritics and tatweel
  .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627') // alef forms
  .replace(/[\u0624\u0621](?=\u0648)/g, '\u0626') // مسؤول and مسئول
  .replace(/\u0624/g, '\u0648') // waw with hamza
  .replace(/[\u0649\u0626]/g, '\u064A') // alef maqsura, ya with hamza
  .replace(/\u0621/g, '') // a hamza on its own is the first thing to be left out
  .replace(/\u0629/g, '\u0647') // ta marbuta -> ha
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  // Signs that belong to a number stay: 3.5 is not 35 and -5 is not 5.
  .replace(/(?<=\d)[,\u066C](?=\d{3}(?!\d))/g, '')
  .replace(/(?<=\d)[,\u060C\u066B](?=\d)/g, '.')
  .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
  .replace(/(?<=\p{L})[-_\u2013\u2014](?=\p{L})/gu, ' ')
  .replace(/['\u2018\u2019`]/g, '')
  .replace(/[,;:!?"()[\]{}\u2026\u00AB\u00BB\u201C\u201D\u060C\u061B\u061F]/g, ' ');

const tidy = (v) => v.replace(/\s+/g, ' ').trim();
const joinWaw = (v) => v.replace(/(^| )\u0648 (?=\S)/g, '$1\u0648'); // "الخبز و الخمر" is "الخبز والخمر"
/** What a phone sent as text. Anything else than text counts as nothing. */
const typedText = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 200) : '');

export function normaliseTyped(s, caseSensitive) {
  const v = tidy(typedText(s).normalize('NFKC').replace(/[\u200B-\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g, ''));
  // An answer made only of punctuation, such as "?", has to survive.
  return caseSensitive ? v : joinWaw(tidy(fold(v))) || v;
}

const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const oneDecimal = (n) => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;

function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

// Validate + sanitize a drawing payload. Returns the sanitized strokes, or [] if junk.
function sanitizeStrokes(raw) {
  if (!Array.isArray(raw)) return [];
  const strokes = [];
  for (const s of raw.slice(0, 60)) {
    if (!s || !Array.isArray(s.points) || s.points.length < 1) continue;
    const color = typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : '#ffffff';
    const size = Number.isFinite(s.size) ? Math.max(1, Math.min(20, Number(s.size))) : 3;
    const points = [];
    for (const p of s.points.slice(0, 300)) {
      const x = Number(Array.isArray(p) ? p[0] : p?.x);
      const y = Number(Array.isArray(p) ? p[1] : p?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push([oneDecimal(x), oneDecimal(y)]);
    }
    if (points.length === 0) continue;
    strokes.push({ color, size, points });
  }
  return strokes;
}

const byId = (docs, name = idOf) => new Map(docs.map((doc) => [name(doc), doc]));

/**
 * Grades an answer: { correct, partial, and what the player chose }. The choice is always built from
 * the question itself. What a phone sent is never passed on as it came: it ends up on other screens
 * and in the database.
 */
export function gradeAnswer(question, response) {
  const { type } = question;
  if (type === 'mcq' || type === 'truefalse') {
    const choice = byId(question.choices).get(response?.choiceId);
    const correct = Boolean(choice?.correct);
    return { correct, partial: correct ? 1 : 0, choiceIds: choice ? [idOf(choice)] : [] };
  }
  if (type === 'poll') {
    const choice = byId(question.choices).get(response?.choiceId);
    return { correct: Boolean(choice), partial: choice ? 0.5 : 0, choiceIds: choice ? [idOf(choice)] : [] };
  }
  if (type === 'multi') {
    const choices = byId(question.choices);
    const picked = [...new Set(list(response?.choiceIds, 6).map((id) => choices.get(id)).filter(Boolean))];
    if (!picked.length) return { correct: false, partial: 0, choiceIds: [] };
    const right = picked.filter((c) => c.correct).length;
    const wrong = picked.length - right;
    const allRight = question.choices.filter((c) => c.correct).length;
    const allWrong = question.choices.length - allRight;
    const correct = right === allRight && wrong === 0;
    // Partly right earns part of the points, but it is not a correct answer: no streak, no "fastest".
    const partial = correct ? 1 : Math.max(0, right / Math.max(1, allRight) - wrong / Math.max(1, allWrong));
    return { correct, partial, choiceIds: picked.map(idOf) };
  }
  if (type === 'typing') {
    const submitted = normaliseTyped(response?.text, question.caseSensitive);
    if (!submitted) return { correct: false, partial: 0, text: '' };
    const accepted = (question.acceptedAnswers || []).map((a) => normaliseTyped(a, question.caseSensitive));
    const ok = accepted.includes(submitted);
    return { correct: ok, partial: ok ? 1 : 0, text: typedText(response.text) };
  }
  if (type === 'ordering') {
    const items = byId(question.items, sealedIdOf);
    const order = list(response?.order, 8).map((id) => items.get(id));
    const hits = question.items.filter((it, i) => order[i]?.text === it.text); // two items that read the same are interchangeable
    const partial = hits.length / question.items.length;
    return { correct: partial === 1, partial, order: order.filter(Boolean).map(idOf), hits: hits.map(idOf) };
  }
  if (type === 'match') {
    const lefts = byId(question.pairs);
    const rights = byId(question.pairs, sealedIdOf);
    const matches = [];
    const hits = [];
    for (const m of list(response?.matches, 6)) {
      const left = lefts.get(m?.leftPairId);
      const right = rights.get(m?.rightPairId);
      if (!left || !right) continue;
      lefts.delete(m.leftPairId); // each of them only once
      rights.delete(m.rightPairId);
      matches.push({ leftPairId: idOf(left), rightPairId: idOf(right) });
      if (left.right.trim() === right.right.trim()) hits.push(idOf(left)); // two pairs may share the same right side
    }
    const partial = hits.length / question.pairs.length;
    return { correct: partial === 1, partial, matches, hits };
  }
  if (type === 'fillblank') {
    const submitted = list(response?.blanks, 6);
    const blankResults = question.blanks.map((b, i) => {
      const text = normaliseTyped(submitted[i], question.caseSensitive);
      return Boolean(text) && (b.acceptedAnswers || []).some((a) => normaliseTyped(a, question.caseSensitive) === text);
    });
    const partial = blankResults.filter(Boolean).length / Math.max(1, question.blanks.length);
    return { correct: partial === 1, partial, blanks: question.blanks.map((_, i) => typedText(submitted[i])), blankResults };
  }
  if (type === 'hotspot') {
    // One marker per region: covering the whole picture with taps is not an answer.
    const clicks = list(response?.clicks, question.hotspots.length)
      .filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y))
      .map((c) => ({ x: oneDecimal(c.x), y: oneDecimal(c.y) }));
    const found = question.hotspots.filter((h) => clicks.some((c) => pointInRect(c.x, c.y, h)));
    const partial = found.length / Math.max(1, question.hotspots.length);
    return { correct: partial === 1, partial, clicks };
  }
  if (type === 'classify') {
    const items = byId(question.classifyItems);
    const categories = byId(question.categories);
    const classifications = [];
    const hits = [];
    for (const c of list(response?.classifications, 12)) {
      const item = items.get(c?.itemId);
      const category = categories.get(c?.categoryId);
      if (!item || !category) continue;
      items.delete(c.itemId);
      classifications.push({ itemId: idOf(item), categoryId: idOf(category) });
      if (category === question.categories[item.categoryIdx]) hits.push(idOf(item));
    }
    const partial = hits.length / Math.max(1, question.classifyItems.length);
    return { correct: partial === 1, partial, classifications, hits };
  }
  if (type === 'draw') {
    const strokes = sanitizeStrokes(response?.strokes);
    return { correct: strokes.length > 0, partial: strokes.length ? 1 : 0, strokes }; // taking part is what counts
  }
  return { correct: false, partial: 0 };
}
