import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseMarkdownLessonsWithDiagnostics } from './lesson-parser.mjs';
import { preserveExerciseIds } from './lesson-schema.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIBRARY_FILE = path.join(__dirname, 'data', 'library.json');
const PORT = Number(process.env.PORT || 4173);

function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

const args = process.argv.slice(2);
const mdPath = args[0];
if (!mdPath) {
  console.error('Usage: node import-lessons.mjs <path-to-markdown.md> [--folder fld_grammar_micro] [--status published|draft] [--classes Y-8,Y-9] [--replace]');
  process.exit(1);
}

let folderId = 'fld_grammar_micro';
let status = 'published';
let classCodes = [];
let replaceExisting = false;

for (let i = 1; i < args.length; i += 1) {
  if (args[i] === '--folder' && args[i + 1]) folderId = args[++i];
  else if (args[i] === '--status' && args[i + 1]) status = args[++i];
  else if (args[i] === '--classes' && args[i + 1]) {
    classCodes = args[++i].split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
  } else if (args[i] === '--replace') {
    replaceExisting = true;
  }
}

const markdown = fs.readFileSync(mdPath, 'utf8');
const assign = classCodes.length
  ? { mode: 'classes', studentIds: [], classCodes }
  : { mode: 'class', studentIds: [], classCodes: [] };

async function tryServerImport() {
  const healthUrl = `http://127.0.0.1:${PORT}/api/health`;
  try {
    const health = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
    if (!health.ok) return false;
  } catch {
    return false;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.TEACHER_TOKEN) headers['x-teacher-token'] = process.env.TEACHER_TOKEN;
  else if (process.env.TEACHER_PIN) headers['x-teacher-pin'] = process.env.TEACHER_PIN;
  else {
    console.error(`Server is currently running on port ${PORT}.`);
    console.error('To avoid overwriting live student progress, either:');
    console.error('  1. Use "Import Markdown" inside the Teacher Material Library web UI (recommended), OR');
    console.error('  2. Pass TEACHER_TOKEN=... or TEACHER_PIN=... to post via the running server API, OR');
    console.error('  3. Stop the running server first, then run this script.');
    process.exit(1);
  }

  const res = await fetch(`http://127.0.0.1:${PORT}/api/teacher/library/import-markdown`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ markdown, folderId, status, assign, replaceExisting }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Server import failed:', data.error || res.status);
    process.exit(1);
  }
  console.log(`Imported ${data.count} lesson(s) via live server API:`);
  for (const m of data.materials || []) {
    console.log(`  • [${m.level}] ${m.title} (${m.content?.exercises?.length || 0} questions, status=${m.status})`);
  }
  return true;
}

const handledByServer = await tryServerImport();
if (handledByServer) process.exit(0);

const { lessons: parsed, diagnostics } = parseMarkdownLessonsWithDiagnostics(markdown, { zhScript: 'zh-HK' });
if (!parsed.length) {
  console.error('No lessons found in', mdPath);
  process.exit(1);
}

const library = JSON.parse(fs.readFileSync(LIBRARY_FILE, 'utf8'));
const now = new Date().toISOString();

if (folderId === 'fld_grammar_micro' && !library.folders.some((f) => f.id === folderId)) {
  library.folders.unshift({
    id: folderId,
    name: 'Grammar Micro-Lessons',
    description: 'Bite-sized interactive grammar lessons with Tier 1–3 practice and optional per-question Chinese support.',
    color: 'sky',
    createdAt: now,
    updatedAt: now,
  });
}

const results = [];
for (const lesson of parsed) {
  const existingIdx = replaceExisting
    ? library.materials.findIndex((m) => m.title.toLowerCase() === lesson.title.toLowerCase())
    : -1;
  const existing = existingIdx >= 0 ? library.materials[existingIdx] : null;
  let exercises = lesson.content.exercises.map((ex) => ({ id: uid('ex_'), ...ex }));
  if (existing) {
    const progressByStudent = {};
    for (const [stuId, map] of Object.entries(library.progress || {})) {
      if (map?.[existing.id]) progressByStudent[stuId] = map[existing.id];
    }
    exercises = preserveExerciseIds(existing.content?.exercises || [], exercises, progressByStudent).exercises;
  }

  const material = {
    id: existing?.id || uid('mat_'),
    rev: (existing?.rev || 0) + 1,
    title: lesson.title,
    summary: lesson.summary,
    type: lesson.type || 'grammar',
    level: lesson.level || 'B1',
    topic: lesson.topic || '',
    folderId,
    nceUnitId: existing?.nceUnitId ?? null,
    status,
    assign,
    content: {
      intro: lesson.content.intro,
      blocks: lesson.content.blocks.map((b) => ({ id: uid('blk_'), ...b })),
      exercises,
    },
    attachments: existing?.attachments || [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  if (existingIdx >= 0) library.materials[existingIdx] = material;
  else library.materials.push(material);
  results.push(material);
}

fs.writeFileSync(LIBRARY_FILE + '.tmp', JSON.stringify(library, null, 2));
fs.renameSync(LIBRARY_FILE + '.tmp', LIBRARY_FILE);

console.log(`Imported ${results.length} lesson(s) offline into data/library.json (diagnostics: ${diagnostics.length}):`);
for (const m of results) {
  const exs = m.content.exercises;
  console.log(`  • [${m.level}] ${m.title} | ex=${exs.length} | rev=${m.rev}`);
}
