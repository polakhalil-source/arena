import { Session } from '../models/Session.js';
import { Quiz } from '../models/Quiz.js';
import { User } from '../models/User.js';
import { calculateScore, calculateXp, levelFromXp, gradeAnswer, normaliseTyped } from '../utils/scoring.js';
import { checkNickname } from '../utils/nickname.js';
import { rollStartingCards } from './powerups.service.js';

const games = new Map();

export const GameStore = {
  get: (pin) => games.get(pin),
  set: (pin, game) => games.set(pin, game),
  delete: (pin) => games.delete(pin),
  all: () => [...games.values()],
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function commonBase(q, index, total) {
  return {
    index, total, type: q.type,
    prompt: q.prompt,
    imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
    timeLimitSec: q.timeLimitSec, points: q.points,
    multiplier: q.multiplier || 1, roundType: q.roundType || '',
    flashDurationSec: q.flashDurationSec || 0,
    slideContent: q.slideContent ? {
      text: q.slideContent.text || '',
      imageUrl: q.slideContent.imageUrl || '',
      autoplayDurationSec: q.slideContent.autoplayDurationSec || 0,
    } : { text: '', imageUrl: '', autoplayDurationSec: 0 },
  };
}

function sanitizeQuestionForPlayers(q, index, total) {
  const base = commonBase(q, index, total);
  if (q.type === 'typing') return { ...base, caseSensitive: q.caseSensitive };
  if (q.type === 'ordering') {
    return { ...base, items: shuffle(q.items.map((it) => ({ id: it._id.toString(), text: it.text, subtitle: it.subtitle || '' }))) };
  }
  if (q.type === 'match') {
    return {
      ...base,
      lefts: shuffle(q.pairs.map((p) => ({ id: p._id.toString(), text: p.left }))),
      rights: shuffle(q.pairs.map((p) => ({ id: p._id.toString(), text: p.right }))),
    };
  }
  if (q.type === 'fillblank') return { ...base, blankCount: q.blanks.length, caseSensitive: q.caseSensitive };
  if (q.type === 'hotspot') return { ...base, hotspotCount: q.hotspots.length };
  if (q.type === 'classify') {
    return {
      ...base,
      categories: q.categories.map((c) => ({ id: c._id.toString(), name: c.name })),
      classifyItems: shuffle(q.classifyItems.map((it) => ({ id: it._id.toString(), text: it.text }))),
    };
  }
  if (q.type === 'draw') return { ...base }; // nothing extra to send to player
  return { ...base, choices: q.choices.map((c) => ({ id: c._id.toString(), text: c.text })) };
}

// Host's view DURING the question phase. CRITICAL: this must NOT contain any
// correct-answer data — the host screen is typically projected to the room.
// Answers are only sent in the reveal payload (see revealQuestion).
function fullQuestionForHost(q, index, total) {
  const base = commonBase(q, index, total);
  if (q.type === 'typing') return { ...base, caseSensitive: q.caseSensitive };
  if (q.type === 'ordering') {
    // shuffle so the correct order is not leaked on the host screen
    return { ...base, items: shuffle(q.items.map((it) => ({ id: it._id.toString(), text: it.text, subtitle: it.subtitle || '' }))) };
  }
  if (q.type === 'match') {
    return {
      ...base,
      lefts: shuffle(q.pairs.map((p) => ({ id: p._id.toString(), text: p.left }))),
      rights: shuffle(q.pairs.map((p) => ({ id: p._id.toString(), text: p.right }))),
    };
  }
  if (q.type === 'fillblank') return { ...base, blankCount: q.blanks.length, caseSensitive: q.caseSensitive };
  if (q.type === 'hotspot') return { ...base, hotspotCount: q.hotspots.length }; // image only, no regions
  if (q.type === 'classify') {
    return {
      ...base,
      categories: q.categories.map((c) => ({ id: c._id.toString(), name: c.name })),
      classifyItems: shuffle(q.classifyItems.map((it) => ({ id: it._id.toString(), text: it.text }))), // no categoryId
    };
  }
  if (q.type === 'draw') return { ...base };
  // choices WITHOUT the correct flag
  return { ...base, choices: q.choices.map((c) => ({ id: c._id.toString(), text: c.text })) };
}


function participantsPublic(game) {
  return [...game.participants.values()].map((p) => ({
    id: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, avatarId: p.avatarId,
    teamId: p.teamId, score: p.score, streak: p.streak,
    disconnected: !p.socketId || p.disconnected === true,
  }));
}

function takenAvatars(io, game) {
  const taken = [];
  for (const p of game.participants.values()) {
    if (p.avatarId && (!p.socketId || io.sockets.sockets.has(p.socketId))) taken.push(p.avatarId);
  }
  return taken;
}

function leaderboard(game, limit = 50) {
  return [...game.participants.values()].sort((a, b) => b.score - a.score).slice(0, limit)
    .map((p) => ({ id: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, teamId: p.teamId, score: p.score, streak: p.streak }));
}

function teamLeaderboard(game) {
  if (!game.settings?.teamMode || !game.settings?.teams?.length) return [];
  const totals = new Map(game.settings.teams.map((t) => [t.id, { ...t, score: 0, rawScore: 0, members: 0 }]));
  for (const p of game.participants.values()) {
    if (!p.teamId || !totals.has(p.teamId)) continue;
    const entry = totals.get(p.teamId);
    entry.rawScore += p.score; entry.members += 1;
  }
  // Fair scoring for uneven teams: every team is normalized to the smallest
  // team's size (per-player average × min size), so headcount can't buy points.
  // Equal sizes → factor is 1 and score === rawScore.
  const sizes = [...totals.values()].filter((t) => t.members > 0).map((t) => t.members);
  const minSize = sizes.length ? Math.min(...sizes) : 0;
  for (const t of totals.values()) {
    t.score = t.members > 0 ? Math.round((t.rawScore / t.members) * minSize) : 0;
  }
  return [...totals.values()].sort((a, b) => b.score - a.score);
}

function placementOf(game, participantId) {
  const sorted = [...game.participants.values()].sort((a, b) => b.score - a.score);
  return sorted.findIndex((p) => p.id === participantId) + 1;
}

function pickTeamForNewPlayer(game) {
  if (!game.settings?.teamMode || !game.settings?.teams?.length) return null;
  const counts = new Map(game.settings.teams.map((t) => [t.id, 0]));
  for (const p of game.participants.values()) {
    if (p.teamId && counts.has(p.teamId)) counts.set(p.teamId, counts.get(p.teamId) + 1);
  }
  let best = null, bestCount = Infinity;
  for (const t of game.settings.teams) {
    const c = counts.get(t.id) || 0;
    if (c < bestCount) { bestCount = c; best = t.id; }
  }
  return best;
}

export async function loadGame(pin) {
  if (games.has(pin)) return games.get(pin);
  const session = await Session.findOne({ pin });
  if (!session) return null;
  const quiz = await Quiz.findById(session.quiz);
  if (!quiz) return null;
  const game = {
    pin: session.pin, sessionId: session._id.toString(), quiz,
    hostUserId: session.host.toString(), hostSocketId: null,
    participants: new Map(), nicknameSet: new Set(),
    currentQuestion: -1, questionStartedAt: null, questionTimer: null,
    answers: new Map(), status: 'lobby',
    settings: session.settings.toObject ? session.settings.toObject() : session.settings,
  };
  games.set(pin, game);
  return game;
}

function findParticipantBySocket(game, socketId) {
  for (const p of game.participants.values()) if (p.socketId === socketId) return p;
  return null;
}

export async function addParticipant(io, game, { nickname, socketId, userId = null, avatarId = null, teamId = null }) {
  const check = checkNickname(nickname);
  if (!check.ok) throw new Error(check.reason);
  const cleaned = check.name;
  const existingBySocket = findParticipantBySocket(game, socketId);
  if (existingBySocket && existingBySocket.nickname.toLowerCase() === cleaned.toLowerCase()) return existingBySocket;
  if (existingBySocket) {
    game.participants.delete(existingBySocket.id);
    game.nicknameSet.delete(existingBySocket.nickname.toLowerCase());
  }
  if (game.nicknameSet.has(cleaned.toLowerCase())) {
    const stale = [...game.participants.values()].find((p) => p.nickname.toLowerCase() === cleaned.toLowerCase());
    const stillAround = stale?.socketId && io.sockets.sockets.has(stale.socketId);
    // In lobby: don't allow taking over an active connection (anti-impersonation)
    if (game.status === 'lobby' && stillAround) {
      throw new Error('That nickname is taken in this room');
    }
    // Mid-game OR old socket is gone: allow rejoin (preserve score/streak)
    if (stale) {
      const oldSocketId = stale.socketId;
      // Update to new socket FIRST to avoid the old disconnect handler removing this player
      stale.socketId = socketId;
      stale.userId = userId || stale.userId || null;
      stale.disconnected = false;
      if (avatarId) { stale.avatarId = avatarId; stale.avatarSeed = avatarId; }
      // Now force-disconnect old socket if still around
      if (stillAround && oldSocketId) {
        try {
          const oldSocket = io.sockets.sockets.get(oldSocketId);
          if (oldSocket) {
            oldSocket.emit('player:replaced', { reason: 'You rejoined from a new device or tab' });
            oldSocket.disconnect(true);
          }
        } catch (e) { /* ignore */ }
      }
      return stale;
    }
  }
  // real-time avatar locking: reject if another connected player holds this avatar
  if (avatarId) {
    const clash = [...game.participants.values()].find(
      (p) => p.avatarId === avatarId && p.socketId !== socketId && io.sockets.sockets.has(p.socketId)
    );
    if (clash) throw new Error('That avatar is already taken — pick another');
  }
  const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  // Player-chosen team wins if it exists; otherwise auto-balance onto the smallest team
  const chosenTeamValid = teamId && game.settings?.teamMode && game.settings?.teams?.some((t) => t.id === teamId);
  const assignedTeamId = chosenTeamValid ? teamId : pickTeamForNewPlayer(game);
  const seed = avatarId || Math.random().toString(36).slice(2, 10);
  const powerupsOn = game.settings?.powerupsEnabled !== false;
  const participant = {
    id, socketId, userId, nickname: cleaned,
    avatarId: avatarId || seed, avatarSeed: seed,
    teamId: assignedTeamId, score: 0, streak: 0, hasAnswered: false,
    powerups: powerupsOn ? rollStartingCards() : [], shields: 0, pendingDoubleOrNothing: false,
    powerupCooldownUntil: 0, frozenUntil: 0,
  };
  game.participants.set(id, participant);
  game.nicknameSet.add(cleaned.toLowerCase());
  return participant;
}

// Host force-rename (or approve a requested rename).
export function renameParticipant(io, game, participantId, newNickname) {
  const p = game.participants.get(participantId);
  if (!p) return { error: 'Player not found' };
  const check = checkNickname(newNickname);
  if (!check.ok) return { error: check.reason };
  const lower = check.name.toLowerCase();
  if (lower !== p.nickname.toLowerCase() && game.nicknameSet.has(lower)) return { error: 'Nickname already taken' };
  game.nicknameSet.delete(p.nickname.toLowerCase());
  p.nickname = check.name;
  game.nicknameSet.add(lower);
  if (p.socketId) io.to(p.socketId).emit('player:renamed', { nickname: p.nickname });
  const update = { participants: participantsPublic(game), teams: game.settings?.teams || [] };
  io.to(hostRoom(game.pin)).emit('lobby:update', update);
  io.to(playerRoom(game.pin)).emit('lobby:update', update);
  return { ok: true };
}

// Player picks (or switches) their own team. Lobby only, so scores stay fair.
export function setParticipantTeam(io, game, participant, teamId) {
  if (!game.settings?.teamMode || !game.settings?.teams?.length) return { error: 'This game has no teams' };
  if (game.status !== 'lobby') return { error: 'You can only switch teams in the lobby' };
  const team = game.settings.teams.find((t) => t.id === teamId);
  if (!team) return { error: 'Team not found' };
  participant.teamId = team.id;
  const update = { participants: participantsPublic(game), teams: game.settings.teams };
  io.to(hostRoom(game.pin)).emit('lobby:update', update);
  io.to(playerRoom(game.pin)).emit('lobby:update', update);
  return { ok: true, team: { id: team.id, name: team.name, color: team.color } };
}

// Host drags a player onto another team card. Lobby only, like setParticipantTeam.
export function assignTeamByHost(io, game, participantId, teamId) {
  if (!game.settings?.teamMode || !game.settings?.teams?.length) return { error: 'This game has no teams' };
  if (game.status !== 'lobby') return { error: 'Teams can only be changed in the lobby' };
  const p = game.participants.get(participantId);
  if (!p) return { error: 'Player not found' };
  const team = game.settings.teams.find((t) => t.id === teamId);
  if (!team) return { error: 'Team not found' };
  const publicTeam = { id: team.id, name: team.name, color: team.color };
  if (p.teamId === team.id) return { ok: true, team: publicTeam };
  p.teamId = team.id;
  if (p.socketId) io.to(p.socketId).emit('player:teamChanged', { team: publicTeam });
  const update = { participants: participantsPublic(game), teams: game.settings.teams };
  io.to(hostRoom(game.pin)).emit('lobby:update', update);
  io.to(playerRoom(game.pin)).emit('lobby:update', update);
  return { ok: true, team: publicTeam };
}

export function removeParticipantBySocket(game, socketId) {
  for (const p of game.participants.values()) {
    if (p.socketId === socketId) {
      game.participants.delete(p.id);
      game.nicknameSet.delete(p.nickname.toLowerCase());
      return p;
    }
  }
  return null;
}

export async function startGame(io, game) {
  if (game.status !== 'lobby') return;
  if (game.participants.size === 0) throw new Error('Cannot start with no players');
  await advanceQuestion(io, game);
}

export async function advanceQuestion(io, game) {
  if (game.questionTimer) { clearTimeout(game.questionTimer); game.questionTimer = null; }
  const nextIndex = game.currentQuestion + 1;
  if (nextIndex >= game.quiz.questions.length) return finishGame(io, game);
  for (const p of game.participants.values()) p.hasAnswered = false;
  game.currentQuestion = nextIndex;
  game.questionStartedAt = Date.now();
  game.status = 'question';
  game.answers.set(nextIndex, new Map());
  const question = game.quiz.questions[nextIndex];
  const total = game.quiz.questions.length;
  io.to(playerRoom(game.pin)).emit('question:start', {
    question: sanitizeQuestionForPlayers(question, nextIndex, total),
    startedAt: game.questionStartedAt,
  });
  io.to(hostRoom(game.pin)).emit('question:start', {
    question: fullQuestionForHost(question, nextIndex, total),
    startedAt: game.questionStartedAt,
    answeredCount: 0, totalParticipants: game.participants.size,
  });
  // Slide cards: no reveal phase, no leaderboard — go directly to next question
  if (question.type === 'slide') {
    const autoplayMs = (question.slideContent?.autoplayDurationSec || 0) * 1000;
    if (autoplayMs > 0) {
      game.questionTimer = setTimeout(() => advanceQuestion(io, game), autoplayMs);
    }
    return;
  }
  game.questionTimer = setTimeout(() => revealQuestion(io, game), question.timeLimitSec * 1000 + 500);
}

export function revealQuestion(io, game) {
  if (game.status !== 'question') return;
  if (game.questionTimer) { clearTimeout(game.questionTimer); game.questionTimer = null; }
  const question = game.quiz.questions[game.currentQuestion];

  // Slide cards: NO reveal phase, NO leaderboard — go directly to next question
  if (question.type === 'slide') {
    return advanceQuestion(io, game);
  }

  game.status = 'reveal';
  const answersForQ = game.answers.get(game.currentQuestion) || new Map();

  const breakdown = {};
  let answerers = null; // { [choiceId]: [{ nickname, avatarSeed, teamId }] } — who picked each answer
  if (['mcq', 'truefalse', 'multi', 'poll'].includes(question.type)) {
    answerers = {};
    for (const c of question.choices) { breakdown[c._id.toString()] = 0; answerers[c._id.toString()] = []; }
    for (const [pid, a] of answersForQ.entries()) {
      const p = game.participants.get(pid);
      const picks = a.choiceIds || (a.choiceId ? [a.choiceId] : []);
      for (const id of picks) {
        if (breakdown[id] !== undefined) breakdown[id] += 1;
        if (p && answerers[id] && answerers[id].length < 40) {
          answerers[id].push({ nickname: p.nickname, avatarSeed: p.avatarSeed, teamId: p.teamId });
        }
      }
    }
  } else if (question.type === 'typing') {
    const groups = new Map();
    const acceptedSet = new Set((question.acceptedAnswers || []).map((a) => normaliseTyped(a, question.caseSensitive)));
    for (const [pid, a] of answersForQ.entries()) {
      const p = game.participants.get(pid);
      const t = (a.text || '').trim();
      if (!t) continue;
      if (!groups.has(t)) groups.set(t, { text: t, count: 0, avatars: [], correct: !!a.correct });
      const g = groups.get(t);
      g.count += 1;
      g.correct = !!a.correct; // reflect current (auto or manually overridden) state
      if (p && g.avatars.length < 12) g.avatars.push({ nickname: p.nickname, avatarSeed: p.avatarSeed });
    }
    // mark texts that match the accepted list even if nobody got grouped differently
    for (const g of groups.values()) {
      if (acceptedSet.has(normaliseTyped(g.text, question.caseSensitive))) g.correct = true;
    }
    breakdown.typed = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 10);
  } else if (['ordering', 'match', 'fillblank', 'hotspot', 'classify'].includes(question.type)) {
    let perfect = 0, totalPartial = 0;
    for (const a of answersForQ.values()) {
      if (a.partial === 1) perfect += 1;
      totalPartial += a.partial || 0;
    }
    breakdown.partial = {
      perfectCount: perfect,
      averagePartial: answersForQ.size > 0 ? totalPartial / answersForQ.size : 0,
      submittedCount: answersForQ.size,
    };
  } else if (question.type === 'draw') {
    breakdown.draw = { submittedCount: answersForQ.size, totalParticipants: game.participants.size };
  }

  let correctMeta = {};
  if (question.type === 'typing') correctMeta = { acceptedAnswers: question.acceptedAnswers || [] };
  else if (question.type === 'ordering') correctMeta = { correctOrder: question.items.map((it) => ({ id: it._id.toString(), text: it.text, subtitle: it.subtitle || '' })) };
  else if (question.type === 'match') correctMeta = { correctPairs: question.pairs.map((p) => ({ id: p._id.toString(), left: p.left, right: p.right })) };
  else if (question.type === 'fillblank') correctMeta = { blanks: question.blanks.map((b) => ({ id: b._id.toString(), acceptedAnswers: b.acceptedAnswers || [] })) };
  else if (question.type === 'hotspot') correctMeta = { hotspots: question.hotspots.map((h) => ({ id: h._id.toString(), label: h.label, x: h.x, y: h.y, w: h.w, h: h.h })) };
  else if (question.type === 'classify') {
    const cats = question.categories.map((c) => ({ id: c._id.toString(), name: c.name }));
    correctMeta = {
      categories: cats,
      classifyItems: question.classifyItems.map((it) => ({ id: it._id.toString(), text: it.text, categoryId: cats[it.categoryIdx]?.id })),
    };
  } else if (question.type === 'poll') correctMeta = { isPoll: true };
  else if (question.type === 'draw') correctMeta = { isDraw: true };
  else correctMeta = { correctChoiceIds: question.choices.filter((c) => c.correct).map((c) => c._id.toString()) };

  // Build drawings gallery for draw questions
  let drawings = null;
  if (question.type === 'draw') {
    drawings = [];
    for (const [pid, a] of answersForQ.entries()) {
      const p = game.participants.get(pid);
      if (!p || !a.strokes || a.strokes.length === 0) continue;
      drawings.push({
        participantId: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed,
        teamId: p.teamId, strokes: a.strokes,
      });
    }
  }

  // Fastest correct responder this question (skip poll/draw — no "correct" race)
  let fastest = null;
  if (!['poll', 'draw'].includes(question.type)) {
    let best = Infinity;
    for (const [pid, a] of answersForQ.entries()) {
      if (a.correct && a.responseMs < best) {
        const p = game.participants.get(pid);
        if (!p) continue;
        best = a.responseMs;
        fastest = { participantId: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, responseMs: a.responseMs };
      }
    }
  }

  for (const p of game.participants.values()) {
    const a = answersForQ.get(p.id);
    const payload = {
      questionIndex: game.currentQuestion, type: question.type,
      ...correctMeta,
      yourResponse: a ? {
        choiceId: a.choiceId, choiceIds: a.choiceIds, text: a.text,
        order: a.order, matches: a.matches, blanks: a.blanks,
        clicks: a.clicks, classifications: a.classifications, strokes: a.strokes,
      } : null,
      correct: a?.correct ?? false, partial: a?.partial ?? 0,
      pointsEarned: a?.pointsEarned ?? 0, totalScore: p.score, streak: p.streak,
      placement: placementOf(game, p.id),
      isFastest: fastest?.participantId === p.id,
    };
    if (p.socketId) io.to(p.socketId).emit('question:reveal', payload);
  }

  io.to(hostRoom(game.pin)).emit('question:reveal', {
    questionIndex: game.currentQuestion, type: question.type,
    ...correctMeta, breakdown, drawings, answerers, fastest,
    leaderboard: leaderboard(game, 20),
    teamLeaderboard: teamLeaderboard(game),
  });
}

