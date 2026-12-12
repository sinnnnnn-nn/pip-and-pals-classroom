/**
 * Teacher Custom Material Library — server-side module.
 *
 * Everything in this module is deliberately separate from the built-in New
 * Concept English course. The original course lives in public/data.js and is
 * never written to. Custom materials, folders, assignments and learner progress
 * live in data/library.json with files in data/uploads/<materialId>/.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { COURSE } from './public/data.js';
import { isTeacherRequest, teacherFromRequest } from './teachers.mjs';
import { parseMarkdownLessonsWithDiagnostics } from './lesson-parser.mjs';
import {
  MATERIAL_TYPES,
  LEVELS,
  normalizeContent,
  validateLesson,
  applyOps,
  diffLessons,
  summarizeDiff,
  preserveExerciseIds,
  isValidChoiceAnswer,
} from './lesson-schema.mjs';

const LIBRARY_VERSION = 1;
const UNIT_IDS = new Set(COURSE.map((unit) => unit.id));
const STATUSES = ['draft', 'published', 'archived'];
const HISTORY_LIMIT = 30;
const REPORT_REASONS = ['wrong_answer', 'typo', 'confusing', 'cn_wrong'];
const MAX_REPORTS_PER_STUDENT_LESSON = 3;
const ANOMALY_MIN_RESPONSES = 3;
const ANOMALY_WRONG_SHARE = 0.4;
const FOLDER_COLORS = ['sun', 'sky', 'rose', 'mint', 'lilac', 'peach'];
const MAX_FILE_BYTES = 80 * 1024 * 1024;
const MAX_TOTAL_UPLOAD = 200 * 1024 * 1024;
const MAX_FILES = 40;

const EXT_MIME = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

const ALLOWED_EXT = new Set(Object.keys(EXT_MIME));

let CFG = null;
let library = null;

function nowIso() {
  return new Date().toISOString();
}

function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

function dayAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function cleanText(value, max = 20000) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

function cleanLine(value, max = 240) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function normalizeKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeFileName(name) {
  const base = path.basename(String(name || 'file'));
  const cleaned = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim();
  return (cleaned || 'file').slice(0, 120);
}

function fileKind(name, mime) {
  const ext = path.extname(String(name || '').toLowerCase());
  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext)) return 'image';
  if (mime.startsWith('audio/') || ['.mp3', '.m4a', '.wav', '.ogg'].includes(ext)) return 'audio';
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov'].includes(ext)) return 'video';
  if (mime === 'application/pdf' || ext === '.pdf') return 'pdf';
  if (['.doc', '.docx'].includes(ext)) return 'word';
  return 'other';
}

function typeForKind(kind) {
  if (kind === 'image') return 'image';
  if (kind === 'audio') return 'audio';
  if (kind === 'video') return 'video';
  return 'textbook';
}

/* ------------------------------------------------------------------ */
/*  Persistence                                                       */
/* ------------------------------------------------------------------ */

function dataFile() {
  return path.join(CFG.dataDir, 'library.json');
}

function uploadDir(materialId) {
  return path.join(CFG.uploadsDir, materialId);
}

function httpError(status, message, payload = undefined) {
  const error = new Error(message);
  error.status = status;
  if (payload) error.payload = payload;
  return error;
}

// mtime of library.json as we last wrote (or adopted) it. A different mtime
// means something outside this process (import script, hand edit) changed it.
let lastWrittenMtimeMs = null;

function statMtime(target) {
  try {
    return fs.statSync(target).mtimeMs;
  } catch {
    return null;
  }
}

function persist() {
  library.updatedAt = nowIso();
  fs.mkdirSync(CFG.dataDir, { recursive: true });
  const target = dataFile();
  // Last line of defence: never overwrite an external change without a copy.
  const onDisk = statMtime(target);
  if (lastWrittenMtimeMs !== null && onDisk !== null && onDisk !== lastWrittenMtimeMs) {
    const backup = `${target}.external-${Date.now()}`;
    try {
      fs.copyFileSync(target, backup);
      console.warn(`[library] data/library.json was changed outside the server. Saved that version as ${path.basename(backup)} before writing.`);
    } catch (error) {
      console.warn('[library] Could not back up externally changed library.json:', error.message);
    }
  }
  const tmp = target + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(library, null, 2));
  fs.renameSync(tmp, target);
  lastWrittenMtimeMs = statMtime(target);
}

function backfillLibrary(parsed) {
  parsed.version = LIBRARY_VERSION;
  parsed.progress ||= {};
  parsed.materials.forEach((material) => {
    if (!Number.isInteger(material.rev) || material.rev < 1) material.rev = 1;
  });
  return parsed;
}

function entryActivity(entry) {
  let latest = 0;
  const bump = (iso) => {
    const t = Date.parse(iso || '');
    if (Number.isFinite(t) && t > latest) latest = t;
  };
  bump(entry?.lastOpenedAt);
  bump(entry?.completedAt);
  Object.values(entry?.answers || {}).forEach((answer) => bump(answer?.answeredAt));
  return latest;
}

/** Merge learner progress: for each (student, material) keep the most recently active entry. */
function mergeProgress(external, memory) {
  const merged = structuredClone(external || {});
  Object.entries(memory || {}).forEach(([studentId, byMaterial]) => {
    merged[studentId] ||= {};
    Object.entries(byMaterial || {}).forEach(([materialId, entry]) => {
      const other = merged[studentId][materialId];
      if (!other || entryActivity(entry) > entryActivity(other)) merged[studentId][materialId] = structuredClone(entry);
    });
  });
  return merged;
}

/**
 * If library.json was changed by another process since we last wrote it,
 * adopt the file's folders/materials (keeping the newest learner progress from
 * both sides) instead of silently overwriting it on the next save. The
 * in-memory version is backed up first. Returns true when a reload happened.
 */
export function reloadIfChangedExternally() {
  if (!library || lastWrittenMtimeMs === null) return false;
  const target = dataFile();
  const onDisk = statMtime(target);
  if (onDisk === null || onDisk === lastWrittenMtimeMs) return false;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch {
    return false; // Unreadable: keep memory; persist() will back the file up.
  }
  if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.materials)) return false;
  const backup = `${target}.before-external-${Date.now()}`;
  try {
    fs.writeFileSync(backup, JSON.stringify(library, null, 2));
  } catch {
    // Best effort.
  }
  const adopted = backfillLibrary(parsed);
  const before = JSON.stringify(adopted.progress);
  adopted.progress = mergeProgress(adopted.progress, library.progress);
  library = adopted;
  lastWrittenMtimeMs = onDisk;
  console.warn(`[library] Reloaded data/library.json after an outside change (previous server copy saved as ${path.basename(backup)}).`);
  if (JSON.stringify(library.progress) !== before) persist();
  return true;
}

function loadLibrary() {
  const target = dataFile();
  try {
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
    if (parsed && Array.isArray(parsed.folders) && Array.isArray(parsed.materials)) {
      return backfillLibrary(parsed);
    }
  } catch {
    // Missing or unreadable: start with the demo shelf. Keep a backup of a
    // file that exists but cannot be parsed, so teacher content is never lost.
    try {
      if (fs.existsSync(target)) {
        fs.renameSync(target, `${target}.broken-${Date.now()}`);
      }
    } catch {
      // Ignore backup failure and continue with a fresh seed.
    }
  }
  return seedLibrary(CFG.getStudents());
}

export function initLibrary(config) {
  CFG = {
    dataDir: config.dataDir,
    uploadsDir: config.uploadsDir || path.join(config.dataDir, 'uploads'),
    getStudents: config.getStudents || (() => []),
    getClasses: config.getClasses || (() => []),
    getZhScript: config.getZhScript || (() => 'zh-HK'),
  };
  fs.mkdirSync(CFG.uploadsDir, { recursive: true });
  lastWrittenMtimeMs = null;
  reports = null;
  library = loadLibrary();
  persist();
  return library;
}

function zhScript() {
  return CFG?.getZhScript?.() === 'zh-CN' ? 'zh-CN' : 'zh-HK';
}

/* ------------------------------------------------------------------ */
/*  Version history (data/history/<materialId>.jsonl)                  */
/* ------------------------------------------------------------------ */

function historyFile(materialId) {
  const safe = /^[A-Za-z0-9_-]{1,120}$/.test(materialId)
    ? materialId
    : `h_${crypto.createHash('sha256').update(String(materialId)).digest('hex').slice(0, 32)}`;
  return path.join(CFG.dataDir, 'history', `${safe}.jsonl`);
}

