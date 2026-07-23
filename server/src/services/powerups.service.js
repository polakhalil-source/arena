// Power-Up Card System: card definitions, activation, validation
// All effects are server-authoritative — clients send 'power:activate', server validates and applies.

const hostRoom = (pin) => `host:${pin}`;
const playerRoom = (pin) => `play:${pin}`;

export const POWER_CARDS = {
  extra_time: {
    name: 'Extra Time',
    icon: '⏰',
    desc: '+10 seconds on current question',
    cooldown: 0, // single-use card, no cooldown needed
    targetType: 'self',
    color: '#06b6d4',
  },
  fifty_fifty: {
    name: '50/50',
    icon: '✂️',
    desc: 'Hide two wrong choices (MCQ only)',
    cooldown: 0,
    targetType: 'self',
    requiresType: ['mcq', 'truefalse'],
    color: '#a855f7',
  },
  shield: {
    name: 'Shield',
    icon: '🛡️',
    desc: 'Block the next steal or freeze',
    cooldown: 0,
    targetType: 'self',
    color: '#10b981',
  },
  steal_points: {
    name: 'Heist',
    icon: '🥷',
    desc: 'Steal 200 points from the leader',
    cooldown: 0,
    targetType: 'leader',
    color: '#ef4444',
  },
  freeze: {
    name: 'Freeze',
    icon: '❄️',
    desc: 'Freeze a player for 5 seconds',
    cooldown: 0,
    targetType: 'pick', // requires target selection
    color: '#3b82f6',
  },
  double_or_nothing: {
    name: 'Double or Nothing',
    icon: '🎲',
    desc: 'Next answer: 2x points or 0',
    cooldown: 0,
    targetType: 'self',
    color: '#f59e0b',
  },
};

// Random starting inventory: 3 cards per player
export function rollStartingCards() {
  const types = Object.keys(POWER_CARDS);
  const result = [];
  for (let i = 0; i < 3; i += 1) {
    const t = types[Math.floor(Math.random() * types.length)];
    result.push({ id: `pc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}_${i}`, type: t });
  }
  return result;
}

/**
 * Validate that a player can activate a card.
 * Returns { ok, error?, card?, def? }
 */
export function validateActivation(game, participant, cardId, currentQuestion) {
  if (!participant) return { ok: false, error: 'Player not in game' };
  if (game.status !== 'question') return { ok: false, error: 'Wait for the next question to play a card' };
  const now = Date.now();
  if (participant.powerupCooldownUntil > now) {
    const wait = Math.ceil((participant.powerupCooldownUntil - now) / 1000);
    return { ok: false, error: `On cooldown (${wait}s)` };
  }
  const card = (participant.powerups || []).find((c) => c.id === cardId);
  if (!card) return { ok: false, error: 'Card not in your inventory' };
  const def = POWER_CARDS[card.type];
  if (!def) return { ok: false, error: 'Unknown card type' };
  if (def.requiresType && currentQuestion && !def.requiresType.includes(currentQuestion.type)) {
    return { ok: false, error: `${def.name} can only be used on ${def.requiresType.join('/')} questions` };
  }
  return { ok: true, card, def };
}

/**
 * Apply a power card's effect. Returns a result object describing what happened.
 */
