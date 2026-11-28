/**
 * 24/7 Web & Real-Time Multiplayer Server for 6-Л «Майбутні зірочки»
 * Zero external dependencies - uses Node.js standard library (http, fs, path, crypto).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8080;
const PUBLIC_DIR = __dirname;
const DATA_FILE = path.join(__dirname, 'data', 'profiles.json');

// Ensure profiles.json exists
if (!fs.existsSync(path.dirname(DATA_FILE))) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
}
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify({}, null, 2), 'utf-8');
}

function loadProfiles() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (e) {
    return {};
  }
}

function saveProfiles(profiles) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(profiles, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error saving profiles:', e);
  }
}

// MIME Types
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

// Connected WebSocket Clients
const clients = new Map(); // socket -> { id, name, avatar, color, x, z, completedCount }

// Native RFC6455 WebSocket implementation
function setupWebSocketServer(server) {
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws') {
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`
    ];

    socket.write(responseHeaders.join('\r\n') + '\r\n\r\n');

    const clientId = 'user_' + Math.random().toString(36).substr(2, 9);
    const clientData = {
      id: clientId,
      socket,
      name: 'Учень 6-Л',
      avatar: '⭐',
      color: '#3b82f6',
      x: 0,
      z: 14,
      completedCount: 0
    };
    clients.set(socket, clientData);

    let buffer = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);

      while (buffer.length >= 2) {
        const firstByte = buffer[0];
        const secondByte = buffer[1];
        const opcode = firstByte & 0x0f;
        const isMasked = (secondByte & 0x80) !== 0;
        let payloadLen = secondByte & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) break;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) break;
          payloadLen = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }

        let mask = null;
        if (isMasked) {
          if (buffer.length < offset + 4) break;
          mask = buffer.slice(offset, offset + 4);
          offset += 4;
        }

        if (buffer.length < offset + payloadLen) break;

        let payload = buffer.slice(offset, offset + payloadLen);
        if (mask) {
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= mask[i % 4];
          }
        }

        // Advance buffer
        buffer = buffer.slice(offset + payloadLen);

        if (opcode === 0x8) {
          // Close
          socket.end();
          break;
        } else if (opcode === 0x9) {
          // Ping -> Pong
          sendFrame(socket, 0xa, payload);
        } else if (opcode === 0x1) {
          // Text frame
          try {
            const msg = JSON.parse(payload.toString('utf-8'));
            handleClientMessage(clientData, msg);
          } catch (e) {
            console.error('Invalid WS JSON:', e);
          }
        }
      }
    });

    socket.on('close', () => {
      const leftPlayer = clients.get(socket);
      clients.delete(socket);
      if (leftPlayer) {
        broadcast({
          type: 'player_left',
          id: leftPlayer.id,
          name: leftPlayer.name
        });
        broadcastRoster();
      }
    });

    socket.on('error', () => {
      clients.delete(socket);
    });
  });
}

function sendFrame(socket, opcode, payload) {
  if (socket.destroyed || !socket.writable) return;

  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  try {
    socket.write(Buffer.concat([header, payload]));
  } catch (err) {}
}

function sendWS(clientData, messageObj) {
  const payload = Buffer.from(JSON.stringify(messageObj), 'utf-8');
  sendFrame(clientData.socket, 0x1, payload);
}

function broadcast(messageObj, excludeSocket = null) {
  const payload = Buffer.from(JSON.stringify(messageObj), 'utf-8');
  for (const [s] of clients) {
    if (s !== excludeSocket) {
      sendFrame(s, 0x1, payload);
    }
  }
}

function broadcastRoster() {
  // Send each client a roster that excludes themselves (by id AND name)
  for (const [sock, self] of clients) {
    const roster = [];
    const seenNames = new Set([self.name ? self.name.trim().toLowerCase() : null]);
    for (const [, c] of clients) {
      if (c.id === self.id) continue; // skip self
      const nLow = (c.name || '').trim().toLowerCase();
      if (!nLow || seenNames.has(nLow)) continue; // skip duplicates by name
      seenNames.add(nLow);
      roster.push({
        id: c.id,
        name: c.name,
        avatar: c.avatar,
        color: c.color,
        hat: c.hat || 'santa',
        x: c.x,
        z: c.z,
        completedCount: c.completedCount
      });
    }
    sendFrame(sock, 0x1, JSON.stringify({ type: 'roster', players: roster }));
  }
}

function handleClientMessage(client, msg) {
  switch (msg.type) {
    case 'join':
      const newName = (msg.name || 'Учень 6-Л').trim().substring(0, 30);

      // Remove stale duplicate connections for the same student name
      for (const [oldSocket, oldClient] of clients) {
        if (oldSocket !== client.socket && oldClient.name && oldClient.name.toLowerCase() === newName.toLowerCase()) {
          clients.delete(oldSocket);
          broadcast({ type: 'player_left', id: oldClient.id });
          try { oldSocket.destroy(); } catch (e) {}
        }
      }

      client.name = newName;
      client.avatar = msg.avatar || '⭐';
      client.color = msg.color || '#3b82f6';
      client.hat = msg.hat || 'santa';
      client.x = typeof msg.x === 'number' ? msg.x : (Math.random() - 0.5) * 16;
      client.z = typeof msg.z === 'number' ? msg.z : 12 + (Math.random() - 0.5) * 8;
      client.completedCount = msg.completedCount || 0;

      // Welcome player with current list (exclude self)
      sendWS(client, {
        type: 'welcome',
        yourId: client.id,
        players: Array.from(clients.values())
          .filter(c => c.id !== client.id)
          .map(c => ({
            id: c.id,
            name: c.name,
            avatar: c.avatar,
            color: c.color,
            hat: c.hat || 'santa',
            x: c.x,
            z: c.z,
            completedCount: c.completedCount
          }))
      });

      // Announce to others
      broadcast({
        type: 'player_joined',
        player: {
          id: client.id,
          name: client.name,
          avatar: client.avatar,
          color: client.color,
          hat: client.hat || 'santa',
          x: client.x,
          z: client.z,
          completedCount: client.completedCount
        }
      }, client.socket);

      broadcastRoster();
      break;

    case 'move':
      if (typeof msg.x === 'number' && typeof msg.z === 'number') {
        client.x = Math.max(-105, Math.min(105, msg.x));
        client.z = Math.max(-105, Math.min(105, msg.z));

        broadcast({
          type: 'player_moved',
          id: client.id,
          x: client.x,
          z: client.z
        }, client.socket);
      }
      break;

    case 'complete_task':
      client.completedCount = (client.completedCount || 0) + 1;
      broadcast({
        type: 'task_completed_announce',
        id: client.id,
        name: client.name,
        avatar: client.avatar,
        day: msg.day,
        xp: msg.xp
      });
      broadcastRoster();
      break;
  }
}

// HTTP Server
const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = urlObj.pathname;

  // Health check for 24/7 uptime monitoring
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', online: clients.size, time: new Date().toISOString() }));
    return;
  }

  // REST API: Get or save student profile
  if (pathname === '/api/profile') {
    const profiles = loadProfiles();

    if (req.method === 'GET') {
      const studentName = (urlObj.searchParams.get('name') || '').trim();
      const profile = profiles[studentName] || null;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, profile }));
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          if (data && data.name) {
            profiles[data.name] = {
              name: data.name,
              avatar: data.avatar || '⭐',
              completedDays: data.completedDays || [],
              xp: data.xp || 0,
              updatedAt: new Date().toISOString()
            };
            saveProfiles(profiles);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, profile: profiles[data.name] }));
          } else {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Name required' }));
          }
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
        }
      });
      return;
    }
  }

  // REST API: Leaderboard of 6-Л stars
  if (pathname === '/api/leaderboard') {
    const profiles = loadProfiles();
    const list = Object.values(profiles).sort((a, b) => (b.xp || 0) - (a.xp || 0));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, leaderboard: list }));
    return;
  }

  // Static File Serving
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);

  // Security check: ensure path is within PUBLIC_DIR
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Access Denied');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for SPA
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500);
        res.end('Server Error');
        return;
      }
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    });
  });
});

setupWebSocketServer(server);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`⭐ 6-Л «Майбутні зірочки» Адвент-Календар 2026 ⭐`);
  console.log(`Сервер працює 24/7 на порті: ${PORT}`);
  console.log(`Локальне посилання: http://localhost:${PORT}`);
  console.log(`====================================================`);
});
