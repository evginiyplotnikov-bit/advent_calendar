/**
 * Hybrid Storage Layer: MongoDB (when MONGODB_URI is set) + Local JSON fallback
 * Stores submission metadata only in RAM/JSON and keeps binary photo/video media
 * in `data/media/<id>.bin` + MongoDB `submission_chunks` to prevent OOM on 512MB hosts.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');

const CHUNK_BYTES = 3 * 1024 * 1024; // 3 MB raw binary chunks (safely under 16 MB BSON limit)

let MongoClient = null;
try {
  ({ MongoClient } = require('mongodb'));
} catch (e) {
  // mongodb driver not installed locally — JSON fallback will be used
}

let mongoClient = null;
let mongoDb = null;
let mongoConnected = false;

let memTasks = [];
let memProfiles = {};
let memSubmissions = [];

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROFILES_FILE)) {
    fs.writeFileSync(PROFILES_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
  if (!fs.existsSync(SUBMISSIONS_FILE)) {
    fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function getMediaFilePath(subId) {
  const safeId = String(subId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(MEDIA_DIR, `${safeId}.bin`);
}

function createTempUploadPath() {
  ensureDataFiles();
  return path.join(MEDIA_DIR, `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.bin`);
}

async function pruneMediaDiskCache(maxBytes = 80 * 1024 * 1024) {
  if (!mongoConnected) return;
  try {
    const names = await fs.promises.readdir(MEDIA_DIR);
    const files = [];
    let total = 0;
    for (const n of names) {
      if (!n.endsWith('.bin') || n.startsWith('tmp_')) continue;
      const p = path.join(MEDIA_DIR, n);
      const st = await fs.promises.stat(p);
      total += st.size;
      files.push({ p, size: st.size, mtime: st.mtimeMs });
    }
    if (total <= maxBytes) return;
    files.sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (total <= maxBytes * 0.7) break;
      await fs.promises.unlink(f.p).catch(() => {});
      total -= f.size;
    }
  } catch (e) {}
}

function parseDataUrl(rawDataUrl) {
  if (!rawDataUrl || typeof rawDataUrl !== 'string') return null;
  const commaIdx = rawDataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const meta = rawDataUrl.slice(5, commaIdx);
  const mimeType = (meta.split(';')[0] || 'application/octet-stream').trim().toLowerCase();
  const buffer = Buffer.from(rawDataUrl.slice(commaIdx + 1), 'base64');
  return { buffer, mimeType };
}

function stripToMeta(sub, overrideHasMedia = null, overrideMimeType = null) {
  const raw = sub.mediaData || sub.imageData || '';
  const hasMedia = overrideHasMedia !== null
    ? Boolean(overrideHasMedia)
    : Boolean(sub.hasMedia || raw.length > 10 || (sub.chunkCount && sub.chunkCount > 0));

  let mimeType = overrideMimeType || sub.mimeType || '';
  if (!mimeType && typeof raw === 'string' && raw.startsWith('data:')) {
    const commaIdx = raw.indexOf(',');
    if (commaIdx !== -1) {
      mimeType = raw.slice(5, commaIdx).split(';')[0].trim().toLowerCase();
    }
  }
  if (!mimeType) {
    mimeType = sub.mediaType === 'video' ? 'video/mp4' : 'image/jpeg';
  }

  return {
    id: sub.id,
    studentName: sub.studentName,
    avatar: sub.avatar || '⭐',
    day: sub.day,
    xp: sub.xp,
    mediaType: sub.mediaType || (mimeType.startsWith('video/') ? 'video' : 'image'),
    mimeType,
    hasMedia,
    comment: sub.comment || '',
    status: sub.status || 'pending',
    submittedAt: sub.submittedAt,
    reviewedAt: sub.reviewedAt || null,
    rejectReason: sub.rejectReason || ''
  };
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (e) {}
  return fallback;
}

function writeJsonSafe(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.error(`Error writing ${path.basename(filePath)}:`, e.message);
  }
}

function migrateLegacyLocalSubmissions(subs) {
  if (!Array.isArray(subs)) return [];
  let migrated = false;
  const slim = [];
  for (const s of subs) {
    if (!s || !s.id) continue;
    if (s.status === 'rejected') {
      migrated = true;
      continue;
    }
    const raw = s.mediaData || s.imageData || '';
    if (typeof raw === 'string' && raw.startsWith('data:') && raw.length > 10) {
      const parsed = parseDataUrl(raw);
      if (parsed && parsed.buffer.length > 0) {
        try {
          fs.writeFileSync(getMediaFilePath(s.id), parsed.buffer);
        } catch (e) {}
        slim.push(stripToMeta(s, true, parsed.mimeType));
        migrated = true;
        continue;
      }
    }
    const mediaPath = getMediaFilePath(s.id);
    const hasFile = fs.existsSync(mediaPath);
    if (raw) migrated = true;
    slim.push(stripToMeta(s, Boolean(s.hasMedia || hasFile)));
  }
  if (migrated) {
    writeJsonSafe(SUBMISSIONS_FILE, slim);
  }
  return slim;
}

async function init(defaultTasksLoader) {
  ensureDataFiles();

  // 1. Load initial lightweight cache from local JSON files (offloading any legacy base64 blobs to disk)
  const fileTasks = readJsonSafe(TASKS_FILE, []);
  if (Array.isArray(fileTasks) && fileTasks.length > 0) {
    memTasks = fileTasks;
  } else if (typeof defaultTasksLoader === 'function') {
    memTasks = defaultTasksLoader() || [];
    if (memTasks.length > 0) writeJsonSafe(TASKS_FILE, memTasks);
  }

  const fileProfiles = readJsonSafe(PROFILES_FILE, {});
  memProfiles = fileProfiles && typeof fileProfiles === 'object' && !Array.isArray(fileProfiles) ? fileProfiles : {};

  const fileSubs = readJsonSafe(SUBMISSIONS_FILE, []);
  memSubmissions = migrateLegacyLocalSubmissions(fileSubs);

  // 2. Connect to MongoDB if MONGODB_URI is provided (metadata-only query -> zero video bytes in RAM!)
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.log('💾 Сховище: локальні JSON-файли (MONGODB_URI не задано)');
    return;
  }
  if (!MongoClient) {
    console.warn('⚠️ MONGODB_URI задано, але пакет "mongodb" не встановлено. Використовую JSON.');
    return;
  }

  try {
    mongoClient = new MongoClient(uri, {
      maxPoolSize: 4,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000
    });
    await mongoClient.connect();
    const dbName = (process.env.MONGODB_DB || 'advent_6l_2026').trim();
    mongoDb = mongoClient.db(dbName);
    await mongoDb.command({ ping: 1 });
    mongoConnected = true;
    console.log(`🍃 Підключено до MongoDB (база: ${dbName})`);

    // Load or seed tasks
    const tasksCol = mongoDb.collection('tasks');
    const dbTasks = await tasksCol.find({}, { projection: { _id: 0 } }).sort({ day: 1 }).toArray();
    if (dbTasks.length > 0) {
      memTasks = dbTasks;
      writeJsonSafe(TASKS_FILE, memTasks);
    } else if (memTasks.length > 0) {
      await syncAllTasksToMongo(memTasks);
    }

    // Load or seed profiles
    const profilesCol = mongoDb.collection('profiles');
    const dbProfiles = await profilesCol.find({}).toArray();
    if (dbProfiles.length > 0) {
      const nextProfiles = {};
      for (const doc of dbProfiles) {
        const key = doc.name || doc._id;
        const { _id, ...rest } = doc;
        nextProfiles[key] = rest;
      }
      memProfiles = nextProfiles;
      writeJsonSafe(PROFILES_FILE, memProfiles);
    } else if (Object.keys(memProfiles).length > 0) {
      for (const prof of Object.values(memProfiles)) {
        await upsertProfileToMongo(prof);
      }
    }

    // Load lightweight submission metadata ONLY (never pull base64/chunk videos into RAM at boot!)
    const subsCol = mongoDb.collection('submissions');
    const chunksCol = mongoDb.collection('submission_chunks');
    const metaDocs = await subsCol.aggregate([
      {
        $project: {
          _id: 0,
          id: 1,
          studentName: 1,
          avatar: 1,
          day: 1,
          xp: 1,
          mediaType: 1,
          mimeType: 1,
          comment: 1,
          status: 1,
          submittedAt: 1,
          reviewedAt: 1,
          rejectReason: 1,
          chunkCount: 1,
          hasMedia: {
            $or: [
              { $eq: ['$hasMedia', true] },
              { $gt: ['$chunkCount', 0] },
              { $gt: [{ $strLenBytes: { $ifNull: ['$mediaData', ''] } }, 10] },
              { $gt: [{ $strLenBytes: { $ifNull: ['$imageData', ''] } }, 10] }
            ]
          }
        }
      }
    ]).toArray();

    if (metaDocs.length > 0) {
      const activeMeta = [];
      for (const s of metaDocs) {
        if (!s || !s.id) continue;
        if (s.status === 'rejected') {
          await subsCol.deleteOne({ _id: s.id });
          await chunksCol.deleteMany({ subId: s.id });
          continue;
        }
        activeMeta.push(stripToMeta(s, Boolean(s.hasMedia)));
      }
      memSubmissions = activeMeta;
      writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
    } else if (memSubmissions.length > 0) {
      for (const s of memSubmissions) {
        const mediaPath = getMediaFilePath(s.id);
        let buf = null;
        if (s.hasMedia && fs.existsSync(mediaPath)) {
          buf = fs.readFileSync(mediaPath);
        }
        await upsertSubmissionToMongo(s, buf, s.mimeType);
      }
    }
  } catch (err) {
    mongoConnected = false;
    console.error('❌ Помилка підключення до MongoDB (працюю на JSON-резерві):', err.message);
  }
}

async function syncAllTasksToMongo(tasks) {
  if (!mongoConnected || !mongoDb) return;
  try {
    const col = mongoDb.collection('tasks');
    const ops = tasks.map(t => ({
      replaceOne: {
        filter: { _id: t.day },
        replacement: { _id: t.day, ...t },
        upsert: true
      }
    }));
    if (ops.length > 0) await col.bulkWrite(ops);
  } catch (err) {
    console.error('MongoDB syncAllTasks error:', err.message);
  }
}

async function upsertProfileToMongo(profile) {
  if (!mongoConnected || !mongoDb || !profile || !profile.name) return;
  try {
    const normId = profile.name.trim().toLowerCase();
    await mongoDb.collection('profiles').replaceOne(
      { _id: normId },
      { _id: normId, ...profile },
      { upsert: true }
    );
  } catch (err) {
    console.error('MongoDB upsertProfile error:', err.message);
  }
}

async function upsertSubmissionToMongo(meta, mediaSource = null, mimeType = null) {
  if (!mongoConnected || !mongoDb || !meta || !meta.id) return;
  try {
    const subsCol = mongoDb.collection('submissions');
    const chunksCol = mongoDb.collection('submission_chunks');

    const isFileSource = mediaSource && typeof mediaSource === 'object' && !Buffer.isBuffer(mediaSource) && mediaSource.filePath;
    const isBufSource = Buffer.isBuffer(mediaSource) && mediaSource.length > 0;

    if (isFileSource || isBufSource) {
      const resolvedMime = mimeType || meta.mimeType || 'application/octet-stream';
      await chunksCol.deleteMany({ subId: meta.id });
      let totalChunks = 0;

      if (isFileSource) {
        const fh = await fs.promises.open(mediaSource.filePath, 'r');
        try {
          const st = await fh.stat();
          totalChunks = Math.max(1, Math.ceil(st.size / CHUNK_BYTES));
          const readBuf = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, Math.max(1, st.size)));
          let offset = 0;
          let idx = 0;
          while (offset < st.size) {
            const toRead = Math.min(CHUNK_BYTES, st.size - offset);
            const { bytesRead } = await fh.read(readBuf, 0, toRead, offset);
            if (bytesRead <= 0) break;
            await chunksCol.insertOne({
              _id: `${meta.id}_${idx}`,
              subId: meta.id,
              idx,
              mimeType: resolvedMime,
              bin: Buffer.from(readBuf.subarray(0, bytesRead))
            });
            offset += bytesRead;
            idx++;
          }
          totalChunks = idx;
        } finally {
          await fh.close();
        }
      } else {
        totalChunks = Math.ceil(mediaSource.length / CHUNK_BYTES);
        for (let i = 0; i < totalChunks; i++) {
          const slice = mediaSource.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES);
          await chunksCol.insertOne({
            _id: `${meta.id}_${i}`,
            subId: meta.id,
            idx: i,
            mimeType: resolvedMime,
            bin: slice
          });
        }
      }

      const doc = { ...meta, mimeType: resolvedMime, hasMedia: true, mediaData: null, imageData: null, chunkCount: totalChunks };
      await subsCol.replaceOne({ _id: meta.id }, { _id: meta.id, ...doc }, { upsert: true });
      pruneMediaDiskCache();
    } else if (meta.hasMedia === false) {
      await chunksCol.deleteMany({ subId: meta.id });
      const doc = { ...meta, hasMedia: false, mediaData: null, imageData: null, chunkCount: 0 };
      await subsCol.replaceOne({ _id: meta.id }, { _id: meta.id, ...doc }, { upsert: true });
    } else {
      await subsCol.updateOne(
        { _id: meta.id },
        { $set: { ...meta } },
        { upsert: true }
      );
    }
  } catch (err) {
    console.error('MongoDB upsertSubmission error:', err.message);
  }
}

async function getSubmissionMediaFile(subId) {
  const meta = memSubmissions.find(s => s.id === subId);
  if (!meta) return null;

  const filePath = getMediaFilePath(subId);
  if (fs.existsSync(filePath)) {
    const stats = await fs.promises.stat(filePath);
    if (stats.size > 0) {
      return {
        filePath,
        size: stats.size,
        mimeType: meta.mimeType || (meta.mediaType === 'video' ? 'video/mp4' : 'image/jpeg')
      };
    }
  }

  if (!mongoConnected || !mongoDb) return null;

  try {
    const chunksCol = mongoDb.collection('submission_chunks');
    const cursor = chunksCol.find({ subId }).sort({ idx: 1 });
    let resolvedMime = meta.mimeType || (meta.mediaType === 'video' ? 'video/mp4' : 'image/jpeg');
    let chunkIndex = 0;
    let legacyStrChunks = null;
    const tmpOut = `${filePath}.dl`;
    let ws = null;
    let totalWritten = 0;

    try {
      while (await cursor.hasNext()) {
        const c = await cursor.next();
        if (c.bin) {
          if (!ws) ws = fs.createWriteStream(tmpOut);
          if (c.mimeType && chunkIndex === 0) resolvedMime = c.mimeType;
          const chunkBuf = Buffer.isBuffer(c.bin)
            ? c.bin
            : (c.bin.buffer ? Buffer.from(c.bin.buffer) : (typeof c.bin.value === 'function' ? Buffer.from(c.bin.value(true)) : Buffer.alloc(0)));
          if (chunkBuf.length > 0) {
            totalWritten += chunkBuf.length;
            if (!ws.write(chunkBuf)) {
              await new Promise(r => ws.once('drain', r));
            }
          }
        } else if (typeof c.data === 'string') {
          if (!legacyStrChunks) legacyStrChunks = [];
          legacyStrChunks.push(c.data);
        }
        chunkIndex++;
      }
      if (ws) {
        await new Promise((resolve, reject) => {
          ws.on('finish', resolve);
          ws.on('error', reject);
          ws.end();
        });
      }
    } finally {
      await cursor.close().catch(() => {});
    }

    if (totalWritten > 0) {
      await fs.promises.rename(tmpOut, filePath);
      meta.mimeType = resolvedMime;
      pruneMediaDiskCache();
      return { filePath, size: totalWritten, mimeType: resolvedMime };
    }

    if (legacyStrChunks && legacyStrChunks.length > 0) {
      const parsed = parseDataUrl(legacyStrChunks.join(''));
      legacyStrChunks = null;
      if (parsed && parsed.buffer.length > 0) {
        await fs.promises.writeFile(filePath, parsed.buffer);
        meta.mimeType = parsed.mimeType;
        pruneMediaDiskCache();
        return { filePath, size: parsed.buffer.length, mimeType: parsed.mimeType };
      }
    }

    // Legacy fallback: single small submission document with inline base64
    const subsCol = mongoDb.collection('submissions');
    const doc = await subsCol.findOne(
      { $or: [{ _id: subId }, { id: subId }] },
      { projection: { mediaData: 1, imageData: 1 } }
    );
    const raw = doc ? (doc.mediaData || doc.imageData || '') : '';
    const parsed = parseDataUrl(raw);
    if (!parsed || parsed.buffer.length === 0) return null;

    await fs.promises.writeFile(filePath, parsed.buffer);
    meta.mimeType = parsed.mimeType;
    pruneMediaDiskCache();
    return {
      filePath,
      size: parsed.buffer.length,
      mimeType: parsed.mimeType
    };
  } catch (err) {
    console.error('MongoDB getSubmissionMediaFile error:', err.message);
    return null;
  }
}

async function clearSubmissionMedia(subId) {
  if (!subId) return;
  const meta = memSubmissions.find(s => s.id === subId);
  if (meta) meta.hasMedia = false;

  const filePath = getMediaFilePath(subId);
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {}

  if (mongoConnected && mongoDb) {
    try {
      await mongoDb.collection('submission_chunks').deleteMany({ subId });
      await mongoDb.collection('submissions').updateOne(
        { _id: subId },
        { $set: { hasMedia: false, mediaData: null, imageData: null, chunkCount: 0 } }
      );
    } catch (e) {}
  }
}

async function deleteProfileFromMongo(studentName) {
  if (!mongoConnected || !mongoDb || !studentName) return;
  try {
    const normId = studentName.trim().toLowerCase();
    await mongoDb.collection('profiles').deleteOne({ _id: normId });
  } catch (err) {
    console.error('MongoDB deleteProfile error:', err.message);
  }
}

async function deleteSubmissionFromMongo(subId) {
  if (!mongoConnected || !mongoDb || !subId) return;
  try {
    await mongoDb.collection('submissions').deleteOne({ _id: subId });
    await mongoDb.collection('submission_chunks').deleteMany({ subId });
  } catch (err) {
    console.error('MongoDB deleteSubmission error:', err.message);
  }
}

function isMongoConnected() {
  return mongoConnected;
}

function getTasks() {
  return memTasks;
}

function saveAllTasks(tasks) {
  memTasks = tasks;
  writeJsonSafe(TASKS_FILE, memTasks);
  syncAllTasksToMongo(memTasks);
}

function getProfiles() {
  return memProfiles;
}

function upsertProfile(key, profile) {
  memProfiles[key] = profile;
  writeJsonSafe(PROFILES_FILE, memProfiles);
  return upsertProfileToMongo(profile);
}

async function upsertProfileAsync(key, profile) {
  return upsertProfile(key, profile);
}

function deleteProfile(studentName) {
  if (!studentName) return false;
  const target = studentName.trim().toLowerCase();
  let removed = false;
  for (const k of Object.keys(memProfiles)) {
    const pName = (memProfiles[k] && memProfiles[k].name ? memProfiles[k].name : k).trim().toLowerCase();
    if (k.trim().toLowerCase() === target || pName === target) {
      delete memProfiles[k];
      removed = true;
    }
  }
  if (removed) {
    writeJsonSafe(PROFILES_FILE, memProfiles);
    deleteProfileFromMongo(studentName);
  }
  return removed;
}

function getSubmissions() {
  return memSubmissions;
}

async function upsertSubmissionAsync(sub, mediaSource = null, mimeType = null) {
  const isTmpFile = mediaSource && typeof mediaSource === 'object' && !Buffer.isBuffer(mediaSource) && mediaSource.tmpPath;
  const isBuf = Buffer.isBuffer(mediaSource) && mediaSource.length > 0;
  const hasMedia = (isTmpFile || isBuf)
    ? true
    : (sub.hasMedia !== undefined ? Boolean(sub.hasMedia) : false);
  const meta = stripToMeta(sub, hasMedia, mimeType);
  const finalPath = getMediaFilePath(meta.id);

  let mongoMediaSource = null;
  if (isTmpFile) {
    await fs.promises.rename(mediaSource.tmpPath, finalPath);
    mongoMediaSource = { filePath: finalPath };
  } else if (isBuf) {
    await fs.promises.writeFile(finalPath, mediaSource);
    mongoMediaSource = { filePath: finalPath };
  }

  const idx = memSubmissions.findIndex(s => s.id === meta.id);
  if (idx !== -1) {
    memSubmissions[idx] = meta;
  } else {
    memSubmissions.push(meta);
  }
  writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
  return upsertSubmissionToMongo(meta, mongoMediaSource, mimeType);
}

function upsertSubmission(sub, mediaBuffer = null, mimeType = null) {
  return upsertSubmissionAsync(sub, mediaBuffer, mimeType);
}

function deleteSubmission(subId) {
  const before = memSubmissions.length;
  memSubmissions = memSubmissions.filter(s => s.id !== subId);
  try {
    const filePath = getMediaFilePath(subId);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {}
  if (memSubmissions.length !== before) {
    writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
    deleteSubmissionFromMongo(subId);
    return true;
  }
  return false;
}

module.exports = {
  init,
  isMongoConnected,
  getTasks,
  saveAllTasks,
  getProfiles,
  upsertProfile,
  upsertProfileAsync,
  deleteProfile,
  getSubmissions,
  upsertSubmission,
  upsertSubmissionAsync,
  createTempUploadPath,
  getSubmissionMediaFile,
  clearSubmissionMedia,
  deleteSubmission
};
