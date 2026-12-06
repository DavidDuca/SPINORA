import { z } from 'zod';
import { PlatformSettings } from '../models/PlatformSettings';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { getSettings } from '../services/settings.service';
import { getStorage, sniffImage } from '../services/storage';
import { audit } from '../services/audit.service';
import { toMinor } from '../utils/money';

const schema = z.object({
  depositEnabled: z.coerce.boolean().optional(),
  depositMin: z.coerce.number().positive().optional(),
  depositMax: z.coerce.number().positive().optional(),
  depositInstructions: z.string().max(4000).optional(),
  initialCredits: z.coerce.number().nonnegative().optional(),
});
const view = (s: any) => ({ initialCredits: s.initialCredits, deposit: { enabled: s.deposit.enabled, min: s.deposit.min, max: s.deposit.max, instructions: s.deposit.instructions, hasQr: !!s.deposit.qrKey } });

export const get = asyncH(async (_req, res) => ok(res, view(await getSettings())));
export const patch = asyncH(async (req, res) => {
  const b = schema.parse(req.body);
  const cur = await getSettings();
  const set: any = {};
  if (b.depositEnabled !== undefined) set['deposit.enabled'] = b.depositEnabled;
  if (b.depositMin !== undefined) set['deposit.min'] = toMinor(b.depositMin);
  if (b.depositMax !== undefined) set['deposit.max'] = toMinor(b.depositMax);
  if ((set['deposit.min'] ?? cur.deposit.min) > (set['deposit.max'] ?? cur.deposit.max)) throw new AppError(400, 'Minimum cannot exceed maximum');
  if (b.depositInstructions !== undefined) set['deposit.instructions'] = b.depositInstructions;
  if (b.initialCredits !== undefined) set.initialCredits = toMinor(b.initialCredits);
  if (req.file) {
    const mime = sniffImage(req.file.buffer);
    if (!mime) throw new AppError(400, 'QR image must be JPEG, PNG or WebP');
    set['deposit.qrKey'] = await getStorage().put('qr', req.file.buffer, mime);
  }
  if (!Object.keys(set).length) throw new AppError(400, 'No changes supplied');
  const next = await PlatformSettings.findOneAndUpdate({ key: 'global' }, { $set: set }, { new: true });
  await audit(req.user.id, 'settings.update', 'PlatformSettings', 'global', { changed: Object.keys(set), qrReplaced: !!req.file });
  ok(res, view(next));
});
