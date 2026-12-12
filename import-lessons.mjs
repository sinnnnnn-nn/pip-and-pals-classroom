import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseMarkdownLessons } from './lesson-parser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIBRARY_FILE = path.join(__dirname, 'data', 'library.json');

function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

const args = process.argv.slice(2);
const mdPath = args[0];
if (!mdPath) {
  console.error('Usage: node import-lessons.mjs <path-to-markdown.md> [--folder fld_grammar_micro] [--status published|draft] [--classes Y-8,Y-9]');
  process.exit(1);
}

let folderId = 'fld_grammar_micro';
let status = 'published';
let classCodes = [];

for (let i = 1; i < args.length; i += 1) {
  if (args[i] === '--folder' && args[i + 1]) folderId = args[++i];
  else if (args[i] === '--status' && args[i + 1]) status = args[++i];
  else if (args[i] === '--classes' && args[i + 1]) {
    classCodes = args[++i].split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
  }
}

const markdown = fs.readFileSync(mdPath, 'utf8');
const parsed = parseMarkdownLessons(markdown);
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

const assign = classCodes.length
  ? { mode: 'classes', studentIds: [], classCodes }
  : { mode: 'class', studentIds: [], classCodes: [] };

const results = [];
for (const lesson of parsed) {
  const existingIdx = library.materials.findIndex((m) => m.title.toLowerCase() === lesson.title.toLowerCase());
  const existing = existingIdx >= 0 ? library.materials[existingIdx] : null;

  const material = {
    id: existing?.id || uid('mat_'),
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
      exercises: lesson.content.exercises.map((ex) => ({ id: uid('ex_'), ...ex })),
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

console.log(`Imported ${results.length} lesson(s) into data/library.json:`);
for (const m of results) {
  const exs = m.content.exercises;
  const t1 = exs.filter((e) => e.tier === 1).length;
  const t2 = exs.filter((e) => e.tier === 2).length;
  const t3 = exs.filter((e) => e.tier === 3).length;
  const cn = exs.filter((e) => e.zhSupport).length;
  const blocks = m.content.blocks.map((b) => b.type).join(', ');
  console.log(`  • [${m.level}] ${m.title} | blocks=[${blocks}] | ex=${exs.length} (T1=${t1}, T2=${t2}, T3=${t3}) | cnSupport=${cn}`);
}
