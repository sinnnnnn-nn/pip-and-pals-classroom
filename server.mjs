import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { COURSE } from './public/data.js';
import {
  initLibrary,
  handleLibraryApi,
  handleLibraryFile,
  renameLibraryClassCode,
  getMaterialById,
  commitMaterial,
  computeMaterialImpact,
  getReportById,
  resolveReportById,
} from './library.mjs';
import {
  initTeachers,
  handleTeacherApi,
  isTeacherRequest,
  teacherFromRequest,
  isPinEnabled,
  isSignupOpen,
  verifyTeacherPin,
  teacherAccountCount,
} from './teachers.mjs';
import { applyOps, validateLesson } from './lesson-schema.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = process.env.DATA_FILE || path.join(DATA_DIR, 'store.json');
const SETTINGS_FILE = process.env.CLASSROOM_SETTINGS_FILE || path.join(DATA_DIR, 'classroom-settings.json');
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(DATA_DIR, 'uploads');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const DEFAULT_TEACHER_PIN = '2468';
const ENV_TEACHER_PIN = process.env.TEACHER_PIN;
const ENV_CLASS_CODE = process.env.CLASS_CODE;
const ENV_CLASS_NAME = process.env.CLASS_NAME;
const SIGNUP_POLICIES = new Set(['auto', 'open', 'locked']);
const ZH_SCRIPTS = new Set(['zh-HK', 'zh-CN']);
const DEFAULT_CLASSES = [
  { code: 'Y-8', name: 'Y-8' },
  { code: 'Y-9', name: 'Y-9' },
  { code: 'Y-10', name: 'Y-10' },
];

function normalizeClassCode(value, fallback = 'Y-8') {
  const cleaned = String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function normalizeClassName(value, fallback = 'Y-8') {
  const cleaned = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function normalizeClassList(input) {
  if (!Array.isArray(input) || !input.length) {
    return DEFAULT_CLASSES.map((item) => ({ ...item }));
  }
  const seen = new Set();
  const list = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const code = normalizeClassCode(raw.code, '');
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const name = normalizeClassName(raw.name, code);
    list.push({ code, name });
    if (list.length >= 20) break;
  }
  return list.length ? list : DEFAULT_CLASSES.map((item) => ({ ...item }));
}

function defaultClassroomSettings() {
  const pinRaw = ENV_TEACHER_PIN !== undefined ? String(ENV_TEACHER_PIN).trim() : DEFAULT_TEACHER_PIN;
  const classes = DEFAULT_CLASSES.map((item) => ({ ...item }));
  const first = classes[0];
  return {
    version: 2,
    activeClassCode: first.code,
    classes,
    className: first.name,
    classCode: first.code,
    pinEnabled: Boolean(pinRaw),
    teacherPin: pinRaw,
    signupPolicy: 'auto',
    zhScript: 'zh-HK',
    updatedAt: new Date().toISOString(),
  };
}

function persistClassroomSettings(next = classroomSettings) {
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, SETTINGS_FILE);
}

function loadClassroomSettings() {
  const fallback = defaultClassroomSettings();
  const forceEnv = String(process.env.FORCE_ENV_SETTINGS || '').toLowerCase() === 'true';
  try {
    const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      let classes;
      let needsPersist = false;
      if (parsed.version >= 2 && Array.isArray(parsed.classes) && parsed.classes.length) {
        classes = normalizeClassList(parsed.classes);
      } else {
        // Migrate v1 single-class settings to v2 multi-class (Y-8, Y-9, Y-10).
        const isOldDemo = String(parsed.classCode || '').toUpperCase() === 'SUN1'
          && String(parsed.className || '').trim() === 'Sunflower Class';
        if (isOldDemo || !parsed.classCode) {
          classes = DEFAULT_CLASSES.map((item) => ({ ...item }));
        } else {
          const existingCode = normalizeClassCode(parsed.classCode, 'Y-8');
          const existingName = normalizeClassName(parsed.className, existingCode);
          classes = normalizeClassList([{ code: existingCode, name: existingName }, ...DEFAULT_CLASSES]);
        }
        needsPersist = true;
      }
      const activeRaw = normalizeClassCode(parsed.activeClassCode || parsed.classCode, classes[0].code);
      const active = classes.find((c) => c.code === activeRaw) || classes[0];
      const merged = {
        version: 2,
        activeClassCode: active.code,
        classes,
        className: active.name,
        classCode: active.code,
        pinEnabled: forceEnv && ENV_TEACHER_PIN !== undefined
          ? Boolean(String(ENV_TEACHER_PIN).trim())
          : (typeof parsed.pinEnabled === 'boolean' ? parsed.pinEnabled : Boolean(parsed.teacherPin)),
        teacherPin: forceEnv && ENV_TEACHER_PIN !== undefined
          ? String(ENV_TEACHER_PIN).trim()
          : String(parsed.teacherPin ?? fallback.teacherPin).trim(),
        signupPolicy: SIGNUP_POLICIES.has(parsed.signupPolicy) ? parsed.signupPolicy : 'auto',
        zhScript: ZH_SCRIPTS.has(parsed.zhScript) ? parsed.zhScript : 'zh-HK',
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
      if (!merged.teacherPin) merged.pinEnabled = false;
      if (needsPersist) persistClassroomSettings(merged);
      return merged;
    }
  } catch {
    // First run with dynamic settings — seed from env / defaults.
  }
  persistClassroomSettings(fallback);
  return fallback;
}

let classroomSettings = loadClassroomSettings();

function listClasses() {
  return classroomSettings.classes.map((c) => ({ code: c.code, name: c.name }));
}