export function applyPowerCard(io, game, participant, card, def, targetId) {
  // Remove the card from inventory
  participant.powerups = (participant.powerups || []).filter((c) => c.id !== card.id);
  // Brief global cooldown (1.5s) to prevent rapid-fire activation
  participant.powerupCooldownUntil = Date.now() + 1500;

  const result = { ok: true, cardType: card.type, by: participant.nickname, byAvatarId: participant.avatarId };

  if (card.type === 'extra_time') {
    // Add 10 seconds to current question by shifting questionStartedAt forward
    game.questionStartedAt += 10000;
    // Reschedule auto-reveal
    if (game.questionTimer) {
      clearTimeout(game.questionTimer);
    }
    const question = game.quiz.questions[game.currentQuestion];
    const elapsed = Date.now() - game.questionStartedAt;
    const remaining = Math.max(500, question.timeLimitSec * 1000 - elapsed + 500);
    // We import revealQuestion lazily to avoid circular import
    import('./game.service.js').then(({ revealQuestion }) => {
      game.questionTimer = setTimeout(() => revealQuestion(io, game), remaining);
    });
    io.to(playerRoom(game.pin)).emit('power:effect', { ...result, effect: 'extra_time', newStartedAt: game.questionStartedAt });
    io.to(hostRoom(game.pin)).emit('power:effect', { ...result, effect: 'extra_time', newStartedAt: game.questionStartedAt });
    result.message = '+10s for everyone!';
  } else if (card.type === 'fifty_fifty') {
    const question = game.quiz.questions[game.currentQuestion];
    if (!question || !['mcq', 'truefalse'].includes(question.type)) {
      result.ok = false; result.error = 'Not applicable to this question';
      return result;
    }
    const wrongChoices = question.choices.filter((c) => !c.correct);
    const shuffled = [...wrongChoices].sort(() => Math.random() - 0.5);
    const hideCount = Math.min(2, shuffled.length);
    const hiddenIds = shuffled.slice(0, hideCount).map((c) => c._id.toString());
    // Send only to the activating player
    if (participant.socketId) {
      io.to(participant.socketId).emit('power:effect', {
        ...result, effect: 'fifty_fifty', hiddenChoiceIds: hiddenIds, message: 'Two wrong choices hidden',
      });
    }
    result.message = 'Hid two wrong choices for you';
  } else if (card.type === 'shield') {
    participant.shields = (participant.shields || 0) + 1;
    if (participant.socketId) {
      io.to(participant.socketId).emit('power:effect', { ...result, effect: 'shield', message: 'Shield active!' });
    }
    // Notify others briefly
    io.to(hostRoom(game.pin)).emit('power:broadcast', { ...result, effect: 'shield' });
    result.message = 'Shield activated';
  } else if (card.type === 'steal_points') {
    // Find the highest-scoring OTHER player who isn't shielded
    const candidates = [...game.participants.values()]
      .filter((p) => p.id !== participant.id && p.score > 0)
      .sort((a, b) => b.score - a.score);
    let target = null;
    for (const c of candidates) {
      if ((c.shields || 0) > 0) {
        c.shields -= 1;
        if (c.socketId) {
          io.to(c.socketId).emit('power:effect', { ...result, effect: 'shield_consumed', from: participant.nickname, message: 'Your shield blocked a steal!' });
        }
        result.shielded = true;
        result.shieldedNickname = c.nickname;
        break;
      }
      target = c; break;
    }
    if (target) {
      const stolen = Math.min(200, target.score);
      target.score -= stolen;
      participant.score += stolen;
      io.to(playerRoom(game.pin)).emit('power:effect', {
        ...result, effect: 'steal_points', targetNickname: target.nickname, targetAvatarId: target.avatarId, amount: stolen,
      });
      io.to(hostRoom(game.pin)).emit('power:broadcast', {
        ...result, effect: 'steal_points', targetNickname: target.nickname, amount: stolen,
      });
      result.message = `Stole ${stolen} from ${target.nickname}!`;
    } else if (!result.shielded) {
      result.ok = false;
      result.error = 'No valid target — everyone is too poor or shielded';
      participant.powerups.push(card); // refund the card
      participant.powerupCooldownUntil = 0;
    }
  } else if (card.type === 'freeze') {
    const target = game.participants.get(targetId);
    if (!target || target.id === participant.id) {
      result.ok = false; result.error = 'Pick a valid target';
      participant.powerups.push(card);
      participant.powerupCooldownUntil = 0;
      return result;
    }
    if ((target.shields || 0) > 0) {
      target.shields -= 1;
      if (target.socketId) {
        io.to(target.socketId).emit('power:effect', { ...result, effect: 'shield_consumed', from: participant.nickname, message: 'Your shield blocked a freeze!' });
      }
      result.shielded = true;
    } else {
      target.frozenUntil = Date.now() + 5000;
      if (target.socketId) {
        io.to(target.socketId).emit('power:effect', {
          ...result, effect: 'freeze_target', from: participant.nickname, fromAvatarId: participant.avatarId, durationMs: 5000,
        });
      }
      io.to(hostRoom(game.pin)).emit('power:broadcast', {
        ...result, effect: 'freeze', targetNickname: target.nickname,
      });
    }
    result.message = `Froze ${target.nickname}`;
  } else if (card.type === 'double_or_nothing') {
    participant.pendingDoubleOrNothing = true;
    if (participant.socketId) {
      io.to(participant.socketId).emit('power:effect', { ...result, effect: 'double_or_nothing', message: '2x or 0x! No middle ground.' });
    }
    result.message = 'Double or nothing armed!';
  } else {
    result.ok = false; result.error = 'Card type not implemented';
    participant.powerups.push(card);
    participant.powerupCooldownUntil = 0;
  }
  return result;
}
