import { GameError, GameStore, addReaction, flow, gameFor, peekRoom, people, playerRoom, takenAvatars, view } from '../services/game.service.js';
import { POWER_CARDS, playCard } from '../services/powerups.service.js';
import { userIdFrom } from '../utils/jwt.js';
import { safeOn } from './safe-on.js';

const REACTIONS = ['😂', '😮', '😎', '🔥', '👏', '❤️', '😭', '🎉', '🤔', '💀'];
const REACT_EVERY_MS = 500;

export function registerPlayHandlers(io, socket) {
  /** The game and player behind this socket. */
  const me = () => {
    const game = GameStore.get(socket.data.playPin);
    const p = game && people.findBySocket(game, socket.id);
    if (!p) throw new GameError('You are not in this game any more', 'NOT_JOINED');
    return { game, p };
  };

  const stopPeeking = () => {
    if (socket.data.peekPin) socket.leave(peekRoom(socket.data.peekPin));
    socket.data.peekPin = null;
  };

  const leaveGame = () => {
    const game = GameStore.get(socket.data.playPin);
    socket.data.playPin = null;
    if (!game) return;
    socket.leave(playerRoom(game.pin));
    const p = people.findBySocket(game, socket.id);
    if (p) people.playerLeft(io, game, p);
  };

  // Somebody is choosing a name, avatar or team: give them live counts, and tell a
  // returning player that their seat is still there.
  safeOn(socket, 'play:peek', async ({ pin, token }) => {
    const game = await gameFor(socket, pin);
    const mine = people.findByToken(game, token);
    if (game.status === 'finished' && !mine) throw new GameError('This game has already ended', 'ENDED');
    stopPeeking();
    socket.data.peekPin = game.pin;
    socket.join(peekRoom(game.pin));
    return {
      ok: true, state: view.publicState(game), ...view.roomSummary(game),
      takenAvatars: takenAvatars(game),
      locked: game.status !== 'lobby' && game.settings?.allowLateJoin === false,
      me: mine ? { nickname: mine.nickname, avatarId: mine.avatarId, score: mine.score } : null,
    };
  });
  safeOn(socket, 'play:unpeek', () => stopPeeking());

  safeOn(socket, 'play:join', async ({ pin, token, nickname, avatarId, teamId, accessToken }) => {
    const game = await gameFor(socket, pin);
    if (socket.data.playPin && socket.data.playPin !== game.pin) leaveGame();
    // null: a guest, even if somebody else was logged in when this connection opened. Missing: the page could not tell.
    const userId = accessToken === undefined ? socket.userId : userIdFrom(accessToken);
    const { participant: p, token: seat } = people.joinGame(io, game, socket, { token, nickname, avatarId, teamId, userId });
    socket.data.peekPin = null;
    const team = people.findTeam(game, p.teamId);
    return {
      ok: true, token: seat,
      participant: {
        id: p.id, nickname: p.nickname, avatarSeed: p.avatarSeed, avatarId: p.avatarId, teamId: p.teamId,
        score: p.score, streak: p.streak, team: team ? { id: team.id, name: team.name, color: team.color } : null,
      },
      state: view.publicState(game), ...view.playerSnapshot(game, p),
      powerups: p.powerups, shields: p.shields, doubleNext: Boolean(p.pendingDoubleOrNothing), powerCardDefs: POWER_CARDS, hostOnline: game.hostSockets.size > 0,
      frozenMs: Math.max(0, p.frozenUntil - Date.now()),
    };
  });

  safeOn(socket, 'play:leave', () => leaveGame());

  safeOn(socket, 'play:answer', (response) => {
    const { game, p } = me();
    return flow.submitAnswer(io, game, p, response);
  });

  safeOn(socket, 'play:react', ({ emoji }) => {
    const { game, p } = me();
    if (Date.now() - p.lastReactAt < REACT_EVERY_MS) return;
    p.lastReactAt = Date.now();
    if (REACTIONS.includes(emoji)) addReaction(io, game, { emoji, nickname: p.nickname, by: p.id });
  });

  safeOn(socket, 'power:targets', () => {
    const { game, p } = me();
    return {
      ok: true,
      players: view.ranking(game).filter((x) => x !== p && view.isOnline(x) && !x.hasAnswered)
        .map((x) => ({ id: x.id, nickname: x.nickname, avatarId: x.avatarId, score: x.score })),
    };
  });

  safeOn(socket, 'power:activate', ({ cardId, targetId }) => {
    const { game, p } = me();
    return playCard(io, game, p, cardId, targetId);
  });

  socket.on('disconnect', () => {
    const game = GameStore.get(socket.data.playPin);
    if (game) people.playerDisconnected(io, game, socket.id);
  });
}
