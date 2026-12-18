(async function main(){
'use strict';

require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn } = require('node:child_process');
const express = require('express');
const session = require('express-session');
const { DatabaseSync } = require('node:sqlite');
const multer = require('multer');
const ffprobeStatic = (() => { try { return require('ffprobe-static'); } catch { return null; } })();
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const cloudUrl=String(process.env.LANTERN_STORAGE_URL||'');
const cloudSecret=String(process.env.LANTERN_STORAGE_SECRET||'');
const cloudEnabled=Boolean(cloudUrl && cloudSecret.length>=32);
const maxUploadBytes = Math.min(cloudEnabled?50*1024*1024:Infinity,Math.max(10_000_000, Number(process.env.MAX_UPLOAD_BYTES) || 1024 * 1024 * 1024));
const maxVideoDurationSeconds = 3600;
const VIDEO_LIMITS = Object.freeze({normal:3600,short:300,music:3600});
const MIN_LIVE_FOLLOWERS = 100;
const CREATOR_BADGE_THRESHOLD = 100000;
const CREATOR_BADGE_ID = 'lantern-creator-100k';
const DEVELOPER_ROBLOX_ID = '11864894457'; // Cararenato_Studio10 · immutable OAuth subject
const ffprobeBinary = process.env.FFPROBE_PATH || ffprobeStatic?.path || 'ffprobe';
const ROOT = __dirname;
// Set LANTERN_DATA_DIR to a mounted persistent volume (for example /var/data/lantern).
// Render Free does not provide persistent disks; without this setting, production data is ephemeral.
const configuredDataDir = String(process.env.LANTERN_DATA_DIR || process.env.RENDER_DISK_PATH || '').trim();
const DATA_DIR = configuredDataDir ? path.resolve(configuredDataDir) : path.join(ROOT, '.data');
let HAS_CONFIGURED_PERSISTENT_STORAGE = Boolean(configuredDataDir);
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

function resolveSessionSecret() {
  const supplied = String(process.env.SESSION_SECRET || '').trim();
  if (supplied) {
    if (process.env.NODE_ENV === 'production' && supplied.length < 32) {
      throw new Error('SESSION_SECRET must be at least 32 characters in production.');
    }
    return supplied;
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'development-only-change-this-session-secret';
  }

  // Generate a cryptographically random secret beside the SQLite session store.
  // For a durable production deployment, LANTERN_DATA_DIR must point at persistent storage.
  const secretFile = path.join(DATA_DIR, '.session-secret');
  try {
    const saved = fs.readFileSync(secretFile, 'utf8').trim();
    if (saved.length >= 64) return saved;
  } catch { /* Create the secret below. */ }

  const generated = crypto.randomBytes(48).toString('base64url');
  try {
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    console.warn('SESSION_SECRET was generated locally. Sessions may reset if the host clears the data directory.');
    return generated;
  } catch (error) {
    if (error.code === 'EEXIST') {
      const saved = fs.readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 64) return saved;
    }
    throw new Error(`Could not create SESSION_SECRET: ${error.message}`);
  }
}
const requiredSecret = resolveSessionSecret();
const liveChatClients = new Map();

// LANTERN creator rewards. Thresholds count followers inside LANTERN, not Roblox account followers.
const SPAWN_EFFECTS = [
  { id: 'first-light', name: '첫 번째 빛', threshold: 10, description: '작은 황금빛 별가루와 빛나는 원', symbol: '✦', art: 'gold' },
  { id: 'blue-pulse', name: '블루 펄스', threshold: 50, description: '푸른 에너지 파동', symbol: '◉', art: 'blue' },
  { id: 'rose-butterfly', name: '로즈 버터플라이', threshold: 100, description: '분홍빛 나비와 반짝임', symbol: '🦋', art: 'rose' },
  { id: 'violet-thunder', name: '바이올렛 썬더', threshold: 500, description: '보라색 번개와 원형 오라', symbol: 'ϟ', art: 'violet' },
  { id: 'sunring', name: '선링', threshold: 1000, description: '황금 태양 고리', symbol: '☼', art: 'sun' },
  { id: 'phoenix-rising', name: '피닉스 라이징', threshold: 5000, description: '불사조 날개와 화염', symbol: '♨', art: 'fire' },
  { id: 'violet-vortex', name: '바이올렛 보텍스', threshold: 10000, description: '보라색 우주 소용돌이', symbol: '✺', art: 'vortex' },
  { id: 'diamond-crown', name: '다이아몬드 크라운', threshold: 50000, description: '수정 왕관과 크리스털 파편', symbol: '◇', art: 'diamond' },
  { id: 'celestial', name: '셀레스티얼', threshold: 100000, description: '천상의 날개와 빛의 기둥', symbol: '☽', art: 'celestial' },
  { id: 'dragon-soul', name: '드래곤 소울', threshold: 500000, description: '푸른 용의 형상과 에너지', symbol: '♢', art: 'dragon' },
  { id: 'imperial', name: '임페리얼', threshold: 1000000, description: '흑금 왕관과 왕실 오라', symbol: '♛', art: 'imperial' },
  { id: 'galaxy-gate', name: '갤럭시 게이트', threshold: 5000000, description: '은하 포털과 별자리', symbol: '✧', art: 'galaxy' },
  { id: 'prism-god', name: '프리즘 갓', threshold: 10000000, description: '무지갯빛 프리즘 날개', symbol: '✵', art: 'prism' },
  { id: 'supernova', name: '슈퍼노바', threshold: 50000000, description: '초신성 폭발과 거대한 빛의 파동', symbol: '✹', art: 'supernova' },
  { id: 'lantern-infinity', name: 'LANTERN INFINITY', threshold: 100000000, description: '우주 포털, 거대한 날개, 오로라와 황금빛 초신성', symbol: '∞', art: 'infinity' }
];
const SPAWN_EFFECTS_BY_ID = new Map(SPAWN_EFFECTS.map(effect => [effect.id, effect]));

let cloudRevision=0;
let cloudBroken=false;
let persistTail=Promise.resolve();
const dbPath=path.join(DATA_DIR,'lantern.sqlite');
async function cloud(action,extra={}){
  const response=await fetch(cloudUrl,{method:'POST',headers:{'Content-Type':'application/json','x-lantern-storage-secret':cloudSecret},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('Cloud storage '+action+' failed: '+response.status);
  return response.json();
}
const snapshotKey=crypto.createHash('sha256').update('lantern-snapshot-v1:'+cloudSecret).digest();
function encodeSnapshot(buffer){const iv=crypto.randomBytes(12);const cipher=crypto.createCipheriv('aes-256-gcm',snapshotKey,iv);const data=Buffer.concat([cipher.update(buffer),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');}
function decodeSnapshot(value){const b=Buffer.from(value,'base64');const d=crypto.createDecipheriv('aes-256-gcm',snapshotKey,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]);}
if(cloudEnabled){
  const remote=await cloud('init');
  cloudRevision=Number(remote.revision);
  if(remote.snapshot){
    const decoded=decodeSnapshot(remote.snapshot);
    if(decoded.subarray(0,16).toString()!=='SQLite format 3\0')throw new Error('Invalid snapshot');
    const temp=dbPath+'.restore';
    fs.writeFileSync(temp,decoded,{mode:0o600});
    for(const suffix of ['-wal','-shm'])fs.rmSync(dbPath+suffix,{force:true});
    fs.renameSync(temp,dbPath);
  }
  HAS_CONFIGURED_PERSISTENT_STORAGE=true;
}
const db = new DatabaseSync(dbPath);
function persistCloud(){
  if(!cloudEnabled)return Promise.resolve();
  const job=persistTail.then(async()=>{
    if(cloudBroken)throw new Error('Cloud storage unavailable');
    const temp=path.join(DATA_DIR,'snapshot-'+crypto.randomUUID()+'.sqlite');
    try{
      db.exec("VACUUM INTO '"+temp.replace(/'/g,"''")+"'");
      const result=await cloud('snapshot',{revision:cloudRevision,snapshot:encodeSnapshot(fs.readFileSync(temp))});
      cloudRevision=result.revision;
    }catch(err){cloudBroken=true;throw err;}finally{fs.rmSync(temp,{force:true});}
  });
  persistTail=job.catch(()=>{});return job;
}
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL;')
db.exec(`
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  profile_url TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(user_id),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'other',
  original_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS likes (
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(video_id, user_id)
);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL REFERENCES users(user_id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS comment_reactions (
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CHECK (reaction IN ('like','dislike')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(comment_id, user_id)
);
CREATE TABLE IF NOT EXISTS creator_public_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  banner_title TEXT NOT NULL DEFAULT '',
  banner_description TEXT NOT NULL DEFAULT '',
  roblox_gamepass_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS creator_follows (
  follower_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(follower_id, creator_id),
  CHECK (follower_id <> creator_id)
);
CREATE TABLE IF NOT EXISTS channel_announcements (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS lives (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(user_id),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  stream_path TEXT NOT NULL UNIQUE,
  publish_key_hash TEXT NOT NULL,
  transport TEXT NOT NULL DEFAULT 'webrtc',
  status TEXT NOT NULL DEFAULT 'starting',
  last_heartbeat_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT
);
CREATE TABLE IF NOT EXISTS live_viewers (
  live_id TEXT NOT NULL REFERENCES lives(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(live_id, user_id)
);
CREATE TABLE IF NOT EXISTS live_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  live_id TEXT NOT NULL REFERENCES lives(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS live_messages (
  id TEXT PRIMARY KEY,
  live_id TEXT NOT NULL REFERENCES lives(id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL REFERENCES users(user_id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS creator_achievement_badges (
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL,
  followers_at_unlock INTEGER NOT NULL CHECK(followers_at_unlock >= 100000),
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id,badge_id)
);
CREATE TABLE IF NOT EXISTS creator_spawn_effect_unlocks (
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  effect_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  followers_at_unlock INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, effect_id)
);
CREATE TABLE IF NOT EXISTS creator_spawn_effect_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  effect_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(user_id),
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_videos_status_created ON videos(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lives_status_created ON lives(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_video_created ON comments(video_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comment_reactions_comment ON comment_reactions(comment_id, reaction);
CREATE INDEX IF NOT EXISTS idx_creator_follows_creator ON creator_follows(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creator_follows_follower ON creator_follows(follower_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_announcements_creator_created ON channel_announcements(creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_messages_live_created ON live_messages(live_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_live_signals_target ON live_signals(live_id, to_user_id, id);
CREATE INDEX IF NOT EXISTS idx_live_viewers_seen ON live_viewers(live_id, last_seen_at);
CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  contact_email TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_requests(status, created_at DESC);
`);
db.exec(`CREATE TABLE IF NOT EXISTS live_runtime_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);`);
const liveColumns = new Set(db.prepare('PRAGMA table_info(lives)').all().map(column => column.name));
if (!liveColumns.has('transport')) db.exec("ALTER TABLE lives ADD COLUMN transport TEXT NOT NULL DEFAULT 'webrtc'");
if (!liveColumns.has('last_heartbeat_at')) db.exec('ALTER TABLE lives ADD COLUMN last_heartbeat_at TEXT');
if (!liveColumns.has('spawn_effect_id')) db.exec('ALTER TABLE lives ADD COLUMN spawn_effect_id TEXT');
// v1.7 is browser-screen-share only: end legacy RTMP sessions on upgrade.
db.prepare("UPDATE lives SET status='ended', ended_at=COALESCE(ended_at, datetime('now')) WHERE transport <> 'webrtc' AND status IN ('starting','live')").run();
function lanternFollowerCount(userId) { return followerCache.get(String(userId))?.count || 0; }
function syncSpawnEffectUnlocks(userId, count = lanternFollowerCount(userId)) {
  const insert = db.prepare('INSERT OR IGNORE INTO creator_spawn_effect_unlocks (user_id, effect_id, followers_at_unlock) VALUES (?, ?, ?)');
  for (const effect of SPAWN_EFFECTS) {
    if (count >= effect.threshold) insert.run(String(userId), effect.id, count);
  }
  const existingPreference = db.prepare('SELECT effect_id FROM creator_spawn_effect_preferences WHERE user_id=?').get(String(userId));
  if (!existingPreference) {
    const newest = SPAWN_EFFECTS.filter(effect => count >= effect.threshold).at(-1);
    if (newest) db.prepare('INSERT INTO creator_spawn_effect_preferences (user_id, effect_id) VALUES (?, ?)').run(String(userId), newest.id);
  } else if (existingPreference.effect_id && !db.prepare('SELECT 1 FROM creator_spawn_effect_unlocks WHERE user_id=? AND effect_id=?').get(String(userId), existingPreference.effect_id)) {
    db.prepare("UPDATE creator_spawn_effect_preferences SET effect_id=NULL, updated_at=datetime('now') WHERE user_id=?").run(String(userId));
  }
  return count;
}
function spawnEffectState(userId) {
  const followersCount = syncSpawnEffectUnlocks(userId);
  const unlockedRows = db.prepare('SELECT effect_id, unlocked_at FROM creator_spawn_effect_unlocks WHERE user_id=?').all(String(userId));
  const unlocked = new Map(unlockedRows.map(row => [row.effect_id, row.unlocked_at]));
  const pref = db.prepare('SELECT effect_id FROM creator_spawn_effect_preferences WHERE user_id=?').get(String(userId));
  const effects = SPAWN_EFFECTS.map(effect => ({ ...effect, free: true, unlocked: unlocked.has(effect.id), unlockedAt: unlocked.get(effect.id) || null }));
  const selectedEffect = SPAWN_EFFECTS_BY_ID.get(pref?.effect_id) || null;
  const nextReward = SPAWN_EFFECTS.find(effect => !unlocked.has(effect.id)) || null;
  return { developer: 'Cararenato_Studio10', followersCount, unlockedCount: unlocked.size, selectedEffectId: selectedEffect?.id || null, selectedEffect, nextReward, effects, allUnlocked: unlocked.size === SPAWN_EFFECTS.length };
}
function publicSpawnEffect(effectId) {
  const effect = effectId ? SPAWN_EFFECTS_BY_ID.get(effectId) : null;
  return effect ? { id: effect.id, name: effect.name, symbol: effect.symbol, art: effect.art, threshold: effect.threshold } : null;
}

// Separate verified Roblox status from obsolete manually granted LANTERN Plus.
db.exec("CREATE TABLE IF NOT EXISTS roblox_plus_status (user_id TEXT PRIMARY KEY, subscribed INTEGER NOT NULL CHECK(subscribed IN (0,1)), checked_at INTEGER NOT NULL)");
const videoColumns = new Set(db.prepare('PRAGMA table_info(videos)').all().map(column => column.name));
if (!videoColumns.has('source')) db.exec("ALTER TABLE videos ADD COLUMN source TEXT NOT NULL DEFAULT 'other'");
if (!videoColumns.has('video_kind')) db.exec("ALTER TABLE videos ADD COLUMN video_kind TEXT NOT NULL DEFAULT 'normal' CHECK(video_kind IN ('normal','short','music'))");
if (!videoColumns.has('duration_seconds')) db.exec("ALTER TABLE videos ADD COLUMN duration_seconds REAL");
if (!videoColumns.has('age_restriction')) db.exec("ALTER TABLE videos ADD COLUMN age_restriction INTEGER NOT NULL DEFAULT 0 CHECK (age_restriction IN (0,19))");
if (!videoColumns.has('original_name')) db.exec("ALTER TABLE videos ADD COLUMN original_name TEXT NOT NULL DEFAULT ''");

class SQLiteSessionStore extends session.Store {
  get(sid, callback) {
    try {
      const row = db.prepare('SELECT expires_at, data FROM sessions WHERE sid=?').get(sid);
      if (!row) return callback(null, null);
      if (row.expires_at <= Date.now()) { db.prepare('DELETE FROM sessions WHERE sid=?').run(sid); return callback(null, null); }
      callback(null, JSON.parse(row.data));
    } catch (error) { callback(error); }
  }
  set(sid, sess, callback) {
    try {
      const expires = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + Number(sess.cookie?.maxAge || 86400000);
      db.prepare('INSERT INTO sessions (sid, expires_at, data) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET expires_at=excluded.expires_at, data=excluded.data').run(sid, expires, JSON.stringify(sess));
      if (callback) callback(null);
    } catch (error) { if (callback) callback(error); }
  }
  touch(sid, sess, callback) {
    try {
      const expires = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + Number(sess.cookie?.maxAge || 86400000);
      db.prepare('UPDATE sessions SET expires_at=? WHERE sid=?').run(expires, sid);
      if (callback) callback(null);
    } catch (error) { if (callback) callback(error); }
  }
  destroy(sid, callback) {
    try { db.prepare('DELETE FROM sessions WHERE sid=?').run(sid); if (callback) callback(null); }
    catch (error) { if (callback) callback(error); }
  }
}
// The separate session datastore survives web-service redeployments.
const redisClient = process.env.REDIS_URL ? require('redis').createClient({url:process.env.REDIS_URL,disableOfflineQueue:true,socket:{connectTimeout:5000,reconnectStrategy:retries=>Math.min(250*2**Math.min(retries,5),5000)}}) : null;
if(redisClient) redisClient.on('error',err=>console.error('Session store unavailable:',err.code||'connection error'));
const SESSION_TTL=14*24*60*60;
const sessionEncryptionKey=crypto.createHash('sha256').update('lantern-session-store-v1:'+requiredSecret).digest();
function packSession(sess){
  const iv=crypto.randomBytes(12), cipher=crypto.createCipheriv('aes-256-gcm',sessionEncryptionKey,iv);
  const data=Buffer.concat([cipher.update(JSON.stringify(sess),'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url');
}
function unpackSession(value){
  const buf=Buffer.from(value,'base64url');
  const decipher=crypto.createDecipheriv('aes-256-gcm',sessionEncryptionKey,buf.subarray(0,12));
  decipher.setAuthTag(buf.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)),decipher.final()]).toString('utf8'));
}
class SharedSessionStore extends session.Store {
  key(sid){return 'lantern:session:'+sha256(sid);}
  get(sid,cb){redisClient.get(this.key(sid)).then(raw=>cb(null,raw?unpackSession(raw):null)).catch(cb);}
  set(sid,sess,cb=()=>{}){redisClient.set(this.key(sid),packSession(sess),{EX:SESSION_TTL}).then(()=>cb()).catch(cb);}
  touch(sid,sess,cb=()=>{}){redisClient.expire(this.key(sid),SESSION_TTL).then(()=>cb()).catch(cb);}
  destroy(sid,cb=()=>{}){redisClient.del(this.key(sid)).then(()=>cb()).catch(cb);}
}
app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https://*.rbxcdn.com', 'https://tr.rbxcdn.com', 'https://www.roblox.com'],
      mediaSrc: ["'self'", 'blob:', 'https:'],
      connectSrc: ["'self'", 'https:', 'https://friends.roblox.com', 'stun:', 'turn:', 'turns:'],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(session({
  store: redisClient ? new SharedSessionStore() : new SQLiteSessionStore(),
  name: 'lantern.sid',
  secret: requiredSecret,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 14
  }
}));
// Restore the verified OAuth identity if the local SQLite filesystem was reset.
app.use((req,res,next)=>{
  try {
    const u=req.session?.verifiedUser;
    if(req.session?.userId && u && u.user_id===req.session.userId && !db.prepare('SELECT 1 FROM users WHERE user_id=?').get(u.user_id)){
      db.prepare('INSERT OR IGNORE INTO users(user_id,username,display_name,profile_url,avatar_url) VALUES (?,?,?,?,?)').run(u.user_id,u.username,u.display_name,u.profile_url,u.avatar_url||null);
    }
    next();
  } catch(err){next(err);}
});
// Persist successful mutations before acknowledging them to the browser.
app.use((req,res,next)=>{
  if(!cloudEnabled)return next();
  const ephemeralLive=/^\/api\/live\/[^/]+\/(heartbeat|signals|join|leave|obs\/(prepare|answer|cancel))$/.test(req.path)||/^\/api\/whip\//.test(req.path);
  const write=!ephemeralLive&&!(req.method==='POST'&&req.path==='/api/videos')&&(['POST','PUT','PATCH','DELETE'].includes(req.method)||req.path==='/auth/roblox/callback');
  if(!write)return next();
  if(cloudBroken)return res.status(503).json({error:'영구 저장소 연결 오류입니다. 저장이 중지되었습니다.'});
  const end=res.end.bind(res);
  let ending=false;
  res.end=function(...args){
    if(ending)return res;
    ending=true;
    if(res.statusCode>=400)return end(...args);
    persistCloud().then(()=>end(...args)).catch(err=>{
      console.error('Durable save failed:',err.message);
      if(res.headersSent){res.destroy();return;}
      const message=JSON.stringify({error:'영구 저장에 실패했습니다. 서버가 복구될 때까지 다시 시도하지 마세요.'});
      res.statusCode=503;res.removeHeader('Location');res.removeHeader('ETag');res.setHeader('Content-Type','application/json');res.setHeader('Content-Length',Buffer.byteLength(message));end(message);
    });
    return res;
  };
  next();
});
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));

const apiLimiter = rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false });
const uploadLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false });
const announcementLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const supportLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/api', apiLimiter);

