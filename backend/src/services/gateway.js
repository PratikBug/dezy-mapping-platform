import { WebSocketServer } from 'ws';
import { config } from '../config/index.js';
import { verify } from '../middleware/auth.js';
import { parseBbox, inBbox } from './geo.js';

export async function attachGateway(server, subscriber) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (socket) => {
    socket.alive = true;
    socket.on('pong', () => (socket.alive = true));
    socket.on('error', () => socket.terminate());
    // The first message must authenticate; tokens stay out of URLs and access logs.
    const deadline = setTimeout(() => socket.close(4401, 'auth timeout'), 5000);
    socket.on('close', () => clearTimeout(deadline));
    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.type !== 'subscribe') return;
        const claims = verify(msg.token);
        const bbox = parseBbox(msg.bbox);
        if (!bbox) return socket.send(JSON.stringify({ type: 'error', error: 'invalid bbox' }));
        clearTimeout(deadline);
        socket.bbox = bbox;
        socket.expires = claims.exp * 1000;
        socket.send(JSON.stringify({ type: 'subscribed', bbox }));
      } catch {
        socket.close(4401, 'unauthorized');
      }
    });
  });

  subscriber.on('message', (_channel, payload) => {
    const change = JSON.parse(payload);
    const out = JSON.stringify({ type: 'map_change', ...change });
    for (const socket of wss.clients) {
      if (socket.readyState !== 1 || !socket.bbox || !inBbox(socket.bbox, change.feature)) continue;
      if (Date.now() > socket.expires) socket.close(4401, 'token expired');
      else if (socket.bufferedAmount > 1_000_000) socket.terminate(); // slow consumer resyncs
      else socket.send(out);
    }
  });
  await subscriber.subscribe(config.channel);

  const ping = setInterval(() => {
    for (const s of wss.clients) {
      if (!s.alive) s.terminate();
      else { s.alive = false; s.ping(); }
    }
  }, 30_000);
  return () => { clearInterval(ping); for (const s of wss.clients) s.terminate(); wss.close(); };
}
