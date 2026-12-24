import './env.js';
import mongoose from 'mongoose';
import { createGame } from '../src/services/game/store.js';

// These tests never touch a database: without a connection every save fails fast and is only logged.
mongoose.set('bufferCommands', false);

let nextId = 1;
const id = () => { const n = nextId; nextId += 1; return { toString: () => `id${n}` }; };
const withIds = (list) => (list || []).map((x) => ({ _id: id(), ...x }));

export function question(type, extra = {}) {
  const q = { _id: id(), type, prompt: 'q', timeLimitSec: 20, points: 1000, multiplier: 1, ...extra };
  for (const key of ['choices', 'items', 'pairs', 'blanks', 'hotspots', 'categories', 'classifyItems']) q[key] = withIds(q[key]);
  return q;
}
export const mcq = (extra) => question('mcq', { choices: [{ text: 'a', correct: true }, { text: 'b', correct: false }, { text: 'c', correct: false }, { text: 'd', correct: false }], ...extra });

/** Stands in for the Socket.IO server: records what was sent, and to whom. */
export function fakeIo() {
  const sent = [];
  const sockets = new Map();
  const target = (rooms) => ({
    to: (room) => target([...rooms, room]),
    except: () => target(rooms),
    timeout: () => target(rooms),
    get volatile() { return target(rooms); },
    emit: (event, data, reply) => { sent.push({ rooms, event, data, reply }); },
  });
  return {
    sent,
    sockets: { sockets },
    to: (room) => target([room]),
    of: (event) => sent.filter((m) => m.event === event),
    connect(name) {
      const socket = {
        id: name, data: {}, inbox: [], closed: false, join() {}, leave() {},
        emit(event, data) { this.inbox.push({ event, data }); },
        disconnect() { this.closed = true; sockets.delete(name); },
      };
      sockets.set(name, socket);
      return socket;
    },
  };
}

export function newGame({ questions = [mcq(), mcq(), mcq()], settings = {} } = {}) {
  return createGame({
    pin: '123456', sessionId: 'session', hostUserId: 'host',
    quiz: { _id: 'quiz', title: 'Quiz', coverColor: '#000000', questions },
    settings: { teamMode: false, teams: [], allowLateJoin: true, powerupsEnabled: false, ...settings },
  });
}