function readHistory(materialId) {
  let raw = '';
  try {
    raw = fs.readFileSync(historyFile(materialId), 'utf8');
  } catch {
    return [];
  }
  return raw.split('\n').filter(Boolean).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

function appendHistory(materialId, entry) {
  const file = historyFile(materialId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let lines = [];
  try {
    lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  } catch {
    // First snapshot for this material.
  }
  lines.push(JSON.stringify(entry));
  const kept = lines.slice(-HISTORY_LIMIT);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, kept.join('\n') + '\n');
  fs.renameSync(tmp, file);
}

export function getMaterialHistory(materialId) {
  return readHistory(materialId)
    .map(({ material: _m, ...meta }) => meta)
    .reverse();
}

export function getMaterialSnapshot(materialId, rev) {
  const wanted = Number(rev);
  const entries = readHistory(materialId);
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (entries[i].rev === wanted) return entries[i];
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Commit: the single write path for lesson content                   */
/* ------------------------------------------------------------------ */

export function getMaterialById(id) {
  const material = library?.materials.find((item) => item.id === id);
  return material ? structuredClone(material) : null;
}

function progressForMaterial(materialId) {
  const result = {};
  Object.entries(library.progress || {}).forEach(([studentId, byMaterial]) => {
    if (byMaterial?.[materialId]) result[studentId] = byMaterial[materialId];
  });
  return result;
}

function gradingChanged(before, after) {
  if (!before) return true;
  return before.kind !== after.kind
    || JSON.stringify(before.answer ?? null) !== JSON.stringify(after.answer ?? null)
    || JSON.stringify(before.options ?? null) !== JSON.stringify(after.options ?? null);
}

/**
 * Walk every learner answer for this material against `next` and report (or,
 * with apply=true, perform) re-marking. Answers to questions that no longer
 * exist are left in place (so an undo brings them back) but no longer count.
 */
function walkImpact(oldMaterial, nextMaterial, { apply = false } = {}) {
  const oldById = new Map((oldMaterial?.content?.exercises || []).map((exercise) => [exercise.id, exercise]));
  const nextById = new Map((nextMaterial?.content?.exercises || []).map((exercise) => [exercise.id, exercise]));
  let answersRegraded = 0;
  let answersOrphaned = 0;
  let correctnessChanged = 0;
  let studentsAffected = 0;
  Object.entries(progressForMaterial(nextMaterial.id)).forEach(([, entry]) => {
    let touched = false;
    Object.entries(entry.answers || {}).forEach(([exerciseId, answer]) => {
      const exercise = nextById.get(exerciseId);
      if (!exercise) {
        if (oldById.has(exerciseId)) {
          answersOrphaned += 1;
          touched = true;
        }
        return;
      }
      if (!gradingChanged(oldById.get(exerciseId), exercise)) return;
      const correct = gradeExercise(exercise, answer?.value);
      answersRegraded += 1;
      touched = true;
      if ((answer?.correct ?? null) !== correct) correctnessChanged += 1;
      if (apply) answer.correct = correct;
    });
    if (apply) computeProgress(entry, nextMaterial);
    if (touched) studentsAffected += 1;
  });
  return { answersRegraded, answersOrphaned, studentsAffected, correctnessChanged };
}

/** Dry-run impact of replacing oldMaterial with nextMaterial on stored learner answers. */
export function computeMaterialImpact(oldMaterial, nextMaterial) {
  if (!oldMaterial || !nextMaterial) return { answersRegraded: 0, answersOrphaned: 0, studentsAffected: 0, correctnessChanged: 0 };
  return walkImpact(oldMaterial, { ...nextMaterial, id: oldMaterial.id });
}

/**
 * Replace a material's content/meta with `nextMaterial`:
 *   1. 409 if baseRev is given and differs from the current rev,
 *   2. append the current version to data/history/<id>.jsonl (last 30 kept),
 *   3. re-mark stored learner answers for changed choice/fill questions,
 *   4. bump rev and persist.
 * id, createdAt, createdBy and attachments always come from the current version.
 */
export function commitMaterial(materialId, nextMaterial, { baseRev = null, actor = null, reason = 'edit', summary = '', skipPersist = false } = {}) {
  const index = library.materials.findIndex((item) => item.id === materialId);
  if (index < 0) throw httpError(404, 'Material not found.');
  const current = library.materials[index];
  const currentRev = Number.isInteger(current.rev) ? current.rev : 1;
  if (baseRev !== null && baseRev !== undefined && Number(baseRev) !== currentRev) {
    throw httpError(409, 'This lesson was changed somewhere else (another tab or teacher). Reload it to see the latest version, then try again.', {
      code: 'REV_CONFLICT',
      currentRev,
      baseRev: Number(baseRev),
    });
  }
  const at = nowIso();
  const next = {
    ...structuredClone(nextMaterial),
    id: current.id,
    createdAt: current.createdAt,
    createdBy: current.createdBy,
    attachments: current.attachments || [],
    rev: currentRev + 1,
    updatedAt: at,
  };
  const diff = diffLessons(current, next);
  const finalSummary = cleanLine(summary, 300) || summarizeDiff(diff);
  appendHistory(current.id, {
    rev: currentRev,
    at,
    actor: actor || { id: 'system', name: 'System' },
    reason: cleanLine(reason, 60) || 'edit',
    summary: finalSummary,
    replacedByRev: next.rev,
    material: current,
  });
  const impact = walkImpact(current, next, { apply: true });
  library.materials[index] = next;
  if (!skipPersist) persist();
  return { material: next, rev: next.rev, diff, summary: finalSummary, regradedCount: impact.answersRegraded, impact };
}

/* ------------------------------------------------------------------ */
/*  Student issue reports (data/reports.json)                          */
/* ------------------------------------------------------------------ */

let reports = null;

function reportsFile() {
  return path.join(CFG.dataDir, 'reports.json');
}

function loadReports() {
  if (reports) return reports;
  try {
    const parsed = JSON.parse(fs.readFileSync(reportsFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.reports)) {
      reports = parsed;
      return reports;
    }
  } catch {
    // First report.
  }
  reports = { version: 1, reports: [] };
  return reports;
}

function persistReports() {
  const target = reportsFile();
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(reports, null, 2));
  fs.renameSync(tmp, target);
}

function choiceLabel(exercise, value) {
  if (exercise?.kind !== 'choice') return value ?? null;
  const index = Number(value);
  if (!Number.isInteger(index) || !exercise.options?.[index]) return value ?? null;
  return `${String.fromCharCode(65 + index)} · ${exercise.options[index]}`;
}

function exerciseContext(material, exerciseId) {
  const exercises = material?.content?.exercises || [];
  const index = exercises.findIndex((exercise) => exercise.id === exerciseId);
  if (index < 0) return { exerciseLabel: null, prompt: null, answerKey: null, exerciseMissing: true };
  const exercise = exercises[index];
  return {
    exerciseLabel: `Q${index + 1}`,
    kind: exercise.kind,
    prompt: exercise.prompt,
    options: exercise.kind === 'choice' ? exercise.options : undefined,
    answerKey: exercise.kind === 'choice'
      ? (isValidChoiceAnswer(exercise) ? choiceLabel(exercise, exercise.answer) : null)
      : exercise.answer,
    exerciseMissing: false,
  };
}

/** Choice questions where ≥40% of ≥3 responses picked the same wrong option, plus invalid keys. */
function computeAnomalies() {
  const anomalies = [];
  library.materials.forEach((material) => {
    if (material.status === 'archived') return;
    const progress = progressForMaterial(material.id);
    (material.content?.exercises || []).forEach((exercise, index) => {
      if (exercise.kind !== 'choice') return;
      const base = {
        materialId: material.id,
        materialTitle: material.title,
        materialRev: material.rev || 1,
        exerciseId: exercise.id,
        exerciseLabel: `Q${index + 1}`,
        prompt: exercise.prompt,
        options: exercise.options || [],
        answer: isValidChoiceAnswer(exercise) ? exercise.answer : null,
      };
      if (!isValidChoiceAnswer(exercise)) {
        if (material.status === 'published') anomalies.push({ type: 'invalid_answer_key', ...base, message: `${base.exerciseLabel} has no valid answer key.` });
        return;
      }
      const counts = new Array((exercise.options || []).length).fill(0);
      let responses = 0;
      Object.values(progress).forEach((entry) => {
        const value = Number(entry?.answers?.[exercise.id]?.value);
        if (Number.isInteger(value) && value >= 0 && value < counts.length) {
          counts[value] += 1;
          responses += 1;
        }
      });
      if (responses < ANOMALY_MIN_RESPONSES) return;
      let suspect = -1;
      counts.forEach((count, option) => {
        if (option !== exercise.answer && (suspect < 0 || count > counts[suspect])) suspect = option;
      });
      if (suspect < 0) return;
      const share = counts[suspect] / responses;
      if (share >= ANOMALY_WRONG_SHARE) {
        anomalies.push({
          type: 'wrong_option_cluster',
          ...base,
          responses,
          distribution: counts,
          suspectOption: suspect,
          suspectShare: Math.round(share * 100) / 100,
          correctShare: Math.round((counts[exercise.answer] / responses) * 100) / 100,
          message: `${Math.round(share * 100)}% of ${responses} learners chose ${String.fromCharCode(65 + suspect)} ("${exercise.options[suspect]}") but the key is ${String.fromCharCode(65 + exercise.answer)}. Check the answer key.`,
        });
      }
    });
  });
  return anomalies;
}

function attentionPayload({ includeResolved = false } = {}) {
  const store = loadReports();
  const list = store.reports
    .filter((report) => includeResolved || report.status === 'open')
    .map((report) => {
      const material = library.materials.find((item) => item.id === report.materialId);
      return {
        ...report,
        materialTitle: material?.title || '(deleted material)',
        materialRev: material?.rev || null,
        ...exerciseContext(material, report.exerciseId),
        studentAnswerText: material ? choiceLabel(material.content?.exercises?.find((e) => e.id === report.exerciseId), report.studentAnswer) : null,
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const anomalies = computeAnomalies();
  return {
    reports: list,
    anomalies,
    summary: {
      openReports: store.reports.filter((report) => report.status === 'open').length,
      anomalies: anomalies.length,
    },
    generatedAt: nowIso(),
  };
}

/** Fields an undo/restore brings back. Status, assignment and folder are left as they are now. */
function pickRestorable(snapshotMaterial) {
  return {
    title: snapshotMaterial.title,
    summary: snapshotMaterial.summary,
    type: snapshotMaterial.type,
    level: snapshotMaterial.level,
    topic: snapshotMaterial.topic,
    content: structuredClone(snapshotMaterial.content || { intro: '', blocks: [], exercises: [] }),
  };
}

function publishBlockedPayload(validation) {
  return {
    error: 'This lesson has problems that must be fixed before it can be published. Save it as a draft or fix the items listed.',
    code: 'PUBLISH_BLOCKED',
    validation,
  };
}

function actorFrom(req, url) {
  const teacher = teacherFromRequest(req, url);
  if (!teacher) return { id: 'unknown', name: 'Teacher' };
  return { id: teacher.teacherId || teacher.id, name: teacher.displayName || 'Teacher' };
}

export function getReportById(reportId) {
  const store = loadReports();
  return store.reports.find((r) => r.id === reportId) || null;
}

export function resolveReportById(reportId, actor = null, resolutionNote = '') {
  const store = loadReports();
  const report = store.reports.find((r) => r.id === reportId);
  if (!report) return null;
  report.status = 'resolved';
  report.resolvedAt = nowIso();
  report.resolvedBy = actor || { id: 'teacher', name: 'Teacher' };
  if (resolutionNote) report.resolutionNote = cleanLine(resolutionNote, 200);
  persistReports();
  return report;
}

export function renameLibraryClassCode(fromCode, toCode) {
  if (!library || !fromCode || !toCode) return;
  const fromUpper = String(fromCode).trim().toUpperCase();
  const toUpper = String(toCode).trim().toUpperCase();
  if (!fromUpper || !toUpper || fromUpper === toUpper) return;
  let changed = false;
  (library.materials || []).forEach((material) => {
    if (material.assign?.mode === 'classes' && Array.isArray(material.assign.classCodes)) {
      const next = [...new Set(material.assign.classCodes.map((code) => (String(code).toUpperCase() === fromUpper ? toUpper : code)))];
      if (JSON.stringify(next) !== JSON.stringify(material.assign.classCodes)) {
        material.assign.classCodes = next;
        changed = true;
      }
    }
  });
  if (changed) persist();
}

/* ------------------------------------------------------------------ */
/*  Demo content                                                      */
/* ------------------------------------------------------------------ */

function choiceExercise(id, prompt, options, answer, explanation, hint = '') {
  return { id, kind: 'choice', prompt, options, answer, explanation, hint };
}

function fillExercise(id, prompt, answer, explanation, hint = '') {
  return { id, kind: 'fill', prompt, answer, explanation, hint };
}

function qaExercise(id, prompt, answer, explanation, hint = '') {
  return { id, kind: 'qa', prompt, answer, explanation, hint };
}

function demoMaterial(spec) {
  const now = nowIso();
  return {
    id: spec.id,
    title: spec.title,
    summary: spec.summary || '',
    type: spec.type,
    level: spec.level,
    topic: spec.topic,
    folderId: spec.folderId || null,
    nceUnitId: spec.nceUnitId || null,
    status: spec.status || 'published',
    assign: spec.assign || { mode: 'class', studentIds: [] },
    content: spec.content || { intro: '', blocks: [], exercises: [] },
    attachments: spec.attachments || [],
    createdBy: 'Teacher',
    createdAt: spec.createdAt || now,
    updatedAt: spec.updatedAt || now,
    rev: 1,
    demo: true,
  };
}

function seedLibrary(students = []) {
  const folders = [
    { id: 'fld_grammar_micro', name: 'Grammar Micro-Lessons', description: 'Bite-sized EMI interactive grammar lessons with Tier 1–3 practice and optional per-question Chinese support.', color: 'sky', createdAt: dayAgo(42), updatedAt: dayAgo(1) },
    { id: 'fld_extras', name: 'Extra practice', description: 'Grammar, vocabulary and exercises that sit beside the NCE path.', color: 'mint', createdAt: dayAgo(40), updatedAt: dayAgo(40) },
    { id: 'fld_stories', name: 'Reading corner', description: 'Extra stories for calm, independent reading.', color: 'peach', createdAt: dayAgo(38), updatedAt: dayAgo(38) },
    { id: 'fld_teacher', name: 'Teacher resources', description: 'Reference books, answer keys and planning documents.', color: 'lilac', createdAt: dayAgo(30), updatedAt: dayAgo(30) },
  ];

  const materials = [
    demoMaterial({
      id: 'mat_demo_market',
      title: 'At the Market',
      summary: 'A short reading with useful shopping words and three gentle questions.',
      type: 'reading',
      level: 'A1',
      topic: 'Shopping',
      folderId: 'fld_stories',
      nceUnitId: 'things',
      status: 'published',
      updatedAt: dayAgo(3),
      content: {
        intro: 'Read about a Saturday morning at the market. Take your time, and use the speaker buttons to hear any part again.',
        blocks: [
          { id: 'blk_market_head', type: 'heading', text: 'A morning at the market' },
          {
            id: 'blk_market_passage',
            type: 'passage',
            title: 'Mum and Leo go shopping',
            text: 'On Saturday morning, Mum and Leo walk to the market. The market is busy and bright.\n\n“We need some fruit,” says Mum. “Can you help me carry the bag?”\n\n“Yes!” says Leo. They buy apples, bananas and a big loaf of bread. Leo carries the bag. It is heavy, but he is happy.\n\nAt home, they make a picnic. “Thank you for your help,” says Mum. Leo smiles. The apples are sweet, and the day is warm.',
          },
          {
            id: 'blk_market_vocab',
            type: 'vocab',
            title: 'Words for the market',
            items: [
              { term: 'market', meaning: 'a place with many small shops or stalls', example: 'We buy fruit at the market.' },
              { term: 'carry', meaning: 'to hold something and take it with you', example: 'Leo can carry the bag.' },
              { term: 'heavy', meaning: 'weighing a lot; not light', example: 'The bag is heavy.' },
              { term: 'picnic', meaning: 'a meal that you eat outside', example: 'They make a picnic at home.' },
            ],
          },
          { id: 'blk_market_note', type: 'note', text: 'Gentle prompt: Can you find three food words in the story? Say them out loud.' },
        ],
        exercises: [
          choiceExercise(
            'ex_market_1',
            'Where do Mum and Leo go on Saturday morning?',
            ['To the market', 'To the park', 'To school'],
            0,
            'They walk to the market to buy fruit and bread.',
            'Look at the first sentence.',
          ),
          fillExercise(
            'ex_market_2',
            'They buy apples, bananas and a big loaf of ______.',
            'bread',
            'Mum says they need fruit, and they also buy a big loaf of bread.',
            'The word starts with “b”.',
          ),
          qaExercise(
            'ex_market_3',
            'Why is Leo happy at the end of the story?',
            'He helped Mum, and they made a picnic together. The day was warm and the apples were sweet.',
            'There are many possible answers. Mention that Leo helped and enjoyed the picnic.',
          ),
        ],
      },
    }),
    demoMaterial({
      id: 'mat_demo_jobs',
      title: 'He Works, She Works',
      summary: 'A calm introduction to present simple he / she / it, with jobs vocabulary.',
      type: 'grammar',
      level: 'A1',
      topic: 'Jobs & people',
      folderId: 'fld_extras',
      nceUnitId: 'jobs',
      status: 'published',
      updatedAt: dayAgo(6),
      content: {
        intro: 'When we talk about one other person, the verb often changes. Look, listen, then try the short practice.',
        blocks: [
          { id: 'blk_jobs_grammar', type: 'grammar', title: 'One person: add -s', text: 'Use he, she or it for one person or thing. The verb usually adds -s.\n\nI work. → He works.\nYou teach. → She teaches.\nThey help. → It helps.', examples: ['My dad works in a hospital.', 'Ava teaches English.', 'The little cat sleeps all day.'] },
          {
            id: 'blk_jobs_vocab',
            type: 'vocab',
            title: 'People and jobs',
            items: [
              { term: 'teacher', meaning: 'a person who helps others learn', example: 'She teaches English.' },
              { term: 'doctor', meaning: 'a person who helps people who are ill', example: 'He works in a hospital.' },
              { term: 'driver', meaning: 'a person who drives a bus, car or train', example: 'She drives a bus.' },
              { term: 'farmer', meaning: 'a person who grows food or looks after animals', example: 'He works on a farm.' },
            ],
          },
          { id: 'blk_jobs_note', type: 'note', text: 'Remember: he works, she works, it works. We do not say “he work”.' },
        ],
        exercises: [
          choiceExercise('ex_jobs_1', 'Choose the correct sentence.', ['She works in a school.', 'She work in a school.', 'She working in a school.'], 0, 'With “she”, we add -s to the verb: she works.'),
          fillExercise('ex_jobs_2', 'My brother ______ (work) in a shop.', 'works', '“My brother” is one person, so we say “works”.', 'Add -s to work.'),
          choiceExercise('ex_jobs_3', 'Which word means a person who drives a bus?', ['driver', 'doctor', 'farmer'], 0, 'A driver drives a bus, car or train.'),
        ],
      },
    }),
    demoMaterial({
      id: 'mat_demo_feelings',
      title: 'Feelings Check-in',
      summary: 'Name feelings, choose kind words and practise answering “How are you?”',
      type: 'exercise',
      level: 'A1',
      topic: 'Feelings',
      folderId: 'fld_extras',
      nceUnitId: 'feelings',
      status: 'published',
      updatedAt: dayAgo(2),
      content: {
        intro: 'There are no wrong feelings. This short check-in helps you find words for how you feel today.',
        blocks: [
          { id: 'blk_feel_head', type: 'heading', text: 'How do you feel today?' },
          { id: 'blk_feel_text', type: 'text', text: 'Sometimes we feel happy. Sometimes we feel tired, worried or shy. All feelings are okay.\n\nA kind question is: “How are you?” A kind answer can be: “I’m fine, thank you.” or “I’m a little tired today.”' },
          {
            id: 'blk_feel_vocab',
            type: 'vocab',
            title: 'Feeling words',
            items: [
              { term: 'happy', meaning: 'feeling good and smiley', example: 'I am happy today.' },
              { term: 'tired', meaning: 'needing rest or sleep', example: 'She is tired after school.' },
              { term: 'worried', meaning: 'thinking that something might be wrong', example: 'He feels worried about the test.' },
              { term: 'shy', meaning: 'feeling quiet or unsure with other people', example: 'I feel shy when I meet new people.' },
            ],
          },
        ],
        exercises: [
          choiceExercise('ex_feel_1', 'Someone asks, “How are you?” Which is a kind answer?', ['I’m fine, thank you.', 'Go away.', 'What is your name?'], 0, '“I’m fine, thank you.” answers the question politely.'),
          choiceExercise('ex_feel_2', 'Which word means “needing rest”?', ['tired', 'happy', 'shy'], 0, 'Tired means you need rest or sleep.'),
          fillExercise('ex_feel_3', 'I am ______ because it is my birthday!', 'happy', 'A birthday is usually a happy time.', 'It starts with “h”.'),
          qaExercise('ex_feel_4', 'How are you feeling today? Write one sentence.', 'I feel happy because I played with my friends. / I feel tired today. (Any honest feeling is fine.)', 'There is no wrong feeling. Use one of the feeling words if it helps.'),
        ],
      },
    }),
    demoMaterial({
      id: 'mat_demo_umbrella',
      title: 'The Lost Umbrella',
      summary: 'A gentle mystery story with reading questions for confident readers.',
      type: 'reading',
      level: 'A2',
      topic: 'Stories',
      folderId: 'fld_stories',
      nceUnitId: 'meet',
      status: 'published',
      assign: { mode: 'students', studentIds: students.slice(0, 3).map((s) => s.id) },
      updatedAt: dayAgo(1),
      content: {
        intro: 'This story is a little longer. Read one paragraph at a time, then answer the questions underneath.',
        blocks: [
          { id: 'blk_umb_head', type: 'heading', text: 'Whose umbrella is it?' },
          {
            id: 'blk_umb_passage',
            type: 'passage',
            title: 'A rainy afternoon',
            text: 'It was raining hard when Mia left the library. She opened her bag, but her umbrella was not there.\n\n“Oh no,” she said. “I had it this morning.”\n\nA boy near the door was holding a yellow umbrella. It looked just like Mia’s. “Excuse me,” said Mia. “Is that your umbrella?”\n\nThe boy looked at it carefully. “No,” he said. “It was on the chair. I thought someone forgot it.”\n\nMia smiled. “I think it is mine. My name is written inside.”\n\nThe boy opened the umbrella. Inside the handle were the letters M-I-A. “You are right!” he said. “Here you are.”\n\n“Thank you for keeping it safe,” said Mia. They walked home together under the yellow umbrella.',
          },
          { id: 'blk_umb_note', type: 'note', text: 'Talk about it: Why did the boy pick up the umbrella? What would you do?' },
        ],
        exercises: [
          choiceExercise('ex_umb_1', 'Where is Mia when the story begins?', ['At the library', 'At school', 'At the market'], 0, 'The first sentence says Mia left the library.'),
          fillExercise('ex_umb_2', 'Mia’s name is written inside the ______ of the umbrella.', 'handle', 'The boy opens the umbrella and sees the letters inside the handle.', 'Look near the end of the story.'),
          qaExercise('ex_umb_3', 'How do Mia and the boy become friends?', 'They solve the umbrella mystery together, and then they walk home together under the umbrella.', 'Mention that they talk, find Mia’s name, and walk home together.'),
        ],
      },
    }),
    demoMaterial({
      id: 'mat_demo_cafe',
      title: 'At the Café',
      summary: 'Everyday food and drink words with a short ordering dialogue.',
      type: 'vocab',
      level: 'A1',
      topic: 'Food & drink',
      folderId: 'fld_extras',
      nceUnitId: 'things',
      status: 'published',
      updatedAt: dayAgo(8),
      content: {
        intro: 'Tap any word to hear it. Then try the three short questions.',
        blocks: [
          {
            id: 'blk_cafe_vocab',
            type: 'vocab',
            title: 'At the café',
            items: [
              { term: 'menu', meaning: 'a list of food and drinks', example: 'Can I see the menu, please?' },
              { term: 'water', meaning: 'a clear drink with no sugar', example: 'I would like some water.' },
              { term: 'sandwich', meaning: 'bread with food inside', example: 'She eats a cheese sandwich.' },
              { term: 'juice', meaning: 'a drink made from fruit', example: 'He drinks orange juice.' },
              { term: 'bill', meaning: 'the paper that says how much to pay', example: 'Can we have the bill, please?' },
            ],
          },
          {
            id: 'blk_cafe_passage',
            type: 'passage',
            title: 'A polite order',
            text: 'Café worker: Good morning! What would you like?\nLeo: Can I have a cheese sandwich, please?\nCafé worker: Of course. Would you like something to drink?\nLeo: Some orange juice, please.\nCafé worker: Here you are. That is four pounds, please.\nLeo: Thank you very much.',
          },
        ],
        exercises: [
          choiceExercise('ex_cafe_1', 'What does Leo order to eat?', ['A cheese sandwich', 'A cake', 'An apple'], 0, 'Leo asks for a cheese sandwich.'),
          fillExercise('ex_cafe_2', 'Leo would like some orange ______ to drink.', 'juice', 'Leo asks for orange juice.'),
          choiceExercise('ex_cafe_3', 'Which word means the list of food and drinks?', ['menu', 'bill', 'water'], 0, 'A menu lists the food and drinks.'),
        ],
      },
    }),
    demoMaterial({
      id: 'mat_demo_teacher_notes',
      title: 'Small-group reading notes',
      summary: 'A teacher-only planning sheet. Draft until you are ready to share.',
      type: 'worksheet',
      level: 'A2',
      topic: 'Teacher planning',
      folderId: 'fld_teacher',
      status: 'draft',
      assign: { mode: 'students', studentIds: [] },
      updatedAt: dayAgo(4),
      content: {
        intro: 'A private planning page for a small reading group. This is a draft, so learners cannot see it.',
        blocks: [
          { id: 'blk_notes_head', type: 'heading', text: 'Friday reading group' },
          { id: 'blk_notes_text', type: 'text', text: 'Warm-up: revisit the market words. Read “At the Market” together, then choose two questions for each learner.\n\nWatch for: reading “heavy” and “carry”; using “he” and “she” when retelling.\n\nNext step: invite learners to draw the picnic scene and label three food words.' },
        ],
        exercises: [],
      },
    }),
    demoMaterial({
      id: 'mat_demo_old_phonics',
      title: 'Old phonics sheet (archived)',
      summary: 'Kept for reference but no longer shown to learners.',
      type: 'worksheet',
      level: 'A1',
      topic: 'Phonics',
      folderId: 'fld_teacher',
      status: 'archived',
      assign: { mode: 'class', studentIds: [] },
      updatedAt: dayAgo(25),
      content: { intro: 'An older sheet, archived so it stays out of the learner library.', blocks: [{ id: 'blk_old_text', type: 'text', text: 'This material is archived. Restore it if you need it again.' }], exercises: [] },
    }),
  ];

  const starterLessons = [];
  try {
    const starterPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'raw_lessons', 'batch_01_05.md');
    if (fs.existsSync(starterPath)) {
      const md = fs.readFileSync(starterPath, 'utf8');
      const { lessons } = parseMarkdownLessonsWithDiagnostics(md, { zhScript: 'zh-HK' });
      lessons.forEach((lesson, idx) => {
        starterLessons.push(demoMaterial({
          id: `mat_starter_grammar_${String(idx + 1).padStart(2, '0')}`,
          title: lesson.title,
          summary: lesson.summary,
          type: 'grammar',
          level: lesson.level || 'A2',
          topic: lesson.topic || 'Grammar',
          folderId: 'fld_grammar_micro',
          status: 'published',
          assign: { mode: 'class', studentIds: [], classCodes: [] },
          updatedAt: dayAgo(1),
          content: normalizeContent(lesson.content),
        }));
      });
    }
  } catch {
    // Starter Markdown batch is optional.
  }

  const allMaterials = [...starterLessons, ...materials];

  library = {
    version: LIBRARY_VERSION,
    folders,
    materials: allMaterials,
    progress: seedProgress(students, allMaterials),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  return library;
}

function seedProgress(students, materials) {
  const progress = {};
  if (!students.length) return progress;
  const byId = Object.fromEntries(materials.map((m) => [m.id, m]));

  const add = (studentIndex, materialId, { openedDaysAgo, completed = false, score = 0 }) => {
    const student = students[studentIndex];
    const material = byId[materialId];
    if (!student || !material) return;
    const exercises = material.content.exercises || [];
    const answers = {};
    let remaining = score;
    exercises.forEach((exercise, index) => {
      if (exercise.kind === 'qa') {
        if (completed) answers[exercise.id] = { value: 'A thoughtful answer from the learner.', correct: null, answeredAt: dayAgo(openedDaysAgo) };
        return;
      }
      const correct = completed && remaining > 0;
      if (correct) remaining -= 1;
      if (completed || index < 1) {
        answers[exercise.id] = {
          value: exercise.kind === 'choice' ? (correct ? exercise.answer : (exercise.answer + 1) % exercise.options.length) : (correct ? exercise.answer : 'not sure'),
          correct,
          answeredAt: dayAgo(openedDaysAgo),
        };
      }
    });
    const graded = exercises.filter((e) => e.kind !== 'qa');
    progress[student.id] ||= {};
    progress[student.id][materialId] = {
      openedAt: dayAgo(openedDaysAgo),
      lastOpenedAt: dayAgo(Math.max(0, openedDaysAgo - 0.2)),
      completedAt: completed ? dayAgo(Math.max(0, openedDaysAgo - 0.1)) : null,
      readFinished: completed,
      answers,
      score: Math.min(score, graded.length),
      total: graded.length,
    };
  };

  add(0, 'mat_demo_market', { openedDaysAgo: 2, completed: true, score: 2 });
  add(1, 'mat_demo_market', { openedDaysAgo: 1.4, completed: true, score: 1 });
  add(2, 'mat_demo_market', { openedDaysAgo: 0.6 });
  add(0, 'mat_demo_jobs', { openedDaysAgo: 4 });
  add(2, 'mat_demo_jobs', { openedDaysAgo: 3, completed: true, score: 2 });
  add(1, 'mat_demo_feelings', { openedDaysAgo: 2.2 });
  add(3, 'mat_demo_feelings', { openedDaysAgo: 1.1, completed: true, score: 2 });
  add(4, 'mat_demo_cafe', { openedDaysAgo: 3.3, completed: true, score: 2 });
  add(0, 'mat_demo_umbrella', { openedDaysAgo: 0.8, completed: true, score: 2 });
  add(1, 'mat_demo_umbrella', { openedDaysAgo: 0.5 });
  return progress;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function studentFrom(req, url) {
  const token = String(req.headers['x-student-token'] || url.searchParams.get('token') || '');
  if (!token) return null;
  return CFG.getStudents().find((student) => student.token === token) || null;
}

function assignedStudentIds(material) {
  const assign = material.assign || { mode: 'class', studentIds: [], classCodes: [] };
  if (assign.mode === 'students') return (assign.studentIds || []).filter(Boolean);
  if (assign.mode === 'classes') {
    const allowed = new Set((assign.classCodes || []).map((c) => String(c).toUpperCase()));
    return CFG.getStudents()
      .filter((student) => allowed.has(String(student.classCode || '').toUpperCase()))
      .map((student) => student.id);
  }
  return CFG.getStudents().map((student) => student.id);
}

function assignedToStudent(material, student) {
  const assign = material.assign || { mode: 'class', studentIds: [], classCodes: [] };
  if (assign.mode === 'class') return true;
  const studentId = typeof student === 'string' ? student : student?.id;
  if (assign.mode === 'classes') {
    const code = typeof student === 'object' ? String(student?.classCode || '').toUpperCase() : '';
    return (assign.classCodes || []).some((c) => String(c).toUpperCase() === code);
  }
  return (assign.studentIds || []).includes(studentId);
}

function visibleToStudent(material, student) {
  return material.status === 'published' && assignedToStudent(material, student);
}

function findMaterial(id) {
  return library.materials.find((material) => material.id === id) || null;
}

function findFolder(id) {
  return library.folders.find((folder) => folder.id === id) || null;
}

function findAttachment(material, attachmentId) {
  return (material.attachments || []).find((attachment) => attachment.id === attachmentId) || null;
}

function materialOrder(a, b) {
  return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
}

function sanitizeProgress(entry) {
  if (!entry) return null;
  const answers = {};
  Object.entries(entry.answers || {}).forEach(([key, answer]) => {
    answers[key] = {
      value: answer.value,
      correct: answer.correct ?? null,
      answeredAt: answer.answeredAt || null,
    };
  });
  const chineseSupportIds = Array.isArray(entry.chineseSupportIds) ? [...new Set(entry.chineseSupportIds.map(String))] : [];
  return {
    openedAt: entry.openedAt || null,
    lastOpenedAt: entry.lastOpenedAt || null,
    completedAt: entry.completedAt || null,
    readFinished: Boolean(entry.readFinished),
    answers,
    score: entry.score || 0,
    total: entry.total || 0,
    chineseSupportIds,
    usedChineseSupport: chineseSupportIds.length > 0,
    chineseSupportCount: chineseSupportIds.length,
  };
}

function sanitizeMaterial(material) {
  const mode = material.assign?.mode === 'students'
    ? 'students'
    : material.assign?.mode === 'classes'
      ? 'classes'
      : 'class';
  return {
    ...material,
    assign: {
      mode,
      studentIds: mode === 'students' ? [...(material.assign.studentIds || [])] : [],
      classCodes: mode === 'classes' ? [...(material.assign.classCodes || [])] : [],
    },
    attachments: (material.attachments || []).map((attachment) => ({ ...attachment })),
    content: {
      intro: material.content?.intro || '',
      blocks: material.content?.blocks || [],
      exercises: material.content?.exercises || [],
    },
  };
}

function folderPayload(folder) {
  const count = library.materials.filter((material) => material.folderId === folder.id).length;
  return { ...folder, materialCount: count };
}

// Block / exercise / content normalisation lives in lesson-schema.mjs so the
// importer, editor, ops endpoint and AI fixer share one definition. Invalid
// choice answers become `null` there (never silently option A).

function normalizeAssign(input, existing = null) {
  const source = input || existing || { mode: 'class', studentIds: [], classCodes: [] };
  const mode = source.mode === 'students' ? 'students' : source.mode === 'classes' ? 'classes' : 'class';
  const validIds = new Set(CFG.getStudents().map((student) => student.id));
  const studentIds = mode === 'students'
    ? [...new Set((Array.isArray(source.studentIds) ? source.studentIds : []).map(String).filter((id) => validIds.has(id)))]
    : [];
  const validClasses = new Set((CFG.getClasses?.() || []).map((c) => String(c.code || '').toUpperCase()));
  const classCodes = mode === 'classes'
    ? [...new Set((Array.isArray(source.classCodes) ? source.classCodes : [])
      .map((c) => String(c || '').trim().toUpperCase())
      .filter((code) => code && (!validClasses.size || validClasses.has(code))))]
    : [];
  return { mode, studentIds, classCodes };
}

function buildMaterial(input, existing = null) {
  const title = cleanLine(input.title, 160) || existing?.title || 'Untitled material';
  const folderId = input.folderId === undefined ? existing?.folderId ?? null : input.folderId;
  const nceUnitId = input.nceUnitId === undefined ? existing?.nceUnitId ?? null : input.nceUnitId;
  return {
    id: existing?.id || uid('mat_'),
    title,
    summary: cleanText(input.summary ?? existing?.summary ?? '', 800),
    type: oneOf(input.type ?? existing?.type, MATERIAL_TYPES, 'textbook'),
    level: oneOf(input.level ?? existing?.level, LEVELS, 'A1'),
    topic: cleanLine(input.topic ?? existing?.topic ?? '', 120),
    folderId: folderId && findFolder(folderId) ? folderId : null,
    nceUnitId: nceUnitId && UNIT_IDS.has(nceUnitId) ? nceUnitId : null,
    status: oneOf(input.status ?? existing?.status, STATUSES, 'draft'),
    assign: normalizeAssign(input.assign, existing?.assign),
    content: input.content === undefined && existing ? existing.content : normalizeContent(input.content),
    attachments: existing?.attachments || [],
    createdBy: existing?.createdBy || cleanLine(input.createdBy, 80) || 'Teacher',
    createdAt: existing?.createdAt || nowIso(),
    updatedAt: nowIso(),
    rev: Number.isInteger(existing?.rev) ? existing.rev : 1,
    copiedFrom: existing?.copiedFrom || null,
  };
}

/* ------------------------------------------------------------------ */
/*  Request helpers                                                   */
/* ------------------------------------------------------------------ */

function jsonResponse(ctx, res, status, payload) {
  return ctx.json(res, status, payload);
}

async function readRequestBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const error = new Error('Upload is too large. The limit is 200 MB in total.');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function parseMultipart(buffer, boundary) {
  const fields = {};
  const files = [];
  const delimiter = Buffer.from(`--${boundary}`);
  let position = buffer.indexOf(delimiter);
  if (position < 0) return { fields, files };
  while (position >= 0) {
    position += delimiter.length;
    if (buffer.slice(position, position + 2).toString() === '--') break;
    if (buffer.slice(position, position + 2).toString() === '\r\n') position += 2;
    const headerEnd = buffer.indexOf('\r\n\r\n', position);
    if (headerEnd < 0) break;
    const headerText = buffer.slice(position, headerEnd).toString('utf8');
    const contentStart = headerEnd + 4;
    const nextBoundary = buffer.indexOf(delimiter, contentStart);
    if (nextBoundary < 0) break;
    let contentEnd = nextBoundary;
    if (buffer.slice(contentEnd - 2, contentEnd).toString() === '\r\n') contentEnd -= 2;
    const content = buffer.slice(contentStart, contentEnd);
    const disposition = /content-disposition:\s*([^\r\n]+)/i.exec(headerText)?.[1] || '';
    const nameMatch = /name="([^"]*)"/i.exec(disposition);
    const filenameStar = /filename\*=UTF-8''([^;\r\n]+)/i.exec(disposition);
    const filenameMatch = /filename="([^"]*)"/i.exec(disposition);
    const fieldName = nameMatch?.[1] || '';
    if (filenameMatch || filenameStar) {
      let filename = filenameStar ? decodeURIComponent(filenameStar[1]) : filenameMatch[1];
      filename = safeFileName(filename);
      const mime = /content-type:\s*([^\r\n]+)/i.exec(headerText)?.[1]?.trim() || 'application/octet-stream';
      files.push({ field: fieldName, filename, mime, data: content });
    } else if (fieldName) {
      fields[fieldName] = content.toString('utf8');
    }
    position = nextBoundary;
  }
  return { fields, files };
}

async function readMultipart(req, ctx) {
  const contentType = String(req.headers['content-type'] || '');
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!boundary) {
    const error = new Error('Please upload files using the upload form.');
    error.status = 400;
    throw error;
  }
  const buffer = await readRequestBody(req, MAX_TOTAL_UPLOAD);
  return parseMultipart(buffer, boundary[1] || boundary[2]);
}

