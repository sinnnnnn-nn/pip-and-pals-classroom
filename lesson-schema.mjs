/**
 * Lesson schema, validation, linting and safe edit operations.
 *
 * PURE MODULE: no file system, no network, no global state. Everything here is
 * shared by the Markdown importer, the lesson editor PATCH route, the ops
 * commit route and (Phase 2) the AI fixer, so there is exactly one definition
 * of "a valid lesson".
 *
 * Key rule: an invalid choice answer is stored as `null` and reported as an
 * error. It is NEVER silently coerced to option A (index 0).
 */
import { randomUUID } from 'node:crypto';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const MATERIAL_TYPES = ['textbook', 'reading', 'vocab', 'grammar', 'exercise', 'audio', 'video', 'image', 'worksheet'];
export const BLOCK_TYPES = ['heading', 'text', 'passage', 'vocab', 'grammar', 'note'];
export const EXERCISE_KINDS = ['choice', 'fill', 'qa'];
export const ZH_SCRIPTS = ['zh-HK', 'zh-CN'];
export const MIN_EXERCISES = 12;
export const MAX_EXERCISES = 15;

/** Fields that edit operations may never touch. */
export const PROTECTED_FIELDS = Object.freeze([
  'id', 'status', 'assign', 'folderId', 'attachments', 'nceUnitId',
  'rev', 'createdAt', 'updatedAt', 'createdBy', 'copiedFrom', 'demo', 'progress',
]);

const EXERCISE_EDITABLE = ['prompt', 'options', 'answer', 'hint', 'explanation', 'zhSupport', 'tier', 'kind'];
const BLOCK_EDITABLE = ['title', 'text', 'examples', 'items'];
const META_EDITABLE = ['title', 'summary', 'level', 'topic', 'intro', 'type'];
const EXERCISE_DIFF_FIELDS = ['kind', 'tier', 'prompt', 'options', 'answer', 'hint', 'explanation', 'zhSupport'];
const BLOCK_DIFF_FIELDS = ['type', 'title', 'text', 'examples', 'items'];
const META_DIFF_FIELDS = ['title', 'summary', 'level', 'topic', 'type', 'intro'];
const MAX_OPS = 60;

/* ------------------------------------------------------------------ */
/*  Traditional vs Simplified Chinese detection                        */
/* ------------------------------------------------------------------ */

/**
 * High-frequency characters that are Simplified-only in practice: their
 * Traditional (Hong Kong) form is a different code point. Characters that are
 * also legitimate Traditional characters (后 里 于 并 系 云 余 价 冲 制 叶 号
 * 够 强 户 挂 机 温 烟 范 胜 适 郁 着 干 面 台 准 几 涂 …) are deliberately
 * excluded so Traditional text never triggers a false positive.
 */
const SIMPLIFIED_SOURCE = [
  '这们个说时为发么吗语词复数动现过还对没来会学习问题间气东车书长门见话让给应该样从实点种经认识请读写听',
  '单义译选择项错误难练级显头关开买卖岁国汉业务员师节带帮边运远进连递钱银钟铁饭饮馆鱼鸟马驾骑龙齐齿观规',
  '视觉览计订讨训议记讲许论设访证评诉试诗详课谁调谈谢谓谨贝负贡财责贤败货质贩贪购贯贵费贴贸资赏赛赢赵趋',
  '跃践转轮软轻较辆辈辑输辞达迁迈违迟逊逻遗邮邻酱释鉴钉针钓钢钥铃铅铺链销锁锅键镜闪闭闯闲闷闹闻阅队阳阴',
  '阵阶际陆陈险随隐雾页顶顺须顾顿预领频颜额风飞饱饺饼驶验鸡鸭麦龄龟万与乐乡书乱争亏亚产亲亿仅众优伞伟传',
  '伤伦体侠侣侧侦俭债倾偿储儿兑党兰兴养兽册军农决况冻净凉减凑凤凭凯击刘则刚创删别剂剧办劝励劳势区医华协',
  '卫历压厅厉厕县参双变叙叹吓启呜响哑哟唤啰喷团园围图圆圣场坏块坚坛坝坟坠垄垒垦堕墙壮声处备夹夺奋奖妆妇',
  '妈娱娄婴孙宁宝宠审宪宫宽宾寻导寿将尔尘尝层属岛岭峡币帐广庄庆库庙废异弃张弯弹归当录彻径忆怀态怜总恋恶',
  '恼悦惊惧惯愤忧戏战执扩扫扬扰护报担拟拥挤挥损换据掷揽搁携摄摆摇撑敌断无旧旷昼晓晒晕暂术杀杂权条杨极构',
  '枪柜标栏树桥检楼欢欧歼毁毕汇汤沟沪泪泼洁浅测济浓润涨渐渔湾满滚灭灯灵灾炉炼烂热爱爷牵牺犹狮独猎献环玛',
  '琐电画畅疗疯痒瘾皱盏盐监盖盘眯睁码砖础硕确碍礼祸离积称稳穷窍竞笔笋简签类粮紧纠红约纪纯纲纳纸线组细织',
  '终结绕绘络绝统继绩绪续维综绿编缘缩网罗罚职联肃肠肤胆脑脏舰艰艺苏苹茧荐药获莱营萝蓝虑虽虾蚁蛮补装触誉',
  '词询谱态宾释简',
].join('');

