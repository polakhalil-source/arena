import mongoose from 'mongoose';
import { Session } from '../../models/Session.js';
import { Quiz } from '../../models/Quiz.js';
import { User } from '../../models/User.js';
import { calculateScore, calculateXp, gradeAnswer, levelFromXp, normaliseTyped } from '../../utils/scoring.js';
import { GameError, guarded, hostRoom, playerRoom } from './rooms.js';
import { answerProgress, buildReveal, competitors, finalResults, hostReveal, isOnline, openQuestionState, places, playerFinal, playerReveal, publicQuestion, scoresNow } from './views.js';
import { progressChanged } from './broadcast.js';
import { persistNow, persistSoon } from './persist.js';

// How long the 2X / 3X intro plays. The clock starts after it, so it costs nobody any time.
const INTRO_MS = 3250;
// When a question closes, phones hand in what their players have so far: a word that was typed
// but not sent yet must not be lost. The room waits for all of them, but never longer than this.
const LAST_WORD_MS = 900;
// A phone that drops out mid-question gets this long to come back before we stop waiting for it.
const STRAGGLER_MS = 3000;
// Two "next" commands closer together than this are one impatient double tap.
const DOUBLE_TAP_MS = 700;
const SAVE_ATTEMPTS = 60;

const introMs = (q) => (q.type !== 'slide' && (q.multiplier || 1) > 1 ? INTRO_MS : 0);

export function clearTimer(game) {
  clearTimeout(game.timer);
  game.timer = null;
}

/** One phase timer per game. */
function setTimer(game, ms, fn) {
  clearTimer(game);
  game.timer = setTimeout(guarded(game, () => {
    game.timer = null;
    fn();
  }), ms);
}

function openQuestion(io, game, index) {
  const question = game.quiz.questions[index];
  const intro = introMs(question);
  game.scoresBefore = scoresNow(game);
  for (const p of game.participants.values()) {
    p.hasAnswered = false;
    p.frozenUntil = 0;
    if (isOnline(p)) p.active = true;
  }
  Object.assign(game, {
    status: 'question', currentQuestion: index, phaseAt: Date.now(),
    opensAt: Date.now() + intro, questionStartedAt: Date.now() + intro,
    publicQuestion: publicQuestion(question, index, game.quiz.questions.length), reveal: null, extraTimeUsed: false, closing: null,
  });
  game.answers.set(index, new Map());

  const opening = { ...openQuestionState(game), serverNow: Date.now() };
  io.to(playerRoom(game.pin)).emit('question:start', opening);
  io.to(hostRoom(game.pin)).emit('question:start', { ...opening, ...answerProgress(game) });

  if (question.type === 'slide') {
    const autoplayMs = (question.slideContent?.autoplayDurationSec || 0) * 1000;
    if (autoplayMs) setTimer(game, autoplayMs, () => goToNext(io, game));
    else clearTimer(game);
  } else {
    setTimer(game, intro + question.timeLimitSec * 1000, () => closeQuestion(io, game));
  }
  persistNow(game);
}

function goToNext(io, game) {
  const next = game.currentQuestion + 1;
  if (next < game.quiz.questions.length) openQuestion(io, game, next);
  else finishGame(io, game);
}

export function startGame(io, game) {
  if (game.status !== 'lobby') return;
  if (game.participants.size === 0) throw new GameError('Cannot start with no players');
  goToNext(io, game);
}

/**
 * Host pressed Next. `from` is the question the host was looking at: a repeated or late
 * press arrives with an old number and is ignored instead of skipping a question.
 */
export function nextQuestion(io, game, from) {
  const onSlide = game.status === 'question' && game.publicQuestion?.type === 'slide';
  if (game.status !== 'reveal' && !onSlide) return;
  if (Number.isInteger(from) ? from !== game.currentQuestion : Date.now() - game.phaseAt < DOUBLE_TAP_MS) return;
  goToNext(io, game);
}

