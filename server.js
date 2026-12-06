/**
 * 24/7 Web & Real-Time Multiplayer Server for 6-Л «Майбутні зірочки»
 * Zero external dependencies - uses Node.js standard library (http, fs, path, crypto).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const db = require('./db');

const PORT = process.env.PORT || 8080;
const PUBLIC_DIR = __dirname;
const ADMIN_PIN = process.env.ADMIN_PIN || 'Za12031940eb251995';

// Kyiv Real-Time authoritative calendar date (immune to client clock changes)
function getKyivRealTime() {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });
  const parts = formatter.formatToParts(now);
  const p = {};
  parts.forEach(({ type, value }) => { p[type] = parseInt(value, 10); });
  if (p.hour === 24) p.hour = 0;

  // Calculate active day in December advent calendar
  let activeAdventDay = 0;
  if (p.year > 2026 || (p.year === 2026 && p.month === 12)) {
    activeAdventDay = Math.min(31, Math.max(1, p.day));
  } else if (p.year === 2026 && p.month < 12) {
    // Before December 1, 2026 -> 0 days unlocked in real time
    activeAdventDay = 0;
  } else if (p.month === 12) {
    activeAdventDay = Math.min(31, Math.max(1, p.day));
  } else {
    activeAdventDay = 0;
  }

  return {
    year: p.year,
    month: p.month,
    day: p.day,
    hour: p.hour,
    minute: p.minute,
    second: p.second,
    activeAdventDay,
    timestamp: now.getTime(),
    iso: now.toISOString()
  };
}

function loadDefaultTasksFromJS() {
  try {
    const code = fs.readFileSync(path.join(__dirname, 'js', 'days-data.js'), 'utf-8');
    const match = code.match(/(?:const|let|var)\s+ADVENT_DAYS\s*=\s*(\[\s*[\s\S]*?\]);\s*\/\//);
    if (match) {
      return eval(match[1]);
    }
  } catch (e) {
    console.error('Error loading default tasks:', e);
  }
  return [];
}

function loadTasks() {
  return db.getTasks();
}

function saveTasks(tasks) {
  db.saveAllTasks(tasks);
}

function loadProfiles() {
  return db.getProfiles();
}

function saveProfileItem(key, profile) {
  db.upsertProfile(key, profile);
}

function loadSubmissions() {
  return db.getSubmissions();
}

function saveSubmissionItem(sub) {
  db.upsertSubmission(sub);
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
      joined: false,
      lastSeen: Date.now(),
      name: '',
      avatar: '⭐',
      color: '#3b82f6',
      x: 0,
      z: 14,
      completedCount: 0
    };
    clients.set(socket, clientData);

    let buffer = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      clientData.lastSeen = Date.now();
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
        } else if (opcode === 0xa) {
          // Pong -> update lastSeen (already updated on data)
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
      if (leftPlayer && leftPlayer.joined) {
        broadcast({
          type: 'player_left',
          id: leftPlayer.id,
          name: leftPlayer.name
        });
        broadcastRoster();
      }
    });

    socket.on('error', () => {
      const leftPlayer = clients.get(socket);
      clients.delete(socket);
      if (leftPlayer && leftPlayer.joined) {
        broadcast({
          type: 'player_left',
          id: leftPlayer.id,
          name: leftPlayer.name
        });
        broadcastRoster();
      }
    });
  });

  // WebSocket heartbeat: prune dead/zombie mobile connections every 25s
  const wsPingTimer = setInterval(() => {
    const now = Date.now();
    let pruned = false;
    for (const [sock, c] of clients) {
      if (sock.destroyed || !sock.writable || (now - (c.lastSeen || now) > 65000)) {
        clients.delete(sock);
        if (c.joined) {
          broadcast({ type: 'player_left', id: c.id, name: c.name });
          pruned = true;
        }
        try { sock.destroy(); } catch (e) {}
      } else {
        sendFrame(sock, 0x9, Buffer.from('ping'));
      }
    }
    if (pruned) broadcastRoster();
  }, 25000);
  if (wsPingTimer.unref) wsPingTimer.unref();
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

function buildDeduplicatedRosterFor(selfClient) {
  const roster = [];
  const selfNameLow = selfClient && selfClient.name ? selfClient.name.trim().toLowerCase() : null;
  const seenNames = new Set(selfNameLow ? [selfNameLow] : []);

  // Iterate newest-first so if duplicates somehow existed, only newest stays
  const allClients = Array.from(clients.values()).reverse();
  for (const c of allClients) {
    if (!c.joined || c.id === (selfClient && selfClient.id)) continue;
    const nLow = (c.name || '').trim().toLowerCase();
    if (!nLow || seenNames.has(nLow)) continue;
    seenNames.add(nLow);
    roster.push({
      id: c.id,
      name: c.name,
      avatar: c.avatar,
      color: c.color,
      hat: c.hat || 'santa',
      outfit: c.outfit || 'classic',
      pants: c.pants || 'classic',
      x: c.x,
      z: c.z,
      completedCount: c.completedCount
    });
  }
  return roster;
}

function broadcastRoster() {
  // Send each client a roster that excludes themselves (by id AND name)
  for (const [sock, self] of clients) {
    if (!self.joined) continue;
    const roster = buildDeduplicatedRosterFor(self);
    sendWS(self, { type: 'roster', players: roster });
  }
}

function handleClientMessage(client, msg) {
  switch (msg.type) {
    case 'join':
      const newName = (msg.name || 'Учень 6-Л').trim().substring(0, 30);
      const wasJoined = Boolean(client.joined);

      // Remove stale duplicate connections for the same student name
      for (const [oldSocket, oldClient] of clients) {
        if (oldSocket !== client.socket && oldClient.name && oldClient.name.trim().toLowerCase() === newName.toLowerCase()) {
          clients.delete(oldSocket);
          if (oldClient.joined) {
            broadcast({ type: 'player_left', id: oldClient.id, name: oldClient.name });
          }
          try { oldSocket.destroy(); } catch (e) {}
        }
      }

      client.joined = true;
      client.name = newName;
      client.avatar = msg.avatar || '⭐';
      client.color = msg.color || '#3b82f6';
      client.hat = msg.hat || 'santa';
      client.outfit = msg.outfit || 'classic';
      client.pants = msg.pants || 'classic';
      if (typeof msg.x === 'number') {
        client.x = msg.x;
      } else if (!wasJoined) {
        client.x = (Math.random() - 0.5) * 16;
      }
      if (typeof msg.z === 'number') {
        client.z = msg.z;
      } else if (!wasJoined) {
        client.z = 12 + (Math.random() - 0.5) * 8;
      }
      client.completedCount = msg.completedCount || 0;

      // Welcome player with deduplicated current list (exclude self) and latest tasks
      sendWS(client, {
        type: 'welcome',
        yourId: client.id,
        serverKyivTime: getKyivRealTime(),
        tasks: loadTasks(),
        players: buildDeduplicatedRosterFor(client)
      });

      const playerPayload = {
        id: client.id,
        name: client.name,
        avatar: client.avatar,
        color: client.color,
        hat: client.hat || 'santa',
        outfit: client.outfit || 'classic',
        pants: client.pants || 'classic',
        x: client.x,
        z: client.z,
        completedCount: client.completedCount
      };

      // Announce to others (only show join toast when newly joining, otherwise silent profile/outfit update)
      broadcast({
        type: wasJoined ? 'player_updated' : 'player_joined',
        player: playerPayload
      }, client.socket);

      broadcastRoster();
      break;

    case 'move':
      if (typeof msg.x === 'number' && typeof msg.z === 'number') {
        client.x = Math.max(-248, Math.min(248, msg.x));
        client.z = Math.max(-248, Math.min(248, msg.z));

        broadcast({
          type: 'player_moved',
          id: client.id,
          x: client.x,
          z: client.z
        }, client.socket);
      }
      break;

    case 'player_ride': {
      if (!client.joined) return;
      const allowedRides = new Set([
        'sled', 'sled_turbo', 'tube_slide',
        'swing', 'swing_boat',
        'carousel', 'carousel_chain', 'ferris',
        'teacups', 'sky_drop', 'campfire',
        'food_pizza', 'food_donuts', 'food_popcorn', 'food_cocoa', 'food_burgers'
      ]);
      const allowedActions = new Set([
        'sit', 'boost', 'trick', 'bell', 'cocoa', 'marshmallow', 'warm', 'leave',
        'eat_pizza', 'eat_hotdog', 'eat_donut', 'eat_waffle', 'eat_popcorn',
        'eat_candy', 'eat_cupcake', 'eat_burger', 'eat_fries', 'drink_soda', 'drink_cocoa'
      ]);
      const rideId = allowedRides.has(msg.rideId) ? msg.rideId : null;
      const action = allowedActions.has(msg.action) ? msg.action : 'sit';
      broadcast({
        type: 'player_ride',
        id: client.id,
        name: client.name,
        avatar: client.avatar || '⭐',
        rideId: action === 'leave' ? null : rideId,
        action
      });
      break;
    }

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

    case 'player_interact': {
      if (!client.joined) return;
      const allowedActions = new Set([
        'wave', 'dance', 'highfive', 'snowball', 'cheer',
        'slap', 'kick', 'hug', 'gift', 'freeze'
      ]);
      const action = allowedActions.has(msg.action) ? msg.action : 'wave';
      const targetId = typeof msg.targetId === 'string' ? msg.targetId.slice(0, 64) : '';
      const targetClient = Array.from(clients.values()).find(c => c.joined && c.id === targetId);
      broadcast({
        type: 'player_interact',
        fromId: client.id,
        fromName: client.name,
        fromAvatar: client.avatar || '⭐',
        targetId: targetClient ? targetClient.id : targetId,
        targetName: targetClient ? targetClient.name : (typeof msg.targetName === 'string' ? msg.targetName.slice(0, 40) : ''),
        action
      });
      break;
    }
  }
}

async function processAndSaveSubmission({ studentName, avatar, day, xp, tmpMediaPath, mediaBuffer, mimeType, mediaData, mediaType, comment }, res) {
  const cleanName = (studentName || '').trim().substring(0, 30);
  const dayNum = parseInt(day, 10);
  const xpNum = parseInt(xp, 10) || 50;
  const cleanAvatar = avatar || '⭐';
  const cleanComment = (comment || '').trim().substring(0, 500);

  const cleanupTmp = () => {
    if (tmpMediaPath) {
      fs.promises.unlink(tmpMediaPath).catch(() => {});
    }
  };

  let mediaSource = tmpMediaPath ? { tmpPath: tmpMediaPath } : (Buffer.isBuffer(mediaBuffer) && mediaBuffer.length > 0 ? mediaBuffer : null);
  let resolvedMime = (mimeType || '').split(';')[0].trim().toLowerCase();

  if (!mediaSource && typeof mediaData === 'string') {
    const isDataMedia = mediaData.startsWith('data:image/') || mediaData.startsWith('data:video/');
    const commaIdx = isDataMedia ? mediaData.indexOf(',') : -1;
    if (commaIdx !== -1) {
      resolvedMime = mediaData.slice(5, commaIdx).split(';')[0].trim().toLowerCase();
      mediaSource = Buffer.from(mediaData.slice(commaIdx + 1), 'base64');
    }
  }

  const resolvedType = mediaType || (resolvedMime.startsWith('video/') ? 'video' : 'image');
  if (!resolvedMime) resolvedMime = resolvedType === 'video' ? 'video/mp4' : 'image/jpeg';

  if (!cleanName || !dayNum || dayNum < 1 || dayNum > 31 || !mediaSource) {
    cleanupTmp();
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Потрібне імʼя, день та файл звіту (фото або відео)' }));
    return;
  }

  // Anti-cheat real-time verification (Kyiv time zone)
  const kyiv = getKyivRealTime();
  if (kyiv.activeAdventDay < dayNum) {
    cleanupTmp();
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: false,
      error: `День ${dayNum} ще закритий! За реальним київським часом зараз ${kyiv.day}.${kyiv.month}. Переведення годинника на пристрої не розблокує завдання 😉`
    }));
    return;
  }

  const subs = loadSubmissions();
  const existingIdx = subs.findIndex(
    s => s.studentName.toLowerCase() === cleanName.toLowerCase() && s.day === dayNum
  );

  if (existingIdx !== -1 && subs[existingIdx].status === 'approved') {
    cleanupTmp();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, submission: subs[existingIdx], alreadyApproved: true }));
    return;
  }

  if (kyiv.activeAdventDay > dayNum) {
    cleanupTmp();
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: false,
      missed: true,
      error: `Час здачі за День ${dayNum} вже минув! Пропущені завдання за попередні дні здавати не можна (зараз ${kyiv.day}.${kyiv.month} за київським часом).`
    }));
    return;
  }

  const submission = {
    id: existingIdx !== -1 ? subs[existingIdx].id : ('sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
    studentName: cleanName,
    avatar: cleanAvatar,
    day: dayNum,
    xp: xpNum,
    mediaType: resolvedType,
    mimeType: resolvedMime,
    hasMedia: true,
    comment: cleanComment,
    status: 'pending',
    submittedAt: new Date().toISOString(),
    reviewedAt: null,
    rejectReason: ''
  };

  await db.upsertSubmissionAsync(submission, mediaSource, resolvedMime);

  // Notify connected clients (e.g. open Admin panel)
  broadcast({
    type: 'new_submission',
    studentName: cleanName,
    avatar: cleanAvatar,
    day: dayNum,
    mediaType: resolvedType,
    comment: cleanComment
  });

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    success: true,
    submission
  }));
}

// HTTP Server
const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = urlObj.pathname;

  // Health check for 24/7 uptime monitoring
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      storage: db.isMongoConnected() ? 'mongodb' : 'json',
      online: clients.size,
      time: new Date().toISOString()
    }));
    return;
  }

  // REST API: Get or save student profile
  if (pathname === '/api/profile') {
    const profiles = loadProfiles();

    if (req.method === 'GET') {
      const studentName = (urlObj.searchParams.get('name') || '').trim();
      const matchKey = Object.keys(profiles).find(k => k.toLowerCase() === studentName.toLowerCase());
      const profile = matchKey ? profiles[matchKey] : null;
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify({ success: true, profile }));
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          const rawName = (data && data.name ? String(data.name) : '').trim().substring(0, 30);
          if (rawName) {
            const existingKey = Object.keys(profiles).find(k => k.toLowerCase() === rawName.toLowerCase()) || rawName;
            const existing = profiles[existingKey] || {};
            const existingDays = Array.isArray(existing.completedDays) ? existing.completedDays : [];
            const incomingDays = Array.isArray(data.completedDays) ? data.completedDays : [];

            const serverEditedAt = typeof existing.adminEditedAt === 'string' ? existing.adminEditedAt : '';
            const clientEditedAt = typeof data.adminEditedAt === 'string' ? data.adminEditedAt : '';
            const respectAdminEdit = Boolean(serverEditedAt && (!clientEditedAt || clientEditedAt < serverEditedAt));

            const mergedDays = respectAdminEdit
              ? existingDays.slice().map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 31).sort((a, b) => a - b)
              : Array.from(new Set([...existingDays, ...incomingDays]))
                  .map(n => parseInt(n, 10))
                  .filter(n => n >= 1 && n <= 31)
                  .sort((a, b) => a - b);

            const nextXp = respectAdminEdit
              ? (Number(existing.xp) || 0)
              : Math.max(Number(existing.xp) || 0, Number(data.xp) || 0);

            const updatedProf = {
              name: rawName || existing.name,
              avatar: data.avatar || existing.avatar || '⭐',
              color: data.color || existing.color || '#3b82f6',
              hat: data.hat || existing.hat || 'santa',
              outfit: data.outfit || existing.outfit || 'classic',
              pants: data.pants || existing.pants || 'classic',
              completedDays: mergedDays,
              xp: nextXp,
              ...(serverEditedAt ? { adminEditedAt: serverEditedAt } : {}),
              updatedAt: new Date().toISOString()
            };
            saveProfileItem(existingKey, updatedProf);
            res.writeHead(200, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store'
            });
            res.end(JSON.stringify({ success: true, profile: updatedProf }));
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
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({ success: true, leaderboard: list }));
    return;
  }

  // REST API: Stream binary raw upload directly to disk (near-zero RAM overhead)
  if (pathname === '/api/submissions/raw' && req.method === 'POST') {
    const tmpPath = db.createTempUploadPath();
    const ws = fs.createWriteStream(tmpPath);
    let totalBytes = 0;
    let aborted = false;

    const abortUpload = () => {
      if (aborted) return;
      aborted = true;
      ws.destroy();
      fs.promises.unlink(tmpPath).catch(() => {});
    };

    req.on('data', chunk => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > 28 * 1024 * 1024) {
        abortUpload();
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Файл занадто великий (максимум 25 МБ)' }));
        req.destroy();
        return;
      }
      if (!ws.write(chunk)) {
        req.pause();
        ws.once('drain', () => {
          if (!aborted) req.resume();
        });
      }
    });

    req.on('aborted', abortUpload);
    req.on('error', abortUpload);

    req.on('end', () => {
      if (aborted) return;
      ws.end(async () => {
        try {
          const decodeHeader = (name) => {
            const val = req.headers[name] || '';
            try { return decodeURIComponent(String(val)); } catch { return String(val); }
          };
          const studentName = decodeHeader('x-student-name');
          const avatar = decodeHeader('x-avatar') || '⭐';
          const day = req.headers['x-day'];
          const xp = req.headers['x-xp'];
          const comment = decodeHeader('x-comment');
          const mediaType = (req.headers['x-media-type'] || 'video').toLowerCase() === 'image' ? 'image' : 'video';
          let mimeType = (decodeHeader('x-mime-type') || req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
          if (!mimeType.startsWith('image/') && !mimeType.startsWith('video/')) {
            mimeType = mediaType === 'image' ? 'image/jpeg' : 'video/mp4';
          }
          if (totalBytes === 0) {
            fs.promises.unlink(tmpPath).catch(() => {});
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Порожній файл' }));
            return;
          }
          await processAndSaveSubmission({ studentName, avatar, day, xp, tmpMediaPath: tmpPath, mimeType, mediaType, comment }, res);
        } catch (err) {
          fs.promises.unlink(tmpPath).catch(() => {});
          console.error('Raw submission upload error:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Помилка обробки файлу на сервері' }));
        }
      });
    });
    return;
  }

  // REST API: Student submits screenshot or video proof with comment for a day
  if (pathname === '/api/submissions' && req.method === 'POST') {
    let body = '';
    let tooLarge = false;
    req.on('data', chunk => {
      body += chunk;
      // Allow up to 38 MB payload (covers 25 MB video base64 + JSON overhead)
      if (body.length > 38 * 1024 * 1024) {
        tooLarge = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Файл занадто великий (максимум 25 МБ)' }));
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (tooLarge) return;
      try {
        const data = JSON.parse(body);
        body = '';
        await processAndSaveSubmission({
          studentName: data.studentName,
          avatar: data.avatar,
          day: data.day,
          xp: data.xp,
          mediaData: data.mediaData || data.imageData || '',
          mediaType: data.mediaType,
          comment: data.comment
        }, res);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // REST API: Student checks their own submission statuses
  if (pathname === '/api/submissions/my' && req.method === 'GET') {
    const studentName = (urlObj.searchParams.get('name') || '').trim().toLowerCase();
    const subs = loadSubmissions();
    const mine = subs
      .filter(s => s.studentName.toLowerCase() === studentName)
      .map(s => ({
        id: s.id,
        day: s.day,
        status: s.status,
        mediaType: s.mediaType || (s.imageData && s.imageData.startsWith('data:video/') ? 'video' : 'image'),
        comment: s.comment || '',
        submittedAt: s.submittedAt,
        reviewedAt: s.reviewedAt,
        rejectReason: s.rejectReason || ''
      }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, submissions: mine }));
    return;
  }

  // REST API: Admin gets lightweight list of submissions (media loaded lazily via /api/admin/media)
  if (pathname === '/api/admin/submissions' && req.method === 'GET') {
    const pin = req.headers['x-admin-pin'] || urlObj.searchParams.get('pin') || '';
    if (pin !== ADMIN_PIN) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
      return;
    }

    const subs = loadSubmissions().filter(s => s.status !== 'rejected');
    const order = { pending: 0, approved: 1 };
    const sorted = subs.slice().sort((a, b) => {
      const oa = order[a.status] ?? 9;
      const ob = order[b.status] ?? 9;
      if (oa !== ob) return oa - ob;
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });

    const lite = sorted.map(s => {
      const rawMedia = s.mediaData || s.imageData || '';
      const mType = s.mediaType || (rawMedia.startsWith('data:video/') ? 'video' : 'image');
      return {
        id: s.id,
        studentName: s.studentName,
        avatar: s.avatar,
        day: s.day,
        xp: s.xp,
        mediaType: mType,
        hasMedia: Boolean(s.hasMedia || rawMedia),
        comment: s.comment || '',
        status: s.status,
        submittedAt: s.submittedAt,
        reviewedAt: s.reviewedAt,
        rejectReason: s.rejectReason || ''
      };
    });

    const kyiv = getKyivRealTime();
    const jsonBuf = Buffer.from(JSON.stringify({
      success: true,
      activeAdventDay: kyiv.activeAdventDay,
      submissions: lite
    }), 'utf-8');
    const acceptEnc = (req.headers['accept-encoding'] || '').toLowerCase();
    if (acceptEnc.includes('gzip') && jsonBuf.length > 512) {
      const gz = zlib.gzipSync(jsonBuf);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
        'Cache-Control': 'no-store'
      });
      res.end(gz);
    } else {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      });
      res.end(jsonBuf);
    }
    return;
  }

  // REST API: Stream binary photo/video media from disk/MongoDB (supports HTTP Range for video & direct download)
  if (pathname === '/api/admin/media' && req.method === 'GET') {
    const pin = req.headers['x-admin-pin'] || urlObj.searchParams.get('pin') || '';
    if (pin !== ADMIN_PIN) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
      return;
    }

    const id = urlObj.searchParams.get('id') || '';
    const isDownload = urlObj.searchParams.get('download') === '1';
    const subs = loadSubmissions();
    const sub = subs.find(s => s.id === id);

    (async () => {
      try {
        const mediaInfo = sub ? await db.getSubmissionMediaFile(id) : null;
        if (!sub || !mediaInfo) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Медіафайл не знайдено' }));
          return;
        }

        const { filePath, size, mimeType } = mediaInfo;
        const headers = {
          'Content-Type': mimeType,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'private, max-age=3600'
        };

        if (isDownload) {
          const subType = (mimeType.split('/')[1] || '').split('+')[0].toLowerCase();
          const extMap = { jpeg: 'jpg', quicktime: 'mov', 'x-msvideo': 'avi', 'x-matroska': 'mkv' };
          const ext = extMap[subType] || subType || (mimeType.startsWith('video/') ? 'mp4' : 'png');
          const safeName = (sub.studentName || 'Учень').replace(/[\\/:*?"<>|]/g, '_').trim().replace(/\s+/g, '_');
          const filename = `Звіт_День_${sub.day}_${safeName}.${ext}`;
          headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`;
        }

        const range = req.headers.range;
        if (range && range.startsWith('bytes=')) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? Math.min(parseInt(parts[1], 10), size - 1) : size - 1;
          if (!isNaN(start) && start >= 0 && start < size && end >= start) {
            res.writeHead(206, {
              ...headers,
              'Content-Range': `bytes ${start}-${end}/${size}`,
              'Content-Length': (end - start) + 1
            });
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
          }
        }

        res.writeHead(200, {
          ...headers,
          'Content-Length': size
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        console.error('Media stream error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Помилка читання медіафайлу' }));
        }
      }
    })();
    return;
  }

  // REST API: Admin approves or rejects a submission and issues reward
  if (pathname === '/api/admin/review' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const pin = req.headers['x-admin-pin'] || data.pin || '';
        if (pin !== ADMIN_PIN) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
          return;
        }

        const { id, action, reason } = data;
        if (!id || !['approve', 'reject'].includes(action)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid parameters' }));
          return;
        }

        const subs = loadSubmissions();
        const sub = subs.find(s => s.id === id);
        if (!sub) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Заявку не знайдено' }));
          return;
        }

        const wasApproved = sub.status === 'approved';
        sub.status = action === 'approve' ? 'approved' : 'rejected';
        sub.reviewedAt = new Date().toISOString();
        sub.rejectReason = action === 'reject' ? (reason || 'Звіт не підійшов, спробуй ще раз') : '';

        if (action === 'reject') {
          // Completely remove rejected report so it disappears from admin list & frees storage
          db.deleteSubmission(sub.id);
        } else {
          // DELETE SCREENSHOT/VIDEO TO SAVE DISK & MEMORY AFTER APPROVAL
          await db.clearSubmissionMedia(sub.id);
          sub.hasMedia = false;
          await db.upsertSubmissionAsync(sub);
        }

        let updatedProfile = null;
        if (action === 'approve' && !wasApproved) {
          const profiles = loadProfiles();
          const key = Object.keys(profiles).find(k => k.toLowerCase() === sub.studentName.toLowerCase()) || sub.studentName;
          const prof = profiles[key] || {
            name: sub.studentName,
            avatar: sub.avatar || '⭐',
            completedDays: [],
            xp: 0
          };
          if (!Array.isArray(prof.completedDays)) prof.completedDays = [];
          if (!prof.completedDays.includes(sub.day)) {
            prof.completedDays.push(sub.day);
            prof.xp = (prof.xp || 0) + (sub.xp || 50);
          }
          prof.updatedAt = new Date().toISOString();
          await db.upsertProfileAsync(key, prof);
          updatedProfile = prof;

          // Update any online WebSocket client for this student
          for (const [, c] of clients) {
            if (c.name && c.name.toLowerCase() === sub.studentName.toLowerCase()) {
              c.completedCount = prof.completedDays.length;
              broadcast({
                type: 'task_completed_announce',
                id: c.id,
                name: c.name,
                avatar: c.avatar,
                day: sub.day,
                xp: sub.xp
              });
            }
          }
          broadcastRoster();
        }

        broadcast({
          type: 'submission_reviewed',
          studentName: sub.studentName,
          day: sub.day,
          status: sub.status,
          xp: sub.xp,
          rejectReason: sub.rejectReason,
          completedDays: updatedProfile ? updatedProfile.completedDays : null,
          totalXp: updatedProfile ? updatedProfile.xp : null
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          submission: { ...sub, mediaData: undefined, imageData: undefined },
          profile: updatedProfile
        }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // REST API: Admin deletes an accidental/extra student nickname from leaderboard
  if (pathname === '/api/admin/delete-profile' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const pin = req.headers['x-admin-pin'] || data.pin || '';
        if (pin !== ADMIN_PIN) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
          return;
        }

        const targetName = (data.name || '').trim();
        if (!targetName) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Не вказано імʼя' }));
          return;
        }

        const deleted = db.deleteProfile(targetName);
        // Also remove any submissions belonging to that deleted accidental nickname
        const matchingSubs = loadSubmissions().filter(
          s => (s.studentName || '').trim().toLowerCase() === targetName.toLowerCase()
        );
        for (const s of matchingSubs) {
          db.deleteSubmission(s.id);
        }

        const profiles = loadProfiles();
        const leaderboard = Object.values(profiles).sort((a, b) => (b.xp || 0) - (a.xp || 0));
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        });
        res.end(JSON.stringify({ success: true, deleted, leaderboard }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // REST API: Admin manually awards a day and/or XP to a student (e.g., video sent to wrong place/day)
  if (pathname === '/api/admin/award' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const pin = req.headers['x-admin-pin'] || data.pin || '';
        if (pin !== ADMIN_PIN) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
          return;
        }

        const studentName = (data.studentName || '').trim().substring(0, 30);
        if (!studentName) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Не вказано імʼя учня' }));
          return;
        }

        const dayNum = data.day ? parseInt(data.day, 10) : null;
        if (dayNum !== null && (isNaN(dayNum) || dayNum < 1 || dayNum > 31)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Невірний номер дня (1..31)' }));
          return;
        }

        const xpDelta = parseInt(data.xp, 10);
        const awardXp = !isNaN(xpDelta) ? xpDelta : 50;

        const profiles = loadProfiles();
        const key = Object.keys(profiles).find(k => k.toLowerCase() === studentName.toLowerCase()) || studentName;
        const prof = profiles[key] || {
          name: studentName,
          avatar: '⭐',
          completedDays: [],
          xp: 0
        };
        if (!Array.isArray(prof.completedDays)) prof.completedDays = [];

        let dayNewlyAdded = false;
        if (dayNum !== null && !prof.completedDays.includes(dayNum)) {
          prof.completedDays.push(dayNum);
          prof.completedDays.sort((a, b) => a - b);
          dayNewlyAdded = true;
        }

        // Award XP if explicitly specified or if awarding a new day (or bonus XP without day)
        if (dayNum === null || dayNewlyAdded || (!isNaN(xpDelta) && xpDelta > 0 && data.forceXp)) {
          prof.xp = Math.max(0, (Number(prof.xp) || 0) + awardXp);
        }
        prof.updatedAt = new Date().toISOString();
        await db.upsertProfileAsync(key, prof);

        // If reassigning/closing an existing misplaced submission
        if (data.sourceSubmissionId) {
          const subs = loadSubmissions();
          const srcSub = subs.find(s => s.id === data.sourceSubmissionId);
          if (srcSub) {
            srcSub.status = 'approved';
            if (dayNum !== null) srcSub.day = dayNum;
            srcSub.reviewedAt = new Date().toISOString();
            await db.clearSubmissionMedia(srcSub.id);
            srcSub.hasMedia = false;
            await db.upsertSubmissionAsync(srcSub);
          }
        }

        for (const [, c] of clients) {
          if (c.name && c.name.toLowerCase() === prof.name.toLowerCase()) {
            c.completedCount = prof.completedDays.length;
            if (dayNum !== null) {
              broadcast({
                type: 'task_completed_announce',
                id: c.id,
                name: c.name,
                avatar: c.avatar,
                day: dayNum,
                xp: awardXp
              });
            }
          }
        }
        broadcastRoster();

        broadcast({
          type: 'profile_awarded',
          studentName: prof.name,
          day: dayNum,
          xp: awardXp,
          completedDays: prof.completedDays,
          totalXp: prof.xp
        });

        const updatedProfiles = loadProfiles();
        const leaderboard = Object.values(updatedProfiles).sort((a, b) => (b.xp || 0) - (a.xp || 0));

        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        });
        res.end(JSON.stringify({ success: true, profile: prof, dayNewlyAdded, leaderboard }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // REST API: Admin directly edits any student's exact XP and completedDays array
  if (pathname === '/api/admin/update-player' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const pin = req.headers['x-admin-pin'] || data.pin || '';
        if (pin !== ADMIN_PIN) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Невірний ПІН-код адміна' }));
          return;
        }

        const studentName = (data.studentName || '').trim().substring(0, 30);
        if (!studentName) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Не вказано імʼя учня' }));
          return;
        }

        const profiles = loadProfiles();
        const key = Object.keys(profiles).find(k => k.toLowerCase() === studentName.toLowerCase()) || studentName;
        const prof = profiles[key] || {
          name: studentName,
          avatar: '⭐',
          color: '#3b82f6',
          hat: 'santa',
          outfit: 'classic',
          pants: 'classic',
          completedDays: [],
          xp: 0
        };

        const rawXp = Number(data.xp);
        if (!isNaN(rawXp)) {
          prof.xp = Math.max(0, Math.round(rawXp));
        }
        if (Array.isArray(data.completedDays)) {
          prof.completedDays = Array.from(new Set(
            data.completedDays
              .map(n => parseInt(n, 10))
              .filter(n => !isNaN(n) && n >= 1 && n <= 31)
          )).sort((a, b) => a - b);
        } else if (!Array.isArray(prof.completedDays)) {
          prof.completedDays = [];
        }

        const nowIso = new Date().toISOString();
        prof.adminEditedAt = nowIso;
        prof.updatedAt = nowIso;
        await db.upsertProfileAsync(key, prof);

        for (const [, c] of clients) {
          if (c.name && c.name.toLowerCase() === prof.name.toLowerCase()) {
            c.completedCount = prof.completedDays.length;
          }
        }
        broadcastRoster();

        broadcast({
          type: 'profile_updated',
          studentName: prof.name,
          xp: prof.xp,
          completedDays: prof.completedDays,
          adminEditedAt: prof.adminEditedAt
        });

        const updatedProfiles = loadProfiles();
        const leaderboard = Object.values(updatedProfiles).sort((a, b) => (b.xp || 0) - (a.xp || 0));

        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        });
        res.end(JSON.stringify({ success: true, profile: prof, leaderboard }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // REST API: Authoritative Server Time in Kyiv timezone
  if (pathname === '/api/time') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, kyiv: getKyivRealTime() }));
    return;
  }

  // REST API: Get or Edit Advent Calendar Tasks
  if (pathname === '/api/tasks') {
    if (req.method === 'GET') {
      const tasks = loadTasks();
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify({ success: true, tasks }));
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          const pin = req.headers['x-admin-pin'] || data.pin || '';
          if (pin !== ADMIN_PIN) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Невірний пароль адміна' }));
            return;
          }

          const tasks = loadTasks();
          if (data.day && data.task) {
            const dayNum = parseInt(data.day, 10);
            const idx = tasks.findIndex(t => t.day === dayNum);
            if (idx !== -1) {
              tasks[idx] = { ...tasks[idx], ...data.task, day: dayNum };
            } else {
              tasks.push({ ...data.task, day: dayNum });
            }
          } else if (Array.isArray(data.tasks)) {
            tasks.splice(0, tasks.length, ...data.tasks);
          }

          tasks.sort((a, b) => a.day - b.day);
          saveTasks(tasks);

          // Broadcast updated tasks to all connected clients
          broadcast({ type: 'tasks_updated', tasks });

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, tasks }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
        }
      });
      return;
    }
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

    fs.stat(filePath, (statErr, finalStats) => {
      if (statErr || !finalStats.isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      let cacheHeaders = {};
      if (ext === '.html' || ext === '.json') {
        cacheHeaders = {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        };
      } else if ((ext === '.js' || ext === '.css') && urlObj.searchParams.has('v')) {
        cacheHeaders = { 'Cache-Control': 'public, max-age=86400' };
      } else if (ext === '.js' || ext === '.css') {
        cacheHeaders = { 'Cache-Control': 'no-cache' };
      } else {
        cacheHeaders = { 'Cache-Control': 'public, max-age=604800' };
      }

      const compressible = ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json' || ext === '.svg';
      const acceptEnc = (req.headers['accept-encoding'] || '').toLowerCase();
      if (compressible && acceptEnc.includes('gzip') && finalStats.size > 512 && finalStats.size < 512 * 1024) {
        if (!server._gzipCache) server._gzipCache = new Map();
        const cacheKey = `${filePath}:${finalStats.mtimeMs}`;
        const cached = server._gzipCache.get(cacheKey);
        if (cached) {
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Encoding': 'gzip',
            'Vary': 'Accept-Encoding',
            'Content-Length': cached.length,
            ...cacheHeaders
          });
          res.end(cached);
          return;
        }
        fs.readFile(filePath, (readErr, content) => {
          if (readErr) {
            res.writeHead(500);
            res.end('Server Error');
            return;
          }
          const gz = zlib.gzipSync(content);
          if (server._gzipCache.size >= 20) {
            const firstKey = server._gzipCache.keys().next().value;
            server._gzipCache.delete(firstKey);
          }
          server._gzipCache.set(cacheKey, gz);
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Encoding': 'gzip',
            'Vary': 'Accept-Encoding',
            'Content-Length': gz.length,
            ...cacheHeaders
          });
          res.end(gz);
        });
        return;
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': finalStats.size,
        ...cacheHeaders
      });
      fs.createReadStream(filePath).pipe(res);
    });
  });
});

setupWebSocketServer(server);

db.init(loadDefaultTasksFromJS).then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    const mem = process.memoryUsage();
    const rssMb = Math.round(mem.rss / 1024 / 1024);
    const heapMb = Math.round(mem.heapUsed / 1024 / 1024);
    console.log(`====================================================`);
    console.log(`⭐ 6-Л «Майбутні зірочки» Адвент-Календар 2026 ⭐`);
    console.log(`Сервер працює 24/7 на порті: ${PORT}`);
    console.log(`Сховище: ${db.isMongoConnected() ? 'MongoDB 🍃' : 'Локальні JSON-файли 💾'} (RAM: ${rssMb} MB, Heap: ${heapMb} MB)`);
    console.log(`Локальне посилання: http://localhost:${PORT}`);
    console.log(`====================================================`);
  });
});
