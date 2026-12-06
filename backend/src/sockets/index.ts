import http from 'http';
import { Server } from 'socket.io';
import cookie from 'cookie';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { setIo } from '../services/notification.service';
import { currentColorRound } from '../services/game.service';
import { recentResults, roundView } from './colorGame';

export function createSocketServer(server: http.Server) {
  const io = new Server(server, { cors: { origin: env.FRONTEND_URL, credentials: true } });
  io.use(async (socket, next) => {
    try {
      const token = cookie.parse(socket.handshake.headers.cookie ?? '').access_token;
      if (!token) return next(new Error('unauthorized'));
      const p: any = jwt.verify(token, env.JWT_SECRET);
      const u = await User.findById(p.sub).select('+tokenVersion');
      if (!u || u.tokenVersion !== p.tv || u.status === 'suspended') return next(new Error('unauthorized'));
      socket.data.userId = u.id; socket.data.role = u.role; next();
    } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', async (socket) => {
    socket.join(`user:${socket.data.userId}`);
    if (socket.data.role === 'admin') socket.join('admins');
    const round = await currentColorRound();
    socket.emit('color:state', { round: round ? roundView(round) : null, recent: await recentResults() });
  });
  setIo(io);
  return io;
}