/** The clock ran out, or the host wants the results: last call for answers, then they go up. */
export function closeQuestion(io, game, from) {
  if (game.status !== 'question' || game.closing || (Number.isInteger(from) && from !== game.currentQuestion)) return;
  if (game.publicQuestion.type === 'slide') { goToNext(io, game); return; }
  const notice = { questionIndex: game.currentQuestion };
  game.closing = notice;
  const show = guarded(game, () => { if (game.closing === notice) revealQuestion(io, game); });
  setTimer(game, LAST_WORD_MS, show);
  io.to(hostRoom(game.pin)).emit('question:closing', notice);
  io.to(playerRoom(game.pin)).timeout(LAST_WORD_MS).emit('question:closing', notice, (late) => {
    // Socket.IO passes a reply on at once, but a message only in the next tick: an answer that
    // came in together with the last reply has to be counted first.
    if (!late) setImmediate(show);
  });
}

export function revealQuestion(io, game) {
  if (game.status !== 'question') return;
  clearTimer(game);
  game.status = 'reveal';
  game.phaseAt = Date.now();
  closeRound(game);
  game.reveal = buildReveal(game);
  for (const [p, place] of places(game)) {
    if (isOnline(p)) io.to(p.socketId).emit('question:reveal', playerReveal(game, p, place));
  }
  io.to(hostRoom(game.pin)).emit('question:reveal', hostReveal(game));
  persistNow(game);
}

function closeRound(game) {
  const ranked = !['poll', 'draw'].includes(game.publicQuestion.type);
  game.rounds += 1;
  for (const p of game.participants.values()) {
    if (!p.hasAnswered && !isOnline(p)) continue;
    p.rounds += 1; // who was there, for fair team averages
    p.lastRound = game.currentQuestion;
    if (ranked && !p.hasAnswered) p.streak = 0; // letting the time run out ends a streak
  }
}

/** A name or a score changed while the results are up: redraw them for the host, without the fanfare. */
export function refreshResults(io, game) {
  if (game.status !== 'reveal') return;
  game.reveal = buildReveal(game);
  io.to(hostRoom(game.pin)).emit('reveal:update', hostReveal(game));
}

/** Nobody left to wait for: up with the results. A phone that has just dropped out is most likely on its way back. */
function revealIfEverybodyAnswered(io, game) {
  if (game.status !== 'question') return;
  const index = game.currentQuestion;
  const people = [...game.participants.values()];
  const online = people.filter(isOnline);
  if (!online.length || !online.every((p) => p.hasAnswered)) return;
  const patience = Math.max(...people.map((p) => (p.active && !p.hasAnswered ? p.offlineSince + STRAGGLER_MS - Date.now() : 0)));
  if (patience > 0) setTimeout(guarded(game, () => { if (game.currentQuestion === index) revealIfEverybodyAnswered(io, game); }), patience);
  else revealQuestion(io, game);
}

/** Somebody left while a question is open: do not make the whole room wait for them. */
export function playerDroppedOut(io, game) {
  if (game.status !== 'question') return;
  progressChanged(io, game);
  revealIfEverybodyAnswered(io, game);
}

const isRanked = (question) => question.type !== 'poll' && question.type !== 'draw';

/** What an answer is worth. Asked again when the host overrules the grading, so that both ways agree. */
function pointsFor(question, { correct, partial, responseMs, streakBefore, doubled }) {
  const points = calculateScore({
    type: question.type, correct, partial, responseMs, timeLimitSec: question.timeLimitSec, basePoints: question.points,
    streak: isRanked(question) && correct ? streakBefore : 0, multiplier: question.multiplier || 1,
  });
  if (doubled) return correct ? points * 2 : 0;
  return points;
}

