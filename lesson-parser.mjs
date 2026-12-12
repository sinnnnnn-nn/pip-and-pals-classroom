/**
 * Parses one or more structured Markdown micro-lessons (NotebookLM / Gemini output)
 * into Pip & Pals custom material library objects.
 *
 * parseMarkdownLessonsWithDiagnostics() never fails silently: anything it could
 * not understand, and every content problem it can detect, is reported as a
 * diagnostic with the original Markdown line number.
 *
 * Diagnostic shape:
 *   { lessonIndex, lessonTitle, line, severity: 'error'|'warning', code, message,
 *     exerciseIndex?, text? }
 */
import { lintLesson, normalizePrompt } from './lesson-schema.mjs';

function stripMarkdownInline(text) {
  return String(text ?? '')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBullet(line) {
  return String(line ?? '').replace(/^\s*[-*•+]\s+/, '').trim();
}

function shorten(text, max = 80) {
  const value = String(text ?? '').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/* ------------------------------------------------------------------ */
/*  Splitting                                                          */
/* ------------------------------------------------------------------ */

/** Split into lesson chunks of { text, line } entries (line = 1-based source line). */
function splitLessons(markdown) {
  const normalized = String(markdown ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!normalized.trim()) return [];
  const lines = normalized.split('\n').map((text, index) => ({ text, line: index + 1 }));
  const isTitleMarker = (text) => /^#\s+Title\s*[:：]/i.test(text.trim());
  const isH1 = (text) => /^#\s+\S/.test(text.trim());
  // Prefer explicit "# Title:" markers; fall back to any H1 so a file without
  // them is not silently merged into one lesson.
  const splitOn = lines.some((entry) => isTitleMarker(entry.text)) ? isTitleMarker : isH1;

  const chunks = [];
  let current = [];
  for (const entry of lines) {
    if (splitOn(entry.text) && current.some((l) => l.text.trim())) {
      chunks.push(current);
      current = [entry];
    } else {
      current.push(entry);
    }
  }
  if (current.some((l) => l.text.trim())) chunks.push(current);
  return chunks.filter((chunk) => chunk.some((entry) => /^#\s+/.test(entry.text.trim())));
}

/* ------------------------------------------------------------------ */
/*  Sections                                                           */
/* ------------------------------------------------------------------ */

function parseMetaSection(entries, diag) {
  const meta = { title: '', summary: '', level: 'B1', topic: '' };
  let levelRaw = '';
  for (const entry of entries) {
    const line = entry.text.trim();
    if (!line || line === '---') continue;
    const titleMatch = line.match(/^#\s+(?:Title\s*[:：]\s*)?(.+)$/i);
    if (titleMatch && !meta.title) {
      meta.title = stripMarkdownInline(titleMatch[1]);
      continue;
    }
    const item = stripMarkdownInline(stripBullet(line));
    const kv = item.match(/^(Summary|Level|Topic)\s*[:：]\s*(.+)$/i);
    if (kv) {
      const key = kv[1].toLowerCase();
      if (key === 'level') {
        levelRaw = kv[2].trim();
        meta.level = levelRaw;
      } else {
        meta[key] = kv[2].trim();
      }
    }
  }
  const level = String(meta.level).toUpperCase().match(/\b(A1|A2|B1|B2|C1)\b/)?.[1];
  if (level) {
    meta.level = level;
  } else {
    if (levelRaw) diag('warning', 'LEVEL_INVALID', `Level "${shorten(levelRaw, 20)}" is not A1–C1, so B1 was used.`);
    meta.level = 'B1';
  }
  return meta;
}

function parseGrammarSection(entries) {
  let title = 'Grammar Rules';
  const rules = [];
  const examples = [];
  let mode = '';

  for (const entry of entries) {
    const line = entry.text.trim();
    if (!line || line === '---') continue;
    const clean = stripMarkdownInline(stripBullet(line));

    const headMatch = clean.match(/^Heading\s*[:：]\s*(.+)$/i);
    if (headMatch) {
      title = headMatch[1].trim();
      continue;
    }
    if (/^Rules\s*[:：]?$/i.test(clean)) { mode = 'rules'; continue; }
    if (/^Examples?\s*[:：]?$/i.test(clean)) { mode = 'examples'; continue; }
    const inlineRules = clean.match(/^Rules\s*[:：]\s*(.+)$/i);
    if (inlineRules) { mode = 'rules'; rules.push(inlineRules[1].trim()); continue; }
    const inlineExamples = clean.match(/^Examples?\s*[:：]\s*(.+)$/i);
    if (inlineExamples) { mode = 'examples'; examples.push(inlineExamples[1].trim()); continue; }

    if (mode === 'examples') examples.push(clean);
    else rules.push(clean);
  }

  if (!rules.length && !examples.length) return null;
  return {
    type: 'grammar',
    title,
    text: rules.map((r) => `• ${r}`).join('\n\n'),
    examples,
  };
}

function parseNoteSection(entries) {
  const items = [];
  for (const entry of entries) {
    const line = entry.text.trim();
    if (!line || line === '---') continue;
    items.push(stripMarkdownInline(stripBullet(line)));
  }
  if (!items.length) return null;
  return {
    type: 'note',
    text: `Common traps to avoid:\n${items.join('\n')}`,
  };
}

function parseVocabSection(entries) {
  const items = [];
  for (const entry of entries) {
    const line = entry.text.trim();
    if (!line || line === '---') continue;
    if (!line.includes('|')) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => stripMarkdownInline(c));
    if (cells.length < 2) continue;
    if (/^:?-+:?$/.test(cells[0].replace(/\s/g, ''))) continue;
    if (/^(term|word|词|詞)/i.test(cells[0]) && /^(english meaning|meaning|释义|釋義)/i.test(cells[1])) continue;
    const term = cells[0];
    if (!term) continue;
    items.push({ term, meaning: cells[1] || '', example: cells[2] || '' });
  }
  if (!items.length) return null;
  return { type: 'vocab', title: 'Key Words', items };
}

/* ------------------------------------------------------------------ */
/*  Exercises                                                          */
/* ------------------------------------------------------------------ */

const KIND_ALIASES = {
  choice: 'choice', mcq: 'choice', mc: 'choice', 'multiple choice': 'choice', 'multiple-choice': 'choice',
  fill: 'fill', gap: 'fill', blank: 'fill', 'fill-in': 'fill', 'fill in': 'fill', cloze: 'fill',
  qa: 'qa', open: 'qa', short: 'qa', 'short answer': 'qa',
};
const KIND_PATTERN = Object.keys(KIND_ALIASES).map((k) => k.replace(/[-\s]/g, '[-\\s]')).join('|');

// "Q1 [choice] …", "**Q1.** [choice] …", "**Q1 [choice]** …", "1) [choice] …", "### Q1. [fill] …"
const Q_TAGGED_RE = new RegExp(
  String.raw`^(?:#{1,6}\s*)?(?:\*\*|__)?\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.):]?\s*(?:\*\*|__)?\s*\[\s*(${KIND_PATTERN})\s*\]\s*(?:\*\*|__)?[.:]?\s*(.*)$`,
  'i',
);
// "Q5. She ___ to school." / "**Question 5:** …" — an explicit Q-number without a [kind] tag.
const Q_UNTAGGED_RE = /^(?:#{1,6}\s*)?(?:\*\*|__)?\s*Q(?:uestion)?\s*(\d{1,3})\s*[.):]?\s*(?:\*\*|__)?[.:]?\s*(.*)$/i;
// "5. She ___" / "5) …" — looks like a question but is too ambiguous to recover.
const Q_BARE_NUMBER_RE = /^(?:\*\*)?\d{1,3}[.)]\s+\S/;
const TIER_RE = /^(?:#{1,6}\s*)?(?:\*\*|__)?\s*Tier\s*([123])\b/i;
const OPTION_RE = /^\(?([A-Ja-j])[.):]\s+(.+)$/;
const FIELD_RE = /^(Answer|Correct answer|Key|Hint|CN[_\s-]?Support|Chinese Support|zhSupport|中文辅助|中文輔助|中文|Explanation|Why)\s*[:：]\s*(.*)$/i;

function fieldKey(label) {
  const key = label.toLowerCase().replace(/[\s_-]+/g, '');
  if (key === 'answer' || key === 'correctanswer' || key === 'key') return 'answer';
  if (key === 'hint') return 'hint';
  if (key === 'explanation' || key === 'why') return 'explanation';
  return 'zhSupport';
}

function resolveChoiceAnswer(raw, options) {
  const text = stripMarkdownInline(raw).replace(/^option\s+/i, '').trim();
  if (!text) return { index: null, reason: 'missing' };
  const letter = text.match(/^\(?([A-Ja-j])(?=$|[.):\s,;])/);
  if (letter) {
    const index = letter[1].toUpperCase().charCodeAt(0) - 65;
    return index < options.length ? { index } : { index: null, reason: `"${letter[1].toUpperCase()}" is not one of the ${options.length} options` };
  }
  // "Answer: live" — match the option text exactly (normalised).
  const key = normalizePrompt(text);
  const matches = options.map((option, index) => (normalizePrompt(option) === key ? index : -1)).filter((i) => i >= 0);
  if (matches.length === 1) return { index: matches[0], recovered: true };
  return { index: null, reason: `"${shorten(text, 30)}" is not an option letter` };
}

function parseExercisesSection(entries, diag) {
  const exercises = [];
  let currentTier = null;
  let sawTierHeading = false;
  let current = null;
  let pendingField = null; // a field label with its value on the following line(s)

  const flush = () => {
    if (!current) return;
    if (!current.kind) {
      current.kind = current.options.length ? 'choice' : /_{2,}/.test(current.prompt) ? 'fill' : 'qa';
      diag('warning', 'Q_MARKER_UNPARSED', `Question had no [choice]/[fill]/[qa] tag, so it was read as "${current.kind}". Please check it.`, { line: current.line, exerciseIndex: exercises.length });
    }
    const exercise = {
      kind: current.kind,
      tier: current.tier,
      prompt: current.prompt,
      hint: current.hint,
      zhSupport: current.zhSupport,
      explanation: current.explanation,
    };
    if (current.kind === 'choice') {
      exercise.options = current.options;
      const resolved = resolveChoiceAnswer(current.answerRaw, current.options);
      exercise.answer = resolved.index;
      if (resolved.index === null) {
        diag('error', 'ANSWER_INVALID', `Answer key ${resolved.reason === 'missing' ? 'is missing' : resolved.reason}. Saved with no answer — choose the correct option before publishing.`, { line: current.answerLine || current.line, exerciseIndex: exercises.length });
      } else if (resolved.recovered) {
        diag('warning', 'ANSWER_RECOVERED', `Answer "${shorten(current.answerRaw, 30)}" was matched to option ${String.fromCharCode(65 + resolved.index)}.`, { line: current.answerLine, exerciseIndex: exercises.length });
      }
    } else {
      exercise.answer = String(current.answerRaw || '').trim();
      if (current.kind === 'fill' && !exercise.answer) {
        diag('error', 'ANSWER_INVALID', 'Fill-in question has no accepted answer.', { line: current.line, exerciseIndex: exercises.length });
      }
    }
    if (current.prompt) {
      exercises.push({ exercise, line: current.line });
    } else {
      diag('error', 'PROMPT_EMPTY', 'Question marker found but the question text is empty; it was skipped.', { line: current.line });
    }
    current = null;
    pendingField = null;
  };

  const startQuestion = (entry, kind, promptText) => {
    flush();
    current = {
      line: entry.line,
      kind,
      tier: currentTier,
      prompt: stripMarkdownInline(promptText),
      options: [],
      answerRaw: '',
      answerLine: null,
      hint: '',
      zhSupport: '',
      explanation: '',
      fieldsStarted: false,
    };
  };

  for (const entry of entries) {
    const line = entry.text.trim();
    if (!line || line === '---') continue;

    const tierMatch = line.match(TIER_RE);
    if (tierMatch && !Q_TAGGED_RE.test(line)) {
      flush();
      currentTier = Number(tierMatch[1]);
      sawTierHeading = true;
      continue;
    }

    const tagged = line.match(Q_TAGGED_RE);
    if (tagged) {
      startQuestion(entry, KIND_ALIASES[tagged[2].toLowerCase().replace(/\s+/g, ' ')] || 'choice', tagged[3]);
      continue;
    }
    const untagged = line.match(Q_UNTAGGED_RE);
    if (untagged) {
      startQuestion(entry, null, untagged[2]);
      continue;
    }

    const clean = stripMarkdownInline(stripBullet(line));

    if (current) {
      const fieldMatch = clean.match(FIELD_RE);
      if (fieldMatch) {
        const key = fieldKey(fieldMatch[1]);
        const value = fieldMatch[2].trim();
        current.fieldsStarted = true;
        if (key === 'answer') { current.answerRaw = value; current.answerLine = entry.line; } else current[key] = value;
        pendingField = value ? null : key;
        continue;
      }

      const optMatch = clean.match(OPTION_RE);
      if (optMatch && (current.kind === 'choice' || current.kind === null) && !current.fieldsStarted) {
        current.options.push(optMatch[2].trim());
        pendingField = null;
        continue;
      }

      if (pendingField) {
        if (pendingField === 'answer') { current.answerRaw = `${current.answerRaw} ${clean}`.trim(); current.answerLine ||= entry.line; } else current[pendingField] = `${current[pendingField]} ${clean}`.trim();
        continue;
      }

      if (!current.options.length && !current.fieldsStarted) {
        current.prompt = `${current.prompt} ${clean}`.trim();
        continue;
      }
    }

    if (Q_BARE_NUMBER_RE.test(line)) {
      diag('warning', 'Q_MARKER_UNPARSED', `Line looks like a question but has no "Q1 [choice]" style marker, so it was skipped: "${shorten(line)}"`, { line: entry.line, text: line });
      continue;
    }
    diag('warning', 'UNCONSUMED_LINES', `Line was not understood and was skipped: "${shorten(line)}"`, { line: entry.line, text: line });
  }

  flush();
  return { parsed: exercises, sawTierHeading };
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

const SECTION_MATCHERS = {
  intro: /^(intro|introduction|课前导语|課前導語)/i,
  grammar: /^(grammar|核心语法|核心語法)/i,
  note: /(common traps|^notes?\b|易错|易錯)/i,
  vocab: /(key words|vocab|关键词|關鍵詞|词汇|詞彙)/i,
  exercises: /^(exercises|practice|练习|練習)/i,
};

export function parseMarkdownLessonsWithDiagnostics(markdown, { zhScript = 'zh-HK' } = {}) {
  const chunks = splitLessons(markdown);
  const lessons = [];
  const diagnostics = [];

  for (const chunk of chunks) {
    const lessonIndex = lessons.length;
    const lessonDiags = [];
    const firstLine = chunk.find((entry) => entry.text.trim())?.line ?? 1;
    const diag = (severity, code, message, extra = {}) => {
      lessonDiags.push({ lessonIndex, lessonTitle: '', line: extra.line ?? firstLine, severity, code, message, ...extra });
    };

    const sections = new Map();
    let currentSection = '__meta__';
    sections.set(currentSection, []);
    for (const entry of chunk) {
      const h2 = entry.text.trim().match(/^##\s+(.+)$/);
      if (h2 && !/^###/.test(entry.text.trim())) {
        currentSection = stripMarkdownInline(h2[1]).toLowerCase();
        if (!sections.has(currentSection)) sections.set(currentSection, []);
      } else {
        sections.get(currentSection).push(entry);
      }
    }

    const meta = parseMetaSection(sections.get('__meta__') || [], diag);
    if (!meta.title) {
      diagnostics.push({ lessonIndex: null, lessonTitle: '', line: firstLine, severity: 'warning', code: 'LESSON_NO_TITLE', message: 'A block of text had no "# Title:" heading and was skipped.' });
      continue;
    }

    const findSection = (regex) => {
      for (const [key, val] of sections.entries()) {
        if (key !== '__meta__' && regex.test(key)) return val;
      }
      return [];
    };

    const intro = stripMarkdownInline(findSection(SECTION_MATCHERS.intro)
      .map((entry) => entry.text.trim())
      .filter((text) => text && text !== '---')
      .join(' '));

    const blocks = [];
    const grammarBlock = parseGrammarSection(findSection(SECTION_MATCHERS.grammar));
    if (grammarBlock) blocks.push(grammarBlock);
    const noteBlock = parseNoteSection(findSection(SECTION_MATCHERS.note));
    if (noteBlock) blocks.push(noteBlock);
    const vocabBlock = parseVocabSection(findSection(SECTION_MATCHERS.vocab));
    if (vocabBlock) blocks.push(vocabBlock);

    const exerciseEntries = findSection(SECTION_MATCHERS.exercises);
    if (!exerciseEntries.length) diag('warning', 'NO_EXERCISES', 'No "## Exercises" section was found.');
    const { parsed } = parseExercisesSection(exerciseEntries, diag);
    const exercises = parsed.map((p) => p.exercise);

    const lesson = {
      title: meta.title,
      summary: meta.summary,
      type: 'grammar',
      level: meta.level,
      topic: meta.topic,
      content: { intro, blocks, exercises },
    };

    // Content lint (blanks, duplicates, tiers, Chinese support, count). Skip
    // codes the parser already reported with a better message + line number.
    const already = new Set(lessonDiags.filter((d) => d.exerciseIndex !== undefined).map((d) => `${d.code}:${d.exerciseIndex}`));
    const lint = lintLesson(lesson, { zhScript });
    [...lint.errors, ...lint.warnings].forEach((item) => {
      if (item.index !== undefined && already.has(`${item.code}:${item.index}`)) return;
      if (item.code === 'PROMPT_EMPTY') return;
      const line = item.index !== undefined ? parsed[item.index]?.line : firstLine;
      lessonDiags.push({
        lessonIndex,
        lessonTitle: '',
        line: line ?? firstLine,
        severity: item.severity,
        code: item.code,
        message: item.message,
        ...(item.index !== undefined ? { exerciseIndex: item.index } : {}),
      });
    });

    lessonDiags.forEach((d) => { d.lessonTitle = meta.title; });
    lessonDiags.sort((a, b) => a.line - b.line);
    diagnostics.push(...lessonDiags);
    lessons.push(lesson);
  }

  return { lessons, diagnostics };
}

/** Backwards-compatible: lessons only. */
export function parseMarkdownLessons(markdown) {
  return parseMarkdownLessonsWithDiagnostics(markdown).lessons;
}