function writeAttachment(materialId, file) {
  const ext = path.extname(file.filename).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    const error = new Error(`“${file.filename}” is not a supported file type. Use PDF, Word, image, MP3 audio or a short video.`);
    error.status = 415;
    throw error;
  }
  if (file.data.length > MAX_FILE_BYTES) {
    const error = new Error(`“${file.filename}” is larger than 80 MB.`);
    error.status = 413;
    throw error;
  }
  const id = uid('att_');
  const directory = uploadDir(materialId);
  fs.mkdirSync(directory, { recursive: true });
  const storedName = `${id}-${safeFileName(file.filename)}`;
  fs.writeFileSync(path.join(directory, storedName), file.data);
  const mime = EXT_MIME[ext] || file.mime || 'application/octet-stream';
  return {
    id,
    name: file.filename,
    storedName,
    mime,
    size: file.data.length,
    kind: fileKind(file.filename, mime),
    uploadedAt: nowIso(),
  };
}

function parseStudentIdsField(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(value).split(',').map((item) => item.trim()).filter(Boolean);
  }
}

function assignmentFromFields(fields) {
  const mode = fields.assignMode === 'students'
    ? 'students'
    : fields.assignMode === 'classes'
      ? 'classes'
      : fields.assignMode === 'class'
        ? 'class'
        : null;
  if (!mode) return undefined;
  return {
    mode,
    studentIds: parseStudentIdsField(fields.studentIds),
    classCodes: parseStudentIdsField(fields.classCodes),
  };
}