export function submitAnswer(io, game, participant, response) {
  if (game.status !== 'question') return { error: 'No active question' };
  if (participant.hasAnswered) return { error: 'Already answered' };
  // Freeze check
  if (participant.frozenUntil && participant.frozenUntil > Date.now()) {
    const remainingMs = participant.frozenUntil - Date.now();
    return { error: `Frozen for ${Math.ceil(remainingMs / 1000)} more second(s)` };
  }
  const qIndex = game.currentQuestion;
  const question = game.quiz.questions[qIndex];
  const graded = gradeAnswer(question, response);
  const responseMs = Date.now() - game.questionStartedAt;
  const prevStreak = participant.streak;
  if (question.type !== 'poll' && question.type !== 'draw') {
    participant.streak = graded.correct ? prevStreak + 1 : 0;
  }
  let pointsEarned = calculateScore({
    type: question.type, correct: graded.correct, partial: graded.partial,
    responseMs, timeLimitSec: question.timeLimitSec, basePoints: question.points,
    streak: (question.type === 'poll' || question.type === 'draw') ? 0 : graded.correct ? prevStreak : 0,
    multiplier: question.multiplier || 1,
  });
  // Double-or-nothing: doubles points if correct, zeros them if not
  if (participant.pendingDoubleOrNothing) {
    participant.pendingDoubleOrNothing = false;
    if (graded.correct) pointsEarned *= 2;
    else pointsEarned = 0;
  }
  participant.score += pointsEarned;
  participant.hasAnswered = true;
  game.answers.get(qIndex).set(participant.id, {
    choiceId: graded.choiceIds?.length === 1 ? graded.choiceIds[0] : null,
    choiceIds: graded.choiceIds || [],
    text: graded.text || '', order: graded.order || [],
    matches: graded.matches || [], blanks: graded.blanks || [],
    clicks: graded.clicks || [], classifications: graded.classifications || [],
    strokes: graded.strokes || [],
    correct: graded.correct, partial: graded.partial, responseMs, pointsEarned,
  });
  const answered = [...game.participants.values()].filter((p) => p.hasAnswered).length;
  io.to(hostRoom(game.pin)).emit('question:progress', {
    questionIndex: qIndex, answeredCount: answered, totalParticipants: game.participants.size,
  });
  if (answered >= game.participants.size && game.participants.size > 0) revealQuestion(io, game);
  return { ok: true, responseMs };
}