function makeId(bytes = 16) { return crypto.randomBytes(bytes).toString('hex'); }
function broadcastLiveChat(liveId, message) {
  const clients = liveChatClients.get(String(liveId));
  if (!clients) return;
  const frame = `event: message\ndata: ${JSON.stringify(message)}\n\n`;
  for (const client of clients) {
    try { client.write(frame); }
    catch { clients.delete(client); }
  }
  if (!clients.size) liveChatClients.delete(String(liveId));
}
function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function cleanText(value, max) { return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max); }
function hasPlus(id) {
  if (!id) return false;
  const row=db.prepare('SELECT subscribed,checked_at FROM roblox_plus_status WHERE user_id=?').get(String(id));
  return Boolean(row && row.subscribed===1 && row.checked_at > Date.now()-60*60*1000);
}
function creatorBadge(userId) {
  if(String(userId)===DEVELOPER_ROBLOX_ID)return {id:'lantern-developer',label:'LANTERN 개발자',source:'developer',threshold:0,official:false};
  const row = db.prepare('SELECT unlocked_at,followers_at_unlock FROM creator_achievement_badges WHERE user_id=? AND badge_id=?').get(String(userId), CREATOR_BADGE_ID);
  const valid=!!row && typeof row.unlocked_at==='string' && row.unlocked_at.length>0 && Number.isSafeInteger(row.followers_at_unlock) && row.followers_at_unlock>=CREATOR_BADGE_THRESHOLD;
  return valid ? {id:CREATOR_BADGE_ID, label:'LANTERN 100K', threshold:CREATOR_BADGE_THRESHOLD, source:'roblox', unlockedAt:row.unlocked_at} : null;
}
async function syncCreatorBadge(userId,count) {
  if (String(userId)===DEVELOPER_ROBLOX_ID || !Number.isSafeInteger(count) || count < CREATOR_BADGE_THRESHOLD || !db.prepare('SELECT 1 FROM users WHERE user_id=?').get(String(userId))) return;
  const result=db.prepare('INSERT OR IGNORE INTO creator_achievement_badges(user_id,badge_id,followers_at_unlock) VALUES(?,?,?)').run(String(userId),CREATOR_BADGE_ID,count);
  if(result.changes && cloudEnabled) {
    try { await persistCloud(); } catch(err) { console.error('Creator badge save:',err.message); }
  }
}
function safeUser(row) {
  return row ? {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    profileUrl: row.profile_url,
    avatarUrl: row.avatar_url || null,
    isPlus: hasPlus(row.user_id), creatorBadge: creatorBadge(row.user_id)
  } : null;
}
function isConfigured() { return Boolean(String(process.env.ROBLOX_CLIENT_ID || '').trim()); }
function robloxRedirectUri(req) {
  const configured = String(process.env.ROBLOX_REDIRECT_URI || '').trim();
  return configured || `${publicOrigin(req)}/auth/roblox/callback`;
}
function ensureCsrf(req) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString('hex');
  return req.session.csrfToken;
}
function requireAuth(req, res, next) {
  if (!req.session.userId || !db.prepare('SELECT 1 FROM users WHERE user_id=?').get(String(req.session.userId))) return res.status(401).json({ error: 'Roblox 로그인 정보가 만료되었습니다. 다시 로그인한 후 이용하세요.' });
  next();
}
function requireCsrf(req, res, next) {
  const sent = req.get('x-csrf-token');
  if (!sent || !req.session.csrfToken || sent !== req.session.csrfToken) {
    return res.status(403).json({ error: '보안 토큰이 만료되었습니다. 페이지를 새로고침해 주세요.' });
  }
  next();
}
function isAdmin(userId) {
  const ids = (process.env.ADMIN_ROBLOX_USER_IDS || '').split(',').map(v => v.trim()).filter(Boolean);
  return ids.includes(String(userId));
}
function publicOrigin(req) {
  return (process.env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

// Health check is deliberately unauthenticated for local orchestration.
app.get('/api/health', (req, res) => res.json({
  ok: true, service: 'lantern-roblox-live', time: new Date().toISOString(),
  storage: { persistentPathConfigured: HAS_CONFIGURED_PERSISTENT_STORAGE, dataDirectory: DATA_DIR }
}));
app.get('/api/bootstrap', async (req, res) => {
  if(req.session.userId) void refreshCreatorBadge(req.session.userId);
  res.json({
    user: safeUser(req.session.userId ? db.prepare('SELECT * FROM users WHERE user_id = ?').get(req.session.userId) : null),
    csrfToken: ensureCsrf(req),
    robloxConfigured: isConfigured(),
    robloxRedirectUri: robloxRedirectUri(req),
    robloxPlaceId: process.env.ROBLOX_PLACE_ID || null,
    isAdmin: Boolean(req.session.userId && isAdmin(req.session.userId)),
    browserScreenShare: true,
    persistentStorageConfigured: HAS_CONFIGURED_PERSISTENT_STORAGE && !cloudBroken,
    minLiveFollowers: MIN_LIVE_FOLLOWERS,
    maxLiveViewers: Math.max(1, Math.min(8, Number(process.env.WEBRTC_MAX_VIEWERS) || 3)),
    maxUploadBytes: maxUploadBytes,
    maxVideoDurationSeconds: maxVideoDurationSeconds,
    videoLimits: VIDEO_LIMITS
  });
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function oauthFailurePage(res, { title = 'Roblox 로그인에 실패했어요', message = 'Roblox 계정 연결을 완료하지 못했습니다.', code = '', detail = '' } = {}, status = 502) {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeCode = escapeHtml(code);
  const safeDetail = escapeHtml(detail);
  return res.status(status).type('html').send(`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#090a12"><title>${safeTitle} · LANTERN</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -10%,#28204c 0,transparent 48%),#090a12;color:#f5f6fb;font:15px/1.7 system-ui,-apple-system,"Noto Sans KR",sans-serif;display:grid;place-items:center;padding:24px}.card{width:min(100%,650px);padding:36px;border:1px solid #353047;border-radius:24px;background:rgba(18,19,31,.96);box-shadow:0 28px 90px #0008}.brand{font-size:13px;font-weight:800;letter-spacing:3px;color:#b7a3ff}.mark{width:54px;height:54px;border-radius:17px;display:grid;place-items:center;background:linear-gradient(140deg,#9b7aff,#5948c9);font-size:29px;margin:26px 0 18px;box-shadow:0 12px 35px #7656ff55}h1{font-size:27px;line-height:1.3;margin:0 0 12px}p{color:#b7b8c9;margin:0 0 18px}.hint{border:1px solid #4c426d;background:#211d35;border-radius:13px;padding:16px;margin:20px 0;color:#e2dcff}.code{font:12px ui-monospace,monospace;color:#a99aff;overflow-wrap:anywhere}.detail{font-size:13px;color:#9295a9;overflow-wrap:anywhere}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}a{display:inline-flex;text-decoration:none;border-radius:12px;padding:11px 17px;font-weight:700}.primary{background:linear-gradient(110deg,#8d6aff,#6c61e9);color:white}.secondary{border:1px solid #48465a;color:#dedaf0}.foot{font-size:12px;color:#777a91;margin-top:26px}
</style></head><body><main class="card"><div class="brand">✦ LANTERN : ROBLOX LIVE</div><div class="mark">!</div><h1>${safeTitle}</h1><p>${safeMessage}</p>
<div class="hint">${safeCode ? `<strong>오류 코드</strong><div class="code">${safeCode}</div>` : ''}${safeDetail ? `<div class="detail" style="margin-top:8px">${safeDetail}</div>` : ''}</div>
<p>문제는 계정 비밀번호가 아니라 앱 권한 또는 OAuth 설정에서 발생했을 수 있습니다.</p>
<div class="actions"><a class="primary" href="/">LANTERN 홈으로</a><a class="secondary" href="/auth/roblox">다시 로그인</a></div><div class="foot">계정 비밀번호나 보안 쿠키를 LANTERN에 입력하지 마세요.</div></main></body></html>`);
}
async function readOAuthProviderResponse(response) {
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error_description: raw.slice(0, 500) }; }
  return data;
}
function explainOAuthProviderError(errorCode, description) {
  const code = String(errorCode || '').toLowerCase();
  if (code === 'invalid_client' || code === 'unauthorized_client') return 'Roblox가 앱 인증 정보를 거절했습니다. Creator Hub의 Client ID와 해당 앱의 Client Secret이 Render에 정확히 등록되어 있는지 확인하세요.';
  if (code === 'invalid_grant') return '인증 코드가 만료되었거나 이미 사용되었거나 PKCE 검증에 실패했습니다. 로그인을 처음부터 다시 시작하고 Redirect URL이 정확히 일치하는지 확인하세요.';
  if (code === 'invalid_scope') return 'Creator Hub 앱의 Permission Scopes에서 openid와 profile을 허용해야 합니다. profile을 사용하려면 openid도 선택해야 합니다.';
  if (code === 'access_denied') return 'Roblox 계정에서 앱 권한 승인이 취소되었습니다. 동의 화면에서 필요한 권한을 승인해 주세요.';
  return description || 'Roblox 인증 서버가 요청을 거절했습니다. 앱 권한, Client ID/Secret, Redirect URL을 확인하세요.';
}

// Roblox OAuth authorization-code flow with state + PKCE.
app.get('/auth/roblox', authLimiter, async (req, res) => {
  if (!isConfigured()) return oauthFailurePage(res, { title: 'Roblox 연결 설정이 필요해요', message: '서버에 Roblox Client ID가 등록되어 있지 않습니다.', code: 'ROBLOX_CLIENT_ID' }, 503);
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = robloxRedirectUri(req);
  req.session.oauth = { verifier, state, redirectUri, createdAt: Date.now() };
  try {
    await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));
  } catch (err) {
    console.error('Roblox OAuth session save failed:', err.message);
    return oauthFailurePage(res, { title: '로그인 준비에 실패했어요', message: '브라우저 세션을 저장하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.' }, 500);
  }
  const url = new URL('https://apis.roblox.com/oauth/v1/authorize');
  url.search = new URLSearchParams({
    client_id: String(process.env.ROBLOX_CLIENT_ID).trim(), redirect_uri: redirectUri,
    scope: 'openid profile', response_type: 'code', state,
    code_challenge: challenge, code_challenge_method: 'S256'
  }).toString();
  res.redirect(url.toString());
});

