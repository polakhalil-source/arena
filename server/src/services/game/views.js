import { idOf, sealedIdOf } from '../../utils/ids.js';
import { normaliseTyped } from '../../utils/scoring.js';

const CHOICE_TYPES = ['mcq', 'truefalse', 'multi', 'poll'];
const PARTIAL_TYPES = ['ordering', 'match', 'fillblank', 'hotspot', 'classify'];
const NO_RACE_TYPES = ['poll', 'draw'];
const MAX_TYPED_ROWS = 60;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Shuffled, but never handed out already solved. */
function shuffleOrder(list) {
  if (list.length < 2) return list;
  let out = shuffle(list);
  while (out.every((item, i) => item === list[i])) out = shuffle(list);
  return out;
}

/**
 * The question as everybody sees it while it is open. The host screen is usually projected
 * to the room, so this must never contain anything that gives the answer away.
 */
export function publicQuestion(q, index, total) {
  const base = {
    index, total, type: q.type, prompt: q.prompt,
    imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
    timeLimitSec: q.timeLimitSec, points: q.points,
    multiplier: q.multiplier || 1, roundType: q.roundType || '',
    flashDurationSec: q.flashDurationSec || 0,
    slideContent: {
      text: q.slideContent?.text || '',
      imageUrl: q.slideContent?.imageUrl || '',
      autoplayDurationSec: q.slideContent?.autoplayDurationSec || 0,
    },
  };
  switch (q.type) {
    case 'slide':
    case 'draw':
      return base;
    case 'typing':
      return { ...base, caseSensitive: q.caseSensitive };
    case 'ordering':
      // No subtitles yet: they are often dates, and then everybody would only be sorting numbers.
      return { ...base, items: shuffleOrder(q.items).map((it) => ({ id: sealedIdOf(it), text: it.text })) };
    case 'match':
      return {
        ...base,
        lefts: shuffle(q.pairs).map((p) => ({ id: idOf(p), text: p.left })),
        rights: shuffle(q.pairs).map((p) => ({ id: sealedIdOf(p), text: p.right })),
      };
    case 'fillblank':
      return { ...base, caseSensitive: q.caseSensitive };
    case 'hotspot':
      return { ...base, hotspotCount: q.hotspots.length };
    case 'classify':
      return {
        ...base,
        categories: q.categories.map((c) => ({ id: idOf(c), name: c.name })),
        classifyItems: shuffle(q.classifyItems).map((it) => ({ id: idOf(it), text: it.text })),
      };
    default:
      return { ...base, choices: q.choices.map((c) => ({ id: idOf(c), text: c.text })) };
  }
}

function solutionOf(q) {
  switch (q.type) {
    case 'typing': return { acceptedAnswers: q.acceptedAnswers || [] };
    case 'ordering': return { correctOrder: q.items.map((it) => ({ id: idOf(it), text: it.text, subtitle: it.subtitle || '' })) };
    case 'match': return { correctPairs: q.pairs.map((p) => ({ id: idOf(p), left: p.left, right: p.right })) };
    case 'fillblank': return { blanks: q.blanks.map((b) => ({ id: idOf(b), acceptedAnswers: b.acceptedAnswers || [] })) };
    case 'hotspot': return { hotspots: q.hotspots.map((h) => ({ id: idOf(h), label: h.label, x: h.x, y: h.y, w: h.w, h: h.h })) };
    case 'classify': {
      const categories = q.categories.map((c) => ({ id: idOf(c), name: c.name }));
      return {
        categories,
        classifyItems: q.classifyItems.map((it) => ({ id: idOf(it), text: it.text, categoryId: categories[it.categoryIdx]?.id })),
      };
    }
    case 'poll': return { isPoll: true };
    case 'draw': return { isDraw: true };
    default: return { correctChoiceIds: q.choices.filter((c) => c.correct).map(idOf) };
  }
}

/* ---- people and standings ---- */

export const isOnline = (p) => Boolean(p.socketId);

// Once the game is running, somebody who left the lobby and never came back is not a player.
export const competitors = (game) => {
  const all = [...game.participants.values()];
  return game.status === 'lobby' ? all : all.filter((p) => p.active || isOnline(p));
};

export const participantsPublic = (game) => competitors(game).map((p) => ({
  id: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, avatarId: p.avatarId,
  teamId: p.teamId, score: p.score, streak: p.streak, disconnected: !isOnline(p),
}));

export const ranking = (game) => competitors(game).sort((a, b) => b.score - a.score);

/** Every player with their place, best first. The same score is the same place. */
export function places(game) {
  let place = 0;
  let score = null;
  return ranking(game).map((p, i) => {
    if (p.score !== score) { place = i + 1; score = p.score; }
    return [p, place];
  });
}

const placeOf = (game, p) => 1 + competitors(game).filter((x) => x.score > p.score).length;

