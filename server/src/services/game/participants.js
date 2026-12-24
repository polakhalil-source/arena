import { nanoid } from 'nanoid';
import { checkNickname } from '../../utils/nickname.js';
import { rollStartingCards } from '../powerups.service.js';
import { GameError, hostRoom, peekRoom, playerRoom } from './rooms.js';
import { isOnline } from './views.js';
import { lobbyChanged } from './broadcast.js';
import { persistSoon } from './persist.js';
import { playerDroppedOut, refreshResults } from './flow.js';

const MAX_PLAYERS = 500;
// Changing one's mind about a name takes a few seats, filling the room from one phone takes hundreds.
const MAX_SEATS_PER_CONNECTION = 10;
// Long enough to unlock a phone or walk back into wifi range, short enough to free the name.
export const LOBBY_GRACE_MS = 45_000;
// Without the secret token from the first join, a seat in a running game can only be claimed once its owner has been gone this long.
const TAKEOVER_AFTER_MS = 15_000;

const REMOVED = 'The host removed you from this game';

const everyone = (game) => [...game.participants.values()];
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
export const findBySocket = (game, socketId) => everyone(game).find((p) => p.socketId === socketId);
export const findByToken = (game, token) => (token ? everyone(game).find((p) => p.tokens.has(token)) : undefined);
const findByName = (game, name) => everyone(game).find((p) => sameName(p.nickname, name));

function attach(io, game, p, socket, userId) {
  const previous = p.socketId;
  p.socketId = socket.id;
  p.offlineSince = null;
  if (userId) p.userId = userId;
  if (game.status !== 'lobby') p.active = true;
  if (previous && previous !== socket.id) {
    const old = io.sockets.sockets.get(previous);
    old?.emit('player:replaced', { reason: 'This game is now open on another tab or device' });
    old?.disconnect(true);
  }
  socket.leave(peekRoom(game.pin));
  socket.join(playerRoom(game.pin));
  socket.data.playPin = game.pin;
  lobbyChanged(io, game);
  persistSoon(game);
}

function cleanAvatar(raw) {
  return typeof raw === 'string' && /^[a-z]{1,4}-[\w-]{1,20}$/i.test(raw) ? raw : `x-${nanoid(6)}`;
}

/**
 * Puts a phone into the game. The token handed out on the first join is what proves that a
 * returning phone is the same player, so a dropped connection costs neither score nor name.
 */
export function joinGame(io, game, socket, { token, nickname, avatarId, teamId, userId }) {
  const known = findByToken(game, token);
  if (known) {
    attach(io, game, known, socket, userId);
    return { participant: known, token };
  }
  if (game.status === 'finished') throw new GameError('This game has already ended', 'ENDED');
  // A phone that was offline when the host removed it has not heard of that yet. Joining again is a decision, not a reconnect.
  if (game.removed.has(token)) throw new GameError(REMOVED, 'REMOVED');
  const check = checkNickname(nickname);
  if (!check.ok) throw new GameError(check.reason, 'NICK_INVALID');

  const mine = findBySocket(game, socket.id);
  if (mine) {
    if (sameName(mine.nickname, check.name)) return { participant: mine, token: [...mine.tokens][0] };
    playerLeft(io, game, mine);
  }

  const inLobby = game.status === 'lobby';
  const holder = findByName(game, check.name);
  if (holder) {
    const gone = isOnline(holder) ? 0 : Date.now() - holder.offlineSince;
    // A phone that died still counts as connected for a while, and its owner may be the one who is asking.
    const taken = inLobby ? 'That nickname is taken in this room' : 'Somebody with that name is playing already. If it is you, try again in half a minute';
    if (gone < (inLobby ? LOBBY_GRACE_MS : TAKEOVER_AFTER_MS)) throw new GameError(taken, 'NICK_TAKEN');
    if (!inLobby) {
      const extra = nanoid(24);
      holder.tokens.add(extra); // the first phone keeps its own token and can still come back
      attach(io, game, holder, socket, userId);
      return { participant: holder, token: extra };
    }
    game.participants.delete(holder.id); // no score to inherit yet, and this may well be somebody else called Mina
  }

  if (!inLobby && game.settings?.allowLateJoin === false) throw new GameError('Nobody with that name is playing, and this game is closed to new players', 'IN_PROGRESS');
  if (game.participants.size >= MAX_PLAYERS) throw new GameError('This room is full', 'FULL');
  socket.data.seats = (socket.data.seats || 0) + 1;
  if (socket.data.seats > MAX_SEATS_PER_CONNECTION) throw new GameError('Too many names from one phone', 'FULL');
  const avatar = cleanAvatar(avatarId);

  const firstToken = nanoid(24);
  const participant = {
    id: `p_${nanoid(10)}`, tokens: new Set([firstToken]), socketId: null, userId: null, offlineSince: null,
    nickname: check.name, avatarId: avatar, avatarSeed: avatar, teamId: teamFor(game, teamId),
    score: 0, streak: 0, rounds: 0, hasAnswered: false, active: false,
    powerups: game.settings?.powerupsEnabled === false ? [] : rollStartingCards(),
    shields: 0, pendingDoubleOrNothing: false, powerupCooldownUntil: 0, frozenUntil: 0, lastReactAt: 0,
  };
  game.participants.set(participant.id, participant);
  attach(io, game, participant, socket, userId);
  return { participant, token: firstToken };
}