app.get('/auth/roblox/callback', authLimiter, async (req, res) => {
  const oauth = req.session.oauth;
  delete req.session.oauth;
  if (req.query.error) {
    const errorCode = cleanText(req.query.error, 100);
    const description = cleanText(req.query.error_description, 400);
    console.error('Roblox OAuth authorization rejected:', { code: errorCode, description });
    return oauthFailurePage(res, { title: 'Roblox가 앱 권한을 거절했어요', message: explainOAuthProviderError(errorCode, description), code: errorCode, detail: description }, 400);
  }
  const age = oauth ? Date.now() - Number(oauth.createdAt || 0) : null;
  const hasCode = typeof req.query.code === 'string' && req.query.code.length > 0;
  const stateMatches = Boolean(oauth && typeof req.query.state === 'string' && req.query.state === oauth.state);
  if (!oauth || age > 10 * 60_000 || !stateMatches || !hasCode) {
    console.error('Roblox OAuth callback validation failed:', { hasSession: Boolean(oauth), hasState: Boolean(req.query.state), stateMatches, hasCode, ageMs: age });
    return oauthFailurePage(res, { title: '로그인 세션을 확인하지 못했어요', message: 'Roblox 인증이 시작된 브라우저 세션과 돌아온 세션이 일치하지 않습니다. 새 탭에서 다시 로그인해 주세요.', code: 'OAUTH_STATE_MISMATCH' }, 400);
  }

  try {
    const clientId = String(process.env.ROBLOX_CLIENT_ID || '').trim();
    const clientSecret = String(process.env.ROBLOX_CLIENT_SECRET || '').trim();
    const form = new URLSearchParams({ grant_type: 'authorization_code', code: req.query.code, client_id: clientId, redirect_uri: oauth.redirectUri || robloxRedirectUri(req), code_verifier: oauth.verifier });
    if (clientSecret) form.set('client_secret', clientSecret);
    const tokenResponse = await fetch('https://apis.roblox.com/oauth/v1/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form,
      signal: AbortSignal.timeout(12_000)
    });
    const tokenData = await readOAuthProviderResponse(tokenResponse);
    if (!tokenResponse.ok) {
      const providerCode = cleanText(tokenData.error || `HTTP_${tokenResponse.status}`, 100);
      const providerDescription = cleanText(tokenData.error_description || tokenData.message || '', 500);
      console.error('Roblox OAuth token exchange rejected:', { status: tokenResponse.status, code: providerCode, description: providerDescription, secretConfigured: Boolean(clientSecret), redirectUri: oauth.redirectUri });
      return oauthFailurePage(res, { title: 'Roblox 토큰 교환에 실패했어요', message: explainOAuthProviderError(providerCode, providerDescription), code: `${tokenResponse.status} · ${providerCode}`, detail: providerDescription }, 502);
    }
    if (!tokenData.access_token) throw new Error('Roblox token response did not include access_token.');
    const infoResponse = await fetch('https://apis.roblox.com/oauth/v1/userinfo', { headers: { Authorization: `Bearer ${tokenData.access_token}` }, signal: AbortSignal.timeout(12_000) });
    const info = await readOAuthProviderResponse(infoResponse);
    if (!infoResponse.ok) {
      const providerCode = cleanText(info.error || `HTTP_${infoResponse.status}`, 100);
      const providerDescription = cleanText(info.error_description || info.message || '', 500);
      console.error('Roblox OAuth userinfo rejected:', { status: infoResponse.status, code: providerCode, description: providerDescription });
      return oauthFailurePage(res, { title: 'Roblox 프로필을 가져오지 못했어요', message: '계정 인증은 진행됐지만 Roblox 프로필 조회가 거절되었습니다. 앱에 openid와 profile 권한이 설정되어 있는지 확인하세요.', code: `${infoResponse.status} · ${providerCode}`, detail: providerDescription }, 502);
    }
    if (!/^\d+$/.test(String(info.sub || ''))) throw new Error('Roblox user ID가 응답에 없습니다. Creator Hub에서 openid 권한을 선택했는지 확인하세요.');
    const user = {
      user_id: String(info.sub), username: cleanText(info.preferred_username || info.nickname || info.name || `Roblox${info.sub}`, 40),
      display_name: cleanText(info.name || info.nickname || info.preferred_username || 'Roblox Creator', 60),
      profile_url: `https://www.roblox.com/users/${encodeURIComponent(info.sub)}/profile`,
      avatar_url: typeof info.picture === 'string' ? info.picture : null
    };
    db.prepare(`INSERT INTO users (user_id, username, display_name, profile_url, avatar_url, updated_at)
      VALUES (@user_id, @username, @display_name, @profile_url, @avatar_url, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name,
      profile_url=excluded.profile_url, avatar_url=excluded.avatar_url, updated_at=datetime('now')`).run(user);
    await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.userId = user.user_id;
    req.session.verifiedUser = user;
    ensureCsrf(req);
    await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));
    res.redirect('/?login=success');
  } catch (err) {
    console.error('Roblox OAuth callback processing failed:', err.message);
    return oauthFailurePage(res, { title: 'Roblox 로그인 처리에 실패했어요', message: '인증 정보를 처리하는 중 문제가 발생했습니다. 아래 오류 코드를 확인하세요.', code: 'OAUTH_CALLBACK_FAILED', detail: cleanText(err.message, 400) }, 502);
  }
});

app.post('/auth/logout', requireAuth, requireCsrf, (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: '로그아웃에 실패했습니다.' });
    res.clearCookie('lantern.sid',{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'});
    res.json({ ok: true });
  });
});

const followerCache = new Map();
const badgeRefreshes = new Map();
const badgeAttemptAt = new Map();
async function getFollowerCount(userId, { forceRefresh = false } = {}) {
  const cached = followerCache.get(String(userId));
  if (!forceRefresh && cached && Date.now() - cached.at < 60_000) return cached.count;
  try {
    const response = await fetch(`https://friends.roblox.com/v1/users/${encodeURIComponent(userId)}/followers/count`, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return forceRefresh ? null : (cached && Date.now() - cached.at < 5 * 60_000 ? cached.count : null);
    const json = await response.json();
    const count = Number(json.count);
    if (!Number.isSafeInteger(count) || count < 0) return null;
    followerCache.set(String(userId), { count, at: Date.now() });
    await syncCreatorBadge(userId,count);
    return count;
  } catch { return forceRefresh ? null : (cached && Date.now() - cached.at < 5 * 60_000 ? cached.count : null); }
}

async function refreshCreatorBadge(userId) {
  const id=String(userId);
  if (creatorBadge(id)) return;
  if (badgeRefreshes.has(id)) return badgeRefreshes.get(id);
  if(Date.now()-(badgeAttemptAt.get(id)||0)<60000)return;
  badgeAttemptAt.set(id,Date.now());
  if(badgeAttemptAt.size>10000)badgeAttemptAt.delete(badgeAttemptAt.keys().next().value);
  const job=(async()=>{try{const count=await getFollowerCount(id); if(count!==null)await syncCreatorBadge(id,count);}catch(err){console.error('Badge check:',err.message);}finally{badgeRefreshes.delete(id);}})();
  badgeRefreshes.set(id,job);return job;
}
async function refreshCreatorBadges(rows, field) {
  await Promise.all([...new Set(rows.map(row=>String(row[field])))].map(refreshCreatorBadge));
}
// Automatic server-side sweep covers registered creators who are not visiting the site.
let badgeSweepCursor='';
let badgeSweepRunning=false;
async function sweepCreatorBadges(){
  if(badgeSweepRunning||cloudBroken)return;
  badgeSweepRunning=true;
  try{
    const rows=db.prepare(`SELECT u.user_id FROM users u LEFT JOIN creator_achievement_badges b
      ON b.user_id=u.user_id AND b.badge_id=? WHERE b.user_id IS NULL AND u.user_id<>? AND u.user_id>? ORDER BY u.user_id LIMIT 16`)
      .all(CREATOR_BADGE_ID,DEVELOPER_ROBLOX_ID,badgeSweepCursor);
    if(!rows.length){badgeSweepCursor='';return;}
    badgeSweepCursor=rows.at(-1).user_id;
    await refreshCreatorBadges(rows,'user_id');
    if(rows.length<16)badgeSweepCursor='';
  }catch(err){console.error('Creator badge sweep:',err.message);}finally{badgeSweepRunning=false;}
}
app.get('/api/roblox/creator-badge/:id', async (req,res)=>{
  const id=String(req.params.id);
  if(!/^[1-9]\d{0,19}$/.test(id))return res.status(400).json({error:'Invalid Roblox User ID'});
  res.setHeader('Cache-Control','public, max-age=30');
  const registered=!!db.prepare('SELECT 1 FROM users WHERE user_id=?').get(id);
  if(!registered && id!==DEVELOPER_ROBLOX_ID)return res.json({userId:id,eligible:false,badge:null,threshold:CREATOR_BADGE_THRESHOLD,source:'roblox',official:false});
  await refreshCreatorBadge(id);
  const badge=creatorBadge(id);
  res.json({userId:id,eligible:!!badge,badge,threshold:badge?.threshold??CREATOR_BADGE_THRESHOLD,source:badge?.source??'roblox',official:false});
});
app.get('/api/me/live-eligibility', requireAuth, async (req, res) => {
  const followersCount = await getFollowerCount(req.session.userId);
  if (followersCount === null) {
    return res.status(503).json({ eligible: false, followersCount: null, requiredFollowers: MIN_LIVE_FOLLOWERS, error: 'Roblox 팔로워 수를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.' });
  }
  res.json({ eligible: followersCount >= MIN_LIVE_FOLLOWERS, followersCount, requiredFollowers: MIN_LIVE_FOLLOWERS });
});

app.get('/api/creators', async (req, res) => {
  const q = cleanText(req.query.q, 80);
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));
  const rows = q
    ? db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_id=u.user_id) AS lantern_followers_count FROM users u WHERE u.username LIKE ? OR u.display_name LIKE ? ORDER BY u.updated_at DESC LIMIT ?`).all(`%${q}%`, `%${q}%`, limit)
    : db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_id=u.user_id) AS lantern_followers_count FROM users u ORDER BY u.updated_at DESC LIMIT ?`).all(limit);
  const items = await Promise.all(rows.map(async row => {
    const followersCount=await getFollowerCount(row.user_id);
    return {...safeUser(row), followersCount, isFollowing:false};
  }));
  res.json({ items });
});