// Host manually marks a typed answer correct/wrong during reveal. Re-scores all
// players who submitted that (normalized) text, then broadcasts updated standings.
export function regradeTyping(io, game, { text, correct }) {
  if (game.status !== 'reveal') return { error: 'You can only grade answers during the reveal' };
  const qIndex = game.currentQuestion;
  const question = game.quiz.questions[qIndex];
  if (!question || question.type !== 'typing') return { error: 'Not a typing question' };
  const answersForQ = game.answers.get(qIndex);
  if (!answersForQ) return { error: 'No answers to grade' };

  const target = normaliseTyped(text, question.caseSensitive);
  for (const [pid, a] of answersForQ.entries()) {
    if (normaliseTyped(a.text, question.caseSensitive) !== target) continue;
    const p = game.participants.get(pid);
    if (!p) continue;
    if (correct && !a.correct) {
      const pts = calculateScore({ type: 'typing', correct: true, partial: 1, responseMs: a.responseMs, timeLimitSec: question.timeLimitSec, basePoints: question.points, streak: 0, multiplier: question.multiplier || 1 });
      p.score += pts - (a.pointsEarned || 0);
      a.correct = true; a.partial = 1; a.pointsEarned = pts;
    } else if (!correct && a.correct) {
      p.score -= (a.pointsEarned || 0);
      a.correct = false; a.partial = 0; a.pointsEarned = 0;
    }
  }

  // which display-texts are currently considered correct
  const correctTexts = [];
  const seen = new Set();
  for (const a of answersForQ.values()) {
    const disp = (a.text || '').trim();
    if (!disp || seen.has(disp)) continue;
    seen.add(disp);
    if (a.correct) correctTexts.push(disp);
  }

  // push each player their updated standing
  for (const p of game.participants.values()) {
    const a = answersForQ.get(p.id);
    if (p.socketId) {
      io.to(p.socketId).emit('grade:update', {
        questionIndex: qIndex,
        correct: a?.correct ?? false,
        pointsEarned: a?.pointsEarned ?? 0,
        totalScore: p.score,
        placement: placementOf(game, p.id),
      });
    }
  }
  io.to(hostRoom(game.pin)).emit('grade:update', {
    questionIndex: qIndex,
    correctTexts,
    leaderboard: leaderboard(game, 20),
    teamLeaderboard: teamLeaderboard(game),
  });
  return { ok: true };
}