export function submitAnswer(io, game, p, response) {
  const asked = response?.questionIndex;
  if (game.status !== 'question' || (Number.isInteger(asked) && asked !== game.currentQuestion)) throw new GameError('Time is up for that question', 'CLOSED');
  if (p.hasAnswered) return { ok: true, duplicate: true }; // a phone re-sending after a bad connection
  const question = game.quiz.questions[game.currentQuestion];
  if (question.type === 'slide') throw new GameError('There is nothing to answer here', 'CLOSED');
  const frozenMs = (p.frozenUntil || 0) - Date.now();
  if (frozenMs > 0) throw new GameError(`You are frozen for ${Math.ceil(frozenMs / 1000)}s`, 'FROZEN');

  const graded = gradeAnswer(question, response);
  // Measured from when the question really opened: extra time gives longer to answer, not a faster time.
  const responseMs = Math.max(0, Date.now() - game.opensAt);
  const streakBefore = p.streak;
  if (isRanked(question)) p.streak = graded.correct ? streakBefore + 1 : 0;
  const doubled = p.pendingDoubleOrNothing;
  p.pendingDoubleOrNothing = false;
  const pointsEarned = pointsFor(question, { ...graded, responseMs, streakBefore, doubled });
  p.score += pointsEarned;
  p.hasAnswered = true;
  const choiceIds = graded.choiceIds || [];
  game.answers.get(game.currentQuestion).set(p.id, {
    choiceId: choiceIds.length === 1 ? choiceIds[0] : null, choiceIds,
    text: graded.text || '', order: graded.order || [], matches: graded.matches || [],
    blanks: graded.blanks || [], blankResults: graded.blankResults || [], clicks: graded.clicks || [],
    classifications: graded.classifications || [], hits: graded.hits || [], strokes: graded.strokes || [],
    correct: graded.correct, partial: graded.partial, responseMs, pointsEarned, streakBefore, doubled,
  });
  progressChanged(io, game);
  revealIfEverybodyAnswered(io, game);
  return { ok: true, responseMs };
}

/** Extra Time card: moves the deadline for everybody. */
export function extendQuestion(io, game, ms) {
  const question = game.quiz.questions[game.currentQuestion];
  game.questionStartedAt += ms;
  const left = game.questionStartedAt + question.timeLimitSec * 1000 - Date.now();
  setTimer(game, Math.max(0, left), () => closeQuestion(io, game));
  return game.questionStartedAt;
}

/**
 * The host overrules the automatic grading of something that was typed, for everybody who typed it.
 * `blank` says which gap it was in, for fill-in questions.
 */
export function regradeTyped(io, game, { blank, text, correct }) {
  const question = game.quiz.questions[game.currentQuestion];
  const inBlank = question?.type === 'fillblank' && Number.isInteger(blank) && Boolean(question.blanks[blank]);
  if (game.status !== 'reveal' || !(inBlank || question?.type === 'typing')) throw new GameError('Answers can only be graded while the results are showing');
  const target = normaliseTyped(text, question.caseSensitive);
  for (const [pid, a] of game.answers.get(game.currentQuestion)) {
    const p = game.participants.get(pid);
    const [typed, was] = inBlank ? [a.blanks[blank], a.blankResults[blank]] : [a.text, a.correct];
    if (!p || was === correct || normaliseTyped(typed, question.caseSensitive) !== target) continue;
    if (inBlank) a.blankResults[blank] = correct;
    const partial = inBlank ? a.blankResults.filter(Boolean).length / question.blanks.length : Number(correct);
    Object.assign(a, { partial, correct: partial === 1 });
    const points = pointsFor(question, a);
    p.score = Math.max(0, p.score + points - a.pointsEarned); // some of them may have been stolen meanwhile
    p.streak = a.correct ? a.streakBefore + 1 : 0;
    a.pointsEarned = points;
  }
  refreshResults(io, game);
  for (const [p, place] of places(game)) {
    if (!isOnline(p)) continue;
    const { questionIndex, correct: right, partial, pointsEarned, totalScore, streak, placement } = playerReveal(game, p, place);
    io.to(p.socketId).emit('grade:update', { questionIndex, correct: right, partial, pointsEarned, totalScore, streak, placement });
  }
  persistSoon(game, 500);
}

