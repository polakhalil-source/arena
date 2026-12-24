import mongoose from 'mongoose';
import { Session } from '../../models/Session.js';
import { buildReveal, publicQuestion } from './views.js';

/* A live game is saved at every phase change so a crash or redeploy in the middle of an
 * event costs at most the question that was on screen, not the whole game. */

const savedAnswer = ({ strokes, ...rest }) => rest;

/** A question that is still open is asked again after a restart, so what an answer to it has changed is left out. */
function savedPlayer(game, p) {
  const open = game.status === 'question' ? game.answers.get(game.currentQuestion)?.get(p.id) : undefined;
  return {
    id: p.id, tokens: [...p.tokens], userId: p.userId, nickname: p.nickname, avatarId: p.avatarId, teamId: p.teamId,
    score: open ? Math.max(0, p.score - open.pointsEarned) : p.score,
    streak: open ? open.streakBefore : p.streak,
    rounds: p.rounds, lastRound: p.lastRound, active: p.active,
    powerups: p.powerups, shields: p.shields, pendingDoubleOrNothing: p.pendingDoubleOrNothing || Boolean(open?.doubled),
  };
}

export function snapshot(game) {
  const live = {
    status: game.status, currentQuestion: game.currentQuestion, rounds: game.rounds,
    participants: [...game.participants.values()].map((p) => savedPlayer(game, p)),
  };
  const answers = game.answers.get(game.currentQuestion);
  if (game.status === 'reveal' && answers) live[`answers.${game.currentQuestion}`] = [...answers].map(([id, a]) => [id, savedAnswer(a)]);
  return live;
}

function snapshotUpdate(game) {
  const live = Object.entries(snapshot(game)).map(([key, value]) => [`live.${key}`, value]);
  return { $set: { status: game.status, currentQuestion: game.currentQuestion, ...Object.fromEntries(live) } };
}

export function persistNow(game) {
  clearTimeout(game.persistTimer);
  game.persistTimer = null;
  if (game.status === 'finished' || mongoose.connection.readyState !== 1) return Promise.resolve();
  game.dirty = true;
  if (!game.saving) {
    game.saving = (async () => {
      while (game.dirty) {
        game.dirty = false;
        try {
          await Session.updateOne({ _id: game.sessionId }, snapshotUpdate(game));
        } catch (err) {
          console.error(`[game ${game.pin}] could not save progress:`, err.message);
          return;
        }
      }
    })().finally(() => { game.saving = null; });
  }
  return game.saving;
}

/** For bursts such as a lobby filling up. */
export function persistSoon(game, delayMs = 1500) {
  if (game.persistTimer) return;
  game.persistTimer = setTimeout(() => persistNow(game), delayMs);
  game.persistTimer.unref?.();
}

export function restoreFromSnapshot(game, live) {
  const now = Date.now();
  game.rounds = live.rounds || 0;
  for (const p of live.participants || []) {
    game.participants.set(p.id, {
      rounds: 0, ...p,
      tokens: new Set(p.tokens || []),
      avatarSeed: p.avatarId,
      powerups: p.powerups || [],
      socketId: null, offlineSince: now, hasAnswered: false,
      powerupCooldownUntil: 0, frozenUntil: 0, lastReactAt: 0,
    });
  }
  for (const [index, list] of Object.entries(live.answers || {})) game.answers.set(Number(index), new Map(list));

  // Answers to a question that was still open are gone, so go back to the results before it:
  // the host presses Next and that question simply runs again.
  let index = live.currentQuestion ?? -1;
  if (live.status === 'question') index -= 1;
  while (game.quiz.questions[index]?.type === 'slide') index -= 1; // slides have no results screen
  const question = game.quiz.questions[index];
  if (!question) return; // nothing finished yet: everybody is back in the lobby
  if (!game.answers.has(index)) game.answers.set(index, new Map());
  game.status = 'reveal';
  game.currentQuestion = index;
  game.publicQuestion = publicQuestion(question, index, game.quiz.questions.length);
  game.reveal = buildReveal(game);
}
