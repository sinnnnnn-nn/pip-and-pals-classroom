/**
 * Parses one or more structured Markdown micro-lessons (NotebookLM / Gemini output)
 * into Pip & Pals custom material library objects.
 */

function stripMarkdownInline(text) {
  return String(text ?? '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBullet(line) {
  return String(line ?? '').replace(/^\s*[-*•]\s+/, '').trim();
}

function splitLessons(markdown) {
  const normalized = String(markdown ?? '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const lines = normalized.split('\n');
  const chunks = [];
  let current = [];

  for (const line of lines) {
    if (/^#\s+Title\s*:/i.test(line.trim()) && current.some((l) => l.trim())) {
      chunks.push(current.join('\n').trim());
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.some((l) => l.trim())) {
    chunks.push(current.join('\n').trim());
  }
  return chunks.filter((chunk) => /^#\s+/m.test(chunk));
}

function parseMetaSection(lines) {
  const meta = { title: '', summary: '', level: 'B1', topic: '' };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;
    const titleMatch = line.match(/^#\s+(?:Title\s*:\s*)?(.+)$/i);
    if (titleMatch && !meta.title) {
      meta.title = stripMarkdownInline(titleMatch[1]);
      continue;
    }
    const item = stripBullet(line);
    const kv = item.match(/^(Summary|Level|Topic)\s*:\s*(.+)$/i);
    if (kv) {
      const key = kv[1].toLowerCase();
      meta[key] = stripMarkdownInline(kv[2]);
    }
  }
  if (!['A1', 'A2', 'B1', 'B2', 'C1'].includes(meta.level.toUpperCase())) {
    meta.level = 'B1';
  } else {
    meta.level = meta.level.toUpperCase();
  }
  return meta;
}

function parseGrammarSection(lines) {
  let title = 'Grammar Rules';
  const rules = [];
  const examples = [];
  let mode = '';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;
    const clean = stripBullet(line);

    const headMatch = clean.match(/^Heading\s*:\s*(.+)$/i);
    if (headMatch) {
      title = stripMarkdownInline(headMatch[1]);
      continue;
    }
    if (/^Rules\s*:?$/i.test(clean)) {
      mode = 'rules';
      continue;
    }
    if (/^Examples?\s*:?$/i.test(clean)) {
      mode = 'examples';
      continue;
    }
    const inlineRules = clean.match(/^Rules\s*:\s*(.+)$/i);
    if (inlineRules) {
      mode = 'rules';
      rules.push(stripMarkdownInline(inlineRules[1]));
      continue;
    }
    const inlineExamples = clean.match(/^Examples?\s*:\s*(.+)$/i);
    if (inlineExamples) {
      mode = 'examples';
      examples.push(stripMarkdownInline(inlineExamples[1]));
      continue;
    }

    if (mode === 'examples') {
      examples.push(stripMarkdownInline(clean));
    } else {
      rules.push(stripMarkdownInline(clean));
    }
  }

  if (!rules.length && !examples.length) return null;
  return {
    type: 'grammar',
    title,
    text: rules.map((r) => `• ${r}`).join('\n\n'),
    examples,
  };
}

function parseNoteSection(lines) {
  const items = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;
    items.push(stripMarkdownInline(stripBullet(line)));
  }
  if (!items.length) return null;
  return {
    type: 'note',
    text: `Common traps to avoid:\n${items.join('\n')}`,
  };
}

function parseVocabSection(lines) {
  const items = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;
    if (!line.includes('|')) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => stripMarkdownInline(c));
    if (cells.length < 2) continue;
    if (/^-+$/.test(cells[0].replace(/\s/g, ''))) continue;
    if (/^(term|word|词)/i.test(cells[0]) && /^(english meaning|meaning|释义)/i.test(cells[1])) continue;
    const term = cells[0];
    if (!term) continue;
    items.push({
      term,
      meaning: cells[1] || '',
      example: cells[2] || '',
    });
  }
  if (!items.length) return null;
  return {
    type: 'vocab',
    title: 'Key Words',
    items,
  };
}

