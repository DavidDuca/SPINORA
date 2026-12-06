import { io, Socket } from 'socket.io-client';
import { SOCKET_URL } from './config';

let socket: Socket | null = null;
export function getSocket(): Socket {
  socket ??= io(SOCKET_URL, { withCredentials: true, transports: ['websocket', 'polling'], autoConnect: false });
  return socket;
}
export const connectSocket = () => { const s = getSocket(); if (!s.connected) s.connect(); return s; };
export const disconnectSocket = () => { socket?.disconnect(); socket = null; };
