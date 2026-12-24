// What a question looks like while it is being edited, how it is checked, and what is sent to the server.
import { say } from '../../lib/i18n.js';
import { CHOICE_TYPES } from '../../lib/questionTypes.js';

export const TYPE_HELP = {
  mcq: 'Pick one of several choices. Exactly one correct.',
  truefalse: 'Quick True or False question.',
  multi: 'Pick all correct answers. Partial credit awarded.',
  typing: 'Players type their answer. Multiple accepted spellings supported.',
  poll: 'Gather opinions: there is no correct answer. Awards small participation points.',
  ordering: 'Players arrange items into the correct sequence. A subtitle, such as a date, appears with the results.',
  match: 'Players match items on the left to items on the right.',
  fillblank: 'Players type the missing words in a sentence.',
  hotspot: 'Players tap the correct area on an image. Add one or more correct regions.',
  classify: 'Players sort items into the correct categories. Partial credit per item.',
  draw: 'Players draw on a canvas. All drawings are shown back in a gallery during reveal. Participation-based scoring.',
  slide: 'Non-question slide card with text and optional image. Shows cinematic transitions. No scoring. Perfect for announcements and breaks.',
};

const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const choices = (n, correct) => times(n, (i) => ({ text: '', correct: i < correct }));
const newBlank = () => ({ acceptedAnswers: [''] });
const noSlide = () => ({ text: '', imageUrl: '', autoplayDurationSec: 0 });

/** What the first, second, … category is called until it gets a name. */
export const categoryName = (index) => say(['Category A', 'Category B', 'Category C', 'Category D', 'Category E'][index]);

const DEFAULTS = {
  mcq: () => ({ choices: choices(4, 1) }),
  truefalse: () => ({ choices: [{ text: say('True'), correct: true }, { text: say('False'), correct: false }], timeLimitSec: 15 }),
  multi: () => ({ choices: choices(4, 2), timeLimitSec: 25, points: 1500 }),
  poll: () => ({ choices: choices(4, 0), timeLimitSec: 15, points: 500 }),
  typing: () => ({ acceptedAnswers: [''] }),
  ordering: () => ({ items: times(4, () => ({ text: '', subtitle: '' })), timeLimitSec: 30, points: 1500 }),
  match: () => ({ pairs: times(4, () => ({ left: '', right: '' })), timeLimitSec: 30, points: 1500 }),
  fillblank: () => ({ timeLimitSec: 25, points: 1500 }),
  hotspot: () => ({ points: 1500 }),
  classify: () => ({
    categories: [{ name: categoryName(0) }, { name: categoryName(1) }],
    classifyItems: times(4, (i) => ({ text: '', categoryIdx: i < 2 ? 0 : 1 })), timeLimitSec: 40, points: 2000,
  }),
  draw: () => ({ timeLimitSec: 60 }),
  slide: () => ({ timeLimitSec: 5, points: 0, slideContent: { ...noSlide(), autoplayDurationSec: 5 } }),
};

let nextUid = 0;
/** A stable identity for lists on screen. Never sent to the server. */
const uid = () => { nextUid += 1; return `q${nextUid}`; };

export function emptyQuestion(type = 'mcq') {
  return {
    uid: uid(), type, prompt: '', imageUrl: '', audioUrl: '', videoUrl: '',
    choices: [], acceptedAnswers: [], caseSensitive: false, items: [], pairs: [], blanks: [], hotspots: [], categories: [], classifyItems: [],
    timeLimitSec: 20, points: 1000, multiplier: 1, roundType: '', flashDurationSec: 0,
    slideContent: noSlide(),
    ...DEFAULTS[type](),
  };
}

export const copyQuestion = (q) => ({ ...JSON.parse(JSON.stringify(q)), uid: uid() });

export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** The id is made here and not on the server: if the reply to the first Save gets lost, the second one saves the same quiz and not a twin. */
export const emptyQuiz = () => ({ id: randomId(), title: '', description: '', visibility: 'private', coverColor: '#4a1a9e', tags: [], questions: [emptyQuestion()] });

