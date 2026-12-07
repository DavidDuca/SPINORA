import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { isGameId, GAMES } from '../games/registry';
import { instantPlaySchema, colorPlaySchema, superAceFreePlaySchema, superAceMultiplierSchema } from '../validators/game';
import * as svc from '../services/game.service';
import { recentResults, roundView } from '../sockets/colorGame';
import { toMinor } from '../utils/money';

const idem = (req: any) => { const k = req.get('idempotency-key'); return k && /^[A-Za-z0-9_-]{8,64}$/.test(k) ? k : undefined; };

export const list = asyncH(async (_req, res) => ok(res, await svc.listGames()));
export const get = asyncH(async (req, res) => {
  if (!isGameId(req.params.gameId)) throw new AppError(404, 'Game not found');
  const e = await svc.effective(req.params.gameId);
  ok(res, { id: e.def.id, name: e.def.name, description: e.def.description, kind: e.def.kind, status: e.enabled ? 'available' : 'unavailable',
    minBet: e.minBet, maxBet: e.maxBet, config: e.def.publicConfig(e.config) });
});
export const play = asyncH(async (req, res) => {
  const gameId = req.params.gameId;
  if (!isGameId(gameId)) throw new AppError(404, 'Game not found');
  const key = idem(req);
  if (GAMES[gameId].kind === 'rounds') {
    const b = colorPlaySchema.parse(req.body);
    return ok(res, await svc.placeColorBet(req.user.id, b.color, toMinor(b.bet), key), 201);
  }
  const b = instantPlaySchema.parse(req.body);
  ok(res, await svc.playInstant(req.user.id, gameId, toMinor(b.bet), key), 201);
});
export const history = asyncH(async (req, res) => { const r = await svc.history(req.user.id, req.query); ok(res, r.items, 200, r.meta); });
export const colorState = asyncH(async (_req, res) => { const r = await svc.currentColorRound(); ok(res, { round: r ? roundView(r) : null, recent: await recentResults() }); });
export const superAceState = asyncH(async (req, res) => ok(res, await svc.superAceState(req.user.id)));
export const superAceFreePlay = asyncH(async (req, res) => {
  superAceFreePlaySchema.parse(req.body);
  const key = idem(req);
  if (!key) throw new AppError(400, 'An Idempotency-Key header is required.');
  ok(res, await svc.playSuperAceFreeDeal(req.user.id, `free:${key}`), 201);
});
export const superAceMultiplier = asyncH(async (req, res) => {
  const { choice } = superAceMultiplierSchema.parse(req.body);
  ok(res, await svc.resolveSuperAceMultiplier(req.user.id, req.params.sessionId, choice));
});