export const SIMPLIFIED_CHARS = Object.freeze(new Set([...SIMPLIFIED_SOURCE]));

/** Returns the distinct Simplified-only characters found in `text` (in order of first appearance). */
export function findSimplifiedChars(text) {
  const found = [];
  const seen = new Set();
  for (const ch of String(text ?? '')) {
    if (SIMPLIFIED_CHARS.has(ch) && !seen.has(ch)) {
      seen.add(ch);
      found.push(ch);
    }
  }
  return found;
}

export function hasSimplifiedChinese(text) {
  for (const ch of String(text ?? '')) {
    if (SIMPLIFIED_CHARS.has(ch)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  Cleaning + normalisation (shared with library.mjs)                 */
/* ------------------------------------------------------------------ */

export function cleanText(value, max = 20000) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

export function cleanLine(value, max = 240) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function newId(prefix) {
  return prefix + randomUUID();
}

/** Normalised text used to match prompts across versions (keeps CJK). */
export function normalizePrompt(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/_{2,}/g, ' _ ')
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse a choice answer. Accepts an integer index, a numeric string, or a
 * single option letter ("B"). Anything else, or an index outside the options,
 * returns null. Never defaults to 0.
 */
export function parseChoiceAnswer(raw, optionCount) {
  if (raw === null || raw === undefined) return null;
  let index = null;
  if (typeof raw === 'number') {
    index = raw;
  } else {
    const text = String(raw).trim();
    if (!text) return null;
    if (/^\d+$/.test(text)) index = Number(text);
    else if (/^[A-Ja-j]$/.test(text)) index = text.toUpperCase().charCodeAt(0) - 65;
    else return null;
  }
  return Number.isInteger(index) && index >= 0 && index < optionCount ? index : null;
}

export function normalizeExercise(input, { idFactory = () => newId('ex_') } = {}) {
  const kind = oneOf(input?.kind, EXERCISE_KINDS, 'choice');
  const rawTier = Number(input?.tier);
  const tier = [1, 2, 3].includes(rawTier) ? rawTier : null;
  const exercise = {
    id: cleanLine(input?.id, 80) || idFactory(),
    kind,
    tier,
    prompt: cleanText(input?.prompt, 2000),
    explanation: cleanText(input?.explanation, 2000),
    hint: cleanText(input?.hint, 1000),
    zhSupport: cleanText(input?.zhSupport, 1000),
  };
  if (kind === 'choice') {
    exercise.options = (Array.isArray(input?.options) ? input.options : [])
      .slice(0, 10)
      .map((option) => cleanLine(typeof option === 'string' ? option : option?.label, 400))
      .filter(Boolean);
    exercise.answer = parseChoiceAnswer(input?.answer, exercise.options.length);
  } else {
    exercise.answer = cleanText(input?.answer, 4000);
  }
  return exercise;
}

export function normalizeBlock(input, { idFactory = () => newId('blk_') } = {}) {
  const type = oneOf(input?.type, BLOCK_TYPES, 'text');
  const block = { id: cleanLine(input?.id, 80) || idFactory(), type };
  if (type === 'vocab') {
    block.title = cleanLine(input?.title, 160);
    block.items = (Array.isArray(input?.items) ? input.items : []).slice(0, 80).map((item) => ({
      term: cleanLine(item?.term, 120),
      meaning: cleanLine(item?.meaning, 400),
      example: cleanLine(item?.example, 400),
    })).filter((item) => item.term);
  } else if (type === 'grammar') {
    block.title = cleanLine(input?.title, 160);
    block.text = cleanText(input?.text, 8000);
    block.examples = (Array.isArray(input?.examples) ? input.examples : []).slice(0, 30).map((example) => cleanLine(example, 400)).filter(Boolean);
  } else if (type === 'passage') {
    block.title = cleanLine(input?.title, 160);
    block.text = cleanText(input?.text, 20000);
  } else if (type === 'note') {
    block.text = cleanText(input?.text, 4000);
  } else {
    block.text = cleanText(input?.text, 20000);
  }
  return block;
}

export function normalizeContent(input, options = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    intro: cleanText(source.intro, 4000),
    blocks: (Array.isArray(source.blocks) ? source.blocks : []).slice(0, 80).map((block) => normalizeBlock(block, options)),
    exercises: (Array.isArray(source.exercises) ? source.exercises : []).slice(0, 60).map((exercise) => normalizeExercise(exercise, options)),
  };
}

/* ------------------------------------------------------------------ */
/*  Lint + validation                                                  */
/* ------------------------------------------------------------------ */

function issue(severity, code, message, extra = {}) {
  return { severity, code, message, ...extra };
}

function exerciseRef(exercise, index) {
  return { exerciseId: exercise?.id || null, index, label: `Q${index + 1}` };
}

const BLANK_RE = /_{2,}|＿{2,}|\(\s*\)|（\s*）|\[\s*(?:blank)?\s*\]/i;

export function isValidChoiceAnswer(exercise) {
  const options = Array.isArray(exercise?.options) ? exercise.options : [];
  return Number.isInteger(exercise?.answer) && exercise.answer >= 0 && exercise.answer < options.length;
}

/**
 * Content-quality checks. `errors` are fatal (block publishing); `warnings`
 * are shown to the teacher but never block.
 */
export function lintLesson(material, { zhScript = 'zh-HK' } = {}) {
  const errors = [];
  const warnings = [];
  const exercises = Array.isArray(material?.content?.exercises) ? material.content.exercises : [];

  exercises.forEach((exercise, index) => {
    const ref = exerciseRef(exercise, index);
    const kind = exercise?.kind;
    if (!cleanText(exercise?.prompt)) {
      errors.push(issue('error', 'PROMPT_EMPTY', `${ref.label} has no question text.`, { ...ref, field: 'prompt' }));
    }

    if (kind === 'choice') {
      const options = Array.isArray(exercise.options) ? exercise.options : [];
      if (options.length < 2) {
        errors.push(issue('error', 'CHOICE_TOO_FEW_OPTIONS', `${ref.label} needs at least 2 options.`, { ...ref, field: 'options' }));
      }
      if (!isValidChoiceAnswer(exercise)) {
        errors.push(issue('error', 'ANSWER_INVALID', `${ref.label} has no valid answer key. Choose which option is correct.`, { ...ref, field: 'answer' }));
      }
      const seen = new Map();
      options.forEach((option, optIndex) => {
        const key = normalizePrompt(option);
        if (seen.has(key)) {
          warnings.push(issue('warning', 'DUP_OPTIONS', `${ref.label}: options ${String.fromCharCode(65 + seen.get(key))} and ${String.fromCharCode(65 + optIndex)} are the same.`, { ...ref, field: 'options' }));
        } else {
          seen.set(key, optIndex);
        }
      });
    } else if (kind === 'fill') {
      const answer = String(exercise.answer ?? '');
      if (!answer.trim()) {
        errors.push(issue('error', 'ANSWER_INVALID', `${ref.label} has no accepted answer.`, { ...ref, field: 'answer' }));
      } else if (!answer.includes('|') && (/\//.test(answer) || /\s+or\s+/i.test(answer))) {
        warnings.push(issue('warning', 'FILL_ALT_SEPARATOR', `${ref.label}: separate alternative answers with "|" (e.g. "don't|do not"), not "/" or "or". Right now the whole text must be typed exactly.`, { ...ref, field: 'answer' }));
      }
      if (!BLANK_RE.test(String(exercise.prompt ?? ''))) {
        warnings.push(issue('warning', 'FILL_NO_BLANK', `${ref.label} is a fill-in question but has no blank (____).`, { ...ref, field: 'prompt' }));
      }
    }

    if (![1, 2, 3].includes(exercise?.tier)) {
      warnings.push(issue('warning', 'TIER_MISSING', `${ref.label} has no Tier (1–3).`, { ...ref, field: 'tier' }));
    }
    const zh = String(exercise?.zhSupport ?? '').trim();
    if (!zh) {
      warnings.push(issue('warning', 'ZH_MISSING', `${ref.label} has no Chinese support (中文辅助).`, { ...ref, field: 'zhSupport' }));
    } else if (zhScript === 'zh-HK') {
      const chars = findSimplifiedChars(zh);
      if (chars.length) {
        warnings.push(issue('warning', 'ZH_SIMPLIFIED', `${ref.label}: Chinese support uses Simplified characters (${chars.slice(0, 6).join(' ')}). This class is set to Traditional (繁體).`, { ...ref, field: 'zhSupport', chars }));
      }
    }
  });

  if (exercises.length > 0 && (exercises.length < MIN_EXERCISES || exercises.length > MAX_EXERCISES)) {
    warnings.push(issue('warning', 'COUNT_OUT_OF_RANGE', `This lesson has ${exercises.length} questions (expected ${MIN_EXERCISES}–${MAX_EXERCISES}).`, { count: exercises.length }));
  }

  return { errors, warnings };
}

/**
 * Structural validation plus lint. `ok === false` means the lesson must not be
 * published (it may still be saved as a draft).
 */
export function validateLesson(material, options = {}) {
  const errors = [];
  const warnings = [];
  if (!material || typeof material !== 'object') {
    errors.push(issue('error', 'MATERIAL_INVALID', 'Lesson data is missing.'));
    return { ok: false, errors, warnings };
  }
  if (!cleanLine(material.title)) {
    errors.push(issue('error', 'TITLE_MISSING', 'The lesson needs a title.', { field: 'title' }));
  }
  if (material.level !== undefined && !LEVELS.includes(material.level)) {
    errors.push(issue('error', 'LEVEL_INVALID', `Level must be one of ${LEVELS.join(', ')}.`, { field: 'level' }));
  }
  const exercises = material.content?.exercises;
  if (exercises !== undefined && !Array.isArray(exercises)) {
    errors.push(issue('error', 'EXERCISES_INVALID', 'Exercises must be a list.'));
  } else {
    const ids = new Set();
    (exercises || []).forEach((exercise, index) => {
      if (!EXERCISE_KINDS.includes(exercise?.kind)) {
        errors.push(issue('error', 'KIND_INVALID', `Q${index + 1} has an unknown question type.`, exerciseRef(exercise, index)));
      }
      if (exercise?.id) {
        if (ids.has(exercise.id)) errors.push(issue('error', 'DUP_EXERCISE_ID', `Q${index + 1} reuses another question's ID.`, exerciseRef(exercise, index)));
        ids.add(exercise.id);
      }
    });
  }
  const lint = lintLesson(material, options);
  errors.push(...lint.errors);
  warnings.push(...lint.warnings);
  return { ok: errors.length === 0, errors, warnings };
}

/* ------------------------------------------------------------------ */
/*  Diff                                                               */
/* ------------------------------------------------------------------ */

function same(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function answerText(exercise) {
  if (!exercise) return null;
  if (exercise.kind !== 'choice') return exercise.answer ?? null;
  if (!isValidChoiceAnswer(exercise)) return '(no valid answer)';
  return `${String.fromCharCode(65 + exercise.answer)} · ${exercise.options[exercise.answer]}`;
}

function blockLabel(block) {
  const name = block?.title || (block?.text ? String(block.text).slice(0, 40) : '');
  return `${block?.type || 'block'} block${name ? `: ${name}` : ''}`;
}

/**
 * Structured diff between two versions of a material. Each entry:
 *   { op, targetId, label, field, before, after, [beforeText, afterText] }
 * `op` is one of updateMeta | updateExercise | addExercise | removeExercise |
 * reorderExercises | updateBlock | addBlock | removeBlock.
 */
export function diffLessons(before, after) {
  const diff = [];
  const metaValue = (m, field) => (field === 'intro' ? m?.content?.intro ?? '' : m?.[field] ?? '');
  META_DIFF_FIELDS.forEach((field) => {
    const a = metaValue(before, field);
    const b = metaValue(after, field);
    if (!same(a, b)) diff.push({ op: 'updateMeta', targetId: after?.id ?? before?.id ?? null, label: 'Lesson', field, before: a, after: b });
  });

  const oldEx = before?.content?.exercises || [];
  const newEx = after?.content?.exercises || [];
  const oldById = new Map(oldEx.map((exercise, index) => [exercise.id, { exercise, index }]));
  const newIds = new Set(newEx.map((exercise) => exercise.id));
  newEx.forEach((exercise, index) => {
    const label = `Q${index + 1}`;
    const prior = oldById.get(exercise.id);
    if (!prior) {
      diff.push({ op: 'addExercise', targetId: exercise.id, label, field: null, before: null, after: exercise });
      return;
    }
    EXERCISE_DIFF_FIELDS.forEach((field) => {
      if (same(prior.exercise[field], exercise[field])) return;
      const entry = { op: 'updateExercise', targetId: exercise.id, label, field, before: prior.exercise[field] ?? null, after: exercise[field] ?? null };
      if (field === 'answer') {
        entry.beforeText = answerText(prior.exercise);
        entry.afterText = answerText(exercise);
      }
      diff.push(entry);
    });
    // Options changed but index stayed the same: the answer *text* changed.
    if (exercise.kind === 'choice' && same(prior.exercise.answer, exercise.answer) && !same(prior.exercise.options, exercise.options)
      && answerText(prior.exercise) !== answerText(exercise)) {
      diff.push({ op: 'updateExercise', targetId: exercise.id, label, field: 'answer', before: prior.exercise.answer, after: exercise.answer, beforeText: answerText(prior.exercise), afterText: answerText(exercise) });
    }
  });
  oldEx.forEach((exercise, index) => {
    if (!newIds.has(exercise.id)) diff.push({ op: 'removeExercise', targetId: exercise.id, label: `Q${index + 1}`, field: null, before: exercise, after: null });
  });
  const commonOld = oldEx.map((e) => e.id).filter((id) => newIds.has(id));
  const commonNew = newEx.map((e) => e.id).filter((id) => oldById.has(id));
  if (!same(commonOld, commonNew)) {
    diff.push({ op: 'reorderExercises', targetId: after?.id ?? null, label: 'Questions', field: 'order', before: commonOld, after: commonNew });
  }

  const oldBlocks = before?.content?.blocks || [];
  const newBlocks = after?.content?.blocks || [];
  const oldBlockById = new Map(oldBlocks.map((block) => [block.id, block]));
  const newBlockIds = new Set(newBlocks.map((block) => block.id));
  newBlocks.forEach((block) => {
    const prior = oldBlockById.get(block.id);
    if (!prior) {
      diff.push({ op: 'addBlock', targetId: block.id, label: blockLabel(block), field: null, before: null, after: block });
      return;
    }
    BLOCK_DIFF_FIELDS.forEach((field) => {
      if (!same(prior[field], block[field])) {
        diff.push({ op: 'updateBlock', targetId: block.id, label: blockLabel(block), field, before: prior[field] ?? null, after: block[field] ?? null });
      }
    });
  });
  oldBlocks.forEach((block) => {
    if (!newBlockIds.has(block.id)) diff.push({ op: 'removeBlock', targetId: block.id, label: blockLabel(block), field: null, before: block, after: null });
  });
  return diff;
}

/** One-line human summary of a diff, e.g. "Q3 answer, Q5 prompt changed; 1 question added". */
export function summarizeDiff(diff = []) {
  if (!diff.length) return 'No changes';
  const changed = [];
  let added = 0;
  let removed = 0;
  let blocks = 0;
  let meta = 0;
  let reordered = false;
  diff.forEach((entry) => {
    if (entry.op === 'updateExercise') changed.push(`${entry.label} ${entry.field}`);
    else if (entry.op === 'addExercise') added += 1;
    else if (entry.op === 'removeExercise') removed += 1;
    else if (entry.op === 'updateMeta') meta += 1;
    else if (entry.op === 'reorderExercises') reordered = true;
    else blocks += 1;
  });
  const parts = [];
  const unique = [...new Set(changed)];
  if (unique.length) parts.push(`${unique.slice(0, 4).join(', ')}${unique.length > 4 ? ` +${unique.length - 4} more` : ''} changed`);
  if (added) parts.push(`${added} question${added === 1 ? '' : 's'} added`);
  if (removed) parts.push(`${removed} question${removed === 1 ? '' : 's'} removed`);
  if (reordered) parts.push('questions reordered');
  if (blocks) parts.push(`${blocks} content block change${blocks === 1 ? '' : 's'}`);
  if (meta) parts.push(`lesson details updated`);
  return parts.join('; ');
}

/* ------------------------------------------------------------------ */
/*  Edit operations                                                    */
/* ------------------------------------------------------------------ */

function opError(index, code, message) {
  return { opIndex: index, code, message };
}

function checkSetKeys(set, allowed, index, errors) {
  if (!set || typeof set !== 'object' || Array.isArray(set)) {
    errors.push(opError(index, 'SET_INVALID', `Operation ${index + 1}: "set" must be an object of fields to change.`));
    return false;
  }
  const keys = Object.keys(set);
  if (!keys.length) {
    errors.push(opError(index, 'SET_EMPTY', `Operation ${index + 1}: nothing to change.`));
    return false;
  }
  let ok = true;
  keys.forEach((key) => {
    if (PROTECTED_FIELDS.includes(key)) {
      errors.push(opError(index, 'FORBIDDEN_FIELD', `Operation ${index + 1}: "${key}" cannot be changed by an edit.`));
      ok = false;
    } else if (!allowed.includes(key)) {
      errors.push(opError(index, 'UNKNOWN_FIELD', `Operation ${index + 1}: "${key}" is not an editable field.`));
      ok = false;
    }
  });
  return ok;
}

/**
 * Apply edit operations to a material, atomically. Never mutates the input.
 *
 * ops:
 *   { op: 'updateExercise', id, set: { prompt?, options?, answer?, hint?, explanation?, zhSupport?, tier?, kind? } }
 *   { op: 'addExercise', afterId?: string|null, position?: 'start'|'end', exercise }   // server assigns the id
 *   { op: 'removeExercise', id }
 *   { op: 'updateBlock', id, set: { title?, text?, examples?, items? } }
 *   { op: 'updateMeta', set: { title?, summary?, level?, topic?, intro?, type? } }
 *
 * Returns { ok, next, diff, errors }. On any error: ok=false, next=null, nothing applied.
 */
export function applyOps(material, ops, { idFactory } = {}) {
  const errors = [];
  if (!material || typeof material !== 'object') {
    return { ok: false, next: null, diff: [], errors: [opError(-1, 'MATERIAL_INVALID', 'Lesson not found.')] };
  }
  if (!Array.isArray(ops) || !ops.length) {
    return { ok: false, next: null, diff: [], errors: [opError(-1, 'OPS_EMPTY', 'No changes were supplied.')] };
  }
  if (ops.length > MAX_OPS) {
    return { ok: false, next: null, diff: [], errors: [opError(-1, 'OPS_TOO_MANY', `Please apply at most ${MAX_OPS} changes at once.`)] };
  }

  const exIdFactory = idFactory || (() => newId('ex_'));
  const next = structuredClone(material);
  next.content = next.content && typeof next.content === 'object' ? next.content : {};
  next.content.intro = next.content.intro ?? '';
  next.content.blocks = Array.isArray(next.content.blocks) ? next.content.blocks : [];
  next.content.exercises = Array.isArray(next.content.exercises) ? next.content.exercises : [];
  const exercises = next.content.exercises;
  const blocks = next.content.blocks;

  ops.forEach((op, index) => {
    if (!op || typeof op !== 'object') {
      errors.push(opError(index, 'OP_INVALID', `Operation ${index + 1} is not valid.`));
      return;
    }
    const extraKeys = Object.keys(op).filter((key) => PROTECTED_FIELDS.includes(key) && key !== 'id');
    if (extraKeys.length) {
      errors.push(opError(index, 'FORBIDDEN_FIELD', `Operation ${index + 1}: "${extraKeys[0]}" cannot be changed by an edit.`));
      return;
    }

    switch (op.op) {
      case 'updateExercise': {
        const pos = exercises.findIndex((exercise) => exercise.id === op.id);
        if (pos < 0) { errors.push(opError(index, 'TARGET_NOT_FOUND', `Operation ${index + 1}: question "${op.id}" was not found.`)); return; }
        if (!checkSetKeys(op.set, EXERCISE_EDITABLE, index, errors)) return;
        const current = exercises[pos];
        const merged = { ...current, ...op.set, id: current.id };
        // Switching away from choice drops options; switching to choice needs options.
        if (merged.kind !== 'choice') delete merged.options;
        if (op.set.kind && op.set.kind !== current.kind && op.set.answer === undefined) {
          merged.answer = merged.kind === 'choice' ? null : '';
        }
        if (op.set.kind !== undefined && !EXERCISE_KINDS.includes(op.set.kind)) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: question type must be choice, fill or qa.`));
          return;
        }
        if (op.set.tier !== undefined && op.set.tier !== null && ![1, 2, 3].includes(Number(op.set.tier))) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: tier must be 1, 2 or 3.`));
          return;
        }
        if (op.set.options !== undefined && !Array.isArray(op.set.options)) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: options must be a list.`));
          return;
        }
        exercises[pos] = normalizeExercise(merged);
        return;
      }
      case 'addExercise': {
        if (!op.exercise || typeof op.exercise !== 'object') { errors.push(opError(index, 'OP_INVALID', `Operation ${index + 1}: missing the new question.`)); return; }
        if (op.exercise.kind !== undefined && !EXERCISE_KINDS.includes(op.exercise.kind)) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: question type must be choice, fill or qa.`));
          return;
        }
        const { id: _ignored, ...fields } = op.exercise;
        const created = normalizeExercise({ ...fields, id: exIdFactory() });
        if (op.afterId) {
          const pos = exercises.findIndex((exercise) => exercise.id === op.afterId);
          if (pos < 0) { errors.push(opError(index, 'TARGET_NOT_FOUND', `Operation ${index + 1}: question "${op.afterId}" was not found.`)); return; }
          exercises.splice(pos + 1, 0, created);
        } else if (op.position === 'start') {
          exercises.unshift(created);
        } else {
          exercises.push(created);
        }
        return;
      }
      case 'removeExercise': {
        const pos = exercises.findIndex((exercise) => exercise.id === op.id);
        if (pos < 0) { errors.push(opError(index, 'TARGET_NOT_FOUND', `Operation ${index + 1}: question "${op.id}" was not found.`)); return; }
        exercises.splice(pos, 1);
        return;
      }
      case 'updateBlock': {
        const pos = blocks.findIndex((block) => block.id === op.id);
        if (pos < 0) { errors.push(opError(index, 'TARGET_NOT_FOUND', `Operation ${index + 1}: block "${op.id}" was not found.`)); return; }
        if (op.set && typeof op.set === 'object' && 'type' in op.set) {
          errors.push(opError(index, 'FORBIDDEN_FIELD', `Operation ${index + 1}: a block's type cannot be changed.`));
          return;
        }
        if (!checkSetKeys(op.set, BLOCK_EDITABLE, index, errors)) return;
        blocks[pos] = normalizeBlock({ ...blocks[pos], ...op.set, id: blocks[pos].id, type: blocks[pos].type });
        return;
      }
      case 'updateMeta': {
        if (!checkSetKeys(op.set, META_EDITABLE, index, errors)) return;
        const set = op.set;
        if (set.level !== undefined && !LEVELS.includes(set.level)) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: level must be one of ${LEVELS.join(', ')}.`));
          return;
        }
        if (set.type !== undefined && !MATERIAL_TYPES.includes(set.type)) {
          errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: unknown material type.`));
          return;
        }
        if (set.title !== undefined) {
          const title = cleanLine(set.title, 160);
          if (!title) { errors.push(opError(index, 'INVALID_VALUE', `Operation ${index + 1}: the title cannot be empty.`)); return; }
          next.title = title;
        }
        if (set.summary !== undefined) next.summary = cleanText(set.summary, 800);
        if (set.topic !== undefined) next.topic = cleanLine(set.topic, 120);
        if (set.level !== undefined) next.level = set.level;
        if (set.type !== undefined) next.type = set.type;
        if (set.intro !== undefined) next.content.intro = cleanText(set.intro, 4000);
        return;
      }
      default:
        errors.push(opError(index, 'UNKNOWN_OP', `Operation ${index + 1}: "${op.op}" is not a supported change.`));
    }
  });

  if (errors.length) return { ok: false, next: null, diff: [], errors };
  if (exercises.length > 60) {
    return { ok: false, next: null, diff: [], errors: [opError(-1, 'TOO_MANY_EXERCISES', 'A lesson can hold at most 60 questions.')] };
  }
  return { ok: true, next, diff: diffLessons(material, next), errors: [] };
}