const atLeastOne = (list) => (list?.length ? list : ['']);

export function fromServer(quiz) {
  const { title, description, visibility, coverColor, tags, questions } = quiz;
  return {
    title, description, visibility, coverColor, tags: tags || [],
    questions: questions.map(({ id, ...q }) => ({
      ...emptyQuestion(q.type), ...q, uid: uid(),
      acceptedAnswers: q.type === 'typing' ? atLeastOne(q.acceptedAnswers) : [],
      blanks: (q.blanks || []).map((b) => ({ acceptedAnswers: atLeastOne(b.acceptedAnswers) })),
    })),
  };
}

const countBlanks = (text) => (text.match(/_{3,}/g) || []).length;

/**
 * The change to make when the question's text is edited. Each ___ keeps its own answers: the first place
 * where the old and new text differ tells which blank came or went. The last one that went is remembered,
 * so putting it back after a slip of the finger brings its answers back too.
 */
export function withPrompt(q, prompt) {
  const more = countBlanks(prompt) - q.blanks.length;
  if (q.type !== 'fillblank' || !more) return { prompt };
  let same = 0;
  while (same < prompt.length && prompt[same] === q.prompt[same]) same += 1;
  const at = countBlanks(prompt.slice(0, same));
  const blanks = [...q.blanks];
  if (more < 0) {
    const gone = blanks.splice(at, -more);
    return { prompt, blanks, removed: { prompt: q.prompt, blanks: gone } };
  }
  const back = q.removed?.prompt === prompt ? q.removed.blanks : [];
  blanks.splice(at, 0, ...times(more, (i) => back[i] || newBlank()));
  return { prompt, blanks };
}

/** Puts a blank at the cursor, or in place of the selected word, which becomes its accepted answer. */
export function addBlank(q, from, to) {
  const word = q.prompt.slice(from, to).trim();
  const start = word ? q.prompt.indexOf(word, from) : from;
  let head = q.prompt.slice(0, start);
  const tail = q.prompt.slice(word ? start + word.length : to);
  if (word ? head.endsWith('_') : /\S$/.test(head)) head += ' ';
  const gap = word ? tail.startsWith('_') : /^[\p{L}\p{N}_]/u.test(tail);
  const change = withPrompt(q, `${head}___${gap ? ' ' : ''}${tail}`);
  const index = countBlanks(head);
  if (word && !countBlanks(word)) change.blanks = change.blanks.map((b, i) => (i === index ? { acceptedAnswers: [word] } : b));
  return { change, cursor: head.length + 3 };
}

// What belongs to one kind of question only. The first three kinds ask for the same thing, so what was
// typed for one of them serves the others.
const PARTS = ['choices', 'acceptedAnswers', 'items', 'pairs', 'blanks', 'hotspots', 'categories', 'classifyItems', 'slideContent'];
const partsOf = (q) => Object.fromEntries(PARTS.map((key) => [key, q[key]]));
const kindOf = (type) => (['mcq', 'multi', 'poll'].includes(type) ? 'choices' : type);

/**
 * The same question as another type. The text, the media and any timing the author set stay. The answers
 * are set aside, not thrown away: on a phone the wrong type is one tap away, and so is the way back.
 */
