import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  hasSimplifiedChinese,
  findSimplifiedChars,
  validateLesson,
  lintLesson,
  applyOps,
  preserveExerciseIds,
  normalizeExercise,
} from '../lesson-schema.mjs';
import { parseMarkdownLessonsWithDiagnostics } from '../lesson-parser.mjs';
import { initLibrary, commitMaterial, getMaterialHistory, getMaterialSnapshot, getMaterialById } from '../library.mjs';

test('Simplified Chinese detection catches Simplified without false positives on HK Traditional', () => {
  assert.equal(hasSimplifiedChinese('主语是复数，动词保持原形。'), true);
  assert.ok(findSimplifiedChars('主语是复数').includes('语'));
  assert.equal(hasSimplifiedChinese('主語是複數，動詞保持原形。'), false);
  assert.equal(hasSimplifiedChinese('這是一個常見的語法錯誤，請選擇正確答案。'), false);
});

test('normalizeExercise never silently coerces invalid choice answer to 0', () => {
  const bad = normalizeExercise({
    kind: 'choice',
    prompt: 'Pick one',
    options: ['go', 'went', 'gone'],
    answer: 'invalid',
  });
  assert.equal(bad.answer, null);
  const outOfRange = normalizeExercise({
    kind: 'choice',
    prompt: 'Pick one',
    options: ['go', 'went'],
    answer: 5,
  });
  assert.equal(outOfRange.answer, null);
});

test('parser handles batch_01_05.md cleanly and flags Simplified Chinese in zh-HK mode', () => {
  const md = fs.readFileSync(new URL('../raw_lessons/batch_01_05.md', import.meta.url), 'utf8');
  const { lessons, diagnostics } = parseMarkdownLessonsWithDiagnostics(md, { zhScript: 'zh-HK' });
  assert.equal(lessons.length, 5);
  for (const lesson of lessons) {
    assert.equal(lesson.content.exercises.length, 12);
    const val = validateLesson(lesson, { zhScript: 'zh-HK' });
    assert.equal(val.ok, true, `Expected valid lesson for ${lesson.title}, got errors: ${JSON.stringify(val.errors)}`);
  }
  assert.ok(diagnostics.some((d) => d.code === 'ZH_SIMPLIFIED'), 'Should flag Simplified Chinese under zh-HK');
});

test('parser reports broken NotebookLM formatting instead of silent corruption', () => {
  const messy = `
# Title: Messy Export Test
* Level: A2

## Exercises
### Tier 1
Q1 [choice] She ___ to school every day.
* A. go
* B. goes
* Answer: Z
* Hint: Singular subject.

Q2 [fill] They eat apples every morning.
* Answer: eat / eats
* Explanation: Plural subject.

5. Untracked line that looks like a question
Random stray note in exercises
`;
  const { lessons, diagnostics } = parseMarkdownLessonsWithDiagnostics(messy, { zhScript: 'zh-HK' });
  assert.equal(lessons.length, 1);
  const ex1 = lessons[0].content.exercises[0];
  assert.equal(ex1.answer, null, 'Out-of-range answer Z must become null, not 0');
  const codes = new Set(diagnostics.map((d) => d.code));
  assert.ok(codes.has('ANSWER_INVALID'));
  assert.ok(codes.has('FILL_NO_BLANK'));
  assert.ok(codes.has('FILL_ALT_SEPARATOR'));
  assert.ok(codes.has('Q_MARKER_UNPARSED'));
  assert.ok(codes.has('UNCONSUMED_LINES'));
});

