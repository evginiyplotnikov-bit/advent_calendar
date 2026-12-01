/**
 * Hybrid Storage Layer: MongoDB (when MONGODB_URI is set) + Local JSON fallback
 * Safely handles large video payloads (> 8 MB) by chunking in MongoDB `submission_chunks`.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');

const CHUNK_THRESHOLD = 8 * 1024 * 1024; // 8 MB string threshold (well under 16 MB BSON limit)
const CHUNK_SIZE = 4 * 1024 * 1024;      // 4 MB per chunk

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
  if (!fs.existsSync(PROFILES_FILE)) {
    fs.writeFileSync(PROFILES_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
  if (!fs.existsSync(SUBMISSIONS_FILE)) {
    fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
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

async function init(defaultTasksLoader) {
  ensureDataFiles();

  // 1. Load initial cache from local JSON files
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
  memSubmissions = Array.isArray(fileSubs) ? fileSubs : [];

  // 2. Connect to MongoDB if MONGODB_URI is provided
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.log('💾 Сховище: локальні JSON-файли (MONGODB_URI не задано)');
    return;
  }
  if (!MongoClient) {
    console.warn('⚠️ MONGODB_URI задано, але пакет "mongodb" не встановлено (виконайте npm install). Використовую JSON.');
    return;
  }

  try {
    mongoClient = new MongoClient(uri, {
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

    // Load or seed submissions (reassembling chunked videos if any, dropping legacy rejected ones)
    const subsCol = mongoDb.collection('submissions');
    const chunksCol = mongoDb.collection('submission_chunks');
    const dbSubs = await subsCol.find({}, { projection: { _id: 0 } }).toArray();
    if (dbSubs.length > 0) {
      const activeSubs = [];
      for (const s of dbSubs) {
        if (s.status === 'rejected') {
          await subsCol.deleteOne({ _id: s.id });
          await chunksCol.deleteMany({ subId: s.id });
          continue;
        }
        if (s.chunkCount && s.chunkCount > 0) {
          const chunks = await chunksCol.find({ subId: s.id }).sort({ idx: 1 }).toArray();
          const fullMedia = chunks.map(c => c.data).join('');
          s.mediaData = fullMedia || null;
          s.imageData = fullMedia || null;
          delete s.chunkCount;
        }
        activeSubs.push(s);
      }
      memSubmissions = activeSubs;
      writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
    } else if (memSubmissions.length > 0) {
      memSubmissions = memSubmissions.filter(s => s.status !== 'rejected');
      writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
      for (const s of memSubmissions) {
        await upsertSubmissionToMongo(s);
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

async function upsertSubmissionToMongo(sub) {
  if (!mongoConnected || !mongoDb || !sub || !sub.id) return;
  try {
    const subsCol = mongoDb.collection('submissions');
    const chunksCol = mongoDb.collection('submission_chunks');
    const media = sub.mediaData || sub.imageData || null;

    if (media && media.length > CHUNK_THRESHOLD) {
      const totalChunks = Math.ceil(media.length / CHUNK_SIZE);
      await chunksCol.deleteMany({ subId: sub.id });
      const chunkDocs = [];
      for (let i = 0; i < totalChunks; i++) {
        chunkDocs.push({
          _id: `${sub.id}_${i}`,
          subId: sub.id,
          idx: i,
          data: media.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        });
      }
      if (chunkDocs.length > 0) {
        await chunksCol.insertMany(chunkDocs);
      }
      const metaDoc = { ...sub, mediaData: null, imageData: null, chunkCount: totalChunks };
      await subsCol.replaceOne({ _id: sub.id }, { _id: sub.id, ...metaDoc }, { upsert: true });
    } else {
      await chunksCol.deleteMany({ subId: sub.id });
      const cleanDoc = { ...sub };
      delete cleanDoc.chunkCount;
      await subsCol.replaceOne({ _id: sub.id }, { _id: sub.id, ...cleanDoc }, { upsert: true });
    }
  } catch (err) {
    console.error('MongoDB upsertSubmission error:', err.message);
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

function upsertSubmission(sub) {
  const idx = memSubmissions.findIndex(s => s.id === sub.id);
  if (idx !== -1) {
    memSubmissions[idx] = sub;
  } else {
    memSubmissions.push(sub);
  }
  writeJsonSafe(SUBMISSIONS_FILE, memSubmissions);
  return upsertSubmissionToMongo(sub);
}

async function upsertSubmissionAsync(sub) {
  return upsertSubmission(sub);
}

function deleteSubmission(subId) {
  const before = memSubmissions.length;
  memSubmissions = memSubmissions.filter(s => s.id !== subId);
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
  deleteSubmission
};
