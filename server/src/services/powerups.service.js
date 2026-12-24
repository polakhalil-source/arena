// Power-up cards. The server decides everything: a phone only says "play this card".
import { nanoid } from 'nanoid';
import { GameError, hostRoom, playerRoom } from './game/rooms.js';
import { isOnline } from './game/views.js';
import { extendQuestion } from './game/flow.js';

const COOLDOWN_MS = 1500;
const FREEZE_MS = 5000;
const EXTRA_TIME_MS = 10_000;
const HEIST_POINTS = 200;

export const POWER_CARDS = {
  extra_time: { name: 'Extra Time', desc: '10 more seconds on this question, for everybody', targetType: 'self' },
  fifty_fifty: { name: '50/50', desc: 'Hide two wrong choices (multiple choice only)', targetType: 'self' },
  shield: { name: 'Shield', desc: 'Block the next steal or freeze', targetType: 'self' },
  steal_points: { name: 'Heist', desc: 'Steal 200 points from the leader', targetType: 'leader' },
  freeze: { name: 'Freeze', desc: 'Freeze a player for 5 seconds', targetType: 'pick' },
  double_or_nothing: { name: 'Double or Nothing', desc: 'Next answer: twice the points, or none', targetType: 'self' },
};

// Random starting inventory: 3 cards per player
export function rollStartingCards() {
  const types = Object.keys(POWER_CARDS);
  return Array.from({ length: 3 }, () => ({ id: `pc_${nanoid(8)}`, type: types[Math.floor(Math.random() * types.length)] }));
}

const tell = (io, p, effect, extra) => { if (isOnline(p)) io.to(p.socketId).emit('power:effect', { effect, ...extra }); };
const tellHost = (io, game, cardType, message) => io.to(hostRoom(game.pin)).emit('power:broadcast', { cardType, message });

function useShield(target) {
  if (!(target.shields > 0)) return false;
  target.shields -= 1;
  return true;
}

/* Each effect either throws a GameError before changing anything, in which case the player
 * keeps the card, or applies itself and returns the message for the player who used it. */
const EFFECTS = {
  extra_time(io, game, p) {
    if (game.extraTimeUsed) throw new GameError('Extra time was already added to this question');
    game.extraTimeUsed = true;
    const change = { effect: 'extra_time', cardType: 'extra_time', startedAt: extendQuestion(io, game, EXTRA_TIME_MS), message: `${p.nickname} added 10 seconds` };
    io.to(playerRoom(game.pin)).except(p.socketId).emit('power:effect', change);
    io.to(hostRoom(game.pin)).emit('power:broadcast', change);
    return { message: '+10 seconds for everyone', startedAt: change.startedAt };
  },

  fifty_fifty(io, game, p) {
    if (p.halvedAt === game.currentQuestion) throw new GameError('You already used 50/50 on this question');
    const question = game.quiz.questions[game.currentQuestion];
    const wrong = question.type === 'mcq' ? question.choices.filter((c) => !c.correct) : [];
    // Always leave one wrong choice standing, otherwise the card hands over the answer.
    const hide = Math.min(2, wrong.length - 1);
    if (hide < 1) throw new GameError('50/50 needs a multiple choice question with at least 3 choices');
    p.halvedAt = game.currentQuestion;
    const hiddenChoiceIds = [...wrong].sort(() => Math.random() - 0.5).slice(0, hide).map((c) => c._id.toString());
    return { message: hide === 2 ? 'Two wrong choices hidden' : 'One wrong choice hidden', hiddenChoiceIds };
  },

  shield(io, game, p) {
    p.shields = (p.shields || 0) + 1;
    return { message: 'Shield up: the next attack is blocked' };
  },

  steal_points(io, game, p) {
    const [leader] = [...game.participants.values()].filter((x) => x !== p && x.score > 0).sort((a, b) => b.score - a.score);
    if (!leader) throw new GameError('Nobody else has points to steal yet');
    if (useShield(leader)) {
      tell(io, leader, 'shield_consumed', { shields: leader.shields, message: `Your shield blocked a heist by ${p.nickname}` });
      return { message: `${leader.nickname} had a shield` };
    }
    const amount = Math.min(HEIST_POINTS, leader.score);
    leader.score -= amount;
    p.score += amount;
    tell(io, leader, 'steal_points', { message: `${p.nickname} stole ${amount} points from you` });
    tellHost(io, game, 'steal_points', `${p.nickname} stole ${amount} points from ${leader.nickname}`);
    return { message: `You stole ${amount} points from ${leader.nickname}` };
  },

  freeze(io, game, p, targetId) {
    const target = game.participants.get(targetId);
    if (!target || target === p || !isOnline(target)) throw new GameError('That player cannot be frozen');
    if (target.hasAnswered) throw new GameError(`${target.nickname} has already answered`);
    if (useShield(target)) {
      tell(io, target, 'shield_consumed', { shields: target.shields, message: `Your shield blocked a freeze by ${p.nickname}` });
      return { message: `${target.nickname} had a shield` };
    }
    target.frozenUntil = Date.now() + FREEZE_MS;
    tell(io, target, 'freeze_target', { from: p.nickname, durationMs: FREEZE_MS });
    tellHost(io, game, 'freeze', `${p.nickname} froze ${target.nickname}`);
    return { message: `You froze ${target.nickname} for 5 seconds` };
  },

  double_or_nothing(io, game, p) {
    if (p.pendingDoubleOrNothing) throw new GameError('Double or Nothing is already armed');
    p.pendingDoubleOrNothing = true;
    return { message: 'Your next answer is worth double, or nothing' };
  },
};

export function playCard(io, game, p, cardId, targetId) {
  if (game.settings?.powerupsEnabled === false) throw new GameError('Power-ups are off in this game');
  if (game.status !== 'question' || game.publicQuestion.type === 'slide') throw new GameError('Wait for the next question to play a card');
  // The last call is on: what everybody had so far has been handed in.
  if (game.closing) throw new GameError('Time is up for this question');
  if (p.hasAnswered) throw new GameError('You already answered this question');
  if (Date.now() < p.powerupCooldownUntil) throw new GameError('One card at a time');
  const card = p.powerups.find((c) => c.id === cardId);
  if (!card) throw new GameError('You already used that card');

  const outcome = EFFECTS[card.type](io, game, p, targetId);
  p.powerups = p.powerups.filter((c) => c !== card);
  p.powerupCooldownUntil = Date.now() + COOLDOWN_MS;
  return { ok: true, cardType: card.type, ...outcome, powerups: p.powerups, shields: p.shields || 0, doubleNext: Boolean(p.pendingDoubleOrNothing) };
}