test('applyOps enforces protected fields and computes structured diffs', () => {
  const base = {
    id: 'mat_1',
    rev: 1,
    title: 'Test Lesson',
    summary: 'Summary',
    level: 'B1',
    topic: 'Tenses',
    status: 'published',
    assign: { mode: 'class', studentIds: [], classCodes: [] },
    content: {
      intro: 'Intro',
      blocks: [{ id: 'blk_1', type: 'note', text: 'Old note' }],
      exercises: [
        { id: 'ex_1', kind: 'choice', tier: 1, prompt: 'He ___ here.', options: ['live', 'lives'], answer: 0, hint: '', zhSupport: '主语单数', explanation: '' },
      ],
    },
  };

  // Attempt to mutate protected status field must be rejected
  const blocked = applyOps(base, [{ op: 'updateMeta', set: { status: 'draft' } }]);
  assert.equal(blocked.ok, false);

  // Valid targeted fix
  const res = applyOps(base, [
    { op: 'updateExercise', id: 'ex_1', set: { answer: 1, zhSupport: '主語單數' } },
  ]);
  assert.equal(res.ok, true);
  assert.equal(res.next.content.exercises[0].answer, 1);
  assert.equal(res.next.content.exercises[0].zhSupport, '主語單數');
  assert.equal(res.next.status, 'published');
  assert.ok(res.diff.some((d) => d.field === 'answer' && d.before === 0 && d.after === 1));
});

test('preserveExerciseIds retains IDs across re-imports so student answers survive', () => {
  const oldEx = [
    { id: 'ex_keep_1', kind: 'choice', prompt: 'Most students ___ on campus.' },
    { id: 'ex_drop_2', kind: 'fill', prompt: 'Old removed question ___.' },
  ];
  const newEx = [
    { kind: 'choice', prompt: 'Most students ______ on campus.' },
    { kind: 'qa', prompt: 'Brand new question?' },
  ];
  const progress = {
    stu_1: { answers: { ex_keep_1: { value: 1, correct: true }, ex_drop_2: { value: 'x', correct: false } } },
  };
  const out = preserveExerciseIds(oldEx, newEx, progress);
  assert.equal(out.exercises[0].id, 'ex_keep_1');
  assert.equal(out.matchedCount, 1);
  assert.equal(out.answersKept, 1);
  assert.equal(out.answersDropped, 1);
});

test('commitMaterial records history snapshots, enforces baseRev 409, and regrades existing answers', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-test-'));
  try {
    const lib = initLibrary({
      dataDir: tmpDir,
      uploadsDir: path.join(tmpDir, 'uploads'),
      getStudents: () => [{ id: 'stu_a', name: 'Alex', avatar: 'fox', classCode: 'Y-8', token: 'tok' }],
      getClasses: () => [{ code: 'Y-8', name: 'Y-8' }],
      getZhScript: () => 'zh-HK',
    });

    const target = lib.materials.find((m) => (m.content?.exercises || []).some((e) => e.kind === 'choice'));
    assert.ok(target, 'Seeded library should have a material with a choice exercise');
    const choiceEx = target.content.exercises.find((e) => e.kind === 'choice');
    const wrongOption = choiceEx.answer === 0 ? 1 : 0;

    // Simulate student previously picking wrongOption (marked false)
    lib.progress.stu_a = {
      [target.id]: {
        openedAt: new Date().toISOString(),
        lastOpenedAt: new Date().toISOString(),
        completedAt: null,
        readFinished: false,
        answers: {
          [choiceEx.id]: { value: wrongOption, correct: false, answeredAt: new Date().toISOString() },
        },
        chineseSupportIds: [],
        score: 0,
        total: 1,
      },
    };

    // Wrong baseRev must throw 409
    assert.throws(
      () => commitMaterial(target.id, target, { baseRev: 999 }),
      (err) => err.status === 409,
    );

    // Fix answer key to wrongOption -> student answer should automatically regrade to true!
    const next = structuredClone(target);
    next.content.exercises.find((e) => e.id === choiceEx.id).answer = wrongOption;
    const committed = commitMaterial(target.id, next, {
      baseRev: target.rev || 1,
      actor: { id: 'teacher1', name: 'Teacher' },
      reason: 'fix-key',
      summary: 'Fixed answer key',
    });

    assert.equal(committed.rev, 2);
    assert.equal(committed.regradedCount, 1);
    assert.equal(lib.progress.stu_a[target.id].answers[choiceEx.id].correct, true);

    const hist = getMaterialHistory(target.id);
    assert.equal(hist.length, 1);
    assert.equal(hist[0].rev, 1);
    const snap = getMaterialSnapshot(target.id, 1);
    assert.equal(snap.material.content.exercises.find((e) => e.id === choiceEx.id).answer, choiceEx.answer);
    assert.equal(getMaterialById(target.id).rev, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