const standing = (p) => ({ id: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, teamId: p.teamId, score: p.score, streak: p.streak });

export const leaderboard = (game, limit = 50) => ranking(game).slice(0, limit).map(standing);

const teamsOf = (game) => (game.settings?.teamMode ? game.settings.teams || [] : []);

/**
 * Fair scoring for uneven teams: every team is normalised to the size of the smallest one
 * (average per player x smallest size), so extra members do not buy points. For the average a
 * player counts by the share of questions they were there for: somebody who joined late or
 * whose phone died must not pull the rest of the team down.
 */
export function teamLeaderboard(game) {
  const totals = teamsOf(game).map((t) => {
    const members = competitors(game).filter((p) => p.teamId === t.id);
    const presence = game.rounds ? members.reduce((sum, p) => sum + p.rounds, 0) / game.rounds : members.length;
    return { id: t.id, name: t.name, color: t.color, rawScore: members.reduce((sum, p) => sum + p.score, 0), members: members.length, average: Math.max(1, presence) };
  });
  const smallest = Math.min(...totals.map((t) => t.members).filter(Boolean));
  return totals
    .map(({ average, ...t }) => ({ ...t, score: t.members ? Math.round((t.rawScore / average) * smallest) : 0 }))
    .sort((a, b) => b.score - a.score);
}

/** The points of every player and team. Taken when a question opens, so that the host's screen can show who climbed. */
export const scoresNow = (game) => new Map([...ranking(game), ...teamLeaderboard(game)].map(({ id, score }) => [id, score]));

/** What phones need to know about the room: numbers, not the full guest list. */
export function roomSummary(game) {
  const teamCounts = {};
  for (const t of teamsOf(game)) teamCounts[t.id] = 0;
  for (const p of competitors(game)) if (p.teamId in teamCounts) teamCounts[p.teamId] += 1;
  return { count: competitors(game).length, teams: teamsOf(game), teamCounts };
}

export const publicState = (game) => ({
  status: game.status, quizTitle: game.quiz.title, coverColor: game.quiz.coverColor,
  teamMode: Boolean(game.settings?.teamMode), teams: teamsOf(game),
});

/* ---- results of a question ---- */

function choiceBreakdown(game, q, answers) {
  const breakdown = {};
  const answerers = {}; // who picked each choice
  for (const c of q.choices) { breakdown[idOf(c)] = 0; answerers[idOf(c)] = []; }
  for (const [pid, a] of answers) {
    const p = game.participants.get(pid);
    for (const id of a.choiceIds) {
      if (breakdown[id] === undefined) continue;
      breakdown[id] += 1;
      if (p && answerers[id].length < 40) answerers[id].push({ nickname: p.nickname, avatarSeed: p.avatarSeed, teamId: p.teamId });
    }
  }
  return { breakdown, answerers };
}

/** What people typed, one row per wording. `read` picks the text and its grade out of an answer. */
function typedBreakdown(game, q, answers, read) {
  const groups = new Map();
  for (const [pid, a] of answers) {
    const [typed, correct] = read(a);
    const text = (typed || '').trim();
    if (!text) continue;
    const p = game.participants.get(pid);
    const key = normaliseTyped(text, q.caseSensitive); // one row for "الثاني" and "الثانى"
    const g = groups.get(key) || { text, count: 0, avatars: [], correct: false };
    groups.set(key, g);
    g.count += 1;
    g.correct = Boolean(correct); // the host may have overruled the automatic grading
    if (p && g.avatars.length < 12) g.avatars.push({ nickname: p.nickname, avatarSeed: p.avatarSeed });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TYPED_ROWS);
}

function fastestCorrect(game, answers) {
  let best = null;
  for (const [pid, a] of answers) {
    const p = game.participants.get(pid);
    if (p && a.correct && (!best || a.responseMs < best.responseMs)) {
      best = { participantId: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, responseMs: a.responseMs };
    }
  }
  return best;
}

/** Everything about the finished question that is the same for every viewer. */
export function buildReveal(game) {
  const q = game.quiz.questions[game.currentQuestion];
  const answers = game.answers.get(game.currentQuestion) || new Map();
  const reveal = {
    questionIndex: game.currentQuestion, type: q.type, solution: solutionOf(q),
    breakdown: {}, answerers: null, drawings: null, fastest: null,
  };
  if (CHOICE_TYPES.includes(q.type)) {
    Object.assign(reveal, choiceBreakdown(game, q, answers));
  } else if (q.type === 'typing') {
    reveal.breakdown.typed = typedBreakdown(game, q, answers, (a) => [a.text, a.correct]);
  } else if (PARTIAL_TYPES.includes(q.type)) {
    const scores = [...answers.values()].map((a) => a.partial || 0);
    reveal.breakdown.partial = {
      perfectCount: scores.filter((s) => s === 1).length,
      averagePartial: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      submittedCount: scores.length,
    };
    if (q.type === 'fillblank') reveal.breakdown.blanks = q.blanks.map((_, i) => typedBreakdown(game, q, answers, (a) => [a.blanks[i], a.blankResults[i]]));
  } else if (q.type === 'draw') {
    reveal.breakdown.draw = { submittedCount: answers.size, totalParticipants: competitors(game).length };
    reveal.drawings = [...answers]
      .filter(([pid, a]) => a.strokes?.length && game.participants.has(pid))
      .map(([pid, a]) => {
        const p = game.participants.get(pid);
        return { participantId: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, teamId: p.teamId, strokes: a.strokes };
      });
  }
  if (!NO_RACE_TYPES.includes(q.type)) reveal.fastest = fastestCorrect(game, answers);
  return reveal;
}

