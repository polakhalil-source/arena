import {
  GameStore, loadGame, startGame, advanceQuestion, revealQuestion,
  finishGame, regradeTyping, renameParticipant, assignTeamByHost, hostRoom, playerRoom, view,
} from '../services/game.service.js';
import { verifyAccess } from '../utils/jwt.js';

// Answer-free host view for reconnect mid-question (mirrors fullQuestionForHost).
function buildHostPayload(q, index, total) {
  const base = {
    index, total, type: q.type, prompt: q.prompt,
    imageUrl: q.imageUrl || '', audioUrl: q.audioUrl || '', videoUrl: q.videoUrl || '',
    timeLimitSec: q.timeLimitSec, points: q.points,
  };
  const shuf = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (q.type === 'typing') return { ...base, caseSensitive: q.caseSensitive };
  if (q.type === 'ordering') return { ...base, items: shuf(q.items.map((it) => ({ id: it._id.toString(), text: it.text, subtitle: it.subtitle || '' }))) };
  if (q.type === 'match') {
    return {
      ...base,
      lefts: shuf(q.pairs.map((p) => ({ id: p._id.toString(), text: p.left }))),
      rights: shuf(q.pairs.map((p) => ({ id: p._id.toString(), text: p.right }))),
    };
  }
  if (q.type === 'fillblank') return { ...base, blankCount: q.blanks.length, caseSensitive: q.caseSensitive };
  if (q.type === 'hotspot') return { ...base, hotspotCount: q.hotspots.length };
  if (q.type === 'classify') {
    return {
      ...base,
      categories: q.categories.map((c) => ({ id: c._id.toString(), name: c.name })),
      classifyItems: shuf(q.classifyItems.map((it) => ({ id: it._id.toString(), text: it.text }))),
    };
  }
  if (q.type === 'draw') return { ...base };
  return { ...base, choices: q.choices.map((c) => ({ id: c._id.toString(), text: c.text })) };
}

export function registerHostHandlers(io, socket) {
  socket.on('host:join', async ({ pin, token }, ack) => {
    try {
      // The handshake token may be stale (expired, or the socket connected
      // before login). Accept a fresh token with the join itself.
      if (token) {
        try {
          const payload = verifyAccess(token);
          socket.userId = payload.sub;
          socket.username = payload.username;
        } catch { /* fall through to the handshake identity, if any */ }
      }
      if (!socket.userId) return ack?.({ error: 'Authentication required to host' });
      const game = await loadGame(pin);
      if (!game) return ack?.({ error: 'Session not found' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host of this session' });
      game.hostSocketId = socket.id;
      socket.join(hostRoom(pin));
      socket.data.role = 'host'; socket.data.pin = pin;
      ack?.({
        ok: true,
        state: {
          pin: game.pin, status: game.status,
          quiz: { title: game.quiz.title, coverColor: game.quiz.coverColor, questionCount: game.quiz.questions.length },
          settings: game.settings, currentQuestion: game.currentQuestion,
          participants: view.participantsPublic(game),
        },
      });
      if (game.status === 'question' && game.currentQuestion >= 0) {
        const q = game.quiz.questions[game.currentQuestion];
        socket.emit('question:start', {
          question: buildHostPayload(q, game.currentQuestion, game.quiz.questions.length),
          startedAt: game.questionStartedAt,
          answeredCount: [...game.participants.values()].filter((p) => p.hasAnswered).length,
          totalParticipants: game.participants.size,
        });
      }
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:start', async (_, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      await startGame(io, game); ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:next', async (_, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      await advanceQuestion(io, game); ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:reveal', (_, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      revealQuestion(io, game); ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:gradeTyping', ({ text, correct }, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      if (typeof text !== 'string') return ack?.({ error: 'Invalid answer text' });
      const res = regradeTyping(io, game, { text, correct: !!correct });
      ack?.(res);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:rename', ({ participantId, nickname }, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      const res = renameParticipant(io, game, participantId, nickname);
      ack?.(res);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:assignTeam', ({ participantId, teamId } = {}, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      const res = assignTeamByHost(io, game, participantId, teamId);
      ack?.(res);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:end', async (_, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      await finishGame(io, game); ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('host:kick', ({ participantId }, ack) => {
    try {
      const pin = socket.data?.pin; const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.hostUserId !== socket.userId) return ack?.({ error: 'Not the host' });
      const p = game.participants.get(participantId);
      if (!p) return ack?.({ error: 'Participant not found' });
      game.participants.delete(participantId);
      game.nicknameSet.delete(p.nickname.toLowerCase());
      if (p.socketId) {
        io.to(p.socketId).emit('player:kicked', { reason: 'Removed by host' });
        io.sockets.sockets.get(p.socketId)?.leave(playerRoom(pin));
      }
      const update = { participants: view.participantsPublic(game), teams: game.settings?.teams || [] };
      io.to(hostRoom(pin)).emit('lobby:update', update);
      io.to(playerRoom(pin)).emit('lobby:update', update);
      ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('disconnect', () => {
    if (socket.data?.role !== 'host') return;
    const pin = socket.data.pin;
    const game = pin && GameStore.get(pin);
    if (game && game.hostSocketId === socket.id) game.hostSocketId = null;
  });
}
