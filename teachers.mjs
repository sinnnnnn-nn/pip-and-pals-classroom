/**
 * Teacher accounts — sign-up, password login and signed session tokens.
 *
 * Accounts live in data/teachers.json. Passwords are hashed with scrypt and a
 * per-account salt. Sessions are stateless HMAC-signed tokens so they survive a
 * server restart; the signing secret is persisted in data/teacher-secret (or
 * supplied with TEACHER_SECRET). The legacy classroom PIN remains supported.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const MAX_SIGNUPS_PER_WINDOW = 10;

let CFG = null;
let data = null;
let secret = '';
const loginAttempts = new Map();
const signupAttempts = new Map();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

function teacherDataFile() {
  return path.join(CFG.dataDir, 'teachers.json');
}

function secretFile() {
  return path.join(CFG.dataDir, 'teacher-secret');
}

function persist() {
  fs.mkdirSync(CFG.dataDir, { recursive: true });
  const target = teacherDataFile();
  const tmp = target + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, target);
}

function loadAccounts() {
  try {
    const parsed = JSON.parse(fs.readFileSync(teacherDataFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.accounts)) {
      parsed.version = 1;
      return parsed;
    }
  } catch {
    // First run or an unreadable file. Keep a backup of an unparsable file.
    try {
      if (fs.existsSync(teacherDataFile())) {
        fs.renameSync(teacherDataFile(), `${teacherDataFile()}.broken-${Date.now()}`);
      }
    } catch {
      // Continue with an empty account list.
    }
  }
  return { version: 1, accounts: [], createdAt: nowIso() };
}

function loadSecret() {
  const envSecret = String(process.env.TEACHER_SECRET || '').trim();
  if (envSecret.length >= 32) return envSecret;
  fs.mkdirSync(CFG.dataDir, { recursive: true });
  try {
    const saved = fs.readFileSync(secretFile(), 'utf8').trim();
    if (saved.length >= 32) return saved;
  } catch {
    // Create a fresh secret below.
  }
  const created = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile(), created, { mode: 0o600 });
  return created;
}

export function initTeachers(config) {
  CFG = {
    dataDir: config.dataDir,
    teacherPin: String(config.teacherPin || ''),
    getPinConfig: typeof config.getPinConfig === 'function' ? config.getPinConfig : null,
    getSignupPolicy: typeof config.getSignupPolicy === 'function' ? config.getSignupPolicy : null,
  };
  data = loadAccounts();
  secret = loadSecret();
  data.accounts.forEach((account) => {
    account.teacherId = normalizeTeacherId(account.teacherId);
    account.role = account.role === 'admin' ? 'admin' : 'teacher';
  });
  persist();
  return data;
}

export function teacherAccountCount() {
  return Array.isArray(data?.accounts) ? data.accounts.length : 0;
}

function currentPinConfig() {
  if (CFG?.getPinConfig) {
    const cfg = CFG.getPinConfig() || {};
    return {
      enabled: Boolean(cfg.enabled && String(cfg.pin || '').trim()),
      pin: String(cfg.pin || '').trim(),
    };
  }
  const pin = String(CFG?.teacherPin || '').trim();
  return { enabled: Boolean(pin), pin };
}

export function isPinEnabled() {
  return currentPinConfig().enabled;
}

export function isSignupOpen() {
  if (String(process.env.ALLOW_TEACHER_SIGNUP || '').toLowerCase() === 'true') return true;
  const policy = CFG?.getSignupPolicy ? String(CFG.getSignupPolicy() || 'auto') : 'auto';
  if (policy === 'open') return true;
  if (policy === 'locked') return false;
  return teacherAccountCount() === 0;
}

export function getAuthConfig() {
  return {
    signupOpen: isSignupOpen(),
    pinEnabled: isPinEnabled(),
    hasTeacherAccount: teacherAccountCount() > 0,
  };
}

function normalizeTeacherId(value) {
  return String(value ?? '').trim().toLowerCase();
}

function cleanDisplayName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function validateSignup(input) {
  const teacherId = normalizeTeacherId(input.teacherId);
  if (!/^[a-z0-9][a-z0-9._@-]{2,39}$/.test(teacherId)) {
    throw new HttpError(400, 'Teacher ID must be 3–40 characters and can use letters, numbers, dots, dashes, underscores or @.');
  }
  const displayName = cleanDisplayName(input.displayName);
  if (displayName.length < 2) {
    throw new HttpError(400, 'Please add your name or the name learners know you by.');
  }
  const password = String(input.password ?? '');
  if (password.length < 8) {
    throw new HttpError(400, 'Your password needs at least 8 characters.');
  }
  if (password.length > 200) {
    throw new HttpError(400, 'That password is too long.');
  }
  return { teacherId, displayName, password };
}

function publicTeacher(account) {
  if (!account) return null;
  return {
    id: account.id,
    teacherId: account.teacherId,
    displayName: account.displayName,
    role: account.role,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt || null,
    legacy: Boolean(account.legacy),
  };
}

function findAccountByTeacherId(teacherId) {
  const normalized = normalizeTeacherId(teacherId);
  return data.accounts.find((account) => account.teacherId === normalized) || null;
}

function findAccountById(id) {
  return data.accounts.find((account) => account.id === id) || null;
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = await scrypt(password, salt, 64);
  return { salt, hash: Buffer.from(derived).toString('hex') };
}

async function verifyPassword(password, account) {
  try {
    const derived = await scrypt(password, account.salt, 64);
    const expected = Buffer.from(account.passwordHash, 'hex');
    const actual = Buffer.from(derived);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

function sign(value) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function issueToken(account) {
  const payload = {
    sub: account.id,
    tid: account.teacherId,
    name: account.displayName,
    role: account.role,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = base64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

function verifyToken(token) {
  const raw = String(token || '');
  if (!raw.includes('.')) return null;
  const [body, signature] = raw.split('.');
  if (!body || !signature) return null;
  const expected = sign(body);
  if (signature.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.sub || !payload?.exp || payload.exp < Date.now()) return null;
    const account = findAccountById(payload.sub);
    if (!account || account.teacherId !== payload.tid) return null;
    return account;
  } catch {
    return null;
  }
}

export function verifyTeacherPin(supplied) {
  const { enabled, pin: expected } = currentPinConfig();
  if (!enabled || !expected) return false;
  const value = String(supplied || '');
  if (value.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

function pinMatches(supplied) {
  return verifyTeacherPin(supplied);
}

function tokenFrom(req, url) {
  return String(req.headers['x-teacher-token'] || url?.searchParams.get('teacherToken') || '');
}

function pinFrom(req, url) {
  return String(req.headers['x-teacher-pin'] || url?.searchParams.get('pin') || '');
}

export function teacherFromRequest(req, url) {
  const account = verifyToken(tokenFrom(req, url));
  if (account) return { ...publicTeacher(account), authType: 'account' };
  if (pinMatches(pinFrom(req, url))) {
    return {
      id: 'legacy-pin',
      teacherId: 'pin-access',
      displayName: 'Demo teacher',
      role: 'teacher',
      legacy: true,
      authType: 'pin',
      createdAt: null,
      lastLoginAt: null,
    };
  }
  return null;
}

export function isTeacherRequest(req, url) {
  return Boolean(teacherFromRequest(req, url));
}

function clientKey(req) {
  return String(req.socket?.remoteAddress || req.headers['x-forwarded-for'] || 'local');
}

function checkRateLimit(map, key, max, windowMs) {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || entry.resetAt <= now) {
    map.set(key, { count: 0, resetAt: now + windowMs });
    return;
  }
  if (entry.count >= max) {
    const seconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new HttpError(429, `Too many attempts. Please wait ${Math.ceil(seconds / 60)} minute${seconds > 60 ? 's' : ''} and try again.`);
  }
}

function recordRateLimit(map, key) {
  const entry = map.get(key);
  if (entry) entry.count += 1;
}

async function handleSignup(req, res, ctx) {
  if (!isSignupOpen()) {
    throw new HttpError(403, 'Teacher sign-up is locked. Sign in with an existing teacher account to manage access in Classroom Settings.');
  }
  const body = await ctx.readJson(req);
  const ipKey = `signup:${clientKey(req)}`;
  checkRateLimit(signupAttempts, ipKey, MAX_SIGNUPS_PER_WINDOW, SIGNUP_WINDOW_MS);
  const { teacherId, displayName, password } = validateSignup(body);
  if (findAccountByTeacherId(teacherId)) {
    throw new HttpError(409, 'That teacher ID is already taken. Please choose another one.');
  }
  recordRateLimit(signupAttempts, ipKey);
  const { salt, hash } = await hashPassword(password);
  const account = {
    id: uid('tch_'),
    teacherId,
    displayName,
    role: 'teacher',
    salt,
    passwordHash: hash,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    lastLoginAt: nowIso(),
  };
  data.accounts.push(account);
  persist();
  return ctx.json(res, 201, {
    ok: true,
    token: issueToken(account),
    teacher: publicTeacher(account),
  });
}

async function handleLogin(req, res, ctx) {
  const body = await ctx.readJson(req);
  const teacherId = normalizeTeacherId(body.teacherId);
  const password = String(body.password ?? '');
  const limitKey = `login:${clientKey(req)}:${teacherId}`;
  checkRateLimit(loginAttempts, limitKey, MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS);
  const account = findAccountByTeacherId(teacherId);
  const valid = account ? await verifyPassword(password, account) : false;
  if (!valid) {
    recordRateLimit(loginAttempts, limitKey);
    await new Promise((resolve) => setTimeout(resolve, 350));
    throw new HttpError(401, 'That teacher ID and password do not match. Please try again.');
  }
  loginAttempts.delete(limitKey);
  account.lastLoginAt = nowIso();
  account.updatedAt = nowIso();
  persist();
  return ctx.json(res, 200, {
    ok: true,
    token: issueToken(account),
    teacher: publicTeacher(account),
  });
}

/**
 * Handle account-specific endpoints. Returns true when the route was handled.
 */