function upsertProgress(studentId, materialId, mutate) {
  library.progress[studentId] ||= {};
  const entry = library.progress[studentId][materialId] || {
    openedAt: null,
    lastOpenedAt: null,
    completedAt: null,
    readFinished: false,
    answers: {},
    chineseSupportIds: [],
    score: 0,
    total: 0,
  };
  mutate(entry);
  library.progress[studentId][materialId] = entry;
  return entry;
}

function computeProgress(entry, material) {
  const exercises = material.content?.exercises || [];
  const graded = exercises.filter((exercise) => exercise.kind !== 'qa');
  const answers = entry.answers || {};
  const answered = exercises.filter((exercise) => answers[exercise.id]).length;
  const score = graded.reduce((total, exercise) => {
    const answer = answers[exercise.id];
    return total + (answer && answer.correct === true ? 1 : 0);
  }, 0);
  entry.total = graded.length;
  entry.score = score;
  if (exercises.length > 0 && answered >= exercises.length && !entry.completedAt) {
    entry.completedAt = nowIso();
  }
  return { answered, totalExercises: exercises.length, gradedTotal: graded.length, score };
}

function gradeExercise(exercise, value) {
  if (!exercise) return false;
  if (exercise.kind === 'choice') {
    // No valid key (e.g. a parser-flagged import): do not mark right or wrong.
    if (!isValidChoiceAnswer(exercise)) return null;
    if (value === null || value === undefined || value === '') return false;
    return Number(value) === exercise.answer;
  }
  if (exercise.kind === 'fill') {
    const accepted = String(exercise.answer || '')
      .split('|')
      .map((answer) => normalizeKey(answer))
      .filter(Boolean);
    const normalized = normalizeKey(value);
    return accepted.length ? accepted.includes(normalized) : normalized === normalizeKey(exercise.answer);
  }
  return null;
}

