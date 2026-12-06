import { Server } from 'socket.io';
import { Notification } from '../models/Notification';

let io: Server | null = null;
export const setIo = (s: Server) => { io = s; };
export const getIo = () => io;

/** Email provider hook: implement and register an authorized provider later. */
export interface EmailProvider { send(to: string, subject: string, body: string): Promise<void>; }
let emailProvider: EmailProvider | null = null;
export const setEmailProvider = (p: EmailProvider | null) => { emailProvider = p; };
export const sendEmail = async (to: string, subject: string, body: string) => { if (emailProvider) await emailProvider.send(to, subject, body); };

export async function notify(userId: unknown, type: string, title: string, message: string) {
  const n = await Notification.create({ userId, type, title, message });
  io?.to(`user:${userId}`).emit('notification', { id: n.id, type, title, message, createdAt: n.createdAt });
  return n;
}