function findClassByCode(value) {
  const cleaned = String(value ?? '').trim().toUpperCase();
  if (!cleaned) return null;
  const exact = classroomSettings.classes.find((c) => c.code.toUpperCase() === cleaned);
  if (exact) return { code: exact.code, name: exact.name };
  const compact = cleaned.replace(/[-_\s]/g, '');
  const fuzzyMatches = classroomSettings.classes.filter((c) => c.code.toUpperCase().replace(/[-_\s]/g, '') === compact);
  if (fuzzyMatches.length === 1) return { code: fuzzyMatches[0].code, name: fuzzyMatches[0].name };
  return null;
}

function currentClass() {
  const found = findClassByCode(classroomSettings.activeClassCode) || classroomSettings.classes[0];
  return {
    code: found.code,
    name: found.name,
  };
}

function listClassesWithCounts() {
  const counts = new Map();
  for (const student of store?.students || []) {
    const code = String(student.classCode || '').toUpperCase();
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return classroomSettings.classes.map((c) => ({
    code: c.code,
    name: c.name,
    studentCount: counts.get(c.code.toUpperCase()) || 0,
  }));
}

function isPrivateIpv4(address) {
  if (address.startsWith('192.168.') || address.startsWith('10.')) return true;
  const parts = address.split('.').map(Number);
  return parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}

function isCgnatIpv4(address) {
  const parts = address.split('.').map(Number);
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function getClassroomNetworkInfo(forClassCode = currentClass().code) {
  const interfaces = os.networkInterfaces();
  const entries = [];
  const codeParam = encodeURIComponent(forClassCode || currentClass().code);

  for (const [name, list] of Object.entries(interfaces)) {
    if (!Array.isArray(list)) continue;
    for (const iface of list) {
      const isV4 = iface && (iface.family === 'IPv4' || iface.family === 4);
      if (!isV4 || iface.internal || !iface.address || iface.address.startsWith('169.254.')) continue;
      const lower = name.toLowerCase();
      const virtualLike = /^(utun|tun|tap|tailscale|bridge|awdl|llw|docker|vmnet|veth|lo)/.test(lower) || isCgnatIpv4(iface.address);
      let score = 0;
      if (isPrivateIpv4(iface.address)) score += 50;
      if (isCgnatIpv4(iface.address)) score -= 30;
      if (/^(en\d+|wlan|wi-fi|eth)/.test(lower)) score += 20;
      if (lower === 'en0') score += 10;
      if (virtualLike) score -= 40;
      const baseUrl = `http://${iface.address}:${PORT}`;
      entries.push({
        name,
        address: iface.address,
        url: baseUrl,
        joinUrl: `${baseUrl}/#/join?code=${codeParam}`,
        kind: virtualLike ? 'vpn' : 'lan',
        score,
      });
    }
  }

  entries.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const urls = entries.map(({ score: _score, ...rest }) => rest);
  const localUrl = `http://127.0.0.1:${PORT}`;
  const primary = urls[0] || {
    name: 'localhost',
    address: '127.0.0.1',
    url: localUrl,
    joinUrl: `${localUrl}/#/join?code=${codeParam}`,
    kind: 'local',
  };

  return {
    host: HOST,
    port: PORT,
    lanEnabled: HOST === '0.0.0.0' || HOST === '::',
    localUrl,
    primaryUrl: primary.url,
    primaryJoinUrl: primary.joinUrl,
    urls,
  };
}

function publicClassroomSettings() {
  const active = currentClass();
  return {
    activeClassCode: active.code,
    classes: listClasses(),
    className: active.name,
    classCode: active.code,
    pinEnabled: isPinEnabled(),
    hasPin: Boolean(classroomSettings.teacherPin),
    usingDefaultPin: Boolean(classroomSettings.pinEnabled && classroomSettings.teacherPin === DEFAULT_TEACHER_PIN),
    signupPolicy: classroomSettings.signupPolicy,
    signupOpen: isSignupOpen(),
    teacherAccountCount: teacherAccountCount(),
    zhScript: classroomSettings.zhScript || 'zh-HK',
    updatedAt: classroomSettings.updatedAt,
  };
}

// The course is the single source of truth. Add units in public/data.js and
// teacher analytics, quiz validation and progress totals follow automatically.
const UNIT_META = COURSE.map(({ id, title, lessonLabel }) => ({ id, title, lessonLabel }));
const AVATARS = ['fox', 'panda', 'frog', 'cat', 'dog', 'owl', 'bunny', 'bear'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

let store = loadStore();

// Teacher accounts use their own store and signed session tokens. The legacy
// classroom PIN can be changed or turned off live in Classroom Settings.
initTeachers({
  dataDir: DATA_DIR,
  getPinConfig: () => ({
    enabled: classroomSettings.pinEnabled,
    pin: classroomSettings.teacherPin,
  }),
  getSignupPolicy: () => classroomSettings.signupPolicy,
});

// The custom material library is a separate store. Initialising it never
// mutates the NCE course or the learner/quiz store.
initLibrary({
  dataDir: DATA_DIR,
  uploadsDir: UPLOADS_DIR,
  getStudents: () => store.students,
  getClasses: () => listClasses(),
  getZhScript: () => classroomSettings.zhScript || 'zh-HK',
});

function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

function dayMs(n) {
  return n * 24 * 60 * 60 * 1000;
}

function loadStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.attempts)) {
      parsed.class = currentClass();
      const validCodes = new Set(classroomSettings.classes.map((c) => c.code.toUpperCase()));
      let migrated = false;
      parsed.students.forEach((student, idx) => {
        const code = String(student.classCode || '').toUpperCase();
        if (!validCodes.has(code) && classroomSettings.classes.length) {
          const targetClass = classroomSettings.classes[idx % classroomSettings.classes.length];
          student.classCode = targetClass.code;
          migrated = true;
        }
      });
      if (migrated) persist(parsed);
      return parsed;
    }
  } catch {
    // First run, or the file is unreadable — start with the demo class.
  }
  const seeded = seedStore();
  persist(seeded);
  return seeded;
}

function persist(next = store) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

function hashInt(text) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

