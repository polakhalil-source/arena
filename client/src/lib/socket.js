import { io } from 'socket.io-client';
import { create } from 'zustand';
import { useAuthStore } from '../store/auth.js';
import { syncClock } from './clock.js';
import { relay, say } from './i18n.js';

const PROBE_MS = 2500;

export const useConnection = create(() => ({ online: false }));

let socket = null;
// This game was opened on another tab or device: stay out of its way until asked back in.
let parked = false;

class SocketError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function ask(event, payload, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new SocketError(say('You are offline. Reconnecting…'), 'OFFLINE'));
      return;
    }
    socket.timeout(timeoutMs).emit(event, payload, (err, res) => {
      if (err) reject(new SocketError(say('The server is taking too long. Please try again'), 'TIMEOUT'));
      else if (res?.error) reject(new SocketError(relay(res.error), res.code));
      else resolve(res);
    });
  });
}

/** Sends a command and waits for the answer. Always settles: a lost reply becomes a TIMEOUT. */
export const request = (event, payload = {}, timeoutMs = 8000) => ask(event, payload, timeoutMs);

/** Resolves once there is a connection, or fails with a message for the user. */
export function whenOnline(timeoutMs = 10_000) {
  const s = connectSocket();
  if (s.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      s.off('connect', done);
      reject(new SocketError(say('No connection to the server. Check your internet and try again'), 'OFFLINE'));
    }, timeoutMs);
    function done() {
      clearTimeout(timer);
      resolve();
    }
    s.once('connect', done);
  });
}

function reconnectNow() {
  if (parked || !socket) return;
  socket.disconnect().connect(); // skips whatever is left of the retry delay
}

/** A phone that was asleep may still believe in a connection that died minutes ago. */
async function checkConnection() {
  if (!socket || parked || document.visibilityState !== 'visible') return;
  if (!socket.connected) { reconnectNow(); return; }
  try { await ask('time:sync', {}, PROBE_MS); } catch { reconnectNow(); }
}

function createSocket() {
  const s = io('/', {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    tryAllTransports: true, // some school and mobile networks block websockets
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    auth: (cb) => cb({ token: useAuthStore.getState().accessToken || null }),
  });
  s.on('connect', () => {
    useConnection.setState({ online: true });
    syncClock(() => ask('time:sync', {}, 4000)).catch(() => {});
  });
  s.on('disconnect', (reason) => {
    useConnection.setState({ online: false });
    // The library does not retry by itself when the server was the one to hang up.
    if (reason === 'io server disconnect' && !parked) setTimeout(reconnectNow, 500 + Math.random() * 1000);
  });
  document.addEventListener('visibilitychange', checkConnection);
  window.addEventListener('online', checkConnection);
  window.addEventListener('pageshow', checkConnection);
  return s;
}

function connectSocket() {
  socket ||= createSocket();
  parked = false;
  if (!socket.connected && !socket.active) socket.connect();
  return socket;
}

export function parkSocket() {
  parked = true;
  socket?.disconnect();
}

/** Runs now if connected, and again after every reconnect. Returns a function that stops it. */
export function onEveryConnect(fn) {
  const s = connectSocket();
  s.on('connect', fn);
  if (s.connected) fn();
  return () => s.off('connect', fn);
}

/** Subscribes to several events at once. Returns a function that removes exactly these handlers. */
export function listen(handlers) {
  const s = connectSocket();
  const entries = Object.entries(handlers);
  for (const [event, fn] of entries) s.on(event, fn);
  return () => { for (const [event, fn] of entries) s.off(event, fn); };
}
