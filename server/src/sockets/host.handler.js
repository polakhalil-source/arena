import { GameError, GameStore, flow, gameFor, hostRoom, people, rereadQuiz, view } from '../services/game.service.js';
import { userIdFrom } from '../utils/jwt.js';
import { safeOn } from './safe-on.js';

export function registerHostHandlers(io, socket) {
  /** The game this socket is hosting. Every command goes through here. */
  const hosted = () => {
    const game = GameStore.get(socket.data.hostPin);
    if (!game) throw new GameError('This game is not running any more', 'NO_GAME');
    if (game.hostUserId !== socket.userId) throw new GameError('Only the host can do that', 'NOT_HOST');
    return game;
  };

  const stopHosting = () => {
    const game = GameStore.get(socket.data.hostPin);
    socket.data.hostPin = null;
    if (!game) return;
    socket.leave(hostRoom(game.pin));
    people.hostGone(io, game, socket.id);
  };

  safeOn(socket, 'host:join', async ({ pin, token }) => {
    // The token from the handshake may have expired since, so a fresh one can come with the join.
    socket.userId = userIdFrom(token) || socket.userId;
    if (!socket.userId) throw new GameError('Please log in again to host', 'AUTH');
    const game = await gameFor(socket, pin);
    if (game.hostUserId !== socket.userId) throw new GameError('This game belongs to another host', 'NOT_HOST');
    if (socket.data.hostPin && socket.data.hostPin !== game.pin) stopHosting();
    people.hostConnected(io, game, socket);
    return { ok: true, state: view.hostSnapshot(game) };
  });

  safeOn(socket, 'host:leave', () => stopHosting());
  safeOn(socket, 'host:start', async () => {
    const game = hosted();
    await rereadQuiz(game);
    flow.startGame(io, game);
  });
  safeOn(socket, 'host:next', ({ from }) => { flow.nextQuestion(io, hosted(), from); });
  safeOn(socket, 'host:reveal', ({ from }) => { flow.closeQuestion(io, hosted(), from); });
  safeOn(socket, 'host:end', () => { flow.finishGame(io, hosted()); });
  safeOn(socket, 'host:grade', ({ blank, text, correct }) => { flow.regradeTyped(io, hosted(), { blank, text: String(text ?? ''), correct: Boolean(correct) }); });
  safeOn(socket, 'host:rename', ({ participantId, nickname }) => { people.renameParticipant(io, hosted(), participantId, nickname); });
  safeOn(socket, 'host:assignTeam', ({ participantId, teamId }) => people.assignTeamByHost(io, hosted(), participantId, teamId));
  safeOn(socket, 'host:kick', ({ participantId }) => { people.kickParticipant(io, hosted(), participantId); });

  socket.on('disconnect', () => stopHosting());
}