app.get('/api/creators/:id', async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.id)) return res.status(400).json({ error: '잘못된 Roblox User ID입니다.' });
  const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: '아직 LANTERN LIVE에 가입하지 않은 크리에이터입니다.' });
  const videos = db.prepare(`SELECT v.id, v.title, v.description, v.source, v.created_at, v.size_bytes, v.video_kind AS videoKind, v.duration_seconds AS durationSeconds,
      (SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likes,
      (SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id) AS comments,
      (SELECT 1 FROM likes l WHERE l.video_id=v.id AND l.user_id=?) AS viewer_liked
    FROM videos v WHERE v.creator_id = ? AND v.status = 'approved' AND v.age_restriction = 0 ORDER BY v.created_at DESC LIMIT 24`).all(req.session.userId || '', user.user_id);
  const lives = db.prepare(`SELECT id, title, description, created_at FROM lives WHERE creator_id = ? AND status IN ('starting','live') ORDER BY created_at DESC LIMIT 5`).all(user.user_id);
  const announcements = db.prepare(`SELECT id, title, body, created_at FROM channel_announcements WHERE creator_id = ? ORDER BY created_at DESC LIMIT 20`).all(user.user_id);
  const isFollowing = false;
  const followersCount=await getFollowerCount(user.user_id);
  const rewards = spawnEffectState(user.user_id);
  res.json({ creator: { ...safeUser(user), followersCount, isFollowing }, videos, lives, announcements,
    spawnEffects: { developer: rewards.developer, unlockedCount: rewards.unlockedCount, selectedEffect: rewards.selectedEffect } });
});

app.post('/api/creators/:id/follow', requireAuth, requireCsrf, (req,res)=>{
  return res.status(410).json({error:'Roblox 공식 프로필에서 팔로우하세요.'});
});

// Creator banners are ranked by LANTERN followers, recalculated on every request.
app.get('/api/banners', async (req,res)=>{
  const rows=db.prepare("SELECT u.*,s.banner_title,s.banner_description FROM creator_public_settings s JOIN users u ON u.user_id=s.user_id WHERE s.banner_title <> '' LIMIT 100").all();
  const ranked=await Promise.all(rows.map(async row=>({creator:safeUser(row),title:row.banner_title,description:row.banner_description,followersCount:await getFollowerCount(row.user_id)})));
  ranked.sort((a,b)=>(b.followersCount??-1)-(a.followersCount??-1));
  res.json({items:ranked.slice(0,30).map((row,i)=>({...row,rank:i+1}))});
});
app.get('/api/creators/:id/support', (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.id)) return res.status(400).json({ error: '잘못된 Roblox User ID입니다.' });
  const row = db.prepare('SELECT roblox_gamepass_id FROM creator_public_settings WHERE user_id=?').get(req.params.id);
  if (!row?.roblox_gamepass_id) return res.status(404).json({ error: '이 크리에이터는 아직 Roblox 후원 게임 패스를 등록하지 않았습니다.' });
  res.json({ gamepassId: row.roblox_gamepass_id, purchaseUrl: `https://www.roblox.com/game-pass/${encodeURIComponent(row.roblox_gamepass_id)}` });
});

app.get('/api/me/creator-settings', requireAuth, (req,res)=>{
  const row=db.prepare('SELECT banner_title,banner_description,roblox_gamepass_id FROM creator_public_settings WHERE user_id=?').get(req.session.userId);
  res.json({bannerTitle:row?.banner_title||'',bannerDescription:row?.banner_description||'',robloxGamepassId:row?.roblox_gamepass_id||''});
});
app.post('/api/me/creator-settings', requireAuth, requireCsrf, (req, res) => {
  const bannerTitle = cleanText(req.body.bannerTitle, 60);
  const bannerDescription = cleanText(req.body.bannerDescription, 160);
  const rawPassId = String(req.body.robloxGamepassId ?? '').trim();
  if (rawPassId && !/^\d{1,20}$/.test(rawPassId)) return res.status(400).json({ error: '게임 패스 ID는 숫자만 입력하세요.' });
  db.prepare(`INSERT INTO creator_public_settings (user_id, banner_title, banner_description, roblox_gamepass_id, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET banner_title=excluded.banner_title,
      banner_description=excluded.banner_description, roblox_gamepass_id=excluded.roblox_gamepass_id,
      updated_at=datetime('now')`).run(req.session.userId, bannerTitle, bannerDescription, rawPassId);
  res.json({ ok: true, bannerTitle, bannerDescription, robloxGamepassId: rawPassId });
});

app.get('/api/me/following', requireAuth, (req,res)=>res.json({items:[],profileUrl:'https://www.roblox.com/users/'+encodeURIComponent(req.session.userId)+'/profile'}));
app.get('/api/me/spawn-effects', requireAuth, (req, res) => {
  res.json(spawnEffectState(req.session.userId));
});

app.post('/api/me/spawn-effects/select', requireAuth, requireCsrf, (req, res) => {
  const effectId = req.body.effectId === 'none' || req.body.effectId == null ? null : String(req.body.effectId);
  if (effectId && !SPAWN_EFFECTS_BY_ID.has(effectId)) return res.status(400).json({ error: '올바르지 않은 이펙트입니다.' });
  const state = spawnEffectState(req.session.userId);
  if (effectId && !state.effects.some(effect => effect.id === effectId && effect.unlocked)) {
    return res.status(403).json({ error: '아직 해금하지 않은 이펙트입니다. LANTERN 팔로워 목표를 달성하세요.' });
  }
  db.prepare("INSERT INTO creator_spawn_effect_preferences (user_id, effect_id, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET effect_id=excluded.effect_id, updated_at=datetime('now')").run(req.session.userId, effectId);
  // Apply immediately to an active session as well as future broadcasts.
  db.prepare("UPDATE lives SET spawn_effect_id=? WHERE creator_id=? AND status IN ('starting','live')").run(effectId, req.session.userId);
  res.json({ ok: true, selectedEffect: publicSpawnEffect(effectId), appliedToActiveLive: true });
});

app.post('/api/channel-announcements', requireAuth, requireCsrf, announcementLimiter, (req, res) => {
  const title = cleanText(req.body.title, 80);
  const body = cleanText(req.body.body, 1200);
  if (!title || !body) return res.status(400).json({ error: '공지 제목과 내용을 모두 입력하세요.' });
  if (body.length < 2) return res.status(400).json({ error: '공지 내용은 2자 이상 입력하세요.' });
  const id = makeId(12);
  db.prepare('INSERT INTO channel_announcements (id, creator_id, title, body) VALUES (?, ?, ?, ?)').run(id, req.session.userId, title, body);
  const announcement = db.prepare('SELECT id, title, body, created_at FROM channel_announcements WHERE id=?').get(id);
  res.status(201).json({ ok: true, announcement });
});

app.delete('/api/channel-announcements/:id', requireAuth, requireCsrf, (req, res) => {
  const result = db.prepare('DELETE FROM channel_announcements WHERE id=? AND creator_id=?').run(req.params.id, req.session.userId);
  if (!result.changes) return res.status(404).json({ error: '삭제할 공지를 찾을 수 없습니다.' });
  res.json({ ok: true });
});

app.get('/api/me/videos',requireAuth,(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const items=db.prepare('SELECT id,title,status,age_restriction AS ageRestriction,video_kind AS videoKind,duration_seconds AS durationSeconds,size_bytes AS sizeBytes,created_at AS createdAt FROM videos WHERE creator_id=? ORDER BY created_at DESC LIMIT 100').all(req.session.userId);
  res.json({items});
});
app.get('/api/videos', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 24));
  const viewerId = req.session.userId || '';
  const rows = db.prepare(`SELECT v.id, v.creator_id, v.title, v.description, v.mime_type, v.source, v.created_at, v.video_kind, v.duration_seconds,
      u.username, u.display_name, u.avatar_url,
      (SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likes_count,
      (SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id) AS comments_count,
      (SELECT 1 FROM likes l WHERE l.video_id=v.id AND l.user_id=?) AS viewer_liked,
      (SELECT 1 FROM creator_follows f WHERE f.creator_id=v.creator_id AND f.follower_id=?) AS creator_followed
    FROM videos v JOIN users u ON u.user_id=v.creator_id
    WHERE v.status='approved' AND v.age_restriction=0 ORDER BY v.created_at DESC LIMIT ?`).all(viewerId, viewerId, limit);
  await refreshCreatorBadges(rows,'creator_id');
  res.json({ items: rows.map(v => ({
    id: v.id, title: v.title, description: v.description, mimeType: v.mime_type, source: v.source, videoKind:v.video_kind, durationSeconds:v.duration_seconds,
    createdAt: v.created_at, mediaUrl: `/media/${encodeURIComponent(v.id)}`,
    likes: v.likes_count, comments: v.comments_count, liked: Boolean(v.viewer_liked), isFollowingCreator: false,
    creator: { userId: v.creator_id, username: v.username, displayName: v.display_name, avatarUrl: v.avatar_url, creatorBadge: creatorBadge(v.creator_id) }
  })) });
});

app.get('/media/:id', async (req, res) => {
  const row = db.prepare("SELECT file_name,mime_type FROM videos WHERE id=? AND age_restriction=0 AND (status='approved' OR (status='pending' AND creator_id=?))").get(req.params.id,String(req.session?.userId||''));
  if (!row) return res.status(404).end();
  const file = path.join(UPLOAD_DIR, path.basename(row.file_name));
  if(cloudEnabled){
    try{const result=await cloud('read',{name:row.file_name});res.setHeader('Cache-Control','private, no-store');return res.redirect(302,result.url);}
    catch(err){return res.status(503).end();}
  }
  if (!fs.existsSync(file)) return res.status(404).end();
  res.type(row.mime_type);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(file);
});

