import mongoose from 'mongoose';
import { Session } from '../../models/Session.js';
import { Quiz } from '../../models/Quiz.js';
import { GameError } from './rooms.js';
import { restoreFromSnapshot } from './persist.js';

const QUIZ_WAIT_MS = 1500;

const games = new Map();
const loading = new Map();

export const GameStore = {
  get: (pin) => games.get(pin),
  set: (pin, game) => games.set(pin, game),
  delete: (pin) => games.delete(pin),
  all: () => [...games.values()],
};

export function createGame({ pin, sessionId, quiz, hostUserId, settings }) {
  const now = Date.now();
  return {
    pin, sessionId, quiz, hostUserId, settings,
    status: 'lobby',
    participants: new Map(),
    removed: new Set(), // the tokens of players the host sent away
    hostSockets: new Set(),
    currentQuestion: -1,
    opensAt: null,
    questionStartedAt: null,
    publicQuestion: null,
    answers: new Map(),
    reveal: null,
    extraTimeUsed: false,
    closing: null, // the last call for answers, while it is running
    rounds: 0, // questions played to their results, slides excluded
    scoresBefore: null, // everybody's points when the question on screen opened
    reactions: [],
    timer: null,
    phaseAt: 0,
    lastActiveAt: now,
    finishedAt: null,
  };
}

async function readGame(pin) {
  const session = await Session.findOne({ pin }).select('+live');
  if (!session) return null;
  if (['finished', 'cancelled'].includes(session.status)) throw new GameError('This game has already ended', 'ENDED');
  const quiz = await Quiz.findById(session.quiz);
  if (!quiz) return null;
  const game = createGame({
    pin: session.pin,
    sessionId: session._id.toString(),
    quiz: quiz.toObject(),
    hostUserId: session.host.toString(),
    settings: session.toObject().settings,
  });
  if (session.live) restoreFromSnapshot(game, session.live);
  games.set(pin, game);
  return game;
}

/** The host may have corrected the quiz while the room was filling up. Without an answer in time, the copy we have will do. */
export async function rereadQuiz(game) {
  if (game.status !== 'lobby' || mongoose.connection.readyState !== 1) return;
  const quiz = await Promise.race([
    Quiz.findById(game.quiz._id).catch(() => null),
    new Promise((resolve) => { setTimeout(resolve, QUIZ_WAIT_MS).unref(); }),
  ]);
  if (quiz?.questions.length && game.status === 'lobby') game.quiz = quiz.toObject();
}

/**
 * Returns the live game for a PIN, bringing it back from the database after a restart.
 * Everybody reconnects at the same moment then, so concurrent callers share one load:
 * separate loads would each build their own copy of the game and scatter the players.
 */
async function loadGame(rawPin) {
  const pin = typeof rawPin === 'string' ? rawPin.trim() : '';
  if (!/^\d{6}$/.test(pin)) return null;
  if (games.has(pin)) return games.get(pin);
  if (!loading.has(pin)) loading.set(pin, readGame(pin).finally(() => loading.delete(pin)));
  return loading.get(pin);
}

/** The game a phone asks for. One that hung up while it was being loaded must not get a seat: nobody would notice that it is empty. */
export async function gameFor(socket, pin) {
  const game = await loadGame(pin);
  if (!game) throw new GameError('Game not found', 'NOT_FOUND');
  if (!socket.connected) throw new GameError('The connection was lost', 'GONE');
  return game;
}
