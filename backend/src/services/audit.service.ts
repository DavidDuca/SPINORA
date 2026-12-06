import { AdminAuditLog } from '../models/AdminAuditLog';
export const audit = (adminId: unknown, action: string, targetType?: string, targetId?: string, details?: unknown) =>
  AdminAuditLog.create({ adminId, action, targetType, targetId, details });
