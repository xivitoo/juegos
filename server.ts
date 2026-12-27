import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import express from 'express';
import { WebSocketServer } from 'ws';
import { getServerDictionary } from './server/dictionary.ts';
import { gachaEconomy } from './server/gachaEngine.ts';
import type { BoosterId, CardRarity, PackId } from './server/gachaCatalog.ts';
import type { GameId } from './src/types/games.ts';
import { RoomManager } from './server/roomManager.ts';

const ECON_COOKIE_NAME = 'xiviot_econ_sid';

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function extractSessionPlayerId(req: express.Request): string | null {
  const auth = req.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const pid = gachaEconomy.verifySessionToken(auth.slice(7).trim());
    if (pid) return pid;
  }
  const cookieToken = readCookie(req.headers.cookie, ECON_COOKIE_NAME);
  return gachaEconomy.verifySessionToken(cookieToken);
}

function verifyMutationRequest(req: express.Request): boolean {
  if (req.get('x-requested-with') !== 'XivIoT-Gacha') {
    return false;
  }
  const origin = req.get('origin');
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      if (expectedHost && parsedOrigin.host !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const isHttps = req.secure || proto === 'https';
  const encoded = encodeURIComponent(token);
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${ECON_COOKIE_NAME}=${encoded}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${ECON_COOKIE_NAME}=${encoded}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`
    );
  }
}

async function bootstrap(): Promise<void> {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  // Warm up Spanish dictionary in memory
  getServerDictionary();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, uptime: Math.floor(process.uptime()) });
  });

  app.post('/api/economy/session', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const existingPid = extractSessionPlayerId(req);
    const rawSeed =
      req.body && typeof req.body.legacySeedXoins === 'number'
        ? req.body.legacySeedXoins
        : undefined;
    const { token, profile } = gachaEconomy.bootstrapSession(existingPid, rawSeed);
    setSessionCookie(req, res, token);
    res.json({ ok: true, token, profile });
  });

  app.get('/api/economy/state', (req, res) => {
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión requerida.' });
      return;
    }
    const profile = gachaEconomy.getProfileDTO(pid);
    if (!profile) {
      res.status(401).json({ ok: false, error: 'Perfil no encontrado.' });
      return;
    }
    res.json({ ok: true, profile });
  });

  app.get('/api/economy/export', (req, res) => {
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const result = gachaEconomy.exportProfileBackup(pid);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, backup: result.backup });
  });

  app.post('/api/economy/import', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const currentPid = extractSessionPlayerId(req);
    const result = gachaEconomy.importProfileBackup(currentPid, {
      profile: req.body?.profile,
      economySignature: req.body?.economySignature,
      recoveryKey: req.body?.recoveryKey,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json({ ok: true, token: result.token, profile: result.profile });
  });

  app.post('/api/gacha/open', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica expirada. Recarga e inténtalo.' });
      return;
    }
    const packId = req.body?.packId as PackId;
    const result = gachaEconomy.openPack(pid, packId);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/gacha/fuse', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const gameId = req.body?.gameId as GameId;
    const fromTier = req.body?.fromTier as CardRarity;
    const result = gachaEconomy.fuseCard(pid, gameId, fromTier);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/gacha/activate-booster', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const boosterId = req.body?.boosterId as BoosterId;
    const result = gachaEconomy.activateBooster(pid, boosterId);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/economy/game-reward', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const gameId = req.body?.gameId as GameId;
    const baseAmount = req.body?.baseAmount as number;
    const applyMultiplier = req.body?.applyMultiplier !== false;
    const result = gachaEconomy.recordGameReward(pid, gameId, baseAmount, applyMultiplier);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/economy/spend', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const amount = req.body?.amount as number;
    const result = gachaEconomy.spendXoins(pid, amount);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/economy/rescue', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const result = gachaEconomy.claimRescue(pid);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/economy/daily', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const dateKey = String(req.body?.dateKey || '');
    const yesterdayKey = String(req.body?.yesterdayKey || '');
    const result = gachaEconomy.claimDailyBonus(pid, dateKey, yesterdayKey);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/economy/challenge-claim', (req, res) => {
    if (!verifyMutationRequest(req)) {
      res.status(403).json({ ok: false, error: 'Solicitud no autorizada.' });
      return;
    }
    const pid = extractSessionPlayerId(req);
    if (!pid) {
      res.status(401).json({ ok: false, error: 'Sesión económica requerida.' });
      return;
    }
    const claims = req.body?.claims;
    const result = gachaEconomy.claimChallenge(pid, claims);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const roomManager = new RoomManager();

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  const aliveSockets = new WeakMap<object, boolean>();
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveSockets.get(client) === false) {
        roomManager.handleDisconnect(client);
        client.terminate();
        continue;
      }
      aliveSockets.set(client, false);
      try {
        client.ping();
      } catch {
        roomManager.handleDisconnect(client);
        client.terminate();
      }
    }
  }, 25_000);
  heartbeatInterval.unref?.();

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    ws.on('message', (data) => {
      aliveSockets.set(ws, true);
      try {
        const raw = typeof data === 'string' ? data : data.toString('utf8');
        roomManager.handleMessage(ws, raw);
      } catch (err) {
        console.error('[ws] message handler error:', err);
        try {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              message: 'Ocurrió un error al procesar la jugada. Inténtalo de nuevo.',
              code: 'INVALID',
            })
          );
        } catch {
          // ignore
        }
      }
    });

    ws.on('close', () => {
      roomManager.handleDisconnect(ws);
    });

    ws.on('error', () => {
      roomManager.handleDisconnect(ws);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`Juegos by XivIoT server listening on port ${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