function parseExercisesSection(lines) {
  const exercises = [];
  let currentTier = null;
  let current = null;

  const flush = () => {
    if (!current) return;
    if (current.kind === 'choice') {
      const letter = String(current.answerRaw || 'A').trim().toUpperCase().replace(/[^A-J]/g, '');
      const idx = letter ? letter.charCodeAt(0) - 65 : 0;
      current.answer = idx >= 0 && idx < current.options.length ? idx : 0;
    } else {
      current.answer = String(current.answerRaw || '').trim();
    }
    delete current.answerRaw;
    if (current.prompt) exercises.push(current);
    current = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;

    const tierMatch = line.match(/^###\s+Tier\s*([123])/i);
    if (tierMatch) {
      flush();
      currentTier = Number(tierMatch[1]);
      continue;
    }

    const qMatch = line.match(/^(?:\*\*)?Q?\d+\s*\[(choice|fill|qa)\](?:\*\*)?\s*(.+)$/i);
    if (qMatch) {
      flush();
      current = {
        kind: qMatch[1].toLowerCase(),
        tier: currentTier,
        prompt: stripMarkdownInline(qMatch[2]),
        options: [],
        answerRaw: '',
        hint: '',
        zhSupport: '',
        explanation: '',
      };
      continue;
    }

    if (!current) continue;

    const clean = stripBullet(line);
    const optMatch = clean.match(/^([A-J])[.)]\s+(.+)$/);
    if (optMatch && current.kind === 'choice') {
      current.options.push(stripMarkdownInline(optMatch[2]));
      continue;
    }

    const fieldMatch = clean.match(/^(Answer|Hint|CN_Support|CN Support|Chinese Support|Explanation)\s*:\s*(.+)$/i);
    if (fieldMatch) {
      const key = fieldMatch[1].toLowerCase().replace(/[\s_]+/g, '');
      const val = stripMarkdownInline(fieldMatch[2]);
      if (key === 'answer') current.answerRaw = val;
      else if (key === 'hint') current.hint = val;
      else if (key === 'cnsupport' || key === 'chinesesupport') current.zhSupport = val;
      else if (key === 'explanation') current.explanation = val;
      continue;
    }

    // Continuation line for prompt (if no options or fields parsed yet)
    if (!current.options.length && !current.answerRaw && !current.hint && !current.explanation) {
      current.prompt = `${current.prompt} ${stripMarkdownInline(line)}`.trim();
    }
  }

  flush();
  return exercises;
}

export function parseMarkdownLessons(markdown) {
  const chunks = splitLessons(markdown);
  const lessons = [];

  for (const chunk of chunks) {
    const lines = chunk.split('\n');
    const sections = new Map();
    let currentSection = '__meta__';
    sections.set(currentSection, []);

    for (const line of lines) {
      const h2 = line.trim().match(/^##\s+(.+)$/);
      if (h2) {
        currentSection = h2[1].trim().toLowerCase();
        if (!sections.has(currentSection)) sections.set(currentSection, []);
      } else {
        sections.get(currentSection).push(line);
      }
    }

    const meta = parseMetaSection(sections.get('__meta__') || []);
    if (!meta.title) continue;

    const findSection = (regex) => {
      for (const [key, val] of sections.entries()) {
        if (regex.test(key)) return val;
      }
      return [];
    };

    const introLines = findSection(/^intro|课前导语/i)
      .map((l) => l.trim())
      .filter((l) => l && l !== '---');
    const intro = stripMarkdownInline(introLines.join(' '));

    const blocks = [];
    const grammarBlock = parseGrammarSection(findSection(/^grammar|核心语法/i));
    if (grammarBlock) blocks.push(grammarBlock);

    const noteBlock = parseNoteSection(findSection(/common traps|note|易错/i));
    if (noteBlock) blocks.push(noteBlock);

    const vocabBlock = parseVocabSection(findSection(/key words|vocab|关键词|词汇/i));
    if (vocabBlock) blocks.push(vocabBlock);

    const exercises = parseExercisesSection(findSection(/^exercises|practice|练习/i));

    lessons.push({
      title: meta.title,
      summary: meta.summary,
      type: 'grammar',
      level: meta.level,
      topic: meta.topic,
      content: {
        intro,
        blocks,
        exercises,
      },
    });
  }

  return lessons;
}