export function finishGame(io, game) {
  if (game.status === 'finished') return;
  clearTimer(game);
  game.status = 'finished';
  game.finishedAt = Date.now();
  const results = finalResults(game);
  for (const [p, place] of places(game)) {
    if (isOnline(p)) io.to(p.socketId).emit('game:end', playerFinal(results, p, place));
  }
  io.to(hostRoom(game.pin)).emit('game:end', results);
  // The room already has its results; saving them must never hold the show up.
  game.savingResults = saveWithRetry(io, game).finally(() => { game.savingResults = null; });
}

/** Keeps trying for about an hour: the database may be away for longer than the closing ceremony. */
async function saveWithRetry(io, game) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await game.saving;
      if (!game.resultsSaved) await saveResults(game);
      game.resultsSaved = true;
      if (game.rounds > 0) await rewardAccounts(io, game);
      return;
    } catch (err) {
      console.error(`[game ${game.pin}] could not save results (attempt ${attempt} of ${SAVE_ATTEMPTS}):`, err.message);
      if (attempt === SAVE_ATTEMPTS) return;
      await new Promise((resolve) => { setTimeout(resolve, Math.min(60_000, attempt * 5_000)).unref(); });
    }
  }
}

async function saveResults(game) {
  // Written straight to the collection: building thousands of answer documents through the
  // model first would block the server, and every other running game with it, for a third of a second.
  const { ObjectId } = mongoose.Types;
  const people = competitors(game).map((p) => ({ p, _id: new ObjectId() }));
  const saved = new Map(people.map(({ p, _id }) => [p.id, _id]));
  const now = new Date();
  await Session.collection.updateOne({ _id: new ObjectId(game.sessionId) }, {
    $set: {
      status: 'finished', endedAt: now, updatedAt: now, currentQuestion: game.currentQuestion,
      participants: people.map(({ p, _id }) => ({
        _id, userId: p.userId ? new ObjectId(p.userId) : null, nickname: p.nickname, avatarSeed: p.avatarSeed,
        teamId: p.teamId, score: p.score, streak: p.streak,
      })),
      answers: [...game.answers].flatMap(([questionIndex, answers]) => [...answers]
        .filter(([pid]) => saved.has(pid))
        .map(([pid, { strokes, hits, blankResults, streakBefore, doubled, partial, correct, responseMs, pointsEarned, ...response }]) => (
          { participantId: saved.get(pid), questionIndex, response, correct, responseMs, pointsEarned }
        ))),
    },
    $unset: { live: 1 },
  });
  // A lobby that was closed again was not a play. And playing a quiz is no change to it, so its date stays.
  if (game.rounds > 0) await Quiz.updateOne({ _id: game.quiz._id }, { $inc: { playCount: 1 } }, { timestamps: false });
}

async function rewardAccounts(io, game) {
  const questions = game.quiz.questions.filter((q) => q.type !== 'slide').length;
  let failure = null; // one account that cannot be saved must not cost the others their XP
  for (const [p, place] of places(game)) {
    if (!p.userId || p.rewarded) continue;
    const correctAnswers = [...game.answers.values()].filter((answers) => answers.get(p.id)?.correct).length;
    const isWinner = place === 1 && p.score > 0;
    const xp = calculateXp({ correctAnswers, isWinner });
    const coins = isWinner ? 50 : 10;
    try {
      const user = await User.findById(p.userId);
      if (!user) continue;
      user.xp += xp;
      user.level = levelFromXp(user.xp);
      user.coins += coins;
      user.stats.gamesPlayed += 1;
      if (isWinner) user.stats.gamesWon += 1;
      user.stats.correctAnswers += correctAnswers;
      user.stats.totalAnswers += questions;
      await user.save();
      p.rewarded = true;
      if (isOnline(p)) io.to(p.socketId).emit('reward:granted', { xp, coins, level: user.level });
    } catch (err) { failure = err; }
  }
  if (failure) throw failure;
}
