import { PlatformSettings } from '../models/PlatformSettings';

export interface Settings {
  initialCredits: number;
  deposit: { enabled: boolean; min: number; max: number; instructions: string; qrKey?: string | null };
  games: Record<string, { enabled?: boolean; minBet?: number; maxBet?: number; config?: any } | undefined>;
}
export const getSettings = async (): Promise<Settings> =>
  (await PlatformSettings.findOneAndUpdate({ key: 'global' }, { $setOnInsert: { key: 'global' } }, { upsert: true, new: true }))! as unknown as Settings;