const directVideoTypes = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const transcodeVideoTypes = new Set(['.mkv', '.flv', '.ts', '.avi', '.mpeg', '.mpg']);
const allowedVideoTypes = new Set([...directVideoTypes, ...transcodeVideoTypes]);
const mimeByExtension = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mkv': 'video/mp4', '.flv': 'video/mp4', '.ts': 'video/mp4', '.avi': 'video/mp4',
  '.mpeg': 'video/mp4', '.mpg': 'video/mp4'
};
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${makeId(16)}${ext}`);
    }
  }),
  limits: { fileSize: maxUploadBytes, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedMime = ['video/mp4', 'video/x-m4v', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/matroska', 'video/x-flv', 'video/mp2t', 'video/x-msvideo', 'application/octet-stream', 'application/x-matroska'];
    const normalizedMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    const allowed = allowedVideoTypes.has(ext) && (allowedMime.includes(normalizedMime) || normalizedMime === '');
    cb(allowed ? null : new Error('지원하는 동영상 형식은 MP4, M4V, WebM, MOV, MKV, FLV, TS, AVI입니다.'), allowed);
  }
});

function probeVideoDuration(inputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffprobeBinary, [
      '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,duration',
      '-of', 'json', inputPath
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(Object.assign(new Error('동영상 길이를 확인하는 시간이 초과되었습니다.'), { code: 'FFPROBE_TIMEOUT' }));
    }, 20_000);
    child.stdout.on('data', chunk => { stdout = (stdout + chunk.toString()).slice(0, 256_000); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-4_000); });
    child.once('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error(stderr || '동영상 파일의 길이를 확인할 수 없습니다.'));
      try {
        const metadata = JSON.parse(stdout);
        const formatDuration = Number(metadata.format?.duration);
        const streamDurations = (metadata.streams || []).map(stream => Number(stream.duration)).filter(Number.isFinite);
        const duration = Number.isFinite(formatDuration) && formatDuration > 0
          ? formatDuration
          : Math.max(0, ...streamDurations);
        if (!Number.isFinite(duration) || duration <= 0) return reject(new Error('동영상 길이 정보를 읽을 수 없습니다. 파일이 손상되지 않았는지 확인해 주세요.'));
        if (!(metadata.streams || []).some(stream => stream.codec_type === 'video')) return reject(new Error('동영상 스트림이 없습니다.'));
        resolve({duration,hasAudio:(metadata.streams || []).some(stream=>stream.codec_type==='audio')});
      } catch (error) {
        reject(error instanceof SyntaxError ? new Error('동영상 정보를 읽을 수 없습니다. 파일을 확인해 주세요.') : error);
      }
    });
  });
}

function runFfmpegTranscode(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const binary = process.env.FFMPEG_PATH || 'ffmpeg';
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath,
      '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outputPath];
    const child = spawn(binary, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-8000); });
    child.once('error', error => reject(error));
    child.once('close', code => code === 0 ? resolve() : reject(new Error(stderr || `FFmpeg 종료 코드 ${code}`)));
  });
}

function insertVideoRecord(v){
  return db.prepare(`INSERT INTO videos(id,creator_id,title,description,file_name,mime_type,size_bytes,source,original_name,status,age_restriction,video_kind,duration_seconds)
    VALUES($id,$creator_id,$title,$description,$file_name,$mime_type,$size_bytes,$source,$original_name,$status,$age_restriction,$video_kind,$duration_seconds)`).run(v);
}
function checkVideoSchema(){
  const id='diagnostic-'+crypto.randomUUID();
  db.exec('SAVEPOINT video_schema_test');
  try{
    db.prepare('INSERT INTO users(user_id,username,display_name,profile_url) VALUES (?,?,?,?)').run(id,'diagnostic','diagnostic','https://www.roblox.com/');
    insertVideoRecord({id,creator_id:id,title:'diagnostic',description:'',file_name:id+'.mp4',mime_type:'video/mp4',size_bytes:1024,source:'other',original_name:'test.mp4',status:'approved',age_restriction:0,video_kind:'normal',duration_seconds:1});
    console.log('Video database insert self-test passed');
  }finally{db.exec('ROLLBACK TO video_schema_test; RELEASE video_schema_test');}
}
app.post('/api/videos', requireAuth, requireCsrf, uploadLimiter, (req, res, next) => {
  if (cloudBroken || (process.env.NODE_ENV === 'production' && !HAS_CONFIGURED_PERSISTENT_STORAGE)) {
    return res.status(503).json({error:'영구 영상 저장소가 연결되지 않아 업로드를 일시 중지했습니다. 기존 데이터 보호를 위한 조치입니다.'});
  }
  upload.single('video')(req, res, err => {
    if (err) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      if (['ENOSPC','EDQUOT','EACCES','EROFS'].includes(err.code)) return res.status(507).json({error:'서버 영상 저장 공간 또는 쓰기 권한을 확인해 주세요.'});
      return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `업로드 한도(${Math.round(maxUploadBytes / 1024 / 1024)} MB)를 초과했습니다.` : '영상 파일 업로드에 실패했습니다. 파일 형식과 네트워크를 확인해 주세요.' });
    }
    next();
  });
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: '업로드할 동영상 파일을 선택하세요.' });
  const title = cleanText(req.body.title, 100);
  const description = cleanText(req.body.description, 700);
  const source = ['roblox_capture', 'pc_recording', 'other'].includes(req.body.source) ? req.body.source : 'other';
  const originalName = cleanText(path.basename(req.file.originalname || 'video'), 180);
  if (!title) {
    fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: '영상 제목을 입력하세요.' });
  }

  const processingStarted=Date.now();
  // No age category is offered. Old clients may not submit mature videos for public release.
  if(req.body.age_restriction!=null && String(req.body.age_restriction)!=='0'){
    fs.unlink(req.file.path,()=>{});
    return res.status(400).json({error:'모든 이용자가 볼 수 있는 동영상만 게시할 수 있습니다.'});
  }
  const ageRestriction=0;
  if(req.body.content_declaration!=='yes'){
    fs.unlink(req.file.path,()=>{});
    return res.status(400).json({error:'게시 권리 및 전체 이용가 콘텐츠 확인에 동의해야 합니다.'});
  }
  const videoKind = String(req.body.video_kind || 'normal');
  if (!Object.hasOwn(VIDEO_LIMITS,videoKind)) {
    fs.unlink(req.file.path,()=>{});
    return res.status(400).json({error:'올바른 영상 유형을 선택하세요.'});
  }
  if (videoKind==='music' && req.body.music_only!=='yes') {
    fs.unlink(req.file.path,()=>{});
    return res.status(400).json({error:'음악 전용 롱폼은 음악 영상임을 확인해야 합니다.'});
  }
  let durationSeconds, hasAudio;
  try {
    ({duration:durationSeconds,hasAudio} = await probeVideoDuration(req.file.path));
  } catch (error) {
    fs.unlink(req.file.path, () => {});
    if (error.code === 'ENOENT') {
      return res.status(503).json({ error: '서버의 동영상 검사 도구가 준비되지 않았습니다. 운영자에게 알려 주세요.' });
    }
    return res.status(415).json({ error: error.code === 'FFPROBE_TIMEOUT' ? error.message : '동영상 파일을 읽을 수 없습니다. 정상적인 MP4, M4V, WebM 또는 MOV 파일인지 확인해 주세요.' });
  }
  if (durationSeconds > VIDEO_LIMITS[videoKind] || (videoKind==='music' && !hasAudio)) {
    fs.unlink(req.file.path,()=>{});
    return res.status(400).json({error:videoKind==='music' && !hasAudio ? '음악 롱폼에는 오디오가 필요합니다.' : '영상 길이 제한: 일반·음악 1시간 / 숏폼 5분'});
  }

  let finalFile = req.file;
  const extension = path.extname(req.file.originalname || '').toLowerCase();
  if (transcodeVideoTypes.has(extension)) {
    const convertedName = `${makeId(16)}.mp4`;
    const convertedPath = path.join(UPLOAD_DIR, convertedName);
    try {
      await runFfmpegTranscode(req.file.path, convertedPath);
      const convertedStat = fs.statSync(convertedPath);
      fs.unlink(req.file.path, () => {});
      finalFile = { filename: convertedName, mimetype: 'video/mp4', size: convertedStat.size };
    } catch (error) {
      fs.unlink(req.file.path, () => {});
      fs.unlink(convertedPath, () => {});
      const missingFfmpeg = error.code === 'ENOENT';
      return res.status(415).json({ error: missingFfmpeg
        ? '이 영상 형식을 변환하려면 FFmpeg가 필요합니다. 서버에 FFmpeg를 설치하거나 MP4 형식으로 변환해 주세요.'
        : '동영상 변환에 실패했습니다. 원본 파일이 정상인지 확인하거나 MP4 형식으로 변환해 주세요.' });
    }
  }

  const id = makeId(12);
  // Publish eligible uploads on verified storage commit; legacy restricted uploads stay private.
  // Technical metadata validation is not an automated content-safety review.
  const status='approved';
  const storedPath = path.join(UPLOAD_DIR, path.basename(finalFile.filename));
  try {
    const fd = fs.openSync(storedPath, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const stored = fs.statSync(storedPath);
    if (!stored.isFile() || stored.size !== finalFile.size || stored.size <= 0) throw new Error('Stored video size mismatch');
    if(cloudEnabled){
      if(stored.size>maxUploadBytes)throw new Error('File exceeds free storage limit');
      const target=await cloud('upload',{name:finalFile.filename});
      const mime=finalFile.mimetype||mimeByExtension[extension]||'video/mp4';
      const signedUrl=new URL(target.url);
      if(signedUrl.protocol!=='https:' || signedUrl.hostname!==new URL(cloudUrl).hostname)throw new Error('Invalid storage endpoint');
      const uploadResponse=await fetch(signedUrl,{method:'PUT',headers:{'Content-Type':mime,'Cache-Control':'max-age=0','x-upsert':'false'},body:fs.readFileSync(storedPath),signal:AbortSignal.timeout(180000)});
      if(!uploadResponse.ok){console.error('Storage upload response:',uploadResponse.status,(await uploadResponse.text()).slice(0,300));throw new Error('Cloud upload failed: '+uploadResponse.status);}
      await uploadResponse.arrayBuffer();
      const read=await cloud('read',{name:finalFile.filename});
      const verification=await fetch(read.url,{method:'GET',headers:{Range:'bytes=0-0'},signal:AbortSignal.timeout(15000)});
      if(!verification.ok)throw new Error('Stored object cannot be read');
      const range=verification.headers.get('content-range');
      const length=range?Number(range.split('/').pop()):Number(verification.headers.get('content-length'));
      await verification.body?.cancel();
      if(length!==stored.size)throw new Error('Remote object size mismatch');
    }
    insertVideoRecord({id,creator_id:String(req.session.userId),title,description,file_name:finalFile.filename,mime_type:mimeByExtension[extension]||finalFile.mimetype||'video/mp4',size_bytes:Number(stored.size),source,original_name:originalName,status,age_restriction:ageRestriction,video_kind:videoKind,duration_seconds:Number(durationSeconds)});
    await persistCloud();
  } catch (error) {
    try{db.prepare('DELETE FROM videos WHERE id=?').run(id);}catch(cleanup){console.error('Video row cleanup failed:',cleanup.message);}
    if(cloudEnabled && !cloudBroken){try{await cloud('remove',{name:finalFile.filename});}catch(cleanup){console.error('Cloud cleanup failed:',cleanup.message);}}
    fs.unlink(storedPath, () => {});
    console.error('Video storage commit failed:', error.code || '',error.message);
    const sqlError=String(error.code||'').includes('SQLITE');
    return res.status(sqlError?500:507).json({error:sqlError?'영상 데이터베이스 등록에 실패했습니다. (VIDEO_DB_WRITE)':'영상 파일 저장에 실패했습니다. (VIDEO_STORAGE_WRITE)'});
  }
  if(cloudEnabled)fs.unlink(storedPath,()=>{});
  const processingMs=Date.now()-processingStarted;
  res.status(201).json({ok:true,id,status,source,ageRestriction,processingMs,message:'업로드 완료 · 동영상이 공개되었습니다.'});
});

// Retain the old database restriction field to keep previously hidden content private.
app.patch('/api/videos/:id/age-restriction',requireAuth,requireCsrf,(_req,res)=>res.status(410).json({error:'시청 연령 선택 기능이 종료되었습니다.'}));
app.get('/api/videos/:id/comments', async (req, res) => {
  const video = db.prepare("SELECT id FROM videos WHERE id = ? AND status = 'approved' AND age_restriction = 0").get(req.params.id);
  if (!video) return res.status(404).json({ error: '영상을 찾을 수 없습니다.' });
  const items = db.prepare(`SELECT c.id, c.body, c.created_at, u.user_id, u.username, u.display_name, u.avatar_url,
      (SELECT COUNT(*) FROM comment_reactions r WHERE r.comment_id=c.id AND r.reaction='like') AS likes_count,
      (SELECT COUNT(*) FROM comment_reactions r WHERE r.comment_id=c.id AND r.reaction='dislike') AS dislikes_count,
      (SELECT r.reaction FROM comment_reactions r WHERE r.comment_id=c.id AND r.user_id=? LIMIT 1) AS my_reaction
    FROM comments c JOIN users u ON u.user_id=c.creator_id WHERE c.video_id=? ORDER BY c.created_at ASC LIMIT 100`).all(req.session.userId || '', req.params.id);
  await refreshCreatorBadges(items,'user_id');
  res.json({ items: items.map(c => ({ ...c, creatorBadge:creatorBadge(c.user_id), likes: Number(c.likes_count), dislikes: Number(c.dislikes_count), myReaction: c.my_reaction || null })) });
});

app.post('/api/videos/:id/comments', requireAuth, requireCsrf, (req, res) => {
  const video = db.prepare("SELECT id FROM videos WHERE id = ? AND status = 'approved' AND age_restriction = 0").get(req.params.id);
  if (!video) return res.status(404).json({ error: '영상을 찾을 수 없습니다.' });
  const body = cleanText(req.body.body, 500);
  if (!body) return res.status(400).json({ error: '댓글 내용을 입력하세요.' });
  const id = makeId(12);
  db.prepare('INSERT INTO comments (id, video_id, creator_id, body) VALUES (?, ?, ?, ?)').run(id, req.params.id, req.session.userId, body);
  res.status(201).json({ ok: true, id });
});

app.post('/api/comments/:id/reaction', requireAuth, requireCsrf, (req, res) => {
  const reaction = ['like', 'dislike'].includes(req.body.reaction) ? req.body.reaction : null;
  if (!reaction) return res.status(400).json({ error: '좋아요 또는 싫어요를 선택하세요.' });
  const comment = db.prepare(`SELECT c.id FROM comments c JOIN videos v ON v.id=c.video_id WHERE c.id=? AND v.status='approved' AND v.age_restriction=0`).get(req.params.id);
  if (!comment) return res.status(404).json({ error: '댓글을 찾을 수 없습니다.' });
  const existing = db.prepare('SELECT reaction FROM comment_reactions WHERE comment_id=? AND user_id=?').get(req.params.id, req.session.userId);
  if (existing?.reaction === reaction) db.prepare('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?').run(req.params.id, req.session.userId);
  else db.prepare(`INSERT INTO comment_reactions (comment_id, user_id, reaction) VALUES (?, ?, ?)
    ON CONFLICT(comment_id, user_id) DO UPDATE SET reaction=excluded.reaction, created_at=datetime('now')`).run(req.params.id, req.session.userId, reaction);
  const counts = db.prepare(`SELECT
      (SELECT COUNT(*) FROM comment_reactions WHERE comment_id=? AND reaction='like') AS likes,
      (SELECT COUNT(*) FROM comment_reactions WHERE comment_id=? AND reaction='dislike') AS dislikes`).get(req.params.id, req.params.id);
  const current = db.prepare('SELECT reaction FROM comment_reactions WHERE comment_id=? AND user_id=?').get(req.params.id, req.session.userId);
  res.json({ myReaction: current?.reaction || null, likes: Number(counts.likes), dislikes: Number(counts.dislikes) });
});

app.post('/api/videos/:id/like', requireAuth, requireCsrf, (req, res) => {
  const video = db.prepare("SELECT id FROM videos WHERE id = ? AND status = 'approved' AND age_restriction = 0").get(req.params.id);
  if (!video) return res.status(404).json({ error: '영상을 찾을 수 없습니다.' });
  const existing = db.prepare('SELECT 1 FROM likes WHERE video_id=? AND user_id=?').get(req.params.id, req.session.userId);
  if (existing) db.prepare('DELETE FROM likes WHERE video_id=? AND user_id=?').run(req.params.id, req.session.userId);
  else db.prepare('INSERT INTO likes (video_id, user_id) VALUES (?, ?)').run(req.params.id, req.session.userId);
  const count = db.prepare('SELECT COUNT(*) AS count FROM likes WHERE video_id=?').get(req.params.id).count;
  res.json({ liked: !existing, likes: count });
});

app.get('/api/live', async (req, res) => {
  expireStaleSiteLives();
  db.prepare("DELETE FROM live_viewers WHERE last_seen_at < datetime('now','-45 seconds')").run();
  db.prepare("DELETE FROM live_signals WHERE created_at < datetime('now','-10 minutes')").run();
  const rows = db.prepare(`SELECT l.id, l.creator_id, l.title, l.description, l.status, l.created_at, l.transport, l.stream_path, l.spawn_effect_id,
      u.username, u.display_name, u.avatar_url,
      (SELECT COUNT(*) FROM live_viewers v WHERE v.live_id=l.id AND v.last_seen_at >= datetime('now','-45 seconds')) AS viewer_count,
      (SELECT 1 FROM creator_follows f WHERE f.creator_id=l.creator_id AND f.follower_id=?) AS creator_followed
    FROM lives l JOIN users u ON u.user_id=l.creator_id
    WHERE l.transport='webrtc' AND l.status='live' ORDER BY l.created_at DESC LIMIT 40`).all(req.session.userId || '');
  await refreshCreatorBadges(rows,'creator_id');
  res.json({ items: rows.map(l => ({
    id: l.id, title: l.title, description: l.description, status: l.status, transport: l.transport, spawnEffect: publicSpawnEffect(l.spawn_effect_id),
    viewerCount: Number(l.viewer_count || 0), createdAt: l.created_at,
    creator: { userId: l.creator_id, username: l.username, displayName: l.display_name, avatarUrl: l.avatar_url, isFollowing: false, creatorBadge: creatorBadge(l.creator_id) }
  })) });
});

app.get('/api/me/live', requireAuth, (req, res) => {
  expireStaleSiteLives();
  const live = db.prepare("SELECT id, title, description, status, transport, created_at, spawn_effect_id FROM lives WHERE creator_id=? AND status IN ('starting','live') ORDER BY created_at DESC LIMIT 1").get(req.session.userId);
  res.json({ live: live ? { ...live, spawnEffect: publicSpawnEffect(live.spawn_effect_id) } : null });
});

// Browser-native live sessions: the broadcaster selects a Roblox window in the site.
// This server only handles authenticated WebRTC signaling, presence, and live chat.
app.post('/api/live', requireAuth, requireCsrf, async (req, res) => {
  const title = cleanText(req.body.title, 100);
  const description = cleanText(req.body.description, 700);
  if (!title) return res.status(400).json({ error: '방송 제목을 입력하세요.' });

  const followersCount = await getFollowerCount(req.session.userId);
  if (followersCount === null) return res.status(503).json({ error: 'Roblox 팔로워 수를 확인할 수 없어 방송을 시작할 수 없습니다. 잠시 후 다시 시도해 주세요.' });
  if (followersCount < MIN_LIVE_FOLLOWERS) {
    return res.status(403).json({ error: `라이브 방송은 Roblox 팔로워 ${MIN_LIVE_FOLLOWERS}명 이상부터 가능합니다. 현재 ${followersCount.toLocaleString()}명입니다.`, followersCount, requiredFollowers: MIN_LIVE_FOLLOWERS });
  }
  const active = db.prepare("SELECT id FROM lives WHERE creator_id=? AND status IN ('starting','live')").get(req.session.userId);
  if (active) return res.status(409).json({ error: '이미 진행 중인 방송이 있습니다. 기존 방송을 종료하거나 다시 연결하세요.' });

  const id = makeId(10);
  const streamPath = `live/${id}`;
  // Retain the legacy NOT NULL column for database compatibility; this random hash is never used as a stream key.
  const internalRandomHash = sha256(crypto.randomBytes(32).toString('hex'));
  const rewardState = spawnEffectState(req.session.userId);
  const spawnEffectId = rewardState.selectedEffectId;
  db.prepare("INSERT INTO lives (id, creator_id, title, description, stream_path, publish_key_hash, transport, status, spawn_effect_id) VALUES (?, ?, ?, ?, ?, ?, 'webrtc', 'starting', ?)")
    .run(id, req.session.userId, title, description, streamPath, internalRandomHash, spawnEffectId);

  res.status(201).json({
    ok: true, id, title, description, transport: 'webrtc', status: 'starting',
    maxViewers: Math.max(1, Math.min(8, Number(process.env.WEBRTC_MAX_VIEWERS) || 3)),
    spawnEffect: publicSpawnEffect(spawnEffectId),
    message: '방송 방이 생성되었습니다. Roblox 게임 창을 선택해 화면 공유를 시작하세요.'
  });
});

function expireStaleSiteLive(liveId) {
  const expired = db.prepare("SELECT id FROM lives WHERE id=? AND transport='webrtc' AND status='live' AND last_heartbeat_at < datetime('now','-45 seconds')").get(liveId);
  if (!expired) return false;
  db.prepare("UPDATE lives SET status='ended', ended_at=datetime('now') WHERE id=?").run(liveId);
  db.prepare('DELETE FROM live_viewers WHERE live_id=?').run(liveId);
  db.prepare('DELETE FROM live_signals WHERE live_id=?').run(liveId);
  return true;
}
function expireStaleSiteLives() {
  const expired = db.prepare("SELECT id FROM lives WHERE transport='webrtc' AND status='live' AND last_heartbeat_at < datetime('now','-45 seconds')").all();
  for (const row of expired) expireStaleSiteLive(row.id);
  db.prepare("UPDATE lives SET status='ended', ended_at=datetime('now') WHERE transport='webrtc' AND status='starting' AND COALESCE(last_heartbeat_at,created_at) < datetime('now','-20 minutes')").run();
}
async function getIceServers({ preferLocal = false } = {}) {
  const servers = [{ urls: process.env.STUN_URL || 'stun:stun.l.google.com:19302' }];
  const sharedSecret = String(process.env.TURN_SHARED_SECRET || '').trim();
  const configuredUrls = String(process.env.TURN_URLS || '').split(',').map(value => value.trim()).filter(Boolean);
  const registered = db.prepare("SELECT value FROM live_runtime_settings WHERE key='turn_public_host' AND updated_at >= datetime('now','-10 minutes')").get();
  const publicHost = String(process.env.TURN_PUBLIC_HOST || registered?.value || '').trim();
  const registeredLocal = db.prepare("SELECT value FROM live_runtime_settings WHERE key='turn_local_host' AND updated_at >= datetime('now','-10 minutes')").get();
  const localHost = String(registeredLocal?.value || '').trim();
  const selectedHost = preferLocal && net.isIP(localHost) === 4 ? localHost : publicHost;
  const turnUrls = configuredUrls.length ? configuredUrls : (net.isIP(selectedHost) === 4 ? [
    `turn:${selectedHost}:3478?transport=udp`,
    `turn:${selectedHost}:3478?transport=tcp`
  ] : []);

  // Self-hosted Coturn: issue short-lived TURN REST credentials. The shared
  // secret stays on Render and the Windows TURN host; only expiring credentials
  // are sent to browsers. Coturn validates them using use-auth-secret.
  if (sharedSecret.length >= 32 && turnUrls.length) {
    const ttlSeconds = Math.max(300, Math.min(86400, Number(process.env.TURN_CREDENTIAL_TTL_SECONDS) || 3600));
    const expiry = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expiry}:lantern-live`;
    const credential = crypto.createHmac('sha1', sharedSecret).update(username).digest('base64');
    servers.push({ urls: turnUrls, username, credential });
  } else if (turnUrls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    // Optional static credentials for local diagnostics only.
    servers.push({ urls: turnUrls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  }
  return servers;
}
function hasTurnServer(servers) {
  return servers.some(server => {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    return urls.some(url => /^turns?:/i.test(String(url)));
  });
}
function activeViewerCount(liveId) {
  db.prepare("DELETE FROM live_viewers WHERE live_id=? AND last_seen_at < datetime('now','-45 seconds')").run(liveId);
  return Number(db.prepare('SELECT COUNT(*) AS count FROM live_viewers WHERE live_id=?').get(liveId).count);
}
function pruneLiveSignals(liveId) {
  db.prepare("DELETE FROM live_signals WHERE live_id=? AND created_at < datetime('now','-10 minutes')").run(liveId);
}

// Browser-native live sessions: only signaling passes through this server.
// Audio/video uses direct WebRTC peer-to-peer connections (no server transcoding).
// The Windows Coturn host registers its current public IPv4 address here.
// Authentication uses the same high-entropy secret as Coturn's REST credential mode.
app.post('/api/internal/turn/register', (req, res) => {
  const expectedSecret = String(process.env.TURN_SHARED_SECRET || '').trim();
  const suppliedSecret = String(req.get('x-lantern-turn-secret') || '').trim();
  if (expectedSecret.length < 32 || suppliedSecret.length !== expectedSecret.length) {
    return res.status(401).json({ error: 'TURN registration is not configured or unauthorized.' });
  }
  const expected = Buffer.from(expectedSecret, 'utf8');
  const supplied = Buffer.from(suppliedSecret, 'utf8');
  if (!crypto.timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ error: 'TURN registration is unauthorized.' });
  }
  const host = String(req.body?.host || '').trim();
  if (net.isIP(host) !== 4 || /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) {
    return res.status(400).json({ error: 'A public IPv4 address is required.' });
  }
  const localHost = String(req.body?.localHost || '').trim();
  db.prepare(`INSERT INTO live_runtime_settings (key, value, updated_at) VALUES ('turn_public_host', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')`).run(host);
  if (net.isIP(localHost) === 4 && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(localHost)) {
    db.prepare(`INSERT INTO live_runtime_settings (key, value, updated_at) VALUES ('turn_local_host', ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')`).run(localHost);
  }
  res.json({ ok: true, registered: true });
});