export function playerReveal(game, p, place = placeOf(game, p)) {
  const { questionIndex, type, solution, fastest } = game.reveal;
  const a = game.answers.get(questionIndex)?.get(p.id);
  return {
    questionIndex, type, ...solution,
    yourResponse: a ? { text: a.text, blanks: a.blanks, blankResults: a.blankResults, clicks: a.clicks, hits: a.hits } : null,
    answered: Boolean(a),
    missed: !a && p.lastRound !== questionIndex, // was not in the room: came later, or had no connection
    correct: a?.correct ?? false, partial: a?.partial ?? 0, pointsEarned: a?.pointsEarned ?? 0,
    doubled: Boolean(a?.doubled), // by Double or Nothing: otherwise no points for half an answer look like a mistake
    totalScore: p.score, streak: p.streak,
    placement: place,
    isFastest: fastest?.participantId === p.id,
  };
}

export function hostReveal(game) {
  const { questionIndex, type, solution, breakdown, answerers, drawings, fastest } = game.reveal;
  const { scoresBefore } = game; // not known after a restart: then nobody moves
  const withBefore = (row) => ({ ...row, before: scoresBefore ? scoresBefore.get(row.id) ?? 0 : row.score });
  return {
    questionIndex, type, ...solution, breakdown, answerers, drawings, fastest,
    leaderboard: leaderboard(game, 20).map(withBefore), teamLeaderboard: teamLeaderboard(game).map(withBefore),
  };
}

export const finalResults = (game) => ({
  leaderboard: leaderboard(game, 100), teamLeaderboard: teamLeaderboard(game), teamMode: Boolean(game.settings?.teamMode),
  players: competitors(game).length,
});

/** A phone shows its own result and the top of the board, so that is all it gets. */
export const playerFinal = (results, p, place) => ({ ...results, leaderboard: results.leaderboard.slice(0, 10), you: { place, score: p.score, of: results.players } });

/* ---- what somebody needs when they arrive in the middle of a game ---- */

/** Fetched by every screen while it is idle, so that the next question does not open with a gap in it. */
function nextImage(game) {
  const next = game.quiz.questions[game.currentQuestion + 1];
  return next?.imageUrl || next?.slideContent?.imageUrl || '';
}

/** opensAt: when answering begins, after any intro. startedAt: what the countdown runs from; extra time moves it. */
export const openQuestionState = (game) => ({ question: game.publicQuestion, opensAt: game.opensAt, startedAt: game.questionStartedAt, nextImage: nextImage(game) });

export function playerSnapshot(game, p) {
  const snap = { serverNow: Date.now(), summary: roomSummary(game), nextImage: nextImage(game) };
  if (game.status === 'question') Object.assign(snap, openQuestionState(game), { hasAnswered: p.hasAnswered });
  else if (game.status === 'reveal') Object.assign(snap, { question: game.publicQuestion, reveal: playerReveal(game, p) });
  else if (game.status === 'finished') snap.final = playerFinal(finalResults(game), p, placeOf(game, p));
  return snap;
}

export function hostSnapshot(game) {
  const snap = {
    serverNow: Date.now(), pin: game.pin, status: game.status,
    quiz: { title: game.quiz.title, coverColor: game.quiz.coverColor, questionCount: game.quiz.questions.length },
    settings: game.settings, currentQuestion: game.currentQuestion, participants: participantsPublic(game), nextImage: nextImage(game),
  };
  if (game.status === 'question') Object.assign(snap, openQuestionState(game), answerProgress(game));
  else if (game.status === 'reveal') Object.assign(snap, { question: game.publicQuestion, reveal: hostReveal(game) });
  else if (game.status === 'finished') snap.final = finalResults(game);
  return snap;
}

/** Phones that dropped out are not waited for; if they already answered they still count. */
export function answerProgress(game) {
  let answeredCount = 0;
  let totalParticipants = 0;
  for (const p of game.participants.values()) {
    if (p.hasAnswered) answeredCount += 1;
    if (p.hasAnswered || isOnline(p)) totalParticipants += 1;
  }
  return { questionIndex: game.currentQuestion, answeredCount, totalParticipants };
}