function breakdownFor(score, total, seedText) {
  const skills = ['listening', 'vocabulary', 'vocabulary', 'grammar', 'reading'].slice(0, total);
  const order = skills.map((_, i) => i);
  let h = hashInt(seedText);
  for (let i = order.length - 1; i > 0; i -= 1) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const correctIndexes = new Set(order.slice(0, score));
  const result = {};
  skills.forEach((skill, i) => {
    if (!result[skill]) result[skill] = { correct: 0, total: 0 };
    result[skill].total += 1;
    if (correctIndexes.has(i)) result[skill].correct += 1;
  });
  return result;
}

function seedStore() {
  const now = Date.now();
  const specs = [
    {
      name: 'Ava', avatar: 'bunny', joinedDaysAgo: 22,
      attempts: [
        { lessonId: 'hello', score: 5, daysAgo: 9 },
        { lessonId: 'things', score: 4, daysAgo: 7 },
        { lessonId: 'meet', score: 5, daysAgo: 5 },
        { lessonId: 'jobs', score: 4, daysAgo: 2 },
        { lessonId: 'feelings', score: 4, daysAgo: 1 },
      ],
      practice: ['clothes'],
    },
    {
      name: 'Isla', avatar: 'owl', joinedDaysAgo: 26,
      attempts: [
        { lessonId: 'hello', score: 5, daysAgo: 12 },
        { lessonId: 'things', score: 5, daysAgo: 10 },
        { lessonId: 'meet', score: 5, daysAgo: 8 },
        { lessonId: 'jobs', score: 4, daysAgo: 6 },
        { lessonId: 'feelings', score: 5, daysAgo: 3 },
        { lessonId: 'clothes', score: 5, daysAgo: 1 },
      ],
    },
    {
      name: 'Mia', avatar: 'fox', joinedDaysAgo: 15,
      attempts: [
        { lessonId: 'hello', score: 4, daysAgo: 6 },
        { lessonId: 'things', score: 5, daysAgo: 5 },
        { lessonId: 'meet', score: 3, daysAgo: 3 },
      ],
      practice: ['jobs'],
    },
    {
      name: 'Leo', avatar: 'panda', joinedDaysAgo: 11,
      attempts: [
        { lessonId: 'hello', score: 3, daysAgo: 8 },
        { lessonId: 'things', score: 2, daysAgo: 6 },
        { lessonId: 'meet', score: 4, daysAgo: 2 },
      ],
    },
    {
      name: 'Ben', avatar: 'dog', joinedDaysAgo: 9,
      attempts: [
        { lessonId: 'hello', score: 4, daysAgo: 4 },
        { lessonId: 'things', score: 5, daysAgo: 2 },
        { lessonId: 'meet', score: 3, daysAgo: 1 },
      ],
      practice: ['jobs'],
    },
    {
      name: 'Noah', avatar: 'frog', joinedDaysAgo: 8,
      attempts: [
        { lessonId: 'hello', score: 2, daysAgo: 5 },
        { lessonId: 'things', score: 2, daysAgo: 4 },
      ],
    },
    {
      name: 'Sam', avatar: 'bear', joinedDaysAgo: 19,
      attempts: [
        { lessonId: 'hello', score: 3, daysAgo: 12 },
        { lessonId: 'things', score: 4, daysAgo: 10 },
        { lessonId: 'meet', score: 3, daysAgo: 8 },
      ],
    },
    {
      name: 'Zara', avatar: 'cat', joinedDaysAgo: 2,
      attempts: [],
      practice: ['hello'],
    },
  ];

  const students = [];
  const attempts = [];
  specs.forEach((spec, studentIndex) => {
    const studentId = uid('stu_');
    const token = crypto.randomBytes(18).toString('hex');
    const joinedAt = new Date(now - dayMs(spec.joinedDaysAgo)).toISOString();
    const completedLessons = {};
    let xp = 0;
    let lastActiveMs = now - dayMs(spec.joinedDaysAgo);

    (spec.practice || []).forEach((lessonId, i) => {
      const practiceAt = new Date(now - dayMs(1.5 + i * 2)).toISOString();
      completedLessons[lessonId] = {
        practice: true,
        practiceAt,
        quizAttempts: 0,
      };
      xp += 20;
      lastActiveMs = Math.max(lastActiveMs, new Date(practiceAt).getTime());
    });

    spec.attempts.forEach((attemptSpec, attemptIndex) => {
      const when = new Date(now - dayMs(attemptSpec.daysAgo) - attemptIndex * 70 * 60 * 1000).toISOString();
      const total = 5;
      const skills = breakdownFor(attemptSpec.score, total, `${spec.name}-${attemptSpec.lessonId}-${attemptIndex}`);
      const attempt = {
        id: uid('att_'),
        studentId,
        lessonId: attemptSpec.lessonId,
        score: attemptSpec.score,
        total,
        skills,
        createdAt: when,
      };
      attempts.push(attempt);
      xp += 10 + attemptSpec.score * 2;
      lastActiveMs = Math.max(lastActiveMs, new Date(when).getTime());

      const prev = completedLessons[attemptSpec.lessonId] || {};
      const prevBest = Number.isFinite(prev.bestScore) ? prev.bestScore : -1;
      completedLessons[attemptSpec.lessonId] = {
        ...prev,
        practice: true,
        practiceAt: prev.practiceAt || new Date(new Date(when).getTime() - dayMs(1)).toISOString(),
        quizAttempts: (prev.quizAttempts || 0) + 1,
        bestScore: Math.max(prevBest, attemptSpec.score),
        bestTotal: total,
        lastScore: attemptSpec.score,
        lastTotal: total,
        lastAt: when,
      };
    });

    const assignedClass = classroomSettings.classes[studentIndex % classroomSettings.classes.length] || currentClass();
    students.push({
      id: studentId,
      token,
      name: spec.name,
      avatar: spec.avatar,
      classCode: assignedClass.code,
      createdAt: joinedAt,
      lastActive: new Date(lastActiveMs).toISOString(),
      xp,
      completedLessons,
      demoIndex: studentIndex,
    });
  });

  return {
    class: currentClass(),
    students,
    attempts,
    createdAt: new Date().toISOString(),
  };
}