/* OBS WHIP signaling bridge. Media goes directly from OBS to its owner's
 * browser, then via the existing WebRTC fan-out. Only ephemeral SDP and
 * hashed, session-scoped bearer tokens live on this host. */
const obsRooms = new Map();
const OBS_KEY_TTL = 15 * 60_000;
const OBS_STUDIO_IDLE = 90_000;
const OBS_MAX_ROOMS = 100;
const obsApiLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false });
const obsOwner = (req) => db.prepare("SELECT id,creator_id,status FROM lives WHERE id=? AND creator_id=? AND transport='webrtc' AND status IN ('starting','live')").get(req.params.id,req.session.userId);
const obsRoomForOwner = (req) => {
  const room=obsRooms.get(req.params.id);
  return room && room.owner===String(req.session.userId) && room.browserSession===req.sessionID ? room : null;
};
const obsBearerValid = (req,room) => {
  const raw=String(req.get('authorization')||'');
  if (!/^Bearer [a-f0-9]{64}$/i.test(raw)) return false;
  const provided=Buffer.from(sha256(raw.slice(7)), 'hex');
  const expected=Buffer.from(room.tokenHash,'hex');
  return provided.length===expected.length && crypto.timingSafeEqual(provided,expected);
};
function obsSnapshot(room){
  return {state:room.state,sessionId:room.sessionId,offer:room.state==='offered'?room.offer:null,candidates:room.candidates.slice(),reason:room.reason};
}
function emitObsState(room){
  if(!room)return;
  const frame='data: '+JSON.stringify(obsSnapshot(room))+'\n\n';
  for(const client of room.subscribers||[]){
    if(client.destroyed||client.writableEnded)room.subscribers.delete(client);
    else try{client.write(frame);}catch{room.subscribers.delete(client);}
  }
}
function iceLinkHeader(servers,includeCredentials=true){
  const links=[];
  for(const server of servers||[]){
    for(const url of (Array.isArray(server.urls)?server.urls:[server.urls])){
      if(typeof url!=='string'||!/^stuns?:|^turns?:/i.test(url)||/[<>\r\n]/.test(url))continue;
      if(/^turns?:/i.test(url)){
        if(!includeCredentials||!server.username||!server.credential)continue;
        links.push('<'+url+'>; rel="ice-server"; username='+JSON.stringify(server.username)+'; credential='+JSON.stringify(server.credential)+'; credential-type="password"');
      }else links.push('<'+url+'>; rel="ice-server"');
    }
  }
  return links.join(', ');
}
function finishObsWait(room,result){
  if(room && room.resolve){const resolve=room.resolve;room.resolve=null;resolve(result);}
}
function removeObsRoom(id,reason='cancelled'){
  const room=obsRooms.get(id);if(!room)return;
  room.state='ended';room.reason=reason;finishObsWait(room,{error:reason});
  emitObsState(room);
  for(const client of room.subscribers||[]){try{client.end();}catch{}}
  obsRooms.delete(id);
}
function cleanObsRooms(){
  const now=Date.now();
  for(const [id,room] of obsRooms){
    if((!room.subscribers?.size && now-room.lastPoll>OBS_STUDIO_IDLE) || (room.state==='waiting' && now>room.expiresAt))removeObsRoom(id,'OBS 연결 시간이 만료되었습니다.');
  }
}
const obsSweep=setInterval(cleanObsRooms,10_000);obsSweep.unref();
app.post('/api/live/:id/obs/prepare', requireAuth, requireCsrf, obsApiLimiter, async (req,res)=>{
  cleanObsRooms();
  const live=obsOwner(req);
  if(!live)return res.status(404).json({error:'방송 방이 만료되었습니다. 스튜디오를 닫고 새 방송 방을 생성하세요.'});
  if(live.status==='live' && req.body?.replaceLive!==true)return res.status(409).json({error:'기존 방송에 다시 연결하려면 방송 연결 초기화를 선택하세요.'});
  if(live.status==='live'){
    // The signed-in owner explicitly requested replacing an existing broadcast.
    db.prepare("UPDATE lives SET status='starting',last_heartbeat_at=datetime('now') WHERE id=? AND creator_id=?").run(live.id,req.session.userId);
    db.prepare('DELETE FROM live_signals WHERE live_id=?').run(live.id);
    db.prepare('DELETE FROM live_viewers WHERE live_id=?').run(live.id);
  }else{
    db.prepare("UPDATE lives SET last_heartbeat_at=datetime('now') WHERE id=? AND creator_id=?").run(live.id,req.session.userId);
  }
  if(obsRooms.size>=OBS_MAX_ROOMS && !obsRooms.has(live.id))return res.status(503).json({error:'OBS 연결 대기 인원이 많습니다. 잠시 후 시도하세요.'});
  removeObsRoom(live.id);
  const token=crypto.randomBytes(32).toString('hex');
  const room={owner:String(req.session.userId),browserSession:req.sessionID,tokenHash:sha256(token),preparationId:makeId(12),expiresAt:Date.now()+OBS_KEY_TTL,lastPoll:Date.now(),state:'waiting',sessionId:null,offer:null,answer:null,candidates:[],etag:null,resolve:null,reason:null,subscribers:new Set(),iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
  obsRooms.set(live.id,room);
  try{room.iceServers=await getIceServers({preferLocal:true});}
  catch(error){console.warn('OBS ICE configuration unavailable; using default STUN.');}
  // A missing relay is not a reason to suppress the OBS server URL or token.
  res.set('Cache-Control','no-store');
  console.log('OBS connection info issued (WHIP)');
  res.json({serverUrl:publicOrigin(req)+'/api/whip/'+encodeURIComponent(live.id),bearerToken:token,preparationId:room.preparationId,expiresAt:room.expiresAt,iceServers:room.iceServers,turnAvailable:hasTurnServer(room.iceServers)});
});
app.get('/api/live/:id/obs/poll', requireAuth, (req,res)=>{
  res.set('Cache-Control','no-store');
  const room=obsRoomForOwner(req);
  if(!room || !obsOwner(req))return res.status(404).json({error:'OBS 연결 준비가 만료되었거나 방송이 종료되었습니다.'});
  room.lastPoll=Date.now();
  if(room.state==='waiting' && Date.now()>room.expiresAt){removeObsRoom(req.params.id);return res.status(410).json({error:'OBS 스트림 토큰이 만료되었습니다.'});}
  res.json(obsSnapshot(room));
});
app.get('/api/live/:id/obs/events',requireAuth,(req,res)=>{
  const room=obsRoomForOwner(req);
  if(!room||!obsOwner(req))return res.status(404).json({error:'OBS 방송 방을 찾을 수 없습니다.'});
  res.set('Content-Type','text/event-stream').set('Cache-Control','no-cache, no-transform').set('X-Accel-Buffering','no').set('Connection','keep-alive');
  res.flushHeaders?.();room.subscribers.add(res);room.lastPoll=Date.now();
  res.write('data: '+JSON.stringify(obsSnapshot(room))+'\n\n');
  const ping=setInterval(()=>{if(res.destroyed||res.writableEnded){clearInterval(ping);return;}room.lastPoll=Date.now();try{res.write(': keepalive\n\n');}catch{clearInterval(ping);}},10000);
  res.once('close',()=>{clearInterval(ping);room.subscribers.delete(res);});
});
app.post('/api/live/:id/obs/answer', requireAuth, requireCsrf, (req,res)=>{
  const room=obsRoomForOwner(req);
  if(!room || !obsOwner(req) || room.state!=='offered' || room.sessionId!==req.body.sessionId)return res.status(409).json({error:'OBS 제안이 만료되었습니다. OBS에서 방송을 다시 시작하세요.'});
  const sdp=req.body.sdp;
  if(typeof sdp!=='string' || sdp.length>131072 || !/^v=0\r?\n/.test(sdp)||!sdp.includes('m=video') || !sdp.includes('a=fingerprint:'))return res.status(400).json({error:'유효하지 않은 WebRTC 응답입니다.'});
  room.state='answered';room.answer=sdp;finishObsWait(room,{sdp});emitObsState(room);res.json({ok:true});
});
app.post('/api/live/:id/obs/cancel', requireAuth, requireCsrf, (req,res)=>{
  const room=obsRoomForOwner(req);if(room&&req.body?.preparationId===room.preparationId)removeObsRoom(req.params.id);res.json({ok:true});
});
app.get('/api/obs/status',async(req,res)=>{
  let relay=false;try{relay=hasTurnServer(await getIceServers());}catch{}
  res.set('Cache-Control','no-store').json({ok:true,protocol:'WHIP',automaticConnectionInfo:true,tokenLifetimeSeconds:OBS_KEY_TTL/1000,relayConfigured:relay,version:'3.5'});
});
app.options('/api/whip/:id',(req,res)=>{
  const room=obsRooms.get(req.params.id);
  const authorized=!!room&&obsBearerValid(req,room);
  const link=iceLinkHeader(room?.iceServers||[{urls:'stun:stun.l.google.com:19302'}],authorized);
  if(link)res.set('Link',link);
  return res.set('Cache-Control','no-store').set('Allow','OPTIONS, POST').set('Accept-Post','application/sdp').sendStatus(204);
});
app.post('/api/whip/:id', obsApiLimiter, express.text({type:'application/sdp',limit:'128kb'}), async (req,res)=>{
  const room=obsRooms.get(req.params.id);
  if(!room || !obsBearerValid(req,room))return res.set('WWW-Authenticate','Bearer').status(401).send('Invalid or expired stream token');
  if(room.state!=='waiting' || Date.now()>room.expiresAt || (!room.subscribers?.size && Date.now()-room.lastPoll>OBS_STUDIO_IDLE))return res.status(409).send('Open OBS studio on LANTERN and prepare a new session');
  if(!req.is('application/sdp'))return res.status(415).send('Expected application/sdp');
  const offer=req.body;
  if(typeof offer!=='string'||offer.length>131072||!/^v=0\r?\n/.test(offer)||!offer.includes('m=video')||!offer.includes('a=fingerprint:'))return res.status(400).send('Invalid SDP offer');
  room.sessionId=makeId(16);room.etag='"'+makeId(12)+'"';room.offer=offer;room.state='offered';
  let timeout;
  try {
    const result=await new Promise(resolve=>{
      room.resolve=resolve;
      emitObsState(room);
      timeout=setTimeout(()=>finishObsWait(room,{error:'OBS browser bridge timed out'}),6500);
      res.once('close',()=>{if(!res.writableEnded)finishObsWait(room,{error:'OBS connection closed'});});
    });
    if(result.error||obsRooms.get(req.params.id)!==room){
      if(obsRooms.get(req.params.id)===room){room.state='ended';room.reason=result.error||'OBS session ended';emitObsState(room);}
      if(!res.destroyed)return res.status(503).send(result.error||'OBS session ended');
      return;
    }
    const link=iceLinkHeader(room.iceServers,true);
    if(link)res.set('Link',link);
    res.set('Cache-Control','no-store').set('Location',publicOrigin(req)+'/api/whip/'+encodeURIComponent(req.params.id)+'/'+room.sessionId).set('ETag',room.etag).set('Accept-Patch','application/trickle-ice-sdpfrag').status(201).type('application/sdp').send(result.sdp);
  } finally {if(timeout)clearTimeout(timeout);}
});
app.patch('/api/whip/:id/:sessionId', obsApiLimiter, express.text({type:'application/trickle-ice-sdpfrag',limit:'32kb'}),(req,res)=>{
  const room=obsRooms.get(req.params.id);
  if(!room||!obsBearerValid(req,room))return res.status(401).send('Invalid token');
  if(room.state!=='answered'||room.sessionId!==req.params.sessionId)return res.sendStatus(404);
  if(!req.is('application/trickle-ice-sdpfrag'))return res.sendStatus(415);
  if(req.get('if-match') && ![room.etag,'*'].includes(req.get('if-match')))return res.sendStatus(412);
  const fragment=String(req.body||'');
  const offerUfrags=new Set(Array.from(room.offer.matchAll(/^a=ice-ufrag:([^\r\n]+)/gm),m=>m[1].trim()));
  if(Array.from(fragment.matchAll(/^a=ice-ufrag:([^\r\n]+)/gm),m=>m[1].trim()).some(x=>!offerUfrags.has(x)))return res.status(422).send('ICE restart is not supported; reconnect OBS');
  let mid=null;let ufrag=null;let mediaIndex=-1,added=[];
  const offerMids=room.offer.split(/\r?\n/).filter(x=>x.startsWith('a=mid:')).map(x=>x.slice(6).trim());
  for(const line of fragment.split(/\r?\n/)){
    if(line.startsWith('m=')){mediaIndex++;mid=offerMids[mediaIndex]||null;}
    else if(line.startsWith('a=mid:'))mid=line.slice(6).trim();
    else if(line.startsWith('a=ice-ufrag:'))ufrag=line.slice(12).trim();
    else if(line.startsWith('a=candidate:')&&mid&&offerMids.includes(mid)&&line.length<2048)added.push({candidate:line.slice(2),sdpMid:mid,...(ufrag?{usernameFragment:ufrag}:{})});
  }
  if(room.candidates.length+added.length>128)return res.sendStatus(413);
  for(const candidate of added){
    if(!room.candidates.some(c=>c.candidate===candidate.candidate&&c.sdpMid===candidate.sdpMid))room.candidates.push(candidate);
  }
  emitObsState(room);
  res.set('ETag',room.etag).sendStatus(204);
});
app.delete('/api/whip/:id/:sessionId', obsApiLimiter, (req,res)=>{
  const room=obsRooms.get(req.params.id);
  if(!room||!obsBearerValid(req,room))return res.status(401).send('Invalid token');
  if(room.sessionId!==req.params.sessionId)return res.sendStatus(404);
  room.state='ended';room.reason='OBS에서 방송을 중지했습니다.';finishObsWait(room,{error:room.reason});emitObsState(room);return res.status(200).send('OK');
});

app.post('/api/live/:id/start', requireAuth, requireCsrf, async (req, res) => {
  const followersCount = await getFollowerCount(req.session.userId);
  if (followersCount === null) return res.status(503).json({ error: 'Roblox 팔로워 수를 확인할 수 없어 방송을 시작할 수 없습니다.' });
  if (followersCount < MIN_LIVE_FOLLOWERS) return res.status(403).json({ error: `라이브 방송은 Roblox 팔로워 ${MIN_LIVE_FOLLOWERS}명 이상부터 가능합니다. 현재 ${followersCount.toLocaleString()}명입니다.` });
  const result = db.prepare("UPDATE lives SET status='live', last_heartbeat_at=datetime('now') WHERE id=? AND creator_id=? AND transport='webrtc' AND status IN ('starting','live')").run(req.params.id, req.session.userId);
  if (!result.changes) return res.status(404).json({ error: '시작 대기 중인 사이트 방송을 찾지 못했습니다.' });
  const iceServers = await getIceServers({ preferLocal: true });
  res.json({ ok: true, iceServers, turnAvailable: hasTurnServer(iceServers) });
});

app.post('/api/live/:id/join', requireAuth, requireCsrf, async (req, res) => {
  expireStaleSiteLive(req.params.id);
  const live = db.prepare("SELECT id, creator_id, transport, status FROM lives WHERE id=? AND status='live'").get(req.params.id);
  if (!live || live.transport !== 'webrtc') return res.status(404).json({ error: '사이트 방송을 찾을 수 없습니다.' });
  if (live.creator_id === req.session.userId) return res.status(400).json({ error: '방송자는 시청자로 참가할 수 없습니다.' });
  const maxViewers = Math.max(1, Math.min(8, Number(process.env.WEBRTC_MAX_VIEWERS) || 3));
  const count = activeViewerCount(live.id);
  const existing = db.prepare('SELECT 1 FROM live_viewers WHERE live_id=? AND user_id=?').get(live.id, req.session.userId);
  if (!existing && count >= maxViewers) return res.status(409).json({ error: `현재 사이트 방송은 최대 ${maxViewers}명까지 시청할 수 있습니다. 방송자의 업로드 대역폭을 보호하기 위한 제한입니다.` });
  // Drop any stale signaling left by a previous tab/session for this viewer.
  db.prepare('DELETE FROM live_signals WHERE live_id=? AND (from_user_id=? OR to_user_id=?)').run(live.id, req.session.userId, req.session.userId);
  db.prepare(`INSERT INTO live_viewers (live_id, user_id, last_seen_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(live_id, user_id) DO UPDATE SET last_seen_at=datetime('now')`).run(live.id, req.session.userId);
  const iceServers = await getIceServers();
  res.status(200).json({ ok: true, role: 'viewer', creatorId: live.creator_id, viewerCount: count + (existing ? 0 : 1), maxViewers, iceServers, turnAvailable: hasTurnServer(iceServers) });
});

app.post('/api/live/:id/heartbeat', requireAuth, requireCsrf, (req, res) => {
  expireStaleSiteLive(req.params.id);
  const live = db.prepare("SELECT id, creator_id, transport FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live || live.transport !== 'webrtc') return res.status(404).json({ error: '방송을 찾을 수 없습니다.' });
  if (live.creator_id === req.session.userId) {
    db.prepare("UPDATE lives SET last_heartbeat_at=datetime('now') WHERE id=?").run(live.id);
  } else {
    const result = db.prepare("UPDATE live_viewers SET last_seen_at=datetime('now') WHERE live_id=? AND user_id=?").run(live.id, req.session.userId);
    if (!result.changes) return res.status(403).json({ error: '시청 참가를 먼저 등록하세요.' });
  }
  res.json({ ok: true, viewerCount: activeViewerCount(live.id) });
});

app.post('/api/live/:id/leave', requireAuth, requireCsrf, (req, res) => {
  db.prepare('DELETE FROM live_viewers WHERE live_id=? AND user_id=?').run(req.params.id, req.session.userId);
  db.prepare('DELETE FROM live_signals WHERE live_id=? AND (from_user_id=? OR to_user_id=?)').run(req.params.id, req.session.userId, req.session.userId);
  res.json({ ok: true });
});

app.get('/api/live/:id/signals', requireAuth, (req, res) => {
  expireStaleSiteLive(req.params.id);
  const live = db.prepare("SELECT id, creator_id, transport, status FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live || live.transport !== 'webrtc') return res.status(404).json({ error: '방송을 찾을 수 없습니다.' });
  const isHost = live.creator_id === req.session.userId;
  if (!isHost && !db.prepare('SELECT 1 FROM live_viewers WHERE live_id=? AND user_id=?').get(live.id, req.session.userId)) {
    return res.status(403).json({ error: '시청 참가를 먼저 등록하세요.' });
  }
  const after = Math.max(0, Number.parseInt(req.query.after, 10) || 0);
  pruneLiveSignals(live.id);
  const items = db.prepare('SELECT id, from_user_id, payload FROM live_signals WHERE live_id=? AND to_user_id=? AND id>? ORDER BY id ASC LIMIT 80')
    .all(live.id, req.session.userId, after)
    .map(row => ({ id: row.id, fromUserId: row.from_user_id, payload: JSON.parse(row.payload) }));
  res.json({ items });
});

app.post('/api/live/:id/signals', requireAuth, requireCsrf, (req, res) => {
  const live = db.prepare("SELECT id, creator_id, transport, status FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live || live.transport !== 'webrtc') return res.status(404).json({ error: '방송을 찾을 수 없습니다.' });
  const targetUserId = String(req.body.targetUserId || '');
  const payload = req.body.payload;
  if (!/^\d{1,20}$/.test(targetUserId) || !payload || typeof payload !== 'object' || Array.isArray(payload)) return res.status(400).json({ error: '잘못된 WebRTC 신호입니다.' });
  const payloadJson = JSON.stringify(payload);
  if (payloadJson.length > 120_000 || !['offer', 'answer', 'candidate'].includes(payload.type)) return res.status(400).json({ error: '신호 크기 또는 형식이 올바르지 않습니다.' });
  if (['offer', 'answer'].includes(payload.type) && (typeof payload.sdp !== 'string' || payload.sdp.length > 100_000)) return res.status(400).json({ error: 'SDP 내용이 올바르지 않습니다.' });
  if (payload.type === 'candidate' && (!payload.candidate || typeof payload.candidate.candidate !== 'string' || payload.candidate.candidate.length > 5_000)) return res.status(400).json({ error: 'ICE 후보 값이 올바르지 않습니다.' });
  const isHost = live.creator_id === req.session.userId;
  if (isHost) {
    if (!db.prepare("SELECT 1 FROM live_viewers WHERE live_id=? AND user_id=? AND last_seen_at >= datetime('now','-45 seconds')").get(live.id, targetUserId)) return res.status(403).json({ error: '현재 방송에 참가한 시청자가 아닙니다.' });
    if (!['answer', 'candidate'].includes(payload.type)) return res.status(400).json({ error: '방송자는 answer 또는 candidate만 보낼 수 있습니다.' });
  } else {
    if (targetUserId !== live.creator_id || !db.prepare('SELECT 1 FROM live_viewers WHERE live_id=? AND user_id=?').get(live.id, req.session.userId)) return res.status(403).json({ error: '방송 연결 권한이 없습니다.' });
    if (!['offer', 'candidate'].includes(payload.type)) return res.status(400).json({ error: '시청자는 offer 또는 candidate만 보낼 수 있습니다.' });
  }
  const result = db.prepare('INSERT INTO live_signals (live_id, from_user_id, to_user_id, payload) VALUES (?, ?, ?, ?)')
    .run(live.id, req.session.userId, targetUserId, payloadJson);
  res.status(201).json({ ok: true, id: Number(result.lastInsertRowid) });
});


app.get('/api/live/:id/events', (req, res) => {
  const live = db.prepare("SELECT id FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live) return res.status(404).end();
  res.status(200);
  res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders?.();
  res.write('retry: 2000\n: connected\n\n');
  const key = String(req.params.id);
  if (!liveChatClients.has(key)) liveChatClients.set(key, new Set());
  const clients = liveChatClients.get(key);
  clients.add(res);
  const keepAlive = setInterval(() => { try { res.write(`: ping ${Date.now()}\n\n`); } catch { clearInterval(keepAlive); clients.delete(res); } }, 15_000);
  req.on('close', () => {
    clearInterval(keepAlive);
    clients.delete(res);
    if (!clients.size) liveChatClients.delete(key);
  });
});

app.get('/api/live/:id/messages', async (req, res) => {
  const live = db.prepare("SELECT id FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live) return res.status(404).json({ error: '방송을 찾을 수 없습니다.' });
  const items = db.prepare(`SELECT m.id, m.body, m.created_at, u.user_id, u.username, u.display_name, u.avatar_url
    FROM live_messages m JOIN users u ON u.user_id=m.creator_id
    WHERE m.live_id=? ORDER BY m.created_at DESC LIMIT 60`).all(req.params.id).reverse();
  await refreshCreatorBadges(items,'user_id');
  res.json({ items:items.map(m=>({...m,creatorBadge:creatorBadge(m.user_id)})) });
});

const chatLimiter = rateLimit({ windowMs: 10_000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false });
app.post('/api/live/:id/messages', requireAuth, requireCsrf, chatLimiter, (req, res) => {
  const live = db.prepare("SELECT id FROM lives WHERE id=? AND status IN ('starting','live')").get(req.params.id);
  if (!live) return res.status(404).json({ error: '방송을 찾을 수 없습니다.' });
  const body = cleanText(req.body.body, 300);
  if (!body) return res.status(400).json({ error: '채팅 내용을 입력하세요.' });
  const id = makeId(12);
  db.prepare('INSERT INTO live_messages (id, live_id, creator_id, body) VALUES (?, ?, ?, ?)').run(id, req.params.id, req.session.userId, body);
  const row = db.prepare(`SELECT m.id, m.body, m.created_at, u.user_id, u.username, u.display_name, u.avatar_url
    FROM live_messages m JOIN users u ON u.user_id=m.creator_id WHERE m.id=?`).get(id);
  const message = { id: row.id, body: row.body, created_at: row.created_at, user_id: row.user_id, username: row.username, display_name: row.display_name, avatar_url: row.avatar_url, creatorBadge:creatorBadge(row.user_id) };
  void refreshCreatorBadge(row.user_id);
  broadcastLiveChat(req.params.id, message);
  res.status(201).json({ ok: true, id, message });
});

app.post('/api/live/:id/end', requireAuth, requireCsrf, (req, res) => {
  // Make end requests idempotent so repeated cleanup requests are harmless.
  const live = db.prepare('SELECT id, status FROM lives WHERE id=? AND creator_id=?').get(req.params.id, req.session.userId);
  if (!live) return res.status(404).json({ error: '본인 방송 세션을 찾지 못했습니다.' });
  removeObsRoom(req.params.id);
  if (live.status !== 'ended') {
    db.prepare("UPDATE lives SET status='ended', ended_at=COALESCE(ended_at, datetime('now')) WHERE id=? AND creator_id=?").run(req.params.id, req.session.userId);
  }
  db.prepare('DELETE FROM live_viewers WHERE live_id=?').run(req.params.id);
  db.prepare('DELETE FROM live_signals WHERE live_id=?').run(req.params.id);
  res.json({ ok: true, status: 'ended', alreadyEnded: live.status === 'ended' });
});

app.post('/api/reports', requireAuth, requireCsrf, (req, res) => {
  const targetType = ['video', 'live', 'creator', 'comment'].includes(req.body.targetType) ? req.body.targetType : null;
  const targetId = cleanText(req.body.targetId, 80);
  const reason = cleanText(req.body.reason, 80);
  const details = cleanText(req.body.details, 500);
  if (!targetType || !targetId || !reason) return res.status(400).json({ error: '신고 대상과 사유를 선택하세요.' });
  db.prepare('INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)')
    .run(makeId(12), req.session.userId, targetType, targetId, reason, details);
  res.status(201).json({ ok: true, message: '신고가 접수되었습니다.' });
});

app.post('/api/support-requests', supportLimiter, (req, res) => {
  // Honeypot field catches basic automated spam without collecting visitor IP addresses.
  if (String(req.body.website || '').trim()) return res.status(200).json({ ok: true });
  const category = ['privacy', 'account', 'safety', 'technical', 'other'].includes(req.body.category) ? req.body.category : null;
  const email = cleanText(req.body.email, 254);
  const message = cleanText(req.body.message, 2000);
  if (!category || message.length < 10) return res.status(400).json({ error: '문의 유형과 10자 이상의 문의 내용을 입력해 주세요.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: '회신 이메일 형식을 확인해 주세요.' });
  const id = makeId(8);
  db.prepare('INSERT INTO support_requests (id, user_id, contact_email, category, message) VALUES (?, ?, ?, ?, ?)')
    .run(id, req.session.userId || null, email, category, message);
  res.status(201).json({ ok: true, id });
});

app.get('/api/admin/support-requests', requireAuth, (req, res) => {
  if (!isAdmin(req.session.userId)) return res.sendStatus(403);
  const items = db.prepare('SELECT id, user_id AS userId, contact_email AS email, category, message, status, created_at AS createdAt FROM support_requests ORDER BY created_at DESC LIMIT 100').all();
  res.json({ items });
});

app.post('/api/admin/support-requests/:id/close', requireAuth, requireCsrf, (req, res) => {
  if (!isAdmin(req.session.userId)) return res.sendStatus(403);
  const result = db.prepare("UPDATE support_requests SET status='closed' WHERE id=? AND status='open'").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: '열려 있는 문의를 찾지 못했습니다.' });
  res.json({ ok: true });
});

// Only a trusted Roblox experience server can report the official engine property.
app.post('/api/roblox/plus-status', (req,res)=>{
  const expected=String(process.env.ROBLOX_PLUS_BRIDGE_SECRET || '');
  if(expected.length<32) return res.status(503).json({error:'Roblox Plus verification bridge is not configured'});
  const supplied=String(req.get('x-lantern-bridge-secret') || '');
  if(!crypto.timingSafeEqual(Buffer.from(sha256(supplied),'hex'),Buffer.from(sha256(expected),'hex'))) return res.sendStatus(403);
  const id=String(req.body.userId || '');
  if(!/^\d{1,20}$/.test(id) || typeof req.body.subscribed!=='boolean') return res.sendStatus(400);
  db.prepare('INSERT INTO roblox_plus_status(user_id,subscribed,checked_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET subscribed=excluded.subscribed,checked_at=excluded.checked_at').run(id,req.body.subscribed?1:0,Date.now());
  res.json({ok:true});
});
app.get('/api/admin/video-reports', requireAuth, (req,res)=>{
  if(!isAdmin(req.session.userId))return res.sendStatus(403);
  const items=db.prepare(`SELECT r.id,r.target_id AS videoId,r.reason,r.details,r.created_at AS createdAt,v.title,v.status
    FROM reports r JOIN videos v ON v.id=r.target_id WHERE r.target_type='video' AND r.status='open' ORDER BY r.created_at DESC LIMIT 100`).all();
  res.json({items});
});
app.post('/api/admin/video-reports/:id/:action', requireAuth, requireCsrf, (req,res)=>{
  if(!isAdmin(req.session.userId))return res.sendStatus(403);
  const report=db.prepare("SELECT target_id FROM reports WHERE id=? AND target_type='video' AND status='open'").get(req.params.id);
  if(!report)return res.sendStatus(404);
  if(req.params.action==='hide')db.prepare("UPDATE videos SET status='rejected' WHERE id=?").run(report.target_id);
  else if(req.params.action!=='dismiss')return res.status(400).json({error:'Invalid action'});
  db.prepare("UPDATE reports SET status='closed' WHERE id=?").run(req.params.id);
  res.json({ok:true});
});
app.get('/api/admin/pending', requireAuth, (req, res) => {
  if (!isAdmin(req.session.userId)) return res.sendStatus(403);
  const items = db.prepare(`SELECT v.id, v.title, v.description, v.created_at, v.size_bytes, v.source, v.original_name, v.age_restriction, v.video_kind, v.duration_seconds, u.user_id, u.username
    FROM videos v JOIN users u ON u.user_id=v.creator_id WHERE v.status='pending' ORDER BY v.created_at ASC`).all();
  res.json({ items });
});
app.post('/api/admin/videos/:id/:decision', requireAuth, requireCsrf, (req, res) => {
  if (!isAdmin(req.session.userId)) return res.sendStatus(403);
  const status = req.params.decision === 'approve' ? 'approved' : req.params.decision === 'reject' ? 'rejected' : null;
  if (!status) return res.status(400).json({ error: '잘못된 검토 명령입니다.' });
  // Until a trusted reviewer workflow exists, do not approve unrestricted uploads.
  if (req.params.decision === 'approve') return res.status(503).json({error:'검증된 콘텐츠 심사 연동 후 전체 공개할 수 있습니다.'});
  const result = db.prepare("UPDATE videos SET status=? WHERE id=? AND status='pending'").run(status, req.params.id);
  if (!result.changes) return res.status(404).json({ error: '검토 대기 영상을 찾지 못했습니다.' });
  res.json({ ok: true, status });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/auth/') || req.path.startsWith('/media/')) return next();
  res.sendFile(path.join(ROOT, 'public', 'index.html'));
});

app.use((err, req, res, _next) => {
  console.error('Request error:', err.message);
  if (res.headersSent) return;
  res.status(500).json({ error: '서버 오류가 발생했습니다. 서버 로그를 확인하세요.' });
});

async function startServer(){
  checkVideoSchema();
  if(cloudEnabled)await persistCloud();
  if(redisClient){await redisClient.connect();console.log('Shared session store connected');}
  // No game-side installation is required for website badges. The server self-checks while running.
  setTimeout(()=>void sweepCreatorBadges(),15000).unref();
  setInterval(()=>void sweepCreatorBadges(),120000).unref();
  app.listen(PORT, '0.0.0.0', () => {
  console.log(`LANTERN : Roblox Live is running at http://localhost:${PORT}`);
  if (process.env.NODE_ENV === 'production' && !HAS_CONFIGURED_PERSISTENT_STORAGE) {
    console.warn('WARNING: LANTERN_DATA_DIR is not configured. SQLite data and uploaded Moments are on ephemeral storage and can be lost on Render Free restarts/deploys.');
  }
  if (!isConfigured()) console.warn('Roblox OAuth is not configured. Add ROBLOX_CLIENT_ID to enable Roblox login (PKCE client secret is optional).');
  });
}
startServer().catch(err=>{console.error('Startup failed:',err.code||err.message);process.exit(1);});

})().catch(err=>{console.error('LANTERN initialization failed:',err.message);process.exit(1);});

