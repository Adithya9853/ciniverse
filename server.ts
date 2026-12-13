import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { getGroupRoomStateByCode } from './src/db/users.ts';
import { createApiApp } from './src/server/app.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

// WebSocket hub keyed by room code
const roomSockets = new Map<string, Set<WebSocket>>();

function subscribeSocketToRoom(ws: WebSocket, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(code)) return;
  let set = roomSockets.get(code);
  if (!set) {
    set = new Set<WebSocket>();
    roomSockets.set(code, set);
  }
  set.add(ws);
}

function unsubscribeSocket(ws: WebSocket) {
  for (const [code, set] of roomSockets.entries()) {
    if (set.has(ws)) {
      set.delete(ws);
      if (set.size === 0) {
        roomSockets.delete(code);
      }
    }
  }
}

async function broadcastRoomUpdate(rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const subscribers = roomSockets.get(code);
  if (!subscribers || subscribers.size === 0) return;

  try {
    const state = await getGroupRoomStateByCode(code);
    if (!state) return;
    const payload = JSON.stringify({ type: 'room:update', code, timestamp: Date.now() });
    for (const client of subscribers) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  } catch (err) {
    console.error('Failed to broadcast GroupSync update:', err);
  }
}

const app = createApiApp({ onRoomUpdate: broadcastRoomUpdate });

// ==========================================
// Server Startup + Vite / Static + WebSocket
// ==========================================
async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/groupsync') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      // Allow Vite or cleanly destroy non-matching upgrades in prod
      if (IS_PROD) {
        socket.destroy();
      }
    }
  });

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const initialCode = reqUrl.searchParams.get('code');
    if (initialCode) {
      subscribeSocketToRoom(ws, initialCode);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; code?: string };
        if (msg.type === 'subscribe' && typeof msg.code === 'string') {
          subscribeSocketToRoom(ws, msg.code);
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      unsubscribeSocket(ws);
    });
  });

  if (!IS_PROD) {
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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CINEVERSE server listening on http://0.0.0.0:${PORT} (prod=${IS_PROD})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting CINEVERSE server:', err);
  process.exit(1);
});