export async function finishGame(io, game) {
  if (game.questionTimer) { clearTimeout(game.questionTimer); game.questionTimer = null; }
  game.status = 'finished';
  const finalBoard = leaderboard(game, 100);
  const teams = teamLeaderboard(game);
  const payload = { leaderboard: finalBoard, teamLeaderboard: teams, teamMode: !!game.settings?.teamMode };
  io.to(playerRoom(game.pin)).emit('game:end', payload);
  io.to(hostRoom(game.pin)).emit('game:end', payload);
  try {
    const session = await Session.findById(game.sessionId);
    if (session) {
      session.status = 'finished';
      session.endedAt = new Date();
      session.currentQuestion = game.currentQuestion;
      session.participants = [...game.participants.values()].map((p) => ({
        userId: p.userId || null, nickname: p.nickname, avatarSeed: p.avatarSeed,
        teamId: p.teamId, score: p.score, streak: p.streak,
      }));
      session.answers = [];
      for (const [qIndex, perPlayer] of game.answers.entries()) {
        for (const [pid, a] of perPlayer.entries()) {
          const memP = game.participants.get(pid);
          if (!memP) continue;
          const sp = session.participants.find((s) => s.nickname === memP.nickname);
          if (!sp) continue;
          session.answers.push({
            participantId: sp._id, questionIndex: qIndex,
            response: {
              choiceId: a.choiceId, choiceIds: a.choiceIds, text: a.text,
              order: a.order, matches: a.matches, blanks: a.blanks,
              clicks: a.clicks, classifications: a.classifications,
              // skip strokes in persistence to keep session docs reasonable
            },
            correct: a.correct, responseMs: a.responseMs, pointsEarned: a.pointsEarned,
          });
        }
      }
      await session.save();
      await Quiz.findByIdAndUpdate(game.quiz._id, { $inc: { playCount: 1 } });
    }
    const winnerId = finalBoard[0]?.id;
    for (const p of game.participants.values()) {
      if (!p.userId) continue;
      let correctAnswers = 0;
      for (const perPlayer of game.answers.values()) {
        const a = perPlayer.get(p.id);
        if (a?.correct) correctAnswers += 1;
      }
      const isWinner = winnerId === p.id;
      const xpGain = calculateXp({ correctAnswers, isWinner });
      const user = await User.findById(p.userId);
      if (!user) continue;
      user.xp += xpGain;
      user.level = levelFromXp(user.xp);
      user.coins += isWinner ? 50 : 10;
      user.stats.gamesPlayed += 1;
      if (isWinner) user.stats.gamesWon += 1;
      user.stats.correctAnswers += correctAnswers;
      user.stats.totalAnswers += game.quiz.questions.length;
      await user.save();
      if (p.socketId) io.to(p.socketId).emit('reward:granted', { xp: xpGain, coins: isWinner ? 50 : 10, level: user.level });
    }
  } catch (err) { console.error('[finishGame] persistence error', err); }
  setTimeout(() => GameStore.delete(game.pin), 5 * 60 * 1000);
}

export const hostRoom = (pin) => `host:${pin}`;
export const playerRoom = (pin) => `play:${pin}`;
export const view = { participantsPublic, leaderboard, teamLeaderboard, takenAvatars, sanitizeQuestionForPlayers };