export function changeType(q, type) {
  const fresh = emptyQuestion(type);
  const usual = emptyQuestion(q.type);
  const aside = { ...q.aside, [kindOf(q.type)]: partsOf(q) };
  const next = {
    ...q, ...partsOf(fresh), ...aside[kindOf(type)], aside, type, prompt: q.prompt || q.slideContent.text,
    timeLimitSec: q.timeLimitSec === usual.timeLimitSec ? fresh.timeLimitSec : q.timeLimitSec,
    points: q.points === usual.points ? fresh.points : q.points,
  };
  if (type === 'mcq') {
    const right = Math.max(0, next.choices.findIndex((c) => c.correct));
    const several = next.choices.filter((c) => c.correct).length > 1;
    next.choices = next.choices.map((c, i) => ({ ...c, correct: i === right, ...(several && { wasRight: c.correct }) }));
  }
  // Back to several right answers: the ones that had to step aside return, unless another one was marked meanwhile.
  if (type === 'multi') {
    const back = next.choices.some((c) => c.correct && c.wasRight);
    next.choices = next.choices.map(({ wasRight, ...c }) => ({ ...c, correct: Boolean(back ? wasRight : c.correct) }));
  }
  if (type === 'fillblank') next.blanks = times(countBlanks(next.prompt), (i) => next.blanks[i] || newBlank());
  if (type === 'slide' && !next.slideContent.text) next.slideContent = { ...next.slideContent, text: q.prompt.slice(0, 200) };
  return next;
}

const filled = (list) => list.filter((text) => text.trim());

/** The first thing wrong with a question, or null. */
function problemWith(q) {
  if (q.type === 'slide') return q.slideContent.text.trim() ? null : say('text is required');
  if (!q.prompt.trim()) return say('the question is empty');
  if (CHOICE_TYPES.includes(q.type)) {
    const usable = q.choices.filter((c) => c.text.trim());
    if (usable.length < 2) return say('needs at least 2 choices');
    if (q.type !== 'poll' && !usable.some((c) => c.correct)) return say('mark the correct answer');
  }
  if (q.type === 'typing' && !filled(q.acceptedAnswers).length) return say('add at least one accepted answer');
  if (q.type === 'ordering' && filled(q.items.map((it) => it.text)).length < 2) return say('needs at least 2 items');
  if (q.type === 'match' && q.pairs.filter((p) => p.left.trim() && p.right.trim()).length < 2) return say('needs at least 2 complete pairs');
  if (q.type === 'fillblank') {
    if (!q.blanks.length) return say('add at least one blank to the sentence');
    if (q.blanks.length > 6) return say('can have at most 6 blanks');
    const missing = q.blanks.findIndex((b) => !filled(b.acceptedAnswers).length);
    if (missing >= 0) return say('add an accepted answer for blank {n}', { n: missing + 1 });
  }
  if (q.type === 'hotspot') {
    if (!q.imageUrl.trim()) return say('needs an image URL');
    if (!q.hotspots.length) return say('mark at least one correct region on the image');
  }
  if (q.type === 'classify') {
    if (filled(q.categories.map((c) => c.name)).length < q.categories.length) return say('give every category a name');
    if (filled(q.classifyItems.map((it) => it.text)).length < 2) return say('needs at least 2 items');
  }
  return null;
}

/** { message, index } of the first problem in the quiz, or null when it can be saved. */
export function findProblem(quiz) {
  if (!quiz.title.trim()) return { message: say('Give the quiz a title first'), index: null };
  for (const [index, q] of quiz.questions.entries()) {
    const problem = problemWith(q);
    if (problem) return { message: say(q.type === 'slide' ? 'Slide {n}: {problem}' : 'Question {n}: {problem}', { n: index + 1, problem }), index };
  }
  return null;
}

export function toPayload(quiz) {
  return {
    ...quiz, title: quiz.title.trim(),
    questions: quiz.questions.map(({ uid: _, aside: __, removed: ___, ...q }) => ({
      ...q, ...(['slide', 'draw'].includes(q.type) ? { imageUrl: '', audioUrl: '', videoUrl: '' } : {}), // they have no fields for these
      choices: q.choices.filter((c) => c.text.trim()).map(({ text, correct }) => ({ text, correct })),
      acceptedAnswers: filled(q.acceptedAnswers),
      items: q.items.filter((it) => it.text.trim()),
      pairs: q.pairs.filter((p) => p.left.trim() && p.right.trim()),
      blanks: q.blanks.map((b) => ({ acceptedAnswers: filled(b.acceptedAnswers) })),
      classifyItems: q.classifyItems.filter((it) => it.text.trim()),
    })),
  };
}