/* ------------------------------------------------------------------ */
/*  Exercise-ID preservation on re-import                              */
/* ------------------------------------------------------------------ */

/**
 * Give re-imported exercises the IDs of the questions they replace, so student
 * answers (stored by exercise ID) survive. Matching order:
 *   1. identical normalised prompt (first unused match),
 *   2. same position and same kind.
 * Unmatched new exercises keep their own id (or get a fresh one).
 *
 * progressByStudent: { [studentId]: progressEntryForThisMaterial }  (may be empty)
 */
export function preserveExerciseIds(oldExercises = [], newExercises = [], progressByStudent = {}, { idFactory = () => newId('ex_') } = {}) {
  const old = Array.isArray(oldExercises) ? oldExercises : [];
  const incoming = Array.isArray(newExercises) ? newExercises : [];
  const usedOld = new Set();
  const assigned = new Array(incoming.length).fill(null);

  const oldByPrompt = new Map();
  old.forEach((exercise, index) => {
    const key = normalizePrompt(exercise.prompt);
    if (!key) return;
    if (!oldByPrompt.has(key)) oldByPrompt.set(key, []);
    oldByPrompt.get(key).push(index);
  });

  incoming.forEach((exercise, index) => {
    const candidates = oldByPrompt.get(normalizePrompt(exercise.prompt)) || [];
    const hit = candidates.find((oldIndex) => !usedOld.has(oldIndex));
    if (hit !== undefined) {
      usedOld.add(hit);
      assigned[index] = old[hit].id;
    }
  });
  incoming.forEach((exercise, index) => {
    if (assigned[index]) return;
    const prior = old[index];
    if (prior && !usedOld.has(index) && prior.kind === exercise.kind) {
      usedOld.add(index);
      assigned[index] = prior.id;
    }
  });

  const takenIds = new Set(assigned.filter(Boolean));
  const exercises = incoming.map((exercise, index) => {
    let id = assigned[index];
    if (!id) {
      id = exercise.id && !takenIds.has(exercise.id) && !old.some((o) => o.id === exercise.id) ? exercise.id : idFactory();
      takenIds.add(id);
    }
    return { ...exercise, id };
  });

  const droppedIds = old.filter((_, index) => !usedOld.has(index)).map((exercise) => exercise.id);
  const dropped = new Set(droppedIds);
  let answersKept = 0;
  let answersDropped = 0;
  Object.values(progressByStudent || {}).forEach((entry) => {
    Object.keys(entry?.answers || {}).forEach((exerciseId) => {
      if (dropped.has(exerciseId)) answersDropped += 1;
      else if (takenIds.has(exerciseId)) answersKept += 1;
    });
  });

  return {
    exercises,
    matchedCount: usedOld.size,
    droppedIds,
    answersKept,
    answersDropped,
  };
}