function csvEscape(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

/* ------------------------------------------------------------------ */
/*  Teacher payloads                                                  */
/* ------------------------------------------------------------------ */

function teacherLibraryPayload() {
  const students = CFG.getStudents().map((student) => ({
    id: student.id,
    name: student.name,
    avatar: student.avatar,
    classCode: student.classCode,
  }));
  const materials = library.materials.slice().sort(materialOrder);
  const materialStats = {};
  let totalAssigned = 0;
  let totalOpened = 0;
  let totalCompleted = 0;

  materials.forEach((material) => {
    const assignedIds = assignedStudentIds(material);
    const learners = students
      .filter((student) => assignedIds.includes(student.id))
      .map((student) => {
        const entry = library.progress[student.id]?.[material.id] || null;
        const computed = entry ? computeProgress(entry, material) : { answered: 0, totalExercises: (material.content?.exercises || []).length };
        const cnCount = Array.isArray(entry?.chineseSupportIds) ? entry.chineseSupportIds.length : 0;
        return {
          id: student.id,
          name: student.name,
          avatar: student.avatar,
          classCode: student.classCode,
          opened: Boolean(entry?.openedAt),
          completed: Boolean(entry?.completedAt),
          readFinished: Boolean(entry?.readFinished),
          score: entry?.score || 0,
          total: entry?.total || 0,
          answered: computed.answered,
          totalExercises: computed.totalExercises,
          usedChineseSupport: cnCount > 0,
          chineseSupportCount: cnCount,
          lastAt: entry?.lastOpenedAt || entry?.completedAt || null,
        };
      });
    const opened = learners.filter((learner) => learner.opened).length;
    const completed = learners.filter((learner) => learner.completed).length;
    const cnSupportUsers = learners.filter((learner) => learner.usedChineseSupport).length;
    const scored = learners.filter((learner) => learner.total > 0);
    const avgScore = scored.length
      ? Math.round((scored.reduce((sum, learner) => sum + (learner.total ? learner.score / learner.total : 0), 0) / scored.length) * 100)
      : null;
    totalAssigned += learners.length;
    totalOpened += opened;
    totalCompleted += completed;
    materialStats[material.id] = {
      assigned: learners.length,
      opened,
      completed,
      cnSupportUsers,
      completionRate: learners.length ? Math.round((completed / learners.length) * 100) : 0,
      openRate: learners.length ? Math.round((opened / learners.length) * 100) : 0,
      avgScore,
      learners,
    };
  });

  const folders = library.folders.map(folderPayload);
  const count = (status) => materials.filter((material) => material.status === status).length;
  return {
    folders,
    materials: materials.map(sanitizeMaterial),
    materialStats,
    students,
    classes: CFG.getClasses?.() || [],
    stats: {
      materials: materials.length,
      published: count('published'),
      drafts: count('draft'),
      archived: count('archived'),
      folders: folders.length,
      assigned: totalAssigned,
      opened: totalOpened,
      completed: totalCompleted,
      completionRate: totalAssigned ? Math.round((totalCompleted / totalAssigned) * 100) : 0,
    },
    generatedAt: nowIso(),
  };
}

function catalogPayload(student) {
  const materials = library.materials
    .filter((material) => visibleToStudent(material, student))
    .sort(materialOrder)
    .map(sanitizeMaterial);
  const progress = {};
  materials.forEach((material) => {
    progress[material.id] = sanitizeProgress(library.progress[student.id]?.[material.id]);
  });
  return {
    folders: library.folders.map(folderPayload),
    materials,
    progress,
    generatedAt: nowIso(),
  };
}

/* ------------------------------------------------------------------ */
/*  Library API                                                       */
/* ------------------------------------------------------------------ */

export async function handleLibraryApi(req, res, url, ctx) {
  const pathname = url.pathname;
  const isLibraryApi = pathname === '/api/library/catalog'
    || pathname.startsWith('/api/library/materials/');
  const isTeacherApi = pathname === '/api/teacher/library'
    || pathname.startsWith('/api/teacher/library/');
  if (!isLibraryApi && !isTeacherApi) return false;

  const parts = pathname.split('/').filter(Boolean);

  try {
    // Pick up changes made to library.json by other processes before reading
    // or writing, so they are neither hidden nor overwritten.
    reloadIfChangedExternally();

    /* ---------- Student-facing ---------- */
    if (req.method === 'GET' && pathname === '/api/library/catalog') {
      const teacher = isTeacherRequest(req, url);
      const student = studentFrom(req, url);
      if (teacher) {
        return jsonResponse(ctx, res, 200, { role: 'teacher', ...catalogPayloadForTeacher() });
      }
      if (!student) return jsonResponse(ctx, res, 401, { error: 'Please sign in as a learner to see materials.' });
      return jsonResponse(ctx, res, 200, { role: 'student', student: { id: student.id, name: student.name }, ...catalogPayload(student) });
    }

    if (parts[1] === 'library' && parts[2] === 'materials' && parts[3]) {
      const material = findMaterial(parts[3]);
      if (!material) return jsonResponse(ctx, res, 404, { error: 'Material not found.' });
      const teacher = isTeacherRequest(req, url);
      const student = studentFrom(req, url);
      if (!teacher && (!student || !visibleToStudent(material, student))) {
        return jsonResponse(ctx, res, 404, { error: 'This material is not available yet.' });
      }
      if (req.method === 'GET' && parts.length === 4) {
        const progress = student ? sanitizeProgress(library.progress[student.id]?.[material.id]) : null;
        return jsonResponse(ctx, res, 200, {
          material: sanitizeMaterial(material),
          progress,
          viewer: teacher ? 'teacher' : 'student',
        });
      }
      if (req.method === 'POST' && parts[4] === 'report' && parts.length === 5) {
        if (!student) return jsonResponse(ctx, res, 401, { error: 'Please sign in as a learner to report a question.' });
        const body = await ctx.readJson(req);
        const exerciseId = cleanLine(body.exerciseId, 80);
        const exercise = (material.content?.exercises || []).find((item) => item.id === exerciseId);
        if (!exercise) return jsonResponse(ctx, res, 400, { error: 'That question was not found.' });
        const reason = String(body.reason || '');
        if (!REPORT_REASONS.includes(reason)) {
          return jsonResponse(ctx, res, 400, { error: `Please choose a reason: ${REPORT_REASONS.join(', ')}.` });
        }
        const note = cleanLine(body.note, 140);
        const store = loadReports();
        const mine = store.reports.filter((report) => report.studentId === student.id && report.materialId === material.id);
        if (mine.length >= MAX_REPORTS_PER_STUDENT_LESSON) {
          return jsonResponse(ctx, res, 429, { error: 'Thank you! You have already sent 3 reports for this lesson. Your teacher will look at them.' });
        }
        const report = {
          id: uid('rep_'),
          materialId: material.id,
          materialRev: material.rev || 1,
          exerciseId,
          studentId: student.id,
          studentName: student.name || '',
          classCode: student.classCode || '',
          reason,
          note,
          studentAnswer: library.progress[student.id]?.[material.id]?.answers?.[exerciseId]?.value ?? null,
          status: 'open',
          createdAt: nowIso(),
          resolvedAt: null,
          resolvedBy: null,
          resolution: '',
        };
        store.reports.push(report);
        persistReports();
        return jsonResponse(ctx, res, 201, {
          ok: true,
          report: { id: report.id, exerciseId, reason, note, createdAt: report.createdAt },
          remaining: MAX_REPORTS_PER_STUDENT_LESSON - mine.length - 1,
        });
      }
      if (req.method === 'POST' && parts[4] === 'progress' && student) {
        const body = await ctx.readJson(req);
        const action = String(body.action || 'open');
        let result = null;
        const entry = upsertProgress(student.id, material.id, (current) => {
          if (action === 'open') {
            current.openedAt ||= nowIso();
            current.lastOpenedAt = nowIso();
          } else if (action === 'complete') {
            current.openedAt ||= nowIso();
            current.lastOpenedAt = nowIso();
            current.readFinished = true;
            current.completedAt ||= nowIso();
          } else if (action === 'answer') {
            const exercise = (material.content?.exercises || []).find((item) => item.id === body.exerciseId);
            if (!exercise) {
              const error = new Error('That exercise was not found.');
              error.status = 400;
              throw error;
            }
            const value = exercise.kind === 'choice' ? Number(body.value) : cleanText(body.value, 4000);
            current.openedAt ||= nowIso();
            current.lastOpenedAt = nowIso();
            current.answers ||= {};
            current.answers[exercise.id] = {
              value,
              correct: gradeExercise(exercise, value),
              answeredAt: nowIso(),
            };
            const computed = computeProgress(current, material);
            result = { correct: current.answers[exercise.id].correct, ...computed };
          } else if (action === 'chinese-support') {
            const exerciseId = cleanLine(body.exerciseId, 80);
            if (!exerciseId) {
              const error = new Error('Missing exercise ID.');
              error.status = 400;
              throw error;
            }
            current.openedAt ||= nowIso();
            current.lastOpenedAt = nowIso();
            current.chineseSupportIds = Array.isArray(current.chineseSupportIds) ? current.chineseSupportIds : [];
            if (!current.chineseSupportIds.includes(exerciseId)) {
              current.chineseSupportIds.push(exerciseId);
            }
            result = { chineseSupportCount: current.chineseSupportIds.length };
          } else {
            const error = new Error('Unknown progress action.');
            error.status = 400;
            throw error;
          }
        });
        computeProgress(entry, material);
        persist();
        return jsonResponse(ctx, res, 200, {
          ok: true,
          progress: sanitizeProgress(entry),
          completed: Boolean(entry.completedAt),
          result,
        });
      }
    }

    /* ---------- Teacher-facing ---------- */
    if (isTeacherApi && !isTeacherRequest(req, url)) {
      return jsonResponse(ctx, res, 401, { error: 'Teacher PIN required.' });
    }

    if (req.method === 'GET' && pathname === '/api/teacher/library') {
      return jsonResponse(ctx, res, 200, teacherLibraryPayload());
    }

    if (req.method === 'GET' && pathname === '/api/teacher/library/attention') {
      return jsonResponse(ctx, res, 200, attentionPayload({ includeResolved: url.searchParams.get('include') === 'all' }));
    }

    if (req.method === 'POST' && parts[3] === 'reports' && parts[4] && parts[5] === 'resolve' && parts.length === 6) {
      const store = loadReports();
      const report = store.reports.find((item) => item.id === parts[4]);
      if (!report) return jsonResponse(ctx, res, 404, { error: 'Report not found.' });
      const body = await ctx.readJson(req);
      report.status = 'resolved';
      report.resolvedAt = nowIso();
      report.resolvedBy = actorFrom(req, url);
      report.resolution = cleanLine(body.note ?? body.resolution, 280);
      persistReports();
      return jsonResponse(ctx, res, 200, { ok: true, report });
    }

    if (req.method === 'GET' && pathname === '/api/teacher/library/export.csv') {
      const payload = teacherLibraryPayload();
      const rows = [[
        'Material', 'Folder', 'Type', 'Level', 'Topic', 'Linked NCE unit', 'Status', 'Learner', 'Class', 'Opened', 'Finished', 'Score', 'Chinese support', 'Last active',
      ]];
      payload.materials.forEach((material) => {
        const folder = payload.folders.find((item) => item.id === material.folderId);
        const unit = COURSE.find((item) => item.id === material.nceUnitId);
        const stat = payload.materialStats[material.id];
        stat.learners.forEach((learner) => {
          rows.push([
            material.title,
            folder?.name || 'Unfiled',
            material.type,
            material.level,
            material.topic,
            unit ? `${unit.lessonLabel} · ${unit.title}` : '',
            material.status,
            learner.name,
            learner.classCode || '',
            learner.opened ? 'Yes' : 'No',
            learner.completed ? 'Yes' : 'No',
            learner.total ? `${learner.score}/${learner.total}` : '',
            learner.usedChineseSupport ? `Yes (${learner.chineseSupportCount})` : 'No',
            learner.lastAt ? learner.lastAt.slice(0, 16).replace('T', ' ') : '',
          ]);
        });
      });
      const csv = '\uFEFF' + rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="custom-material-progress.csv"',
        'Cache-Control': 'no-store',
      });
      res.end(csv);
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/teacher/library/folders') {
      const body = await ctx.readJson(req);
      const name = cleanLine(body.name, 80);
      if (!name) return jsonResponse(ctx, res, 400, { error: 'Please give the folder a name.' });
      const folder = {
        id: uid('fld_'),
        name,
        description: cleanText(body.description, 400),
        color: oneOf(body.color, FOLDER_COLORS, 'mint'),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      library.folders.push(folder);
      persist();
      return jsonResponse(ctx, res, 201, { folder: folderPayload(folder) });
    }

    if (parts[1] === 'teacher' && parts[2] === 'library' && parts[3] === 'folders' && parts[4]) {
      const folder = findFolder(parts[4]);
      if (!folder) return jsonResponse(ctx, res, 404, { error: 'Folder not found.' });
      if (req.method === 'PATCH') {
        const body = await ctx.readJson(req);
        if (body.name !== undefined) {
          const name = cleanLine(body.name, 80);
          if (!name) return jsonResponse(ctx, res, 400, { error: 'Folder name cannot be empty.' });
          folder.name = name;
        }
        if (body.description !== undefined) folder.description = cleanText(body.description, 400);
        if (body.color !== undefined) folder.color = oneOf(body.color, FOLDER_COLORS, folder.color);
        folder.updatedAt = nowIso();
        persist();
        return jsonResponse(ctx, res, 200, { folder: folderPayload(folder) });
      }
      if (req.method === 'DELETE') {
        library.folders = library.folders.filter((item) => item.id !== folder.id);
        library.materials.forEach((material) => {
          if (material.folderId === folder.id) material.folderId = null;
        });
        persist();
        return jsonResponse(ctx, res, 200, { ok: true });
      }
    }

    if (req.method === 'POST' && pathname === '/api/teacher/library/materials') {
      const body = await ctx.readJson(req);
      const material = buildMaterial(body);
      const validation = validateLesson(material, { zhScript: zhScript() });
      if (material.status === 'published' && !validation.ok) {
        return jsonResponse(ctx, res, 422, publishBlockedPayload(validation));
      }
      library.materials.push(material);
      persist();
      return jsonResponse(ctx, res, 201, { material: sanitizeMaterial(material), rev: material.rev, validation });
    }

    if (parts[1] === 'teacher' && parts[2] === 'library' && parts[3] === 'materials' && parts[4]) {
      const material = findMaterial(parts[4]);
      if (!material) return jsonResponse(ctx, res, 404, { error: 'Material not found.' });

      if (req.method === 'PATCH' && parts.length === 5) {
        const body = await ctx.readJson(req);
        const updated = buildMaterial(body, material);
        const validation = validateLesson(updated, { zhScript: zhScript() });
        if (updated.status === 'published' && !validation.ok) {
          return jsonResponse(ctx, res, 422, publishBlockedPayload(validation));
        }
        const result = commitMaterial(material.id, updated, {
          baseRev: body.baseRev ?? null,
          actor: actorFrom(req, url),
          reason: cleanLine(body.reason, 60) || 'edit',
          summary: cleanLine(body.summary, 300),
        });
        return jsonResponse(ctx, res, 200, {
          material: sanitizeMaterial(result.material),
          rev: result.rev,
          diff: result.diff,
          summary: result.summary,
          regradedCount: result.regradedCount,
          impact: result.impact,
          validation,
        });
      }

      if (req.method === 'POST' && parts[5] === 'commit' && parts.length === 6) {
        const body = await ctx.readJson(req);
        if (body.baseRev === undefined || body.baseRev === null || !Number.isInteger(Number(body.baseRev))) {
          return jsonResponse(ctx, res, 400, { error: 'baseRev is required so changes are applied to the version you reviewed.', code: 'BASE_REV_REQUIRED', currentRev: material.rev || 1 });
        }
        if (Number(body.baseRev) !== (material.rev || 1)) {
          return jsonResponse(ctx, res, 409, { error: 'This lesson was changed somewhere else. Reload it and review the changes again.', code: 'REV_CONFLICT', currentRev: material.rev || 1, baseRev: Number(body.baseRev) });
        }
        const applied = applyOps(material, body.ops);
        if (!applied.ok) {
          return jsonResponse(ctx, res, 400, { error: applied.errors[0]?.message || 'Those changes could not be applied.', code: 'OPS_REJECTED', errors: applied.errors });
        }
        const validation = validateLesson(applied.next, { zhScript: zhScript() });
        const impact = computeMaterialImpact(material, applied.next);
        if (body.dryRun === true || url.searchParams.get('dryRun') === '1') {
          return jsonResponse(ctx, res, 200, {
            dryRun: true,
            baseRev: material.rev || 1,
            diff: applied.diff,
            summary: summarizeDiff(applied.diff),
            validation,
            impact,
            preview: sanitizeMaterial(applied.next),
          });
        }
        if (applied.next.status === 'published' && !validation.ok) {
          return jsonResponse(ctx, res, 422, { ...publishBlockedPayload(validation), diff: applied.diff });
        }
        const result = commitMaterial(material.id, applied.next, {
          baseRev: Number(body.baseRev),
          actor: actorFrom(req, url),
          reason: cleanLine(body.reason, 60) || 'ops',
          summary: cleanLine(body.summary, 300),
        });
        return jsonResponse(ctx, res, 200, {
          ok: true,
          material: sanitizeMaterial(result.material),
          rev: result.rev,
          diff: result.diff,
          summary: result.summary,
          regradedCount: result.regradedCount,
          impact: result.impact,
          validation,
        });
      }

      if (req.method === 'GET' && parts[5] === 'history' && parts.length === 6) {
        return jsonResponse(ctx, res, 200, {
          materialId: material.id,
          currentRev: material.rev || 1,
          history: getMaterialHistory(material.id),
        });
      }

      if (req.method === 'GET' && parts[5] === 'history' && parts[6] && parts.length === 7) {
        const snapshot = getMaterialSnapshot(material.id, parts[6]);
        if (!snapshot) return jsonResponse(ctx, res, 404, { error: 'That version is no longer in the history.' });
        return jsonResponse(ctx, res, 200, {
          rev: snapshot.rev,
          at: snapshot.at,
          actor: snapshot.actor,
          reason: snapshot.reason,
          summary: snapshot.summary,
          material: sanitizeMaterial(snapshot.material),
          // What restoring this version would change, relative to the current version.
          diff: diffLessons(material, { ...material, ...pickRestorable(snapshot.material) }),
          impact: computeMaterialImpact(material, { ...material, ...pickRestorable(snapshot.material) }),
        });
      }

      if (req.method === 'POST' && parts[5] === 'restore' && parts.length === 6) {
        const body = await ctx.readJson(req);
        const snapshot = getMaterialSnapshot(material.id, body.rev);
        if (!snapshot) return jsonResponse(ctx, res, 404, { error: 'That version is no longer in the history.' });
        // Restore lesson content + details. Status, assignment, folder and
        // NCE link stay as they are now (those are classroom decisions, not edits).
        const restored = { ...material, ...pickRestorable(snapshot.material) };
        const result = commitMaterial(material.id, restored, {
          baseRev: body.baseRev ?? null,
          actor: actorFrom(req, url),
          reason: 'restore',
          summary: `Restored version ${snapshot.rev}`,
        });
        return jsonResponse(ctx, res, 200, {
          ok: true,
          material: sanitizeMaterial(result.material),
          rev: result.rev,
          restoredFrom: snapshot.rev,
          diff: result.diff,
          regradedCount: result.regradedCount,
          impact: result.impact,
        });
      }

      if (req.method === 'DELETE' && parts.length === 5) {
        library.materials = library.materials.filter((item) => item.id !== material.id);
        Object.values(library.progress).forEach((studentProgress) => {
          delete studentProgress[material.id];
        });
        try {
          fs.rmSync(uploadDir(material.id), { recursive: true, force: true });
        } catch {
          // A missing folder is fine.
        }
        persist();
        return jsonResponse(ctx, res, 200, { ok: true });
      }

      if (req.method === 'POST' && parts[5] === 'duplicate') {
        const copy = duplicateMaterial(material);
        library.materials.push(copy);
        persist();
        return jsonResponse(ctx, res, 201, { material: sanitizeMaterial(copy) });
      }

      if (req.method === 'POST' && parts[5] === 'assign') {
        const body = await ctx.readJson(req);
        material.assign = normalizeAssign(body.assign || body);
        material.updatedAt = nowIso();
        persist();
        return jsonResponse(ctx, res, 200, { material: sanitizeMaterial(material) });
      }

      if (req.method === 'POST' && parts[5] === 'attachments') {
        const { files } = await readMultipart(req, ctx);
        const accepted = files.filter((file) => file.data.length > 0);
        if (!accepted.length) return jsonResponse(ctx, res, 400, { error: 'Please choose at least one file.' });
        if ((material.attachments || []).length + accepted.length > 30) {
          return jsonResponse(ctx, res, 400, { error: 'A material can hold up to 30 files.' });
        }
        accepted.forEach((file) => {
          material.attachments ||= [];
          material.attachments.push(writeAttachment(material.id, file));
        });
        material.updatedAt = nowIso();
        persist();
        return jsonResponse(ctx, res, 200, { material: sanitizeMaterial(material) });
      }

      if (req.method === 'DELETE' && parts[5] === 'attachments' && parts[6]) {
        const attachment = findAttachment(material, parts[6]);
        if (!attachment) return jsonResponse(ctx, res, 404, { error: 'File not found.' });
        material.attachments = material.attachments.filter((item) => item.id !== attachment.id);
        try {
          fs.rmSync(path.join(uploadDir(material.id), attachment.storedName), { force: true });
        } catch {
          // Ignore a missing file.
        }
        material.updatedAt = nowIso();
        persist();
        return jsonResponse(ctx, res, 200, { material: sanitizeMaterial(material) });
      }
    }

    if (req.method === 'POST' && pathname === '/api/teacher/library/import-markdown') {
      const body = await ctx.readJson(req);
      const markdown = String(body.markdown || '').trim();
      if (!markdown) return jsonResponse(ctx, res, 400, { error: 'Please paste Markdown lesson content to import.' });
      const currentZhScript = zhScript();
      const { lessons: parsed, diagnostics } = parseMarkdownLessonsWithDiagnostics(markdown, { zhScript: currentZhScript });
      if (!parsed.length) {
        return jsonResponse(ctx, res, 400, { error: 'No valid lessons found. Make sure each lesson starts with "# Title: ...".', diagnostics });
      }
      if (parsed.length > 40) {
        return jsonResponse(ctx, res, 400, { error: 'Please import up to 40 lessons at a time.' });
      }
      const folderId = body.folderId || null;
      const requestedStatus = oneOf(body.status, STATUSES, 'draft');
      const assign = normalizeAssign(body.assign || { mode: 'class', studentIds: [], classCodes: [] });
      const replaceExisting = Boolean(body.replaceExisting);
      const dryRun = body.dryRun === true || url.searchParams.get('dryRun') === '1';

      const previews = parsed.map((lesson, lessonIndex) => {
        const lessonDiags = diagnostics.filter((d) => d.lessonIndex === lessonIndex);
        const existing = replaceExisting
          ? library.materials.find((m) => String(m.title || '').toLowerCase() === String(lesson.title || '').toLowerCase())
          : null;
        let preparedExercises = lesson.content?.exercises || [];
        let preserved = null;
        let impact = null;
        if (existing) {
          const progressMap = progressForMaterial(existing.id);
          preserved = preserveExerciseIds(existing.content?.exercises || [], preparedExercises, progressMap);
          preparedExercises = preserved.exercises;
        }
        const candidate = buildMaterial({
          ...lesson,
          content: { ...(lesson.content || {}), exercises: preparedExercises },
          folderId: existing ? (folderId !== null ? folderId : existing.folderId) : folderId,
          status: requestedStatus,
          assign,
        }, existing);
        const validation = validateLesson(candidate, { zhScript: currentZhScript });
        if (existing) {
          impact = {
            ...computeMaterialImpact(existing, candidate),
            matchedCount: preserved.matchedCount,
            answersKept: preserved.answersKept,
            answersDropped: preserved.answersDropped,
          };
        }
        const exs = candidate.content?.exercises || [];
        const tierCounts = {
          1: exs.filter((e) => e.tier === 1).length,
          2: exs.filter((e) => e.tier === 2).length,
          3: exs.filter((e) => e.tier === 3).length,
        };
        const cnCount = exs.filter((e) => e.zhSupport && e.zhSupport.trim()).length;
        return {
          lessonIndex,
          title: candidate.title,
          level: candidate.level,
          topic: candidate.topic,
          exerciseCount: exs.length,
          tierCounts,
          cnCount,
          existingId: existing?.id || null,
          existingRev: existing?.rev || null,
          validation,
          diagnostics: lessonDiags,
          impact,
          rawChunk: lesson._raw || '',
          candidate,
          existing,
        };
      });

      if (dryRun) {
        return jsonResponse(ctx, res, 200, {
          dryRun: true,
          count: previews.length,
          diagnostics,
          zhScript: currentZhScript,
          previews: previews.map(({ candidate: _c, existing: _e, ...rest }) => rest),
        });
      }

      const imported = [];
      let totalRegraded = 0;
      const forcedDraft = [];
      const newMaterials = [];
      previews.forEach((item) => {
        const finalCandidate = { ...item.candidate };
        if (finalCandidate.status === 'published' && !item.validation.ok) {
          finalCandidate.status = 'draft';
          forcedDraft.push(finalCandidate.title);
        }
        if (item.existing) {
          const liveExisting = findMaterial(item.existing.id);
          const committed = commitMaterial(item.existing.id, finalCandidate, {
            baseRev: liveExisting ? (liveExisting.rev || 1) : (item.existing.rev || 1),
            actor: actorFrom(req, url),
            reason: 'import',
            summary: `Re-imported from Markdown (${finalCandidate.content.exercises.length} questions)`,
          });
          imported.push(committed.material);
          totalRegraded += committed.regradedCount || 0;
        } else {
          newMaterials.push(finalCandidate);
          imported.push(finalCandidate);
        }
      });
      if (newMaterials.length) {
        library.materials.push(...newMaterials);
        persist();
      }
      return jsonResponse(ctx, res, 201, {
        ok: true,
        count: imported.length,
        regradedCount: totalRegraded,
        forcedDraft,
        diagnostics,
        materials: imported.map(sanitizeMaterial),
      });
    }

    if (req.method === 'POST' && pathname === '/api/teacher/library/upload') {
      const { fields, files } = await readMultipart(req, ctx);
      const accepted = files.filter((file) => file.data.length > 0);
      if (!accepted.length) return jsonResponse(ctx, res, 400, { error: 'Please choose at least one file to upload.' });
      if (accepted.length > MAX_FILES) return jsonResponse(ctx, res, 400, { error: 'Please upload 40 files or fewer at once.' });

      const base = {
        type: fields.type && fields.type !== 'auto' ? fields.type : null,
        level: fields.level || 'A1',
        topic: fields.topic || '',
        folderId: fields.folderId || null,
        nceUnitId: fields.nceUnitId || null,
        status: fields.status || 'draft',
        assign: assignmentFromFields(fields),
      };
      const created = [];
      accepted.forEach((file) => {
        const kind = fileKind(file.filename, file.mime);
        const material = buildMaterial({
          ...base,
          type: base.type || typeForKind(kind),
          title: accepted.length === 1 && fields.title ? fields.title : path.basename(file.filename, path.extname(file.filename)),
          summary: fields.summary || '',
          content: { intro: '', blocks: [], exercises: [] },
          assign: base.assign || { mode: fields.status === 'published' ? 'class' : 'students', studentIds: [] },
        });
        const attachment = writeAttachment(material.id, file);
        material.attachments = [attachment];
        library.materials.push(material);
        created.push(material);
      });
      persist();
      return jsonResponse(ctx, res, 201, {
        count: created.length,
        materials: created.map(sanitizeMaterial),
      });
    }

    return jsonResponse(ctx, res, 404, { error: 'Library endpoint not found.' });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    if (!res.headersSent) return jsonResponse(ctx, res, status, { error: error.message || 'Library request failed.', ...(error.payload || {}) });
    return true;
  }
}