export const findTeam = (game, teamId) => (game.settings?.teamMode ? game.settings.teams?.find((t) => t.id === teamId) : undefined);

/** The team the player picked, or the smallest one if they did not pick. */
function teamFor(game, wanted) {
  if (findTeam(game, wanted)) return wanted;
  if (!game.settings?.teamMode || !game.settings.teams?.length) return null;
  const size = (t) => everyone(game).filter((p) => p.teamId === t.id).length;
  return game.settings.teams.reduce((best, t) => (size(t) < size(best) ? t : best)).id;
}

const publicTeam = (t) => ({ id: t.id, name: t.name, color: t.color });

/** Lobby only, so that nobody changes sides once points are on the board. */
export function chooseTeam(io, game, p, teamId) {
  if (!game.settings?.teamMode) throw new GameError('This game has no teams');
  if (game.status !== 'lobby') throw new GameError('Teams can only be changed before the game starts');
  const team = findTeam(game, teamId);
  if (!team) throw new GameError('Team not found');
  const moved = p.teamId !== team.id;
  p.teamId = team.id;
  if (moved) { lobbyChanged(io, game); persistSoon(game); }
  return { ok: true, moved, team: publicTeam(team) };
}

export function assignTeamByHost(io, game, participantId, teamId) {
  const p = requirePlayer(game, participantId);
  const result = chooseTeam(io, game, p, teamId);
  if (result.moved && isOnline(p)) io.to(p.socketId).emit('player:teamChanged', { team: result.team });
  return result;
}

function requirePlayer(game, participantId) {
  const p = game.participants.get(participantId);
  if (!p) throw new GameError('That player has left');
  return p;
}

export function renameParticipant(io, game, participantId, nickname) {
  const p = requirePlayer(game, participantId);
  const check = checkNickname(nickname);
  if (!check.ok) throw new GameError(check.reason);
  const holder = findByName(game, check.name);
  if (holder && holder !== p) throw new GameError('That nickname is already taken');
  p.nickname = check.name;
  if (isOnline(p)) io.to(p.socketId).emit('player:renamed', { nickname: p.nickname });
  refreshResults(io, game);
  lobbyChanged(io, game);
  persistSoon(game);
}

export function kickParticipant(io, game, participantId) {
  const p = requirePlayer(game, participantId);
  game.participants.delete(p.id);
  for (const token of p.tokens) game.removed.add(token);
  const socket = io.sockets.sockets.get(p.socketId);
  if (socket) {
    socket.emit('player:kicked', { reason: REMOVED });
    socket.leave(playerRoom(game.pin));
    socket.data.playPin = null;
  }
  refreshResults(io, game);
  lobbyChanged(io, game);
  playerDroppedOut(io, game);
  persistSoon(game);
}

function goOffline(io, game, p) {
  p.socketId = null;
  p.offlineSince = Date.now();
  lobbyChanged(io, game);
  playerDroppedOut(io, game);
}

/** The connection broke. Keep the seat: the phone will most likely be back in seconds. */
export function playerDisconnected(io, game, socketId) {
  const p = findBySocket(game, socketId);
  if (p) goOffline(io, game, p);
}

/** The player walked away on purpose. In the lobby that frees the name; later the score is kept. */
export function playerLeft(io, game, p) {
  if (game.status === 'lobby') {
    game.participants.delete(p.id);
    lobbyChanged(io, game);
    persistSoon(game);
  } else {
    goOffline(io, game, p);
  }
}

export function dropLobbyGhosts(io, game) {
  // Without late joining, giving up a seat would lock its owner out of the whole game.
  if (game.status !== 'lobby' || game.settings?.allowLateJoin === false) return;
  const gone = everyone(game).filter((p) => !isOnline(p) && Date.now() - p.offlineSince > LOBBY_GRACE_MS);
  if (!gone.length) return;
  for (const p of gone) game.participants.delete(p.id);
  lobbyChanged(io, game);
  persistSoon(game);
}

/* ---- host presence ---- */

export function hostConnected(io, game, socket) {
  game.hostSockets.add(socket.id);
  socket.data.hostPin = game.pin;
  socket.join(hostRoom(game.pin));
  io.to(playerRoom(game.pin)).emit('host:presence', { online: true });
}

export function hostGone(io, game, socketId) {
  game.hostSockets.delete(socketId);
  if (!game.hostSockets.size && game.status !== 'finished') io.to(playerRoom(game.pin)).emit('host:presence', { online: false });
}
