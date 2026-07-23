import { io } from 'socket.io-client';
import { useAuthStore } from '../store/auth.js';

let socket = null;

export function getSocket() {
  if (socket) return socket;
  socket = io('/', {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    auth: (cb) => {
      cb({ token: useAuthStore.getState().accessToken || null });
    },
  });

  socket.on('connect_error', (err) => {
    console.warn('[socket] connect_error', err.message);
  });

  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket?.connected) socket.disconnect();
}