function catalogPayloadForTeacher() {
  return {
    folders: library.folders.map(folderPayload),
    materials: library.materials.slice().sort(materialOrder).map(sanitizeMaterial),
  };
}

function duplicateMaterial(material) {
  const id = uid('mat_');
  const copy = {
    ...structuredClone(material),
    id,
    title: `${material.title} (copy)`,
    status: 'draft',
    copiedFrom: material.id,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    rev: 1,
    attachments: [],
  };
  (material.attachments || []).forEach((attachment) => {
    const newAttachment = { ...attachment, id: uid('att_') };
    try {
      fs.mkdirSync(uploadDir(id), { recursive: true });
      const source = path.join(uploadDir(material.id), attachment.storedName);
      const target = path.join(uploadDir(id), `${newAttachment.id}-${safeFileName(attachment.name)}`);
      fs.copyFileSync(source, target);
      newAttachment.storedName = path.basename(target);
      copy.attachments.push(newAttachment);
    } catch {
      // If a file is missing, keep the material copy without that attachment.
    }
  });
  return copy;
}

/* ------------------------------------------------------------------ */
/*  Secure file serving                                               */
/* ------------------------------------------------------------------ */

export function handleLibraryFile(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method not allowed');
    return;
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'library-files' || !parts[1] || !parts[2]) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const material = findMaterial(parts[1]);
  if (!material) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const attachment = findAttachment(material, parts[2]);
  if (!attachment) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const teacher = isTeacherRequest(req, url);
  const student = studentFrom(req, url);
  if (!teacher && (!student || !visibleToStudent(material, student))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('This file is not available.');
    return;
  }

  const filePath = path.join(uploadDir(material.id), attachment.storedName);
  const resolved = path.resolve(filePath);
  const allowedRoot = path.resolve(uploadDir(material.id)) + path.sep;
  if (!resolved.startsWith(allowedRoot)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('File not found');
    return;
  }

  const download = url.searchParams.get('download') === '1';
  const disposition = download ? 'attachment' : 'inline';
  const encodedName = encodeURIComponent(attachment.name || path.basename(resolved));
  const headers = {
    'Content-Type': attachment.mime || 'application/octet-stream',
    'Content-Disposition': `${disposition}; filename*=UTF-8''${encodedName}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  };

  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : stat.size - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      end = Math.min(end, stat.size - 1);
      res.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Content-Length': end - start + 1,
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }
  }

  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(resolved).pipe(res);
}
