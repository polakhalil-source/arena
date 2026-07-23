import {
  GameStore, loadGame, addParticipant, removeParticipantBySocket,
  submitAnswer, renameParticipant, setParticipantTeam, hostRoom, playerRoom, view,
} from '../services/game.service.js';
import { validateActivation, applyPowerCard, POWER_CARDS } from '../services/powerups.service.js';

export function registerPlayHandlers(io, socket) {
  socket.on('play:peek', async ({ pin }, ack) => {
    try {
      const game = await loadGame(pin);
      if (!game) return ack?.({ error: 'Session not found' });
      ack?.({
        ok: true,
        state: {
          status: game.status, quizTitle: game.quiz.title, coverColor: game.quiz.coverColor,
          teamMode: !!game.settings?.teamMode, teams: game.settings?.teams || [],
        },
        participants: view.participantsPublic(game),
        takenAvatars: view.takenAvatars(io, game),
      });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:join', async ({ pin, nickname, avatarId, teamId }, ack) => {
    try {
      const game = await loadGame(pin);
      if (!game) return ack?.({ error: 'Session not found' });
      // Check if this is a rejoin (existing player with disconnected socket)
      const cleanedLower = (nickname || '').trim().toLowerCase();
      const isRejoin = game.nicknameSet.has(cleanedLower) &&
        [...game.participants.values()].some((p) => p.nickname.toLowerCase() === cleanedLower && (!p.socketId || !io.sockets.sockets.has(p.socketId)));
      if (game.status !== 'lobby' && !game.settings?.allowLateJoin && !isRejoin) return ack?.({ error: 'Game already in progress' });
      const participant = await addParticipant(io, game, { nickname, socketId: socket.id, userId: socket.userId || null, avatarId, teamId });
      // Clear disconnected flag on rejoin
      participant.disconnected = false;
      socket.join(playerRoom(pin));
      socket.data.role = 'player';
      socket.data.pin = pin;
      socket.data.participantId = participant.id;
      const team = participant.teamId ? game.settings.teams.find((t) => t.id === participant.teamId) : null;
      // Build current state — include active question if mid-game
      const stateBase = {
        status: game.status, quizTitle: game.quiz.title, coverColor: game.quiz.coverColor,
        teamMode: !!game.settings?.teamMode, teams: game.settings?.teams || [],
      };
      let activeQuestion = null;
      if (game.status === 'question' && game.currentQuestion >= 0) {
        const q = game.quiz.questions[game.currentQuestion];
        activeQuestion = {
          question: view.sanitizeQuestionForPlayers(q, game.currentQuestion, game.quiz.questions.length),
          startedAt: game.questionStartedAt,
        };
      }
      ack?.({
        ok: true,
        rejoined: isRejoin,
        participant: {
          id: participant.id, nickname: participant.nickname,
          avatarSeed: participant.avatarSeed, avatarId: participant.avatarId,
          teamId: participant.teamId, score: participant.score || 0, streak: participant.streak || 0,
          team: team ? { id: team.id, name: team.name, color: team.color } : null,
        },
        state: stateBase,
        activeQuestion,
        powerups: participant.powerups || [],
        shields: participant.shields || 0,
        powerCardDefs: POWER_CARDS,
      });
      const update = { participants: view.participantsPublic(game), teams: game.settings?.teams || [] };
      io.to(hostRoom(pin)).emit('lobby:update', update);
      io.to(playerRoom(pin)).emit('lobby:update', update);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:react', ({ emoji }, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      const p = [...game.participants.values()].find((x) => x.socketId === socket.id);
      if (!p) return ack?.({ error: 'Not joined' });
      const allowed = ['😂', '😮', '😎', '🔥', '👏', '❤️', '😭', '🎉', '🤔', '💀'];
      const e = allowed.includes(emoji) ? emoji : '🎉';
      const burst = { emoji: e, nickname: p.nickname, avatarId: p.avatarId };
      io.to(hostRoom(pin)).emit('reaction:burst', burst);
      io.to(playerRoom(pin)).emit('reaction:burst', burst);
      ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:rename', (payload, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.status !== 'lobby') return ack?.({ error: 'You can only rename in the lobby' });
      const p = [...game.participants.values()].find((x) => x.socketId === socket.id);
      if (!p) return ack?.({ error: 'Not joined' });
      const res = renameParticipant(io, game, p.id, payload?.nickname);
      ack?.(res);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:team', ({ teamId } = {}, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      const p = [...game.participants.values()].find((x) => x.socketId === socket.id);
      if (!p) return ack?.({ error: 'Not joined' });
      const res = setParticipantTeam(io, game, p, teamId);
      ack?.(res);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:answer', (payload, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      const participant = [...game.participants.values()].find((p) => p.socketId === socket.id);
      if (!participant) return ack?.({ error: 'Not joined' });
      const result = submitAnswer(io, game, participant, payload || {});
      ack?.(result);
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('power:activate', ({ cardId, targetId } = {}, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      if (game.settings?.powerupsEnabled === false) return ack?.({ error: 'Power-ups are disabled in this game' });
      const participant = [...game.participants.values()].find((p) => p.socketId === socket.id);
      if (!participant) return ack?.({ error: 'Not joined' });
      const currentQuestion = game.quiz.questions[game.currentQuestion];
      const validation = validateActivation(game, participant, cardId, currentQuestion);
      if (!validation.ok) return ack?.({ error: validation.error });
      const result = applyPowerCard(io, game, participant, validation.card, validation.def, targetId);
      // Send updated inventory back to player
      ack?.({ ...result, powerups: participant.powerups || [] });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('power:inventory', (_, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (!game) return ack?.({ error: 'No active game' });
      const participant = [...game.participants.values()].find((p) => p.socketId === socket.id);
      if (!participant) return ack?.({ error: 'Not joined' });
      ack?.({ ok: true, powerups: participant.powerups || [], shields: participant.shields || 0 });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('play:leave', (_, ack) => {
    try {
      const pin = socket.data?.pin;
      const game = pin && GameStore.get(pin);
      if (game) {
        removeParticipantBySocket(game, socket.id);
        socket.leave(playerRoom(pin));
        const update = { participants: view.participantsPublic(game), teams: game.settings?.teams || [] };
        io.to(hostRoom(pin)).emit('lobby:update', update);
        io.to(playerRoom(pin)).emit('lobby:update', update);
      }
      socket.data.role = null; socket.data.pin = null;
      ack?.({ ok: true });
    } catch (err) { ack?.({ error: err.message }); }
  });

  socket.on('disconnect', () => {
    if (socket.data?.role !== 'player') return;
    const pin = socket.data.pin;
    const game = pin && GameStore.get(pin);
    if (!game) return;
    if (game.status === 'lobby') {
      // In lobby: fully remove (so they can rejoin fresh with a new score)
      const removed = removeParticipantBySocket(game, socket.id);
      if (removed) {
        const update = { participants: view.participantsPublic(game), teams: game.settings?.teams || [] };
        io.to(hostRoom(pin)).emit('lobby:update', update);
        io.to(playerRoom(pin)).emit('lobby:update', update);
      }
    } else {
      // Mid-game: keep participant data (score, streak, etc.) so they can rejoin with the same nickname
      const p = [...game.participants.values()].find((x) => x.socketId === socket.id);
      if (p) {
        p.socketId = null;
        p.disconnected = true;
        const update = { participants: view.participantsPublic(game), teams: game.settings?.teams || [] };
        io.to(hostRoom(pin)).emit('lobby:update', update);
      }
    }
  });
}