export async function handleTeacherApi(req, res, url, ctx) {
  const pathname = url.pathname;
  const known = pathname === '/api/teacher/auth-config'
    || pathname === '/api/teacher/signup'
    || pathname === '/api/teacher/account/login'
    || pathname === '/api/teacher/account/logout'
    || pathname === '/api/teacher/me';
  if (!known) return false;

  try {
    if (pathname === '/api/teacher/auth-config') {
      if (req.method !== 'GET') { ctx.json(res, 405, { error: 'Method not allowed.' }); return true; }
      ctx.json(res, 200, getAuthConfig());
      return true;
    }
    if (pathname === '/api/teacher/signup') {
      if (req.method !== 'POST') { ctx.json(res, 405, { error: 'Method not allowed.' }); return true; }
      await handleSignup(req, res, ctx);
      return true;
    }
    if (pathname === '/api/teacher/account/login') {
      if (req.method !== 'POST') { ctx.json(res, 405, { error: 'Method not allowed.' }); return true; }
      await handleLogin(req, res, ctx);
      return true;
    }
    if (pathname === '/api/teacher/me') {
      const teacher = teacherFromRequest(req, url);
      if (!teacher) { ctx.json(res, 401, { error: 'Please sign in as a teacher.' }); return true; }
      ctx.json(res, 200, { teacher });
      return true;
    }
    if (pathname === '/api/teacher/account/logout') {
      ctx.json(res, 200, { ok: true });
      return true;
    }
    ctx.json(res, 404, { error: 'Not found.' });
    return true;
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    if (!res.headersSent) ctx.json(res, status, { error: error.message || 'Teacher sign-in failed.' });
    return true;
  }
}