function safeStudent(s) {
  if (!s) return null;
  const { token, demoIndex, ...rest } = s;
  return {
    ...rest,
    stars: totalStars(s),
    level: levelFor(s.xp),
  };
}

function totalStars(student) {
  return Object.values(student.completedLessons || {}).reduce((sum, entry) => {
    if (!entry || !entry.quizAttempts) return sum;
    return sum + starsFor(entry.bestScore ?? 0, entry.bestTotal || 5);
  }, 0);
}

function starsFor(score, total) {
  const pct = total ? score / total : 0;
  if (pct >= 0.9) return 3;
  if (pct >= 0.7) return 2;
  return 1;
}

function levelFor(xp = 0) {
  return Math.max(1, Math.floor(xp / 100) + 1);
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJson(req, limit = 1_000_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Invalid JSON');
  }
}

function getStudent(id) {
  return store.students.find((s) => s.id === id);
}

function studentAttempts(id) {
  return store.attempts
    .filter((a) => a.studentId === id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function summariseStudent(student) {
  const attempts = studentAttempts(student.id);
  const quizAttempts = attempts.length;
  const totalCorrect = attempts.reduce((n, a) => n + a.score, 0);
  const totalQuestions = attempts.reduce((n, a) => n + a.total, 0);
  const avgPct = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : null;
  const latest = attempts[0] || null;
  const quizUnits = new Set(attempts.map((a) => a.lessonId));
  const practiceUnits = Object.entries(student.completedLessons || {})
    .filter(([, v]) => v?.practice)
    .map(([id]) => id);
  const daysInactive = Math.floor((Date.now() - new Date(student.lastActive).getTime()) / dayMs(1));
  let status = 'On track';
  if (!quizAttempts) status = 'Getting started';
  else if ((avgPct ?? 100) < 65) status = 'Needs support';
  else if (daysInactive >= 5) status = 'Check in';
  return {
    id: student.id,
    name: student.name,
    avatar: student.avatar,
    classCode: student.classCode,
    createdAt: student.createdAt,
    lastActive: student.lastActive,
    xp: student.xp || 0,
    level: levelFor(student.xp || 0),
    stars: totalStars(student),
    quizAttempts,
    avgPct,
    latestScore: latest ? `${latest.score}/${latest.total}` : null,
    latestAt: latest?.createdAt || null,
    quizUnits: quizUnits.size,
    practiceUnits: practiceUnits.length,
    daysInactive,
    status,
    completedLessons: student.completedLessons || {},
  };
}

function resolveOverviewScope(requestedCode) {
  const raw = String(requestedCode || '').trim().toUpperCase();
  if (raw === 'ALL') {
    const active = currentClass();
    return {
      selectedClassCode: 'ALL',
      displayClass: { code: 'ALL', name: 'All classes' },
      shareClass: active,
      filterCode: null,
    };
  }
  const matched = findClassByCode(raw) || currentClass();
  return {
    selectedClassCode: matched.code,
    displayClass: matched,
    shareClass: matched,
    filterCode: matched.code,
  };
}

function teacherOverview(requestedCode = '') {
  const scope = resolveOverviewScope(requestedCode);
  const rawStudents = scope.filterCode
    ? store.students.filter((s) => String(s.classCode || '').toUpperCase() === scope.filterCode.toUpperCase())
    : store.students;
  const studentIdSet = new Set(rawStudents.map((s) => s.id));
  const students = rawStudents
    .map(summariseStudent)
    .sort((a, b) => new Date(b.lastActive) - new Date(a.lastActive));
  const weekAgo = Date.now() - dayMs(7);
  const attempts = store.attempts
    .filter((a) => studentIdSet.has(a.studentId))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const thisWeek = attempts.filter((a) => new Date(a.createdAt).getTime() >= weekAgo);
  const totalCorrect = attempts.reduce((n, a) => n + a.score, 0);
  const totalQuestions = attempts.reduce((n, a) => n + a.total, 0);
  const activeThisWeek = students.filter((s) => new Date(s.lastActive).getTime() >= weekAgo).length;
  const needsSupport = students.filter((s) => s.status === 'Needs support' || s.status === 'Check in').length;
  const avgScore = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const unitStats = UNIT_META.map((unit) => {
    const unitAttempts = attempts.filter((a) => a.lessonId === unit.id);
    const correct = unitAttempts.reduce((n, a) => n + a.score, 0);
    const questions = unitAttempts.reduce((n, a) => n + a.total, 0);
    return {
      ...unit,
      quizAttempts: unitAttempts.length,
      learnersQuizzed: new Set(unitAttempts.map((a) => a.studentId)).size,
      practiced: students.filter((s) => s.completedLessons?.[unit.id]?.practice).length,
      avgPct: questions ? Math.round((correct / questions) * 100) : null,
    };
  });

  const recentAttempts = attempts.slice(0, 10).map((a) => {
    const student = getStudent(a.studentId);
    return {
      id: a.id,
      studentId: a.studentId,
      name: student?.name || 'Learner',
      avatar: student?.avatar || 'fox',
      classCode: student?.classCode || '',
      lessonId: a.lessonId,
      lessonTitle: UNIT_META.find((u) => u.id === a.lessonId)?.title || a.lessonId,
      score: a.score,
      total: a.total,
      createdAt: a.createdAt,
      skills: a.skills || {},
    };
  });

  const activity = Array.from({ length: 7 }, (_, i) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setTime(start.getTime() - dayMs(6 - i));
    const end = start.getTime() + dayMs(1);
    const count = attempts.filter((a) => {
      const t = new Date(a.createdAt).getTime();
      return t >= start.getTime() && t < end;
    }).length;
    return {
      label: start.toLocaleDateString('en-GB', { weekday: 'short' }),
      date: start.toISOString(),
      count,
    };
  });

  return {
    class: scope.displayClass,
    shareClass: scope.shareClass,
    selectedClassCode: scope.selectedClassCode,
    classes: listClassesWithCounts(),
    totalAllStudents: store.students.length,
    network: getClassroomNetworkInfo(scope.shareClass.code),
    settings: publicClassroomSettings(),
    generatedAt: new Date().toISOString(),
    kpis: {
      totalStudents: students.length,
      activeThisWeek,
      quizzesThisWeek: thisWeek.length,
      avgScore,
      needsSupport,
    },
    students,
    unitStats,
    recentAttempts,
    activity,
  };
}

function updateClassroomSettings(body = {}) {
  let nextClasses = classroomSettings.classes.map((c) => ({ ...c }));
  const codeRenames = [];

  if (Array.isArray(body.classes)) {
    if (!body.classes.length) {
      return { status: 400, error: 'Please keep at least one classroom.' };
    }
    if (body.classes.length > 20) {
      return { status: 400, error: 'You can create up to 20 classrooms.' };
    }
    const seen = new Set();
    const validated = [];
    for (const entry of body.classes) {
      const name = String(entry?.name ?? '').replace(/\s+/g, ' ').trim();
      if (name.length < 2 || name.length > 60) {
        return { status: 400, error: 'Each class name must be 2–60 characters.' };
      }
      const code = String(entry?.code ?? '').trim().toUpperCase();
      if (!/^[A-Z0-9_-]{2,16}$/.test(code)) {
        return { status: 400, error: `Class code "${code || name}" must be 2–16 characters using letters, numbers, - or _.` };
      }
      if (seen.has(code)) {
        return { status: 400, error: `Duplicate class code "${code}". Each classroom needs a unique code.` };
      }
      seen.add(code);
      validated.push({ code, name });
      const prev = String(entry?.previousCode ?? '').trim().toUpperCase();
      if (prev && prev !== code) codeRenames.push({ from: prev, to: code });
    }
    nextClasses = validated;
  } else if (body.className !== undefined || body.classCode !== undefined) {
    const active = currentClass();
    const nextNameRaw = body.className !== undefined ? String(body.className).replace(/\s+/g, ' ').trim() : active.name;
    if (nextNameRaw.length < 2 || nextNameRaw.length > 60) {
      return { status: 400, error: 'Class name must be 2–60 characters.' };
    }
    const nextCodeRaw = body.classCode !== undefined ? String(body.classCode).trim().toUpperCase() : active.code;
    if (!/^[A-Z0-9_-]{2,16}$/.test(nextCodeRaw)) {
      return { status: 400, error: 'Class code must be 2–16 characters using letters, numbers, - or _.' };
    }
    const dup = nextClasses.find((c) => c.code.toUpperCase() === nextCodeRaw && c.code.toUpperCase() !== active.code.toUpperCase());
    if (dup) {
      return { status: 400, error: `Duplicate class code "${nextCodeRaw}". Each classroom needs a unique code.` };
    }
    nextClasses = nextClasses.map((c) => (c.code === active.code ? { code: nextCodeRaw, name: nextNameRaw } : c));
    if (active.code !== nextCodeRaw) codeRenames.push({ from: active.code, to: nextCodeRaw });
  }

  const requestedActive = String(body.activeClassCode || '').trim().toUpperCase();
  const activeMatch = nextClasses.find((c) => c.code.toUpperCase() === requestedActive)
    || nextClasses.find((c) => c.code.toUpperCase() === classroomSettings.activeClassCode.toUpperCase())
    || nextClasses[0];

  const nextSignupPolicy = body.signupPolicy !== undefined ? String(body.signupPolicy) : classroomSettings.signupPolicy;
  if (!SIGNUP_POLICIES.has(nextSignupPolicy)) {
    return { status: 400, error: 'Invalid teacher sign-up policy.' };
  }

  const nextZhScript = body.zhScript !== undefined ? String(body.zhScript) : (classroomSettings.zhScript || 'zh-HK');
  if (!ZH_SCRIPTS.has(nextZhScript)) {
    return { status: 400, error: 'Chinese script must be "zh-HK" (Traditional) or "zh-CN" (Simplified).' };
  }

  const nextPinEnabled = body.pinEnabled !== undefined ? Boolean(body.pinEnabled) : classroomSettings.pinEnabled;
  const newPinRaw = body.newPin !== undefined ? String(body.newPin).trim() : '';
  let nextPin = classroomSettings.teacherPin;
  let pinChanged = false;

  if (newPinRaw) {
    if (newPinRaw.length < 4 || newPinRaw.length > 20 || /\s/.test(newPinRaw)) {
      return { status: 400, error: 'Teacher PIN must be 4–20 characters with no spaces.' };
    }
    nextPin = newPinRaw;
    pinChanged = true;
  }

  if (nextPinEnabled && !nextPin) {
    return { status: 400, error: 'Please enter a new PIN (4–20 characters) to enable PIN access.' };
  }

  if (!nextPinEnabled && teacherAccountCount() === 0) {
    return { status: 400, error: 'Please create a teacher account first before turning off PIN access, so you do not lock yourself out.' };
  }

  classroomSettings = {
    ...classroomSettings,
    version: 2,
    activeClassCode: activeMatch.code,
    classes: nextClasses,
    className: activeMatch.name,
    classCode: activeMatch.code,
    pinEnabled: nextPinEnabled,
    teacherPin: nextPin,
    signupPolicy: nextSignupPolicy,
    zhScript: nextZhScript,
    updatedAt: new Date().toISOString(),
  };
  persistClassroomSettings(classroomSettings);

  if (codeRenames.length) {
    for (const rename of codeRenames) {
      store.students.forEach((student) => {
        if (String(student.classCode || '').toUpperCase() === rename.from) {
          student.classCode = rename.to;
        }
      });
      renameLibraryClassCode(rename.from, rename.to);
    }
  }

  store.class = currentClass();
  persist(store);

  return {
    status: 200,
    data: {
      ok: true,
      pinChanged,
      class: store.class,
      classes: listClassesWithCounts(),
      settings: publicClassroomSettings(),
      network: getClassroomNetworkInfo(activeMatch.code),
    },
  };
}

function teacherStudentDetail(id) {
  const student = getStudent(id);
  if (!student) return null;
  const attempts = studentAttempts(id);
  return {
    student: summariseStudent(student),
    attempts: attempts.slice(0, 20).map((a) => ({
      ...a,
      lessonTitle: UNIT_META.find((u) => u.id === a.lessonId)?.title || a.lessonId,
    })),
    units: UNIT_META.map((unit) => {
      const progress = student.completedLessons?.[unit.id] || null;
      const unitAttempts = attempts.filter((a) => a.lessonId === unit.id);
      const latest = unitAttempts[0] || null;
      return {
        ...unit,
        practice: Boolean(progress?.practice),
        quizAttempts: unitAttempts.length,
        bestScore: progress?.bestScore ?? null,
        bestTotal: progress?.bestTotal ?? null,
        lastScore: latest?.score ?? null,
        lastTotal: latest?.total ?? null,
        lastAt: latest?.createdAt ?? null,
      };
    }),
  };
}

function csvEscape(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function teacherCsv(requestedCode = 'ALL') {
  const scope = resolveOverviewScope(requestedCode);
  const rawStudents = scope.filterCode
    ? store.students.filter((s) => String(s.classCode || '').toUpperCase() === scope.filterCode.toUpperCase())
    : store.students;
  const rows = [
    ['Learner', 'Class', 'Level', 'XP', 'Stars', 'Quizzes taken', 'Average score %', 'Latest score', 'Units practised', 'Units quizzed', 'Last active', 'Status'],
  ];
  rawStudents
    .map(summariseStudent)
    .sort((a, b) => a.classCode.localeCompare(b.classCode) || a.name.localeCompare(b.name))
    .forEach((s) => {
      rows.push([
        s.name,
        s.classCode,
        s.level,
        s.xp,
        s.stars,
        s.quizAttempts,
        s.avgPct ?? '',
        s.latestScore ?? '',
        s.practiceUnits,
        s.quizUnits,
        s.lastActive.slice(0, 10),
        s.status,
      ]);
    });
  return '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

function checkTeacher(req, url) {
  return isTeacherRequest(req, url);
}

let aiStudioPromise = null;
async function loadAiStudio() {
  if (!aiStudioPromise) {
    aiStudioPromise = import('./ai-studio.mjs').then((mod) => {
      mod.initAiStudio({
        dataDir: DATA_DIR,
        getZhScript: () => classroomSettings.zhScript || 'zh-HK',
      });
      return mod;
    });
  }
  return aiStudioPromise;
}

async function handleTeacherAiApi(req, res, url) {
  const teacher = teacherFromRequest(req, url);
  if (!teacher) return json(res, 401, { error: 'Teacher sign-in required.' });
  const usingDefaultPin = Boolean(classroomSettings.pinEnabled && classroomSettings.teacherPin === DEFAULT_TEACHER_PIN);
  if (teacher.authType === 'pin' && usingDefaultPin) {
    return json(res, 403, {
      error: 'AI tools are blocked while the default PIN (2468) is active. Sign in with your teacher account or change the PIN in Class settings first.',
      code: 'DEFAULT_PIN_BLOCKED',
    });
  }

  const ai = await loadAiStudio();
  try {
    if (req.method === 'GET' && url.pathname === '/api/teacher/ai/settings') {
      return json(res, 200, ai.getPublicAiSettings(req));
    }
    if ((req.method === 'PUT' || req.method === 'POST') && url.pathname === '/api/teacher/ai/settings') {
      const body = await readJson(req);
      const updated = ai.updateAiSettings(body, { allowKeyChange: ai.isLocalhostRequest(req) });
      return json(res, 200, { ok: true, settings: updated });
    }
    if (req.method === 'POST' && url.pathname === '/api/teacher/ai/test') {
      const result = await ai.testAiConnection();
      return json(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/teacher/ai/copy-repair-prompt') {
      const body = await readJson(req, 4_000_000);
      const prompt = ai.buildCopyableRepairPrompt(body.rawMarkdown || '', body.diagnostics || [], classroomSettings.zhScript || 'zh-HK');
      return json(res, 200, { ok: true, prompt });
    }
    if (req.method === 'POST' && url.pathname === '/api/teacher/ai/repair-markdown') {
      const body = await readJson(req, 4_000_000);
      const result = await ai.repairMarkdownLesson({
        rawMarkdown: body.rawMarkdown || '',
        diagnostics: body.diagnostics || [],
        expectedQuestionCount: Number(body.expectedQuestionCount || 0),
        zhScript: classroomSettings.zhScript || 'zh-HK',
      });
      return json(res, 200, { ok: true, ...result });
    }
    if (req.method === 'POST' && url.pathname === '/api/teacher/ai/propose') {
      const body = await readJson(req, 2_000_000);
      const material = getMaterialById(body.materialId);
      if (!material) return json(res, 404, { error: 'Material not found.' });
      if (body.baseRev != null && Number(body.baseRev) !== (material.rev || 1)) {
        return json(res, 409, { error: 'This lesson changed in another tab. Reload and try again.', code: 'REV_CONFLICT', currentRev: material.rev || 1 });
      }
      const reportContext = body.reportId ? getReportById(body.reportId) : null;
      const proposal = await ai.proposeLessonEdits({
        material,
        scope: body.scope || 'lesson',
        instruction: body.instruction || '',
        zhScript: classroomSettings.zhScript || 'zh-HK',
        reportContext,
        computeImpact: computeMaterialImpact,
      });
      return json(res, 200, { ok: true, ...proposal });
    }
    if (req.method === 'POST' && url.pathname === '/api/teacher/ai/apply') {
      const body = await readJson(req);
      const prop = ai.getProposal(body.proposalId);
      if (!prop) return json(res, 404, { error: 'This AI proposal expired or was already applied. Please generate it again.' });
      const material = getMaterialById(prop.materialId);
      if (!material) return json(res, 404, { error: 'Material not found.' });
      if ((material.rev || 1) !== prop.baseRev) {
        return json(res, 409, { error: 'This lesson was edited after the AI proposal was created. Please reload and re-run AI Fix.', code: 'REV_CONFLICT', currentRev: material.rev || 1 });
      }
      const selected = Array.isArray(body.selectedOpIndexes)
        ? prop.ops.filter((_, idx) => body.selectedOpIndexes.includes(idx))
        : prop.ops;
      if (!selected.length) return json(res, 400, { error: 'Select at least one change to apply.' });
      const applied = applyOps(material, selected);
      if (!applied.ok) return json(res, 400, { error: applied.errors[0]?.message || 'Could not apply selected changes.' });
      const validation = validateLesson(applied.next, { zhScript: classroomSettings.zhScript || 'zh-HK' });
      if (applied.next.status === 'published' && !validation.ok) {
        return json(res, 422, { error: 'Cannot apply because a published lesson would have invalid questions.', errors: validation.errors });
      }
      const previousRev = material.rev || 1;
      const actor = { id: teacher.teacherId || teacher.id, name: teacher.displayName || 'Teacher' };
      const committed = commitMaterial(material.id, applied.next, {
        baseRev: prop.baseRev,
        actor,
        reason: 'ai-fix',
        summary: prop.summary,
      });
      ai.deleteProposal(prop.proposalId);
      const reportId = body.reportId || prop.reportId;
      if (reportId && body.resolveReport !== false) {
        resolveReportById(reportId, actor, prop.summary);
      }
      return json(res, 200, {
        ok: true,
        material: committed.material,
        rev: committed.rev,
        previousRev,
        diff: committed.diff,
        summary: committed.summary,
        regradedCount: committed.regradedCount,
        impact: committed.impact,
        validation,
      });
    }
    return json(res, 404, { error: 'AI endpoint not found.' });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    return json(res, status, { error: error.message || 'AI request failed.', code: error.code || 'AI_ERROR' });
  }
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return json(res, 200, { ok: true, class: currentClass(), classes: listClasses() });
  }

  // Lazy-loaded BYOK Teacher AI Studio (never loaded on student routes).
  if (url.pathname.startsWith('/api/teacher/ai/')) {
    await handleTeacherAiApi(req, res, url);
    return;
  }

  // Custom material library APIs live in library.mjs so the NCE course,
  // learner store and quiz analytics stay completely untouched.
  if (url.pathname.startsWith('/api/library/') || url.pathname.startsWith('/api/teacher/library')) {
    await handleLibraryApi(req, res, url, {
      json,
      readJson: (libraryReq) => readJson(libraryReq, 8_000_000),
    });
    return;
  }

  // Teacher account sign-up, password login and session restore.
  if (await handleTeacherApi(req, res, url, { json, readJson })) return;

  if (req.method === 'POST' && url.pathname === '/api/join') {
    const body = await readJson(req);
    const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (name.length < 1) return json(res, 400, { error: 'Please add your name.' });
    const matchedClass = findClassByCode(body.classCode);
    if (!matchedClass) {
      const validList = listClasses().map((c) => c.code).join(', ');
      return json(res, 403, { error: `That class code does not match. Please enter one of: ${validList}.` });
    }
    const avatar = AVATARS.includes(body.avatar) ? body.avatar : 'fox';
    const student = {
      id: uid('stu_'),
      token: crypto.randomBytes(18).toString('hex'),
      name,
      avatar,
      classCode: matchedClass.code,
      createdAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
      xp: 0,
      completedLessons: {},
    };
    store.students.push(student);
    persist();
    return json(res, 201, {
      student: safeStudent(student),
      token: student.token,
      class: matchedClass,
      classes: listClasses(),
    });
  }

  if (parts[0] === 'api' && parts[1] === 'students' && parts[2]) {
    const student = getStudent(parts[2]);
    if (!student) return json(res, 404, { error: 'Learner not found.' });
    const suppliedToken = String(req.headers['x-student-token'] || '');

    if (req.method === 'GET' && parts.length === 3) {
      if (suppliedToken !== student.token) return json(res, 401, { error: 'Please sign in again.' });
      const studentClass = findClassByCode(student.classCode) || currentClass();
      return json(res, 200, {
        student: safeStudent(student),
        attempts: studentAttempts(student.id).slice(0, 30),
        class: studentClass,
        classes: listClasses(),
      });
    }

    if (req.method === 'POST' && parts[3] === 'practice' && suppliedToken === student.token) {
      const body = await readJson(req);
      const lessonId = String(body.lessonId || '');
      if (!UNIT_META.some((unit) => unit.id === lessonId)) return json(res, 400, { error: 'Unknown lesson.' });
      const entry = student.completedLessons[lessonId] || {};
      const firstTime = !entry.practice;
      student.completedLessons[lessonId] = {
        ...entry,
        practice: true,
        practiceAt: entry.practiceAt || new Date().toISOString(),
      };
      if (firstTime) student.xp = (student.xp || 0) + 20;
      student.lastActive = new Date().toISOString();
      persist();
      return json(res, 200, {
        ok: true,
        firstTime,
        student: safeStudent(student),
      });
    }

    if (req.method === 'POST' && parts[3] === 'quiz' && suppliedToken === student.token) {
      const body = await readJson(req);
      const lessonId = String(body.lessonId || '');
      if (!UNIT_META.some((unit) => unit.id === lessonId)) return json(res, 400, { error: 'Unknown lesson.' });
      const answers = Array.isArray(body.answers) ? body.answers : [];
      if (!answers.length || answers.length > 10) return json(res, 400, { error: 'Quiz answers missing.' });
      const validated = answers.map((answer) => ({
        skill: ['listening', 'vocabulary', 'grammar', 'reading'].includes(answer.skill) ? answer.skill : 'vocabulary',
        correct: Boolean(answer.correct),
      }));
      const score = validated.filter((a) => a.correct).length;
      const total = validated.length;
      const skills = {};
      validated.forEach((answer) => {
        if (!skills[answer.skill]) skills[answer.skill] = { correct: 0, total: 0 };
        skills[answer.skill].total += 1;
        if (answer.correct) skills[answer.skill].correct += 1;
      });
      const attempt = {
        id: uid('att_'),
        studentId: student.id,
        lessonId,
        score,
        total,
        skills,
        createdAt: new Date().toISOString(),
      };
      store.attempts.push(attempt);
      const entry = student.completedLessons[lessonId] || {};
      const previousBest = Number.isFinite(entry.bestScore) ? entry.bestScore : -1;
      student.completedLessons[lessonId] = {
        ...entry,
        practice: true,
        practiceAt: entry.practiceAt || attempt.createdAt,
        quizAttempts: (entry.quizAttempts || 0) + 1,
        bestScore: Math.max(previousBest, score),
        bestTotal: total,
        lastScore: score,
        lastTotal: total,
        lastAt: attempt.createdAt,
      };
      student.xp = (student.xp || 0) + 10 + score * 2;
      student.lastActive = attempt.createdAt;
      persist();
      return json(res, 201, {
        ok: true,
        attempt,
        student: safeStudent(student),
        stars: starsFor(score, total),
      });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/teacher/login') {
    if (!isPinEnabled()) {
      return json(res, 403, { error: 'PIN access is turned off. Please sign in with your teacher account.' });
    }
    const body = await readJson(req);
    if (!verifyTeacherPin(body.pin)) {
      await new Promise((r) => setTimeout(r, 350));
      return json(res, 401, { error: 'That PIN does not match. Please try again.' });
    }
    return json(res, 200, {
      ok: true,
      class: store.class,
      teacher: {
        teacherId: 'pin-access',
        displayName: 'Classroom PIN',
        role: 'teacher',
        legacy: true,
        authType: 'pin',
      },
    });
  }

  if (parts[0] === 'api' && parts[1] === 'teacher') {
    if (!checkTeacher(req, url)) return json(res, 401, { error: 'Teacher sign-in required.' });
    if (req.method === 'GET' && url.pathname === '/api/teacher/overview') {
      const requestedClass = url.searchParams.get('classCode') || '';
      return json(res, 200, teacherOverview(requestedClass));
    }
    if (req.method === 'GET' && url.pathname === '/api/teacher/settings') {
      return json(res, 200, {
        class: currentClass(),
        classes: listClassesWithCounts(),
        settings: publicClassroomSettings(),
        network: getClassroomNetworkInfo(),
      });
    }
    if ((req.method === 'PUT' || req.method === 'POST') && url.pathname === '/api/teacher/settings') {
      const body = await readJson(req);
      const result = updateClassroomSettings(body);
      if (result.status !== 200) return json(res, result.status, { error: result.error });
      return json(res, 200, result.data);
    }
    if (req.method === 'GET' && parts[2] === 'student' && parts[3]) {
      const detail = teacherStudentDetail(parts[3]);
      if (!detail) return json(res, 404, { error: 'Learner not found.' });
      return json(res, 200, detail);
    }
    if (req.method === 'GET' && url.pathname === '/api/teacher/export') {
      const requestedClass = url.searchParams.get('classCode') || 'ALL';
      const scope = resolveOverviewScope(requestedClass);
      const csv = teacherCsv(requestedClass);
      const slug = scope.filterCode ? `-${scope.filterCode.toLowerCase()}` : '-all';
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="pip-and-pals${slug}-progress.csv"`,
        'Cache-Control': 'no-store',
      });
      return res.end(csv);
    }
  }

  return json(res, 404, { error: 'Not found.' });
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Page not found');
  }
  if (!stat.isFile()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (url.pathname.startsWith('/library-files/')) {
      handleLibraryFile(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 500, { error: 'Something went wrong. Please try again.' });
    else res.end();
  }
});

server.requestTimeout = 15 * 60 * 1000;

server.listen(PORT, HOST, () => {
  const netInfo = getClassroomNetworkInfo();
  const cfg = publicClassroomSettings();
  console.log('');
  console.log('============================================================');
  console.log('  Pip & Pals Classroom Server is running!');
  console.log('============================================================');
  console.log(`  Classrooms:  ${listClasses().map((c) => c.code).join(', ')}  (Active: ${cfg.classCode})`);
  console.log(`  Teacher URL: ${netInfo.localUrl}/#/teacher`);
  if (netInfo.lanEnabled && netInfo.urls.length) {
    console.log('');
    console.log('  Student URLs (same Wi-Fi / LAN):');
    netInfo.urls.forEach((entry, idx) => {
      const tag = idx === 0 ? ' [Recommended]' : entry.kind === 'vpn' ? ' [VPN/Tailscale]' : '';
      console.log(`    • ${entry.url}/   (${entry.name}${tag})`);
    });
    console.log(`  Quick QR join link: ${netInfo.primaryJoinUrl}`);
  } else {
    console.log(`  Listen URL:  http://${HOST}:${PORT}`);
  }
  console.log('');
  console.log(`  Teacher accounts: ${cfg.teacherAccountCount} · Public sign-up: ${cfg.signupOpen ? 'OPEN' : 'LOCKED'}`);
  console.log(`  PIN access:       ${cfg.pinEnabled ? (cfg.usingDefaultPin ? 'ON (still using default PIN — please change or turn off in Classroom Settings!)' : 'ON (custom PIN)') : 'OFF'}`);
  console.log('============================================================');
  console.log('');
});
