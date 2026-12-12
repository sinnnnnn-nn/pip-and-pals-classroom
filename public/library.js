/**
 * Teacher Custom Material Library — browser UI.
 *
 * This module is mounted by app.js. It keeps its own view state so the
 * built-in NCE journey is untouched. The only shared pieces are the design
 * system, the student/teacher headers and the existing API helper.
 */

const TYPE_META = {
  textbook: { label: 'Textbook', emoji: '📚' },
  reading: { label: 'Reading', emoji: '📖' },
  vocab: { label: 'Vocabulary', emoji: '🔤' },
  grammar: { label: 'Grammar', emoji: '🧩' },
  exercise: { label: 'Exercise', emoji: '✏️' },
  audio: { label: 'Audio', emoji: '🎧' },
  video: { label: 'Video', emoji: '🎬' },
  image: { label: 'Image', emoji: '🖼️' },
  worksheet: { label: 'Worksheet', emoji: '🗂️' },
};

const TYPE_ORDER = Object.keys(TYPE_META);
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const FOLDER_COLORS = ['mint', 'sun', 'sky', 'rose', 'lilac', 'peach'];
const BLOCK_LABELS = {
  heading: 'Heading',
  text: 'Text',
  passage: 'Reading passage',
  vocab: 'Vocabulary list',
  grammar: 'Grammar note',
  note: 'Gentle note',
};
const EXERCISE_LABELS = {
  choice: 'Multiple choice',
  fill: 'Fill in the blank',
  qa: 'Question & answer',
};

const TIER_META = {
  1: { label: 'Tier 1 · Warm-up', className: 'tier-1' },
  2: { label: 'Tier 2 · Practice', className: 'tier-2' },
  3: { label: 'Tier 3 · Challenge', className: 'tier-3' },
};

function typeMeta(type) {
  return TYPE_META[type] || TYPE_META.textbook;
}

function listTypeOptions(selected) {
  return TYPE_ORDER.map((type) => `<option value="${type}"${selected === type ? ' selected' : ''}>${TYPE_META[type].emoji} ${TYPE_META[type].label}</option>`).join('');
}

function listLevelOptions(selected) {
  return LEVELS.map((level) => `<option value="${level}"${selected === level ? ' selected' : ''}>${level}</option>`).join('');
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(status) {
  if (status === 'published') return 'Published';
  if (status === 'archived') return 'Archived';
  return 'Draft';
}

function statusClass(status) {
  if (status === 'published') return 'is-published';
  if (status === 'archived') return 'is-archived';
  return 'is-draft';
}

function exerciseAnswerText(exercise) {
  if (!exercise) return '';
  if (exercise.kind === 'choice') return exercise.options?.[exercise.answer] || '';
  return exercise.answer || '';
}

function progressStats(material, entry) {
  const exercises = material?.content?.exercises || [];
  const answers = entry?.answers || {};
  const answered = exercises.filter((exercise) => answers[exercise.id]).length;
  const graded = exercises.filter((exercise) => exercise.kind !== 'qa').length;
  const completed = Boolean(entry?.completedAt);
  const percent = completed ? 100 : exercises.length ? Math.round((answered / exercises.length) * 100) : entry?.openedAt ? 25 : 0;
  let label = 'New';
  if (completed) label = 'Finished';
  else if (exercises.length) label = `${answered} of ${exercises.length} answered`;
  else if (entry?.openedAt) label = 'Opened';
  return {
    answered,
    total: exercises.length,
    graded,
    completed,
    opened: Boolean(entry?.openedAt),
    score: entry?.score || 0,
    scoreTotal: entry?.total ?? graded,
    percent,
    label,
  };
}

function safeId(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function setPath(target, path, value) {
  const parts = path.split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (cursor[key] == null || typeof cursor[key] !== 'object') cursor[key] = {};
    cursor = cursor[key];
  }
  cursor[parts[parts.length - 1]] = value;
}

function vocabToText(items = []) {
  return items.map((item) => [item.term, item.meaning, item.example].filter((part) => part !== undefined && part !== '').join(' | ')).join('\n');
}

function textToVocab(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.includes('|') ? line.split('|') : line.split('\t');
      return {
        term: (parts[0] || '').trim(),
        meaning: (parts[1] || '').trim(),
        example: (parts[2] || '').trim(),
      };
    })
    .filter((item) => item.term);
}

function linesToArray(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean);
}

function arrayToLines(items = []) {
  return (items || []).join('\n');
}

function defaultBlock(type) {
  if (type === 'heading') return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type, text: 'A new heading' };
  if (type === 'passage') return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type, title: 'Reading passage', text: 'Write or paste the passage here.' };
  if (type === 'vocab') return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type, title: 'Words to know', items: [{ term: 'word', meaning: 'what it means', example: 'A short example sentence.' }] };
  if (type === 'grammar') return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type, title: 'Grammar focus', text: 'Explain the rule in plain language.', examples: ['An example sentence.'] };
  if (type === 'note') return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type, text: 'A gentle note for the learner.' };
  return { id: `blk_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`, type: 'text', text: 'Write your text here.' };
}

function defaultExercise(kind) {
  const base = {
    id: `ex_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
    kind,
    prompt: kind === 'choice' ? 'Choose the best answer.' : kind === 'fill' ? 'Complete the sentence: I ___ ready.' : 'Answer the question in a sentence.',
    explanation: 'Explain why this is the answer.',
    hint: '',
  };
  if (kind === 'choice') return { ...base, options: ['First option', 'Second option', 'Third option'], answer: 0 };
  return { ...base, answer: kind === 'fill' ? 'am' : 'A sample answer.' };
}

export function createLibraryUI(deps) {
  const { state, esc, icon, api, go, toast, speak, playSuccess, playSoftRetry, celebrate, render, getAvatar, COURSE, getUnit } = deps;

  const view = {
    student: {
      studentId: null,
      catalog: null,
      loading: false,
      error: '',
      filters: { folderId: 'all', type: 'all', level: 'all', query: '' },
      materialId: null,
      material: null,
      progress: null,
      materialLoading: false,
      materialError: '',
      draft: {},
      retry: {},
      cnOpen: {},
      savingExercise: '',
      completing: false,
    },
    teacher: {
      data: null,
      authKey: null,
      loading: false,
      error: '',
      tab: 'materials',
      folderId: 'all',
      status: 'all',
      type: 'all',
      query: '',
      uploading: false,
    },
    editor: {
      key: null,
      material: null,
      loading: false,
      saving: false,
      error: '',
      attachBusy: false,
    },
    overlay: null,
  };

  const teacherAuthed = () => Boolean(state.teacher?.token || state.teacher?.pin);
  const teacherAuthOptions = () => (state.teacher?.token
    ? { teacherToken: state.teacher.token }
    : { teacherPin: state.teacher?.pin || '' });
  const teacherAuthHeaders = () => (state.teacher?.token
    ? { 'x-teacher-token': state.teacher.token }
    : { 'x-teacher-pin': state.teacher?.pin || '' });
  const teacherAuthKey = () => (state.teacher?.token
    ? `token:${state.teacher.token}`
    : `pin:${state.teacher?.pin || ''}`);
  const teacherFileAuth = () => (state.teacher?.token
    ? `teacherToken=${encodeURIComponent(state.teacher.token)}`
    : `pin=${encodeURIComponent(state.teacher?.pin || '')}`);
  const studentFileAuth = () => (state.token ? `token=${encodeURIComponent(state.token)}` : '');

  function fileUrl(materialId, attachmentId, { download = false, teacher = false } = {}) {
    const auth = teacher ? teacherFileAuth() : studentFileAuth();
    return `/library-files/${encodeURIComponent(materialId)}/${encodeURIComponent(attachmentId)}?${auth}${download ? '&download=1' : ''}`;
  }

  function rerender({ keepScroll = false } = {}) {
    const y = keepScroll ? window.scrollY : 0;
    render();
    if (keepScroll) requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
  }

  function studentShell(body) {
    return `
      <div class="student-page library-page">
        ${deps.studentHeader()}
        <main id="main" class="library-main container">${body}</main>
        ${deps.appFooter()}
      </div>`;
  }

  function loadingCard(title, note) {
    return `
      <section class="lib-loading-card">
        <div class="loading-pip">${deps.pipSvg('pip-small')}</div>
        <h2>${esc(title)}</h2>
        <p>${esc(note)}</p>
      </section>`;
  }

  function emptyCard(title, note, action = '') {
    return `
      <section class="lib-empty-card">
        <span class="lib-empty-icon">${icon('book')}</span>
        <h2>${esc(title)}</h2>
        <p>${esc(note)}</p>
        ${action}
      </section>`;
  }

  /* ================================================================ */
  /*  Student catalog                                                  */
  /* ================================================================ */

  function resetStudentView() {
    view.student.catalog = null;
    view.student.loading = false;
    view.student.error = '';
    view.student.materialId = null;
    view.student.material = null;
    view.student.progress = null;
    view.student.materialLoading = false;
    view.student.materialError = '';
    view.student.draft = {};
    view.student.retry = {};
    view.student.savingExercise = '';
    view.student.completing = false;
  }

  async function ensureStudentCatalog({ force = false } = {}) {
    const student = state.student;
    if (!student || !state.token) return;
    if (view.student.studentId && view.student.studentId !== student.id) resetStudentView();
    if (view.student.loading) return;
    if (view.student.catalog && !force) return;
    view.student.loading = true;
    view.student.error = '';
    try {
      const data = await api('/api/library/catalog', { token: state.token });
      view.student.catalog = data;
      view.student.studentId = student.id;
      view.student.loading = false;
      rerender({ keepScroll: true });
    } catch (error) {
      view.student.loading = false;
      view.student.error = error.message || 'Could not load your extended materials.';
      rerender({ keepScroll: true });
    }
  }

  function studentTabCount() {
    return view.student.catalog?.materials?.length || 0;
  }

  function filteredStudentMaterials() {
    const catalog = view.student.catalog;
    if (!catalog) return [];
    const filters = view.student.filters;
    const query = filters.query.trim().toLowerCase();
    return catalog.materials.filter((material) => {
      if (filters.folderId === 'none' && material.folderId) return false;
      if (filters.folderId !== 'all' && filters.folderId !== 'none' && material.folderId !== filters.folderId) return false;
      if (filters.type !== 'all' && material.type !== filters.type) return false;
      if (filters.level !== 'all' && material.level !== filters.level) return false;
      if (!query) return true;
      return [material.title, material.summary, material.topic, material.type, material.level]
        .concat((material.content?.blocks || []).map((block) => block.title || block.text || ''))
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }

  function studentFolders() {
    const catalog = view.student.catalog;
    if (!catalog) return [];
    return catalog.folders.map((folder) => ({
      ...folder,
      visibleCount: catalog.materials.filter((material) => material.folderId === folder.id).length,
    })).filter((folder) => folder.visibleCount > 0);
  }

  function studentMaterialCard(material) {
    const entry = view.student.catalog?.progress?.[material.id] || null;
    const stats = progressStats(material, entry);
    const meta = typeMeta(material.type);
    const unit = material.nceUnitId ? getUnit(material.nceUnitId) : null;
    const folder = view.student.catalog?.folders?.find((item) => item.id === material.folderId);
    return `
      <article class="lib-card lib-type-${esc(material.type)}" data-lib-search="${esc([material.title, material.summary, material.topic, material.type, material.level].join(' ').toLowerCase())}">
        <div class="lib-card-top">
          <span class="lib-type-badge type-${esc(material.type)}">${meta.emoji} ${esc(meta.label)}</span>
          <span class="lib-level">${esc(material.level)}</span>
        </div>
        <h3>${esc(material.title)}</h3>
        <p class="lib-card-summary">${esc(material.summary || 'A custom material from your teacher.')}</p>
        <div class="lib-card-tags">
          ${material.topic ? `<span class="lib-tag">${icon('leaf')} ${esc(material.topic)}</span>` : ''}
          ${unit ? `<span class="lib-tag lib-unit-tag">${icon('book')} ${esc(unit.title)}</span>` : ''}
          ${folder ? `<span class="lib-tag">${icon('folder')} ${esc(folder.name)}</span>` : ''}
        </div>
        <div class="lib-card-foot">
          <div class="lib-card-progress">
            <span class="lib-progress-label">${stats.completed ? `${icon('check')} ${stats.label}` : stats.label}</span>
            <div class="progress-track small"><span style="width:${stats.percent}%"></span></div>
          </div>
          <a class="btn btn-small ${stats.completed ? 'btn-soft' : 'btn-primary'}" href="#/library/${esc(material.id)}">
            ${stats.completed ? 'Review' : stats.opened ? 'Continue' : 'Open'} ${icon('arrowRight')}
          </a>
        </div>
      </article>`;
  }

  function renderStudent() {
    const student = state.student;
    if (!student) return '';
    ensureStudentCatalog();
    if (!view.student.catalog) {
      return studentShell(`
        <section class="lib-hero lib-hero-compact">
          <div>
            <p class="eyebrow">From your teacher</p>
            <h1>Extended materials</h1>
            <p>Extra stories, word lists, grammar notes and practice picked for your class.</p>
          </div>
        </section>
        ${view.student.loading ? loadingCard('Gathering your materials…', 'Pip is fetching the extra things your teacher shared.') : emptyCard('The shelf is quiet', view.student.error || 'No extended materials have been shared yet. Check back soon.', '<a class="btn btn-soft" href="#/map">Back to my path</a>')}
      `);
    }

    const catalog = view.student.catalog;
    const materials = filteredStudentMaterials();
    const folders = studentFolders();
    const total = catalog.materials.length;
    const completedCount = catalog.materials.filter((material) => view.student.catalog.progress?.[material.id]?.completedAt).length;
    const types = [...new Set(catalog.materials.map((material) => material.type))];
    const levels = [...new Set(catalog.materials.map((material) => material.level))].sort();
    const unfiled = catalog.materials.filter((material) => !material.folderId).length;

    const folderChips = [
      `<button class="lib-folder-chip${view.student.filters.folderId === 'all' ? ' is-active' : ''}" type="button" data-lib-action="student-folder" data-folder="all">${icon('grid')} All <span>${total}</span></button>`,
      ...folders.map((folder) => `
        <button class="lib-folder-chip${view.student.filters.folderId === folder.id ? ' is-active' : ''}" type="button" data-lib-action="student-folder" data-folder="${esc(folder.id)}">
          <span class="folder-dot color-${esc(folder.color || 'mint')}"></span>${esc(folder.name)} <span>${folder.visibleCount}</span>
        </button>`),
      unfiled ? `<button class="lib-folder-chip${view.student.filters.folderId === 'none' ? ' is-active' : ''}" type="button" data-lib-action="student-folder" data-folder="none">${icon('file')} More <span>${unfiled}</span></button>` : '',
    ].join('');

    const grid = materials.length
      ? materials.map(studentMaterialCard).join('')
      : `<div class="lib-empty-inline">${icon('search')} Nothing matches those filters yet. <button class="text-button" type="button" data-lib-action="student-reset">Clear filters</button></div>`;

    return studentShell(`
      <section class="lib-hero">
        <div class="lib-hero-copy">
          <p class="eyebrow eyebrow-dark">From your teacher</p>
          <h1>Extended materials</h1>
          <p>Extra stories, word lists, grammar notes and practice picked for your class. Read, listen and answer at your own pace — there is no timer here.</p>
          <div class="lib-hero-chips">
            <span>${icon('book')} ${total} material${total === 1 ? '' : 's'}</span>
            <span>${icon('checkCircle')} ${completedCount} finished</span>
            <span>${icon('heart')} Made for you</span>
          </div>
        </div>
        <div class="lib-hero-art" aria-hidden="true">
          <span class="lib-art-emoji">📚</span>
          <span class="lib-art-spark">✦</span>
          <span class="lib-art-note">A little extra<br>is a big help!</span>
        </div>
      </section>

      <div class="lib-toolbar">
        <label class="search-box lib-search">
          ${icon('search')}
          <span class="sr-only">Search extended materials</span>
          <input id="lib-search" type="search" placeholder="Search materials…" value="${esc(view.student.filters.query)}" />
        </label>
        <div class="lib-selects">
          <label class="lib-select"><span class="sr-only">Filter by type</span>
            <select id="lib-type-filter">
              <option value="all">All types</option>
              ${types.map((type) => `<option value="${type}"${view.student.filters.type === type ? ' selected' : ''}>${TYPE_META[type]?.label || type}</option>`).join('')}
            </select>
          </label>
          <label class="lib-select"><span class="sr-only">Filter by level</span>
            <select id="lib-level-filter">
              <option value="all">All levels</option>
              ${levels.map((level) => `<option value="${level}"${view.student.filters.level === level ? ' selected' : ''}>${level}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>

      <div class="lib-folder-row" role="group" aria-label="Folders">${folderChips}</div>

      <div class="lib-results-line">
        <span id="lib-result-count">${materials.length} material${materials.length === 1 ? '' : 's'}</span>
        ${view.student.filters.type !== 'all' || view.student.filters.level !== 'all' || view.student.filters.folderId !== 'all' || view.student.filters.query ? `<button class="text-button" type="button" data-lib-action="student-reset">Clear filters</button>` : ''}
      </div>

      <section class="lib-grid" aria-label="Extended materials">${grid}</section>

      <div class="lib-footnote">
        ${icon('heart')} These materials are extra to your New Concept English path. Your built-in lessons are still right where they were.
        <a class="text-link" href="#/map">${icon('arrowLeft')} Back to my path</a>
      </div>
    `);
  }

  /* ================================================================ */
  /*  Student reader                                                   */
  /* ================================================================ */

  async function ensureMaterial(id) {
    const student = state.student;
    if (!student || !state.token || !id) return;
    if (view.student.studentId && view.student.studentId !== student.id) resetStudentView();
    view.student.studentId = student.id;
    if (view.student.materialId === id && (view.student.material || view.student.materialLoading || view.student.materialError)) return;
    view.student.materialId = id;
    view.student.material = null;
    view.student.progress = null;
    view.student.materialLoading = true;
    view.student.materialError = '';
    view.student.draft = {};
    view.student.retry = {};
    try {
      const data = await api(`/api/library/materials/${encodeURIComponent(id)}`, { token: state.token });
      if (view.student.materialId !== id) return;
      view.student.material = data.material;
      view.student.progress = data.progress;
      view.student.materialLoading = false;
      if (view.student.catalog) {
        view.student.catalog.progress ||= {};
        view.student.catalog.progress[id] = data.progress;
      }
      rerender({ keepScroll: false });
      // Mark this material as opened for the teacher's progress view.
      api(`/api/library/materials/${encodeURIComponent(id)}/progress`, {
        method: 'POST',
        token: state.token,
        body: { action: 'open' },
      }).then((result) => {
        if (view.student.materialId === id && result?.progress) {
          view.student.progress = result.progress;
          if (view.student.catalog?.progress) view.student.catalog.progress[id] = result.progress;
        }
      }).catch(() => {});
      announceForReader(data.material);
    } catch (error) {
      if (view.student.materialId !== id) return;
      view.student.materialLoading = false;
      view.student.materialError = error.message || 'This material could not be opened.';
      rerender();
    }
  }

  function announceForReader(material) {
    const unit = material?.nceUnitId ? getUnit(material.nceUnitId) : null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    window.scrollTo({ top: 0, behavior: 'auto' });
    deps.announce?.(`Opened ${material?.title || 'material'}${unit ? `, linked to ${unit.title}` : ''}.`);
  }

  function renderStudentReader(id) {
    ensureMaterial(id);
    if (view.student.materialLoading || (view.student.materialId !== id)) {
      return studentShell(`
        <div class="lib-reader-topline"><a class="text-link" href="#/library">${icon('arrowLeft')} All extended materials</a></div>
        ${loadingCard('Opening your material…', 'Pip is turning to the right page.')}
      `);
    }
    if (!view.student.material) {
      return studentShell(`
        <div class="lib-reader-topline"><a class="text-link" href="#/library">${icon('arrowLeft')} All extended materials</a></div>
        ${emptyCard('We could not open that page', view.student.materialError || 'It may have been unpublished by your teacher.', '<a class="btn btn-soft" href="#/library">Back to extended materials</a>')}
      `);
    }
    const material = view.student.material;
    const progress = view.student.progress;
    const stats = progressStats(material, progress);
    const meta = typeMeta(material.type);
    const unit = material.nceUnitId ? getUnit(material.nceUnitId) : null;
    const folder = view.student.catalog?.folders?.find((item) => item.id === material.folderId);

    return studentShell(`
      <div class="lib-reader-topline">
        <a class="text-link" href="#/library">${icon('arrowLeft')} All extended materials</a>
        ${unit ? `<a class="text-link" href="#/lesson/${esc(unit.id)}?step=learn">${icon('book')} Back to ${esc(unit.title)}</a>` : ''}
      </div>

      <section class="lib-reader-hero accent-${esc(unit?.accent || 'mint')}">
        <div class="lib-reader-badges">
          <span class="lib-type-badge type-${esc(material.type)}">${meta.emoji} ${esc(meta.label)}</span>
          <span class="lib-level">${esc(material.level)}</span>
          ${material.topic ? `<span class="lib-tag">${icon('leaf')} ${esc(material.topic)}</span>` : ''}
          ${folder ? `<span class="lib-tag">${icon('folder')} ${esc(folder.name)}</span>` : ''}
          ${stats.completed ? `<span class="lib-complete-badge">${icon('checkCircle')} Finished</span>` : ''}
        </div>
        <h1>${esc(material.title)}</h1>
        <p>${esc(material.summary || 'A custom material from your teacher.')}</p>
        <div class="lib-reader-actions">
          <button class="btn btn-soft btn-small" type="button" data-lib-action="read-material">${icon('speaker')} Read it to me</button>
          ${unit ? `<a class="btn btn-ghost btn-small" href="#/lesson/${esc(unit.id)}?step=learn">${icon('book')} ${esc(unit.lessonLabel)}</a>` : ''}
        </div>
        <div class="lib-reader-progress">
          <div class="lib-progress-copy"><span>${stats.completed ? 'You finished this material' : stats.label}</span><strong>${stats.percent}%</strong></div>
          <div class="progress-track"><span style="width:${stats.percent}%"></span></div>
        </div>
      </section>

      ${renderAttachments(material, { teacher: false })}

      <article class="lib-body">
        ${material.content?.intro ? `<p class="lib-intro">${esc(material.content.intro)}</p>` : ''}
        ${(material.content?.blocks || []).map(renderBlock).join('')}
      </article>

      ${renderExercisesSection(material, progress, stats)}

      <div class="lib-reader-footer">
        <a class="btn btn-soft" href="#/library">${icon('arrowLeft')} Back to all materials</a>
        <a class="text-link" href="#/map">${icon('home')} My learning path</a>
      </div>
    `);
  }

  function renderBlock(block) {
    if (!block) return '';
    if (block.type === 'heading') {
      return `<h2 class="lib-heading">${esc(block.text)}</h2>`;
    }
    if (block.type === 'text') {
      return `<div class="lib-prose-wrap"><p class="lib-prose">${esc(block.text)}</p><button class="speak-button lib-speak" type="button" data-lib-action="speak-text" data-lib-text="${esc(block.text)}" aria-label="Read this text aloud">${icon('speaker')}</button></div>`;
    }
    if (block.type === 'passage') {
      return `
        <section class="lib-passage">
          <div class="lib-block-head">
            <span class="lib-block-label">${icon('book')} Reading</span>
            <button class="speak-button" type="button" data-lib-action="speak-text" data-lib-text="${esc(block.text)}" aria-label="Read the passage aloud">${icon('speaker')}</button>
          </div>
          ${block.title ? `<h3>${esc(block.title)}</h3>` : ''}
          <div class="lib-passage-text">${esc(block.text).split(/\n{2,}/).map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`).join('')}</div>
        </section>`;
    }
    if (block.type === 'vocab') {
      return `
        <section class="lib-vocab">
          <div class="lib-block-head">
            <span class="lib-block-label">${icon('book')} Words to know</span>
            ${block.title ? `<h3>${esc(block.title)}</h3>` : ''}
          </div>
          <div class="lib-vocab-list">
            ${(block.items || []).map((item) => `
              <div class="lib-vocab-row">
                <button class="speak-button" type="button" data-lib-action="speak-text" data-lib-text="${esc(item.term)}" aria-label="Hear ${esc(item.term)}">${icon('speaker')}</button>
                <div><strong>${esc(item.term)}</strong><span>${esc(item.meaning)}</span>${item.example ? `<em>${esc(item.example)}</em>` : ''}</div>
              </div>`).join('')}
          </div>
        </section>`;
    }
    if (block.type === 'grammar') {
      return `
        <section class="lib-grammar">
          <div class="lib-block-head">
            <span class="lib-block-label">${icon('sparkle')} Grammar</span>
            ${block.title ? `<h3>${esc(block.title)}</h3>` : ''}
          </div>
          <p class="lib-prose">${esc(block.text)}</p>
          ${(block.examples || []).length ? `<ul class="lib-examples">${block.examples.map((example) => `<li>${esc(example)}</li>`).join('')}</ul>` : ''}
        </section>`;
    }
    if (block.type === 'note') {
      return `<div class="lib-note">${icon('heart')} <p>${esc(block.text)}</p></div>`;
    }
    return `<p class="lib-prose">${esc(block.text || '')}</p>`;
  }

  function attachmentIcon(kind) {
    if (kind === 'audio') return 'headphones';
    if (kind === 'video') return 'video';
    if (kind === 'image') return 'image';
    if (kind === 'pdf' || kind === 'word' || kind === 'other') return 'file';
    return 'file';
  }

  function renderAttachments(material, { teacher = false } = {}) {
    const attachments = material.attachments || [];
    if (!attachments.length) return '';
    return `
      <section class="lib-attachments">
        <div class="lib-section-heading">
          <div>
            <p class="eyebrow">Resources</p>
            <h2>${attachments.length === 1 ? 'A file for this material' : `${attachments.length} files for this material`}</h2>
          </div>
        </div>
        <div class="lib-attachment-grid">
          ${attachments.map((attachment) => {
            const url = fileUrl(material.id, attachment.id, { teacher });
            const downloadUrl = fileUrl(material.id, attachment.id, { download: true, teacher });
            if (attachment.kind === 'image') {
              return `<figure class="lib-attachment lib-image"><img src="${url}" alt="${esc(attachment.name)}" loading="lazy" /><figcaption>${esc(attachment.name)} <a href="${downloadUrl}">Download</a></figcaption></figure>`;
            }
            if (attachment.kind === 'audio') {
              return `<div class="lib-attachment lib-media"><span class="lib-file-icon">${icon('headphones')}</span><div><strong>${esc(attachment.name)}</strong><span>Audio · ${formatBytes(attachment.size)}</span><audio controls preload="none" src="${url}"></audio></div></div>`;
            }
            if (attachment.kind === 'video') {
              return `<div class="lib-attachment lib-media lib-video"><span class="lib-file-icon">${icon('video')}</span><div><strong>${esc(attachment.name)}</strong><span>Video · ${formatBytes(attachment.size)}</span><video controls preload="metadata" src="${url}"></video></div></div>`;
            }
            if (attachment.kind === 'pdf') {
              return `
                <div class="lib-attachment lib-file">
                  <span class="lib-file-icon">${icon('file')}</span>
                  <div class="lib-file-copy"><strong>${esc(attachment.name)}</strong><span>PDF · ${formatBytes(attachment.size)}</span></div>
                  <div class="lib-file-actions">
                    <a class="btn btn-soft btn-small" href="${url}" target="_blank" rel="noopener">${icon('eye')} Open preview</a>
                    <a class="btn btn-ghost btn-small" href="${downloadUrl}">${icon('download')} Download</a>
                  </div>
                </div>
                <details class="lib-pdf-details">
                  <summary>${icon('book')} Preview the PDF here</summary>
                  <iframe src="${url}#view=FitH" title="${esc(attachment.name)}" loading="lazy"></iframe>
                </details>`;
            }
            return `
              <div class="lib-attachment lib-file">
                <span class="lib-file-icon">${icon(attachmentIcon(attachment.kind))}</span>
                <div class="lib-file-copy"><strong>${esc(attachment.name)}</strong><span>${attachment.kind === 'word' ? 'Word document' : 'File'} · ${formatBytes(attachment.size)}</span></div>
                <div class="lib-file-actions"><a class="btn btn-soft btn-small" href="${downloadUrl}">${icon('download')} Download</a></div>
              </div>`;
          }).join('')}
        </div>
      </section>`;
  }

  function renderExercisesSection(material, progress, stats) {
    const exercises = material.content?.exercises || [];
    if (!exercises.length) {
      return `
        <section class="lib-complete-panel">
          <div>
            <p class="eyebrow">Finish up</p>
            <h2>${progress?.completedAt ? 'You have finished this material' : 'Ready when you are'}</h2>
            <p>${progress?.completedAt ? 'Your teacher can see that you finished. You can read or listen again whenever you like.' : 'There are no exercises here. Tap below when you have finished reading or listening.'}</p>
          </div>
          ${progress?.completedAt
            ? `<span class="lib-complete-badge">${icon('checkCircle')} Finished</span>`
            : `<button class="btn btn-primary" type="button" data-lib-action="complete-material" ${view.student.completing ? 'disabled' : ''}>${view.student.completing ? 'Saving…' : `I’ve finished ${icon('check')}`}</button>`}
        </section>`;
    }
    return `
      <section class="lib-exercises" aria-labelledby="lib-exercises-heading">
        <div class="lib-section-heading">
          <div>
            <p class="eyebrow">A gentle check</p>
            <h2 id="lib-exercises-heading">Try the questions</h2>
            <p>Answer one at a time. You can try again, and your teacher will see your progress.</p>
          </div>
          <span class="lib-exercise-count">${stats.answered} of ${exercises.length} answered</span>
        </div>
        <div class="lib-exercise-list">
          ${exercises.map((exercise, index) => renderExercise(material, exercise, index, progress)).join('')}
        </div>
        <div class="lib-complete-panel ${progress?.completedAt ? 'is-complete' : ''}">
          <div>
            <p class="eyebrow">${progress?.completedAt ? 'All done' : 'When you are ready'}</p>
            <h2>${progress?.completedAt ? 'You finished this material!' : 'Finished all the questions?'}</h2>
            <p>${progress?.completedAt ? 'Your teacher can see your answers and your score. Lovely work.' : 'Your answers save as you go. You can come back and finish later — there is no timer.'}</p>
          </div>
          ${progress?.completedAt
            ? `<div class="lib-score-badge"><strong>${stats.score}/${stats.scoreTotal}</strong><span>auto-marked</span></div>`
            : `<button class="btn btn-primary" type="button" data-lib-action="complete-material" ${view.student.completing ? 'disabled' : ''}>${view.student.completing ? 'Saving…' : `Finish this material ${icon('check')}`}</button>`}
        </div>
      </section>`;
  }

  function renderExercise(material, exercise, index, progress) {
    const saved = progress?.answers?.[exercise.id];
    const retrying = view.student.retry[exercise.id];
    const answered = saved && !retrying;
    const draft = view.student.draft[exercise.id];
    const saving = view.student.savingExercise === exercise.id;
    const tierInfo = TIER_META[Number(exercise.tier)] || null;
    const hasCnSupport = Boolean(exercise.zhSupport && exercise.zhSupport.trim());
    const cnVisible = Boolean(view.student.cnOpen[exercise.id]);
    const cnUsed = Boolean((progress?.chineseSupportIds || []).includes(exercise.id));
    let body = '';
    if (exercise.kind === 'choice') {
      const selected = answered ? Number(saved.value) : draft;
      body = `<div class="lib-option-grid">${(exercise.options || []).map((option, optionIndex) => {
        const isCorrect = answered && optionIndex === Number(exercise.answer);
        const isWrong = answered && selected === optionIndex && optionIndex !== Number(exercise.answer);
        return `<button class="lib-option${selected === optionIndex ? ' is-selected' : ''}${isCorrect ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}" type="button" data-lib-action="choose-exercise" data-ex-id="${esc(exercise.id)}" data-value="${optionIndex}" ${answered || saving ? 'disabled' : ''}>
          <span class="lib-option-letter">${String.fromCharCode(65 + optionIndex)}</span>
          <span>${esc(option)}</span>
          ${isCorrect ? `<span class="lib-option-mark">${icon('check')}</span>` : ''}
          ${isWrong ? `<span class="lib-option-mark wrong">${icon('close')}</span>` : ''}
        </button>`;
      }).join('')}</div>`;
    } else if (exercise.kind === 'fill') {
      body = `<label class="lib-answer-label">Your answer
        <input class="lib-answer-input" type="text" data-ex-input="${esc(exercise.id)}" value="${esc(answered ? saved.value : draft || '')}" ${answered ? 'disabled' : ''} />
      </label>`;
    } else {
      body = `<label class="lib-answer-label">Write your answer
        <textarea class="lib-answer-input" rows="3" data-ex-input="${esc(exercise.id)}" ${answered ? 'disabled' : ''}>${esc(answered ? saved.value : draft || '')}</textarea>
      </label>`;
    }

    let feedback = '';
    if (answered) {
      if (exercise.kind === 'qa') {
        feedback = `<div class="lib-feedback is-saved">${icon('check')}<div><strong>Answer saved.</strong><p>Here is a sample answer: <span>${esc(exercise.answer)}</span></p>${exercise.explanation ? `<p>${esc(exercise.explanation)}</p>` : ''}</div></div>`;
      } else if (saved.correct) {
        feedback = `<div class="lib-feedback is-correct">${icon('check')}<div><strong>Yes! That’s right.</strong><p>${esc(exercise.explanation || 'Lovely work.')}</p></div></div>`;
      } else {
        feedback = `<div class="lib-feedback is-wrong">${icon('heart')}<div><strong>Good try. Let’s look together.</strong><p>${esc(exercise.explanation || '')}</p><p class="lib-answer-reveal">The answer: <strong>${esc(exerciseAnswerText(exercise))}</strong></p></div></div>`;
      }
    } else if (exercise.kind === 'qa') {
      feedback = `<p class="lib-hint">${icon('heart')} Write in your own words. There is no single right answer.</p>`;
    } else if (exercise.hint) {
      feedback = `<p class="lib-hint">${icon('sparkle')} ${esc(exercise.hint)}</p>`;
    }

    return `
      <article class="lib-exercise${answered ? ' is-answered' : ''}" data-ex-card="${esc(exercise.id)}">
        <div class="lib-exercise-top">
          <span class="lib-exercise-number">${index + 1}</span>
          ${tierInfo ? `<span class="lib-tier-badge ${tierInfo.className}">${esc(tierInfo.label)}</span>` : ''}
          <span class="lib-exercise-kind">${EXERCISE_LABELS[exercise.kind] || 'Question'}</span>
          ${hasCnSupport ? `<button class="lib-cn-toggle${cnVisible ? ' is-open' : ''}" type="button" data-lib-action="toggle-cn-support" data-ex-id="${esc(exercise.id)}" aria-expanded="${cnVisible}">${cnVisible ? 'Hide 中文' : '中文辅助'}</button>` : ''}
          ${answered && exercise.kind !== 'qa' ? (saved.correct ? `<span class="lib-exercise-state is-correct">${icon('check')} Correct</span>` : `<span class="lib-exercise-state is-wrong">${icon('close')} Not quite</span>`) : ''}
        </div>
        <h3>${esc(exercise.prompt)}</h3>
        ${hasCnSupport && cnVisible ? `<div class="lib-cn-support-box" role="note"><strong>中文辅助${cnUsed ? '' : ''}</strong><p>${esc(exercise.zhSupport)}</p></div>` : ''}
        ${body}
        ${feedback}
        <div class="lib-exercise-actions">
          ${answered
            ? `<button class="btn btn-ghost btn-small" type="button" data-lib-action="retry-exercise" data-ex-id="${esc(exercise.id)}">${icon('refresh')} Try again</button>`
            : `<button class="btn btn-primary btn-small" type="button" data-lib-action="check-exercise" data-ex-id="${esc(exercise.id)}" ${saving ? 'disabled' : ''}>${saving ? 'Saving…' : `Check my answer ${icon('check')}`}</button>`}
        </div>
      </article>`;
  }

  /* ================================================================ */
  /*  Lesson supplementary panel                                        */
  /* ================================================================ */

  function renderLessonExtras(unit) {
    if (!state.student) return '';
    ensureStudentCatalog();
    const catalog = view.student.catalog;
    if (!catalog) {
      return `<section class="lesson-extras lesson-extras-loading"><div class="lib-inline-loading"><span class="button-spinner"></span> Looking for extra materials for this lesson…</div></section>`;
    }
    const linked = catalog.materials.filter((material) => material.nceUnitId === unit.id);
    if (!linked.length) return '';
    return `
      <section class="lesson-extras" aria-labelledby="lesson-extras-heading">
        <div class="lesson-extras-head">
          <div>
            <p class="eyebrow">From your teacher</p>
            <h2 id="lesson-extras-heading">More for this lesson</h2>
            <p>Extra materials your teacher linked to this NCE unit.</p>
          </div>
          <a class="text-link" href="#/library">${icon('library')} All extended materials</a>
        </div>
        <div class="lesson-extras-grid">
          ${linked.map((material) => {
            const stats = progressStats(material, catalog.progress?.[material.id]);
            const meta = typeMeta(material.type);
            return `<a class="lesson-extra-card" href="#/library/${esc(material.id)}">
              <span class="lib-type-badge type-${esc(material.type)}">${meta.emoji} ${esc(meta.label)}</span>
              <strong>${esc(material.title)}</strong>
              <span>${esc(material.summary || material.topic || '')}</span>
              <span class="lesson-extra-foot">${stats.completed ? `${icon('checkCircle')} Finished` : stats.label} ${icon('arrowRight')}</span>
            </a>`;
          }).join('')}
        </div>
      </section>`;
  }

  /* ================================================================ */
  /*  Teacher data + page                                              */
  /* ================================================================ */

  async function ensureTeacherLibrary(force = false) {
    if (!teacherAuthed()) return;
    const authKey = teacherAuthKey();
    if (view.teacher.data && view.teacher.authKey && view.teacher.authKey !== authKey) {
      view.teacher.data = null;
      view.teacher.authKey = null;
    }
    if (view.teacher.loading) return;
    if (view.teacher.data && !force) return;
    view.teacher.loading = true;
    view.teacher.error = '';
    try {
      const data = await api('/api/teacher/library', teacherAuthOptions());
      view.teacher.data = data;
      view.teacher.authKey = authKey;
      view.teacher.loading = false;
      rerender({ keepScroll: true });
    } catch (error) {
      view.teacher.loading = false;
      view.teacher.error = error.message || 'Could not load the material library.';
      if (error.status === 401) {
        view.teacher.data = null;
        deps.teacherLogout?.();
        return;
      }
      rerender({ keepScroll: true });
    }
  }

  async function reloadTeacher() {
    view.teacher.data = null;
    await ensureTeacherLibrary(true);
  }

  function teacherShell(body) {
    return `
      <div class="teacher-page">
        <header class="site-header teacher-header">
          <div class="header-inner">
            ${deps.brandBlock()}
            <div class="teacher-header-actions">
              <span class="teacher-chip">${icon('library')} Material library</span>
              <span class="class-pill hide-small">${icon('users')} ${esc(state.teacher?.account?.displayName || 'Teacher')}</span>
              <a class="text-link hide-small" href="#/teacher">${icon('chart')} Dashboard</a>
              <a class="text-link hide-small" href="#/">${icon('home')} Pupil app</a>
              <button class="icon-button" type="button" data-lib-action="teacher-logout" aria-label="Log out of teacher space">${icon('logout')}</button>
            </div>
          </div>
        </header>
        <main id="main" class="teacher-main container">${body}</main>
      </div>`;
  }

  function renderTeacher() {
    if (!teacherAuthed()) return '';
    ensureTeacherLibrary();
    if (!view.teacher.data) {
      return teacherShell(`
        <section class="lib-loading-card">
          <div class="loading-pip">${deps.pipSvg('pip-small')}</div>
          <h2>${view.teacher.loading ? 'Opening your material shelf…' : 'The shelf could not be opened'}</h2>
          <p>${esc(view.teacher.error || 'Gathering folders, materials and learner progress.')}</p>
          ${view.teacher.error ? `<button class="btn btn-soft" type="button" data-lib-action="teacher-retry">${icon('refresh')} Try again</button>` : ''}
        </section>
      `);
    }
    const data = view.teacher.data;
    const tabs = [
      { id: 'materials', label: 'Materials', icon: 'library' },
      { id: 'folders', label: 'Folders', icon: 'folder' },
      { id: 'progress', label: 'Progress', icon: 'chart' },
    ];
    return teacherShell(`
      <section class="lib-teacher-intro">
        <div>
          <p class="eyebrow">Beyond the built-in course</p>
          <h1>Custom material library</h1>
          <p>Add your own textbooks, worksheets, readings, words, grammar notes and exercises. Nothing here changes the original New Concept English lessons.</p>
        </div>
        <div class="lib-teacher-actions">
          <button class="btn btn-soft btn-small" type="button" data-lib-action="new-folder">${icon('folder')} New folder</button>
          <button class="btn btn-soft btn-small" type="button" data-lib-action="import-markdown">${icon('edit')} Import Markdown</button>
          <button class="btn btn-soft btn-small" type="button" data-lib-action="upload">${icon('upload')} Upload files</button>
          <button class="btn btn-primary btn-small" type="button" data-lib-action="new-material">${icon('plus')} New material</button>
        </div>
      </section>

      <section class="lib-teacher-kpis" aria-label="Library overview">
        <article class="kpi-card kpi-sky"><span class="kpi-icon">${icon('library')}</span><span class="kpi-label">Materials</span><strong>${data.stats.materials}</strong><span class="kpi-note">${data.stats.published} published to learners</span></article>
        <article class="kpi-card kpi-mint"><span class="kpi-icon">${icon('checkCircle')}</span><span class="kpi-label">Completion</span><strong>${data.stats.completionRate}<span class="kpi-denominator">%</span></strong><span class="kpi-note">${data.stats.completed} finished assignments</span></article>
        <article class="kpi-card kpi-sun"><span class="kpi-icon">${icon('folder')}</span><span class="kpi-label">Folders</span><strong>${data.stats.folders}</strong><span class="kpi-note">${data.stats.drafts} draft material${data.stats.drafts === 1 ? '' : 's'}</span></article>
        <article class="kpi-card kpi-rose"><span class="kpi-icon">${icon('eye')}</span><span class="kpi-label">Learner opens</span><strong>${data.stats.opened}</strong><span class="kpi-note">Across all assigned materials</span></article>
      </section>

      <nav class="teacher-section-tabs" aria-label="Material library sections">
        ${tabs.map((tab) => `<button class="teacher-section-tab${view.teacher.tab === tab.id ? ' is-active' : ''}" type="button" data-lib-action="teacher-tab" data-tab="${tab.id}">${icon(tab.icon)} ${tab.label}</button>`).join('')}
        <span class="lib-teacher-generated">${icon('clock')} Updated ${esc(new Date(data.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</span>
      </nav>

      ${view.teacher.tab === 'materials' ? teacherMaterialsView(data) : view.teacher.tab === 'folders' ? teacherFoldersView(data) : teacherProgressView(data)}
    `);
  }

  function teacherMaterialsView(data) {
    const folders = data.folders;
    const query = view.teacher.query.trim().toLowerCase();
    const materials = data.materials.filter((material) => {
      if (view.teacher.folderId === 'none' && material.folderId) return false;
      if (view.teacher.folderId !== 'all' && view.teacher.folderId !== 'none' && material.folderId !== view.teacher.folderId) return false;
      if (view.teacher.status !== 'all' && material.status !== view.teacher.status) return false;
      if (view.teacher.type !== 'all' && material.type !== view.teacher.type) return false;
      if (!query) return true;
      return [material.title, material.summary, material.topic, material.type, material.level, material.nceUnitId]
        .join(' ').toLowerCase().includes(query);
    });
    const counts = {
      all: data.materials.length,
      published: data.materials.filter((material) => material.status === 'published').length,
      draft: data.materials.filter((material) => material.status === 'draft').length,
      archived: data.materials.filter((material) => material.status === 'archived').length,
    };
    const folderChips = [
      `<button class="lib-folder-chip${view.teacher.folderId === 'all' ? ' is-active' : ''}" type="button" data-lib-action="teacher-folder" data-folder="all">${icon('grid')} All materials <span>${counts.all}</span></button>`,
      ...folders.map((folder) => `<button class="lib-folder-chip${view.teacher.folderId === folder.id ? ' is-active' : ''}" type="button" data-lib-action="teacher-folder" data-folder="${esc(folder.id)}"><span class="folder-dot color-${esc(folder.color || 'mint')}"></span>${esc(folder.name)} <span>${folder.materialCount}</span></button>`),
      `<button class="lib-folder-chip${view.teacher.folderId === 'none' ? ' is-active' : ''}" type="button" data-lib-action="teacher-folder" data-folder="none">${icon('file')} Unfiled <span>${data.materials.filter((material) => !material.folderId).length}</span></button>`,
    ].join('');

    return `
      <div class="lib-manage-layout">
        <aside class="lib-folder-side">
          <div class="lib-side-heading">${icon('folder')} Folders</div>
          <div class="lib-folder-list">${folderChips}</div>
          <button class="lib-side-add" type="button" data-lib-action="new-folder">${icon('plus')} New folder</button>
          <div class="lib-side-note">${icon('heart')} Drag-free and simple: choose a folder, then upload or create.</div>
        </aside>
        <section class="lib-manage-main">
          <div class="lib-manage-toolbar">
            <label class="search-box lib-search">
              ${icon('search')}
              <span class="sr-only">Search materials</span>
              <input id="lib-teacher-search" type="search" placeholder="Search title, topic or level…" value="${esc(view.teacher.query)}" />
            </label>
            <div class="lib-status-chips" role="group" aria-label="Filter by status">
              ${[['all', 'All'], ['published', 'Published'], ['draft', 'Drafts'], ['archived', 'Archived']].map(([id, label]) => `<button class="filter-chip${view.teacher.status === id ? ' is-active' : ''}" type="button" data-lib-action="teacher-status" data-status="${id}">${label} ${counts[id] ?? ''}</button>`).join('')}
            </div>
            <label class="lib-select"><span class="sr-only">Filter by type</span>
              <select id="lib-teacher-type">
                <option value="all">All types</option>
                ${TYPE_ORDER.map((type) => `<option value="${type}"${view.teacher.type === type ? ' selected' : ''}>${TYPE_META[type].label}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="lib-manage-count"><span id="lib-manage-count">${materials.length} material${materials.length === 1 ? '' : 's'}</span><button class="btn btn-ghost btn-small" type="button" data-lib-action="upload">${icon('upload')} Bulk upload</button></div>
          <div class="lib-manage-list" id="lib-manage-list">
            ${materials.length ? materials.map((material) => teacherMaterialRow(material, data)).join('') : `<div class="lib-empty-inline">${icon('folder')} No materials here yet. <button class="text-button" type="button" data-lib-action="upload">Upload files</button> or <button class="text-button" type="button" data-lib-action="new-material">create one</button>.</div>`}
          </div>
        </section>
      </div>`;
  }

  function teacherMaterialRow(material, data) {
    const stat = data.materialStats[material.id] || { assigned: 0, opened: 0, completed: 0, completionRate: 0, avgScore: null };
    const meta = typeMeta(material.type);
    const folder = data.folders.find((item) => item.id === material.folderId);
    const unit = material.nceUnitId ? getUnit(material.nceUnitId) : null;
    const assignLabel = material.assign?.mode === 'class'
      ? 'All classes'
      : material.assign?.mode === 'classes'
        ? (material.assign.classCodes?.length ? `Classes: ${material.assign.classCodes.join(', ')}` : 'Not assigned')
        : material.assign?.studentIds?.length
          ? `${material.assign.studentIds.length} selected learner${material.assign.studentIds.length === 1 ? '' : 's'}`
          : 'Not assigned';
    return `
      <article class="lib-manage-row" data-lib-search="${esc([material.title, material.summary, material.topic, material.type, material.level, folder?.name, unit?.title].join(' ').toLowerCase())}" data-status="${esc(material.status)}" data-type="${esc(material.type)}">
        <div class="lib-manage-identity">
          <span class="lib-manage-emoji type-${esc(material.type)}">${meta.emoji}</span>
          <div class="lib-manage-copy">
            <div class="lib-manage-title-row">
              <strong>${esc(material.title)}</strong>
              <span class="lib-status-pill ${statusClass(material.status)}">${statusLabel(material.status)}</span>
            </div>
            <div class="lib-manage-meta">
              <span>${esc(meta.label)}</span><span>${esc(material.level)}</span>${material.topic ? `<span>${esc(material.topic)}</span>` : ''}${folder ? `<span>${icon('folder')} ${esc(folder.name)}</span>` : ''}${unit ? `<span>${icon('book')} ${esc(unit.lessonLabel)}</span>` : ''}
            </div>
            <div class="lib-manage-sub">
              <span>${icon('users')} ${esc(assignLabel)}</span>
              ${(material.attachments || []).length ? `<span>${icon('file')} ${material.attachments.length} file${material.attachments.length === 1 ? '' : 's'}</span>` : ''}
              ${(material.content?.exercises || []).length ? `<span>${icon('edit')} ${material.content.exercises.length} question${material.content.exercises.length === 1 ? '' : 's'}</span>` : ''}
              <span>${icon('clock')} ${esc(new Date(material.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</span>
            </div>
          </div>
        </div>
        <div class="lib-manage-progress">
          <div class="lib-manage-stat"><strong>${stat.opened}/${stat.assigned}</strong><span>opened</span></div>
          <div class="lib-manage-stat"><strong>${stat.completed}/${stat.assigned}</strong><span>finished</span></div>
          <div class="progress-track small"><span style="width:${stat.completionRate}%"></span></div>
          <span class="lib-manage-rate">${stat.completionRate}% complete</span>
        </div>
        <div class="lib-manage-actions">
          <button class="lib-icon-btn" type="button" data-lib-action="preview-material" data-id="${esc(material.id)}" title="Preview" aria-label="Preview ${esc(material.title)}">${icon('eye')}</button>
          <button class="lib-icon-btn" type="button" data-lib-action="edit-material" data-id="${esc(material.id)}" title="Edit" aria-label="Edit ${esc(material.title)}">${icon('edit')}</button>
          <button class="lib-icon-btn" type="button" data-lib-action="duplicate-material" data-id="${esc(material.id)}" title="Copy" aria-label="Copy ${esc(material.title)}">${icon('copy')}</button>
          <button class="lib-icon-btn" type="button" data-lib-action="assign-material" data-id="${esc(material.id)}" title="Assign" aria-label="Assign ${esc(material.title)}">${icon('users')}</button>
          ${material.status === 'published'
            ? `<button class="lib-icon-btn" type="button" data-lib-action="set-status" data-id="${esc(material.id)}" data-status="draft" title="Unpublish" aria-label="Unpublish ${esc(material.title)}">${icon('lock')}</button>`
            : `<button class="lib-icon-btn" type="button" data-lib-action="set-status" data-id="${esc(material.id)}" data-status="published" title="Publish" aria-label="Publish ${esc(material.title)}">${icon('upload')}</button>`}
          ${material.status === 'archived'
            ? `<button class="lib-icon-btn" type="button" data-lib-action="set-status" data-id="${esc(material.id)}" data-status="draft" title="Restore" aria-label="Restore ${esc(material.title)}">${icon('refresh')}</button>`
            : `<button class="lib-icon-btn" type="button" data-lib-action="set-status" data-id="${esc(material.id)}" data-status="archived" title="Archive" aria-label="Archive ${esc(material.title)}">${icon('archive')}</button>`}
          <button class="lib-icon-btn danger" type="button" data-lib-action="delete-material" data-id="${esc(material.id)}" title="Delete" aria-label="Delete ${esc(material.title)}">${icon('trash')}</button>
        </div>
      </article>`;
  }

  function teacherFoldersView(data) {
    return `
      <div class="lib-folders-layout">
        <section class="panel lib-folder-editor">
          <div class="panel-header compact"><div><p class="eyebrow">Organise</p><h2>New folder</h2></div></div>
          <form id="lib-folder-form" class="lib-form">
            <div class="lib-field"><label for="lib-folder-name">Folder name</label><input id="lib-folder-name" name="name" type="text" maxlength="80" required placeholder="e.g. Term 2 reading" /></div>
            <div class="lib-field"><label for="lib-folder-desc">A short description <span class="optional">(optional)</span></label><input id="lib-folder-desc" name="description" type="text" maxlength="400" placeholder="What goes in this folder?" /></div>
            <div class="lib-field"><label for="lib-folder-color">Colour</label><select id="lib-folder-color" name="color">${FOLDER_COLORS.map((color) => `<option value="${color}">${color[0].toUpperCase() + color.slice(1)}</option>`).join('')}</select></div>
            <button class="btn btn-primary" type="submit">${icon('plus')} Create folder</button>
          </form>
        </section>
        <section class="panel lib-folder-cards-panel">
          <div class="panel-header compact"><div><p class="eyebrow">Your shelves</p><h2>Folders</h2></div><span class="panel-count">${data.folders.length}</span></div>
          <div class="lib-folder-cards">
            ${data.folders.map((folder) => `
              <article class="lib-folder-card color-${esc(folder.color || 'mint')}">
                <span class="lib-folder-card-icon">${icon('folder')}</span>
                <div><strong>${esc(folder.name)}</strong><span>${esc(folder.description || 'No description yet.')}</span><small>${folder.materialCount} material${folder.materialCount === 1 ? '' : 's'}</small></div>
                <div class="lib-folder-card-actions">
                  <button class="lib-icon-btn" type="button" data-lib-action="edit-folder" data-id="${esc(folder.id)}" title="Edit folder" aria-label="Edit ${esc(folder.name)}">${icon('edit')}</button>
                  <button class="lib-icon-btn danger" type="button" data-lib-action="delete-folder" data-id="${esc(folder.id)}" title="Delete folder" aria-label="Delete ${esc(folder.name)}">${icon('trash')}</button>
                </div>
              </article>`).join('') || `<div class="lib-empty-inline">${icon('folder')} No folders yet. Create your first shelf on the left.</div>`}
          </div>
        </section>
      </div>`;
  }

  function teacherProgressView(data) {
    const rows = data.materials.filter((material) => material.status !== 'archived');
    const learnerTotals = {};
    data.students.forEach((student) => {
      learnerTotals[student.id] = { ...student, assigned: 0, opened: 0, completed: 0 };
    });
    rows.forEach((material) => {
      const stat = data.materialStats[material.id];
      stat.learners.forEach((learner) => {
        const total = learnerTotals[learner.id];
        if (!total) return;
        total.assigned += 1;
        if (learner.opened) total.opened += 1;
        if (learner.completed) total.completed += 1;
      });
    });
    const learners = Object.values(learnerTotals).sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name));
    return `
      <div class="lib-progress-layout">
        <section class="panel lib-progress-panel">
          <div class="panel-header">
            <div><p class="eyebrow">Who opened what</p><h2>Material progress</h2></div>
            <a class="btn btn-soft btn-small" href="/api/teacher/library/export.csv?${teacherFileAuth()}">${icon('download')} Export progress CSV</a>
          </div>
          <div class="lib-progress-list">
            ${rows.length ? rows.map((material) => {
              const stat = data.materialStats[material.id];
              return `<button class="lib-progress-row" type="button" data-lib-action="progress-material" data-id="${esc(material.id)}">
                <span class="lib-progress-identity"><span class="lib-manage-emoji type-${esc(material.type)}">${typeMeta(material.type).emoji}</span><span><strong>${esc(material.title)}</strong><span>${statusLabel(material.status)} · ${stat.assigned} assigned</span></span></span>
                <span class="lib-progress-metric"><strong>${stat.opened}/${stat.assigned}</strong><span>opened</span></span>
                <span class="lib-progress-metric"><strong>${stat.completed}/${stat.assigned}</strong><span>finished</span></span>
                <span class="lib-progress-bar"><span class="progress-track small"><span style="width:${stat.completionRate}%"></span></span><small>${stat.completionRate}%</small></span>
                <span class="learner-arrow">${icon('chevron')}</span>
              </button>`;
            }).join('') : `<div class="lib-empty-inline">${icon('chart')} Progress will appear once you publish materials to learners.</div>`}
          </div>
        </section>
        <section class="panel lib-learner-progress-panel">
          <div class="panel-header compact"><div><p class="eyebrow">By learner</p><h2>Finished materials</h2></div></div>
          <div class="lib-learner-progress-list">
            ${learners.map((learner) => {
              const avatar = getAvatar(learner.avatar);
              return `<div class="lib-learner-progress-row">
                <span class="avatar-bubble small" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
                <span class="lib-learner-progress-copy"><strong>${esc(learner.name)}</strong><span>${learner.completed} of ${learner.assigned} finished · ${learner.opened} opened</span></span>
                <span class="progress-track small"><span style="width:${learner.assigned ? Math.round((learner.completed / learner.assigned) * 100) : 0}%"></span></span>
              </div>`;
            }).join('') || `<p class="muted">No learners have joined yet.</p>`}
          </div>
        </section>
      </div>`;
  }

  /* ================================================================ */
  /*  Editor                                                           */
  /* ================================================================ */

  function blankMaterial() {
    return {
      id: null,
      title: '',
      summary: '',
      type: 'reading',
      level: 'A1',
      topic: '',
      folderId: view.teacher.data?.folders?.[0]?.id || null,
      nceUnitId: null,
      status: 'draft',
      assign: { mode: 'class', studentIds: [] },
      content: { intro: '', blocks: [], exercises: [] },
      attachments: [],
    };
  }

  async function ensureEditor(id) {
    const key = id || 'new';
    if (view.editor.key === key) return;
    view.editor.key = key;
    view.editor.loading = true;
    view.editor.error = '';
    view.editor.material = null;
    rerender({ keepScroll: false });
    if (!view.teacher.data) await ensureTeacherLibrary();
    if (!view.teacher.data) {
      view.editor.loading = false;
      view.editor.error = view.teacher.error || 'Could not load the library.';
      rerender();
      return;
    }
    if (id) {
      const source = view.teacher.data.materials.find((material) => material.id === id);
      if (!source) {
        view.editor.loading = false;
        view.editor.error = 'That material was not found.';
        rerender();
        return;
      }
      view.editor.material = structuredClone(source);
    } else {
      view.editor.material = blankMaterial();
    }
    view.editor.loading = false;
    rerender({ keepScroll: false });
  }

  function renderEditor(id) {
    if (!teacherAuthed()) return '';
    ensureEditor(id);
    if (view.editor.loading || !view.editor.material) {
      return teacherShell(`
        <div class="lib-reader-topline"><a class="text-link" href="#/teacher/library">${icon('arrowLeft')} Material library</a></div>
        ${view.editor.error
          ? emptyCard('The editor could not open', view.editor.error, '<a class="btn btn-soft" href="#/teacher/library">Back to library</a>')
          : loadingCard('Opening the editor…', 'Getting your material ready.')}
      `);
    }
    const material = view.editor.material;
    const isNew = !material.id;
    const folders = view.teacher.data?.folders || [];
    return teacherShell(`
      <div class="lib-reader-topline">
        <a class="text-link" href="#/teacher/library">${icon('arrowLeft')} Material library</a>
        <span class="lib-editor-mode">${isNew ? 'New material' : `Editing · ${esc(material.title || 'Untitled')}`}</span>
      </div>
      <form id="lib-editor-form" class="lib-editor" data-id="${esc(material.id || '')}">
        <section class="panel lib-editor-section">
          <div class="panel-header compact"><div><p class="eyebrow">Step 1</p><h2>Basics</h2></div><span class="lib-status-pill ${statusClass(material.status)}">${statusLabel(material.status)}</span></div>
          <div class="lib-form-grid">
            <div class="lib-field lib-span-2"><label for="lib-edit-title">Title</label><input id="lib-edit-title" type="text" maxlength="160" required value="${esc(material.title)}" data-lib-field="title" placeholder="e.g. At the Market" /></div>
            <div class="lib-field lib-span-2"><label for="lib-edit-summary">Short description</label><textarea id="lib-edit-summary" rows="2" maxlength="800" data-lib-field="summary" placeholder="A sentence to help learners choose.">${esc(material.summary)}</textarea></div>
            <div class="lib-field"><label for="lib-edit-type">Material type</label><select id="lib-edit-type" data-lib-field="type">${listTypeOptions(material.type)}</select></div>
            <div class="lib-field"><label for="lib-edit-level">Level</label><select id="lib-edit-level" data-lib-field="level">${listLevelOptions(material.level)}</select></div>
            <div class="lib-field"><label for="lib-edit-topic">Topic</label><input id="lib-edit-topic" type="text" maxlength="120" value="${esc(material.topic)}" data-lib-field="topic" placeholder="e.g. Shopping" /></div>
            <div class="lib-field"><label for="lib-edit-folder">Folder</label><select id="lib-edit-folder" data-lib-field="folderId"><option value="">Unfiled</option>${folders.map((folder) => `<option value="${esc(folder.id)}"${material.folderId === folder.id ? ' selected' : ''}>${esc(folder.name)}</option>`).join('')}</select></div>
            <div class="lib-field"><label for="lib-edit-unit">Link to an NCE unit <span class="optional">(optional)</span></label><select id="lib-edit-unit" data-lib-field="nceUnitId"><option value="">Not linked</option>${COURSE.map((unit) => `<option value="${esc(unit.id)}"${material.nceUnitId === unit.id ? ' selected' : ''}>${esc(unit.lessonLabel)} · ${esc(unit.title)}</option>`).join('')}</select></div>
            <div class="lib-field"><label for="lib-edit-status">Visibility</label><select id="lib-edit-status" data-lib-field="status"><option value="draft"${material.status === 'draft' ? ' selected' : ''}>Draft — teacher only</option><option value="published"${material.status === 'published' ? ' selected' : ''}>Published — learners can see it</option><option value="archived"${material.status === 'archived' ? ' selected' : ''}>Archived</option></select></div>
            <div class="lib-field lib-span-2"><label for="lib-edit-intro">Introduction <span class="optional">(optional)</span></label><textarea id="lib-edit-intro" rows="2" data-lib-field="content.intro" placeholder="A friendly introduction shown at the top of the material.">${esc(material.content?.intro || '')}</textarea></div>
          </div>
        </section>

        <section class="panel lib-editor-section">
          <div class="panel-header compact">
            <div><p class="eyebrow">Step 2</p><h2>Content</h2><p class="lib-panel-note">Mix text, reading passages, vocabulary and grammar notes.</p></div>
            <div class="lib-add-row">
              ${Object.keys(BLOCK_LABELS).map((type) => `<button class="btn btn-ghost btn-small" type="button" data-lib-action="add-block" data-type="${type}">${icon('plus')} ${BLOCK_LABELS[type]}</button>`).join('')}
            </div>
          </div>
          <div class="lib-editor-blocks">
            ${(material.content?.blocks || []).length ? material.content.blocks.map((block, index) => renderBlockEditor(block, index)).join('') : `<div class="lib-empty-inline">${icon('book')} No content yet. Add a block above, or upload a PDF and keep the online content empty.</div>`}
          </div>
        </section>

        <section class="panel lib-editor-section">
          <div class="panel-header compact">
            <div><p class="eyebrow">Step 3</p><h2>Exercises</h2><p class="lib-panel-note">Multiple choice and fill-in-the-blank are auto-marked. Q&A saves the learner’s writing and shows a sample answer.</p></div>
            <div class="lib-add-row">
              ${Object.keys(EXERCISE_LABELS).map((kind) => `<button class="btn btn-ghost btn-small" type="button" data-lib-action="add-exercise" data-kind="${kind}">${icon('plus')} ${EXERCISE_LABELS[kind]}</button>`).join('')}
            </div>
          </div>
          <div class="lib-editor-exercises">
            ${(material.content?.exercises || []).length ? material.content.exercises.map((exercise, index) => renderExerciseEditor(exercise, index)).join('') : `<div class="lib-empty-inline">${icon('edit')} No exercises yet. You can publish a reading with no questions, or add some above.</div>`}
          </div>
        </section>

        <section class="panel lib-editor-section">
          <div class="panel-header compact"><div><p class="eyebrow">Optional</p><h2>Files</h2><p class="lib-panel-note">PDF, Word, image, MP3 or short video files attached to this material.</p></div></div>
          ${material.id ? `
            <div class="lib-editor-files">
              ${(material.attachments || []).length ? material.attachments.map((attachment) => `
                <div class="lib-editor-file">
                  <span class="lib-file-icon">${icon(attachmentIcon(attachment.kind))}</span>
                  <div><strong>${esc(attachment.name)}</strong><span>${formatBytes(attachment.size)}</span></div>
                  <button class="lib-icon-btn danger" type="button" data-lib-action="remove-attachment" data-id="${esc(attachment.id)}" title="Remove file" aria-label="Remove ${esc(attachment.name)}">${icon('trash')}</button>
                </div>`).join('') : `<p class="muted">No files attached yet.</p>`}
            </div>
            <label class="lib-inline-upload">
              <input id="lib-editor-attach" type="file" multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp,.mp3,.m4a,.wav,.mp4,.webm,.mov,.txt,.md" />
              <span>${icon('upload')} Add files to this material</span>
            </label>
          ` : `<p class="lib-new-file-note">${icon('heart')} Save this material first, then add files from the editor.</p>`}
        </section>

        ${view.editor.error ? `<div class="form-error" role="alert">${icon('sparkle')} ${esc(view.editor.error)}</div>` : ''}

        <div class="lib-editor-footer">
          <button class="btn btn-ghost" type="button" data-lib-action="cancel-editor">Cancel</button>
          <button class="btn btn-soft" type="button" data-lib-action="preview-editor">${icon('eye')} Preview</button>
          <button class="btn btn-primary" type="submit" ${view.editor.saving ? 'disabled' : ''}>${view.editor.saving ? '<span class="button-spinner"></span> Saving…' : `${icon('check')} Save material`}</button>
        </div>
      </form>
    `);
  }

  function renderBlockEditor(block, index) {
    let fields = '';
    if (block.type === 'heading') {
      fields = `<div class="lib-field"><label>Heading text</label><input type="text" value="${esc(block.text)}" data-block-index="${index}" data-block-field="text" /></div>`;
    } else if (block.type === 'text' || block.type === 'note') {
      fields = `<div class="lib-field"><label>${block.type === 'note' ? 'Note' : 'Text'}</label><textarea rows="4" data-block-index="${index}" data-block-field="text">${esc(block.text)}</textarea></div>`;
    } else if (block.type === 'passage') {
      fields = `<div class="lib-field"><label>Passage title</label><input type="text" value="${esc(block.title || '')}" data-block-index="${index}" data-block-field="title" /></div>
        <div class="lib-field"><label>Passage text</label><textarea rows="7" data-block-index="${index}" data-block-field="text">${esc(block.text)}</textarea></div>`;
    } else if (block.type === 'vocab') {
      fields = `<div class="lib-field"><label>List title</label><input type="text" value="${esc(block.title || '')}" data-block-index="${index}" data-block-field="title" /></div>
        <div class="lib-field"><label>One word per line: word | meaning | example</label><textarea rows="6" data-block-index="${index}" data-block-field="vocab">${esc(vocabToText(block.items))}</textarea></div>`;
    } else if (block.type === 'grammar') {
      fields = `<div class="lib-field"><label>Grammar title</label><input type="text" value="${esc(block.title || '')}" data-block-index="${index}" data-block-field="title" /></div>
        <div class="lib-field"><label>Explanation</label><textarea rows="4" data-block-index="${index}" data-block-field="text">${esc(block.text)}</textarea></div>
        <div class="lib-field"><label>Example sentences (one per line)</label><textarea rows="3" data-block-index="${index}" data-block-field="examples">${esc(arrayToLines(block.examples))}</textarea></div>`;
    }
    return `
      <article class="lib-block-editor">
        <div class="lib-block-editor-head">
          <span class="lib-block-kind">${BLOCK_LABELS[block.type] || 'Block'}</span>
          <div class="lib-block-controls">
            <button class="lib-icon-btn" type="button" data-lib-action="block-up" data-index="${index}" title="Move up" aria-label="Move block up" ${index === 0 ? 'disabled' : ''}>${icon('chevronUp')}</button>
            <button class="lib-icon-btn" type="button" data-lib-action="block-down" data-index="${index}" title="Move down" aria-label="Move block down">${icon('chevronDown')}</button>
            <button class="lib-icon-btn danger" type="button" data-lib-action="remove-block" data-index="${index}" title="Remove" aria-label="Remove block">${icon('trash')}</button>
          </div>
        </div>
        ${fields}
      </article>`;
  }

  function renderExerciseEditor(exercise, index) {
    return `
      <article class="lib-exercise-editor">
        <div class="lib-block-editor-head">
          <span class="lib-block-kind">${EXERCISE_LABELS[exercise.kind] || 'Question'}</span>
          <button class="lib-icon-btn danger" type="button" data-lib-action="remove-exercise" data-index="${index}" title="Remove" aria-label="Remove question">${icon('trash')}</button>
        </div>
        <div class="lib-field"><label>Question</label><textarea rows="2" data-ex-index="${index}" data-ex-field="prompt">${esc(exercise.prompt)}</textarea></div>
        ${exercise.kind === 'choice' ? `
          <div class="lib-form-grid lib-form-grid-tight">
            <div class="lib-field lib-span-2"><label>Options (one per line)</label><textarea rows="4" data-ex-index="${index}" data-ex-field="options">${esc(arrayToLines(exercise.options))}</textarea></div>
            <div class="lib-field"><label>Correct option number (1, 2, 3…)</label><input type="number" min="1" max="10" value="${Number(exercise.answer) + 1}" data-ex-index="${index}" data-ex-field="answer-number" /></div>
          </div>` : `
          <div class="lib-field"><label>${exercise.kind === 'fill' ? 'Correct answer (use | between alternatives)' : 'Sample answer'}</label><textarea rows="2" data-ex-index="${index}" data-ex-field="answer">${esc(exercise.answer)}</textarea></div>`}
        <div class="lib-form-grid lib-form-grid-tight">
          <div class="lib-field"><label>Explanation shown after answering</label><textarea rows="2" data-ex-index="${index}" data-ex-field="explanation">${esc(exercise.explanation)}</textarea></div>
          <div class="lib-field"><label>English hint <span class="optional">(optional)</span></label><input type="text" value="${esc(exercise.hint || '')}" data-ex-index="${index}" data-ex-field="hint" /></div>
          <div class="lib-field"><label>Difficulty tier <span class="optional">(optional)</span></label><select data-ex-index="${index}" data-ex-field="tier"><option value="" ${!exercise.tier ? 'selected' : ''}>No tier</option><option value="1" ${Number(exercise.tier) === 1 ? 'selected' : ''}>Tier 1 · Warm-up</option><option value="2" ${Number(exercise.tier) === 2 ? 'selected' : ''}>Tier 2 · Practice</option><option value="3" ${Number(exercise.tier) === 3 ? 'selected' : ''}>Tier 3 · Challenge</option></select></div>
          <div class="lib-field"><label>Chinese support <span class="optional">(hidden until learner clicks 中文辅助)</span></label><input type="text" value="${esc(exercise.zhSupport || '')}" data-ex-index="${index}" data-ex-field="zhSupport" placeholder="Optional Chinese explanation or hint" /></div>
        </div>
      </article>`;
  }

  /* ================================================================ */
  /*  Overlays                                                         */
  /* ================================================================ */

  function overlayRoot() {
    let root = document.querySelector('#library-overlay-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'library-overlay-root';
      document.body.appendChild(root);
    }
    return root;
  }

  function openOverlay(overlay) {
    view.overlay = overlay;
    renderLibraryOverlay();
  }

  function closeOverlay() {
    view.overlay = null;
    renderLibraryOverlay();
  }

  function renderLibraryOverlay() {
    const root = overlayRoot();
    if (!view.overlay) {
      root.innerHTML = '';
      document.body.classList.remove('lib-modal-open');
      const app = document.querySelector('#app');
      if (app) app.inert = false;
      return;
    }
    document.body.classList.add('lib-modal-open');
    const app = document.querySelector('#app');
    if (app) app.inert = true;
    const overlay = view.overlay;
    let content = '';
    if (overlay.type === 'upload') content = uploadOverlay(overlay);
    else if (overlay.type === 'import-markdown') content = importMarkdownOverlay();
    else if (overlay.type === 'assign') content = assignOverlay(overlay);
    else if (overlay.type === 'folder') content = folderOverlay(overlay);
    else if (overlay.type === 'preview') content = previewOverlay(overlay);
    else if (overlay.type === 'progress') content = progressOverlay(overlay);
    root.innerHTML = `<div class="modal-layer lib-modal-layer" data-lib-overlay>${content}</div>`;
    requestAnimationFrame(() => {
      const target = root.querySelector('[data-lib-autofocus]');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function modalHead(kicker, title, note) {
    return `
      <div class="lib-modal-head">
        <div><p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2>${note ? `<p>${esc(note)}</p>` : ''}</div>
        <button class="icon-button" type="button" data-lib-action="close-overlay" aria-label="Close" data-lib-autofocus>${icon('close')}</button>
      </div>`;
  }

  function importMarkdownOverlay() {
    const folders = view.teacher.data?.folders || [];
    const students = view.teacher.data?.students || [];
    const classes = view.teacher.data?.classes || state.classes || [];
    const defaultFolder = folders.find((f) => f.id === 'fld_grammar_micro')?.id || folders[0]?.id || '';
    return `
      <div class="lib-modal" role="dialog" aria-modal="true" aria-labelledby="lib-md-title" data-lib-stop>
        ${modalHead('Batch production', 'Import Markdown lessons', 'Paste 1 or multiple lessons from NotebookLM / Gemini (each starting with "# Title: ..."). Exercises, Tier 1–3 badges and per-question Chinese support are parsed automatically.')}
        <form id="lib-import-md-form" class="lib-form">
          <div class="lib-field">
            <label for="lib-md-input">Markdown content</label>
            <textarea id="lib-md-input" name="markdown" rows="10" required placeholder="# Title: 01 · Present Simple&#10;* Summary: ..."></textarea>
          </div>
          <div class="lib-form-grid">
            <div class="lib-field"><label for="lib-md-folder">Folder</label><select id="lib-md-folder" name="folderId"><option value="">Unfiled</option>${folders.map((folder) => `<option value="${esc(folder.id)}" ${folder.id === defaultFolder ? 'selected' : ''}>${esc(folder.name)}</option>`).join('')}</select></div>
            <div class="lib-field"><label for="lib-md-status">Visibility</label><select id="lib-md-status" name="status"><option value="draft">Draft — review before publishing</option><option value="published" selected>Published — learners can see it</option></select></div>
          </div>
          <label class="lib-check"><input type="checkbox" name="replaceExisting" checked /> Update existing lesson if a lesson with the same title already exists</label>
          <fieldset class="lib-assign-field">
            <legend>Who should see it?</legend>
            <label class="lib-radio"><input type="radio" name="assignMode" value="class" checked /> All classes</label>
            <label class="lib-radio"><input type="radio" name="assignMode" value="classes" /> Specific classes</label>
            <div class="lib-student-picker" data-lib-class-picker hidden>
              ${classes.map((cls) => `<label class="lib-check"><input type="checkbox" name="classCodes" value="${esc(cls.code)}" /> ${esc(cls.name)}</label>`).join('') || '<p class="muted">No classrooms configured.</p>'}
            </div>
            <label class="lib-radio"><input type="radio" name="assignMode" value="students" /> Selected learners</label>
            <div class="lib-student-picker" data-lib-student-picker hidden>
              ${students.map((student) => `<label class="lib-check"><input type="checkbox" name="studentIds" value="${esc(student.id)}" /> ${esc(student.name)}${student.classCode ? ` <small class="muted">(${esc(student.classCode)})</small>` : ''}</label>`).join('') || '<p class="muted">No learners yet.</p>'}
            </div>
          </fieldset>
          <div id="lib-md-error" class="form-error" role="alert" hidden></div>
          <div class="lib-modal-actions">
            <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Cancel</button>
            <button class="btn btn-primary" type="submit" id="lib-md-submit">${icon('check')} Import lessons</button>
          </div>
        </form>
      </div>`;
  }

  function uploadOverlay(overlay) {
    const data = view.teacher.data;
    const folders = data?.folders || [];
    const students = data?.students || [];
    return `
      <div class="lib-modal" role="dialog" aria-modal="true" aria-labelledby="lib-upload-title" data-lib-stop>
        ${modalHead('Add to the shelf', overlay.bulk ? 'Bulk upload files' : 'Upload files', 'Choose one or many files. Each file becomes a material you can publish and assign. PDF, Word, images, MP3 audio and short videos are supported.')}
        <form id="lib-upload-form" class="lib-form">
          <label class="lib-dropzone" for="lib-upload-files">
            <span class="lib-drop-icon">${icon('upload')}</span>
            <strong>Choose files or drop them here</strong>
            <span>Up to 40 files at once · 80 MB per file · 200 MB total</span>
            <input id="lib-upload-files" name="files" type="file" multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp,.mp3,.m4a,.wav,.mp4,.webm,.mov,.txt,.md" required />
          </label>
          <div id="lib-upload-list" class="lib-upload-list" aria-live="polite"></div>
          <div class="lib-form-grid">
            <div class="lib-field"><label for="lib-upload-title">Title <span class="optional">(optional for one file)</span></label><input id="lib-upload-title" name="title" type="text" maxlength="160" placeholder="Defaults to the file name" /></div>
            <div class="lib-field"><label for="lib-upload-folder">Folder</label><select id="lib-upload-folder" name="folderId"><option value="">Unfiled</option>${folders.map((folder) => `<option value="${esc(folder.id)}">${esc(folder.name)}</option>`).join('')}</select></div>
            <div class="lib-field"><label for="lib-upload-type">Material type</label><select id="lib-upload-type" name="type"><option value="auto">Auto-detect from file</option>${listTypeOptions('textbook')}</select></div>
            <div class="lib-field"><label for="lib-upload-level">Level</label><select id="lib-upload-level" name="level">${listLevelOptions('A1')}</select></div>
            <div class="lib-field"><label for="lib-upload-topic">Topic</label><input id="lib-upload-topic" name="topic" type="text" maxlength="120" placeholder="e.g. Shopping" /></div>
            <div class="lib-field"><label for="lib-upload-unit">Link to an NCE unit <span class="optional">(optional)</span></label><select id="lib-upload-unit" name="nceUnitId"><option value="">Not linked</option>${COURSE.map((unit) => `<option value="${esc(unit.id)}">${esc(unit.lessonLabel)} · ${esc(unit.title)}</option>`).join('')}</select></div>
            <div class="lib-field"><label for="lib-upload-status">Visibility</label><select id="lib-upload-status" name="status"><option value="draft">Draft — teacher only</option><option value="published">Published — learners can see it</option></select></div>
            <div class="lib-field lib-span-2"><label for="lib-upload-summary">Short description <span class="optional">(optional)</span></label><input id="lib-upload-summary" name="summary" type="text" maxlength="800" placeholder="Shown on the material card" /></div>
          </div>
          <fieldset class="lib-assign-field">
            <legend>Who should see it?</legend>
            <label class="lib-radio"><input type="radio" name="assignMode" value="class" checked /> All classes</label>
            <label class="lib-radio"><input type="radio" name="assignMode" value="classes" /> Specific classes</label>
            <div class="lib-student-picker" data-lib-class-picker hidden>
              ${(view.teacher.data?.classes || state.classes || []).map((cls) => `<label class="lib-check"><input type="checkbox" name="classCodes" value="${esc(cls.code)}" /> ${esc(cls.name)}</label>`).join('') || '<p class="muted">No classrooms configured.</p>'}
            </div>
            <label class="lib-radio"><input type="radio" name="assignMode" value="students" /> Selected learners</label>
            <div class="lib-student-picker" data-lib-student-picker hidden>
              ${students.map((student) => `<label class="lib-check"><input type="checkbox" name="studentIds" value="${esc(student.id)}" /> ${esc(student.name)}${student.classCode ? ` <small class="muted">(${esc(student.classCode)})</small>` : ''}</label>`).join('') || '<p class="muted">No learners yet.</p>'}
            </div>
          </fieldset>
          <div id="lib-upload-error" class="form-error" role="alert" hidden></div>
          <div class="lib-modal-actions">
            <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Cancel</button>
            <button class="btn btn-primary" type="submit" id="lib-upload-submit">${icon('upload')} Upload ${overlay.bulk ? 'files' : 'file'}</button>
          </div>
        </form>
      </div>`;
  }

  function assignOverlay(overlay) {
    const data = view.teacher.data;
    const material = data?.materials.find((item) => item.id === overlay.id);
    if (!material) return '';
    const students = data.students || [];
    const classes = data.classes || state.classes || [];
    const mode = material.assign?.mode || 'class';
    const selectedClassCodes = new Set((material.assign?.classCodes || []).map((c) => String(c).toUpperCase()));
    return `
      <div class="lib-modal lib-modal-small" role="dialog" aria-modal="true" aria-labelledby="lib-assign-title" data-lib-stop>
        ${modalHead('Who can see this?', 'Assign material', `Choose who sees “${material.title}”. Published materials only appear to the learners you choose.`)}
        <form id="lib-assign-form" class="lib-form" data-id="${esc(material.id)}">
          <fieldset class="lib-assign-field">
            <legend>Visibility</legend>
            <label class="lib-radio"><input type="radio" name="assignMode" value="class" ${mode === 'class' ? 'checked' : ''} /> All classes</label>
            <label class="lib-radio"><input type="radio" name="assignMode" value="classes" ${mode === 'classes' ? 'checked' : ''} /> Specific classes</label>
            <div class="lib-student-picker" data-lib-class-picker ${mode === 'classes' ? '' : 'hidden'}>
              ${classes.map((cls) => `<label class="lib-check"><input type="checkbox" name="classCodes" value="${esc(cls.code)}" ${selectedClassCodes.has(cls.code.toUpperCase()) ? 'checked' : ''} /> ${esc(cls.name)}</label>`).join('') || '<p class="muted">No classrooms configured.</p>'}
            </div>
            <label class="lib-radio"><input type="radio" name="assignMode" value="students" ${mode === 'students' ? 'checked' : ''} /> Selected learners</label>
            <div class="lib-student-picker" data-lib-student-picker ${mode === 'students' ? '' : 'hidden'}>
              ${students.map((student) => `<label class="lib-check"><input type="checkbox" name="studentIds" value="${esc(student.id)}" ${material.assign?.studentIds?.includes(student.id) ? 'checked' : ''} /> ${esc(student.name)}${student.classCode ? ` <small class="muted">(${esc(student.classCode)})</small>` : ''}</label>`).join('') || '<p class="muted">No learners yet.</p>'}
            </div>
          </fieldset>
          <div class="lib-modal-actions">
            <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Cancel</button>
            <button class="btn btn-primary" type="submit">${icon('users')} Save assignment</button>
          </div>
        </form>
      </div>`;
  }

  function folderOverlay(overlay) {
    const folder = overlay.id ? view.teacher.data?.folders.find((item) => item.id === overlay.id) : null;
    return `
      <div class="lib-modal lib-modal-small" role="dialog" aria-modal="true" aria-labelledby="lib-folder-title" data-lib-stop>
        ${modalHead('Organise', folder ? 'Edit folder' : 'New folder', 'Folders keep your shelf tidy. Learners see the folder name on each material.')}
        <form id="lib-edit-folder-form" class="lib-form" data-id="${esc(folder?.id || '')}">
          <div class="lib-field"><label for="lib-edit-folder-name">Folder name</label><input id="lib-edit-folder-name" name="name" type="text" maxlength="80" required value="${esc(folder?.name || '')}" data-lib-autofocus /></div>
          <div class="lib-field"><label for="lib-edit-folder-desc">Description <span class="optional">(optional)</span></label><input id="lib-edit-folder-desc" name="description" type="text" maxlength="400" value="${esc(folder?.description || '')}" /></div>
          <div class="lib-field"><label for="lib-edit-folder-color">Colour</label><select id="lib-edit-folder-color" name="color">${FOLDER_COLORS.map((color) => `<option value="${color}"${folder?.color === color ? ' selected' : ''}>${color[0].toUpperCase() + color.slice(1)}</option>`).join('')}</select></div>
          <div class="lib-modal-actions">
            <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Cancel</button>
            <button class="btn btn-primary" type="submit">${icon('check')} ${folder ? 'Save folder' : 'Create folder'}</button>
          </div>
        </form>
      </div>`;
  }

  function previewOverlay(overlay) {
    const material = overlay.material || view.teacher.data?.materials.find((item) => item.id === overlay.id);
    if (!material) return '';
    const meta = typeMeta(material.type);
    const unit = material.nceUnitId ? getUnit(material.nceUnitId) : null;
    return `
      <div class="lib-modal lib-modal-preview" role="dialog" aria-modal="true" aria-labelledby="lib-preview-title" data-lib-stop>
        <div class="lib-preview-top">
          <div class="lib-preview-badges"><span class="lib-type-badge type-${esc(material.type)}">${meta.emoji} ${esc(meta.label)}</span><span class="lib-level">${esc(material.level)}</span><span class="lib-status-pill ${statusClass(material.status)}">${statusLabel(material.status)}</span>${unit ? `<span class="lib-tag">${icon('book')} ${esc(unit.title)}</span>` : ''}</div>
          <button class="icon-button" type="button" data-lib-action="close-overlay" aria-label="Close preview" data-lib-autofocus>${icon('close')}</button>
        </div>
        <div class="lib-preview-scroll">
          <h2 id="lib-preview-title">${esc(material.title)}</h2>
          ${material.summary ? `<p class="lib-preview-summary">${esc(material.summary)}</p>` : ''}
          ${renderAttachments(material, { teacher: true })}
          <article class="lib-body">
            ${material.content?.intro ? `<p class="lib-intro">${esc(material.content.intro)}</p>` : ''}
            ${(material.content?.blocks || []).map(renderBlock).join('')}
          </article>
          ${(material.content?.exercises || []).length ? `
            <section class="lib-exercises lib-preview-exercises">
              <div class="lib-section-heading"><div><p class="eyebrow">Preview</p><h2>Questions</h2><p>Correct answers are marked for the teacher.</p></div></div>
              ${(material.content.exercises || []).map((exercise, index) => `
                <article class="lib-exercise is-preview">
                  <div class="lib-exercise-top"><span class="lib-exercise-number">${index + 1}</span>${TIER_META[Number(exercise.tier)] ? `<span class="lib-tier-badge ${TIER_META[Number(exercise.tier)].className}">${esc(TIER_META[Number(exercise.tier)].label)}</span>` : ''}<span class="lib-exercise-kind">${EXERCISE_LABELS[exercise.kind] || 'Question'}</span></div>
                  <h3>${esc(exercise.prompt)}</h3>
                  ${exercise.zhSupport ? `<p class="lib-cn-preview-note"><strong>中文辅助 (hidden by default):</strong> ${esc(exercise.zhSupport)}</p>` : ''}
                  ${exercise.kind === 'choice' ? `<div class="lib-option-grid">${(exercise.options || []).map((option, optionIndex) => `<div class="lib-option${optionIndex === Number(exercise.answer) ? ' is-correct' : ''}"><span class="lib-option-letter">${String.fromCharCode(65 + optionIndex)}</span><span>${esc(option)}</span>${optionIndex === Number(exercise.answer) ? `<span class="lib-option-mark">${icon('check')}</span>` : ''}</div>`).join('')}</div>` : `<div class="lib-preview-answer"><strong>${exercise.kind === 'fill' ? 'Answer' : 'Sample answer'}:</strong> ${esc(exercise.answer)}</div>`}
                  ${exercise.explanation ? `<p class="lib-hint">${icon('sparkle')} ${esc(exercise.explanation)}</p>` : ''}
                </article>`).join('')}
            </section>` : ''}
        </div>
        <div class="lib-preview-footer">
          <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Close preview</button>
          <button class="btn btn-primary" type="button" data-lib-action="edit-material" data-id="${esc(material.id)}">${icon('edit')} Edit this material</button>
        </div>
      </div>`;
  }

  function progressOverlay(overlay) {
    const data = view.teacher.data;
    const material = data?.materials.find((item) => item.id === overlay.id);
    const stat = data?.materialStats?.[overlay.id];
    if (!material || !stat) return '';
    return `
      <div class="lib-modal" role="dialog" aria-modal="true" aria-labelledby="lib-progress-title" data-lib-stop>
        ${modalHead('Learner progress', material.title, `${stat.assigned} learner${stat.assigned === 1 ? '' : 's'} assigned · ${stat.opened} opened · ${stat.completed} finished`)}
        <div class="lib-progress-summary">
          <div><strong>${stat.completionRate}%</strong><span>completed</span></div>
          <div><strong>${stat.avgScore == null ? '—' : `${stat.avgScore}%`}</strong><span>average score</span></div>
          <div><strong>${stat.opened}</strong><span>opened</span></div>
          <div><strong>${stat.cnSupportUsers || 0}</strong><span>used CN help</span></div>
        </div>
        <div class="lib-progress-table">
          <div class="lib-progress-table-head lib-progress-6col"><span>Learner</span><span>Opened</span><span>Finished</span><span>Score</span><span>CN help</span><span>Last activity</span></div>
          ${stat.learners.length ? stat.learners.map((learner) => {
            const avatar = getAvatar(learner.avatar);
            return `<div class="lib-progress-table-row lib-progress-6col">
              <span class="lib-progress-learner"><span class="avatar-bubble small" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>${esc(learner.name)}${learner.classCode ? ` <small class="muted">(${esc(learner.classCode)})</small>` : ''}</span>
              <span>${learner.opened ? `<span class="lib-yes">${icon('check')} Yes</span>` : '<span class="muted">No</span>'}</span>
              <span>${learner.completed ? `<span class="lib-yes">${icon('check')} Finished</span>` : `<span class="muted">${learner.answered}/${learner.totalExercises} answered</span>`}</span>
              <span>${learner.total ? `${learner.score}/${learner.total}` : '—'}</span>
              <span>${learner.usedChineseSupport ? `<span class="lib-cn-flag">CN · ${learner.chineseSupportCount}</span>` : '<span class="muted">EN only</span>'}</span>
              <span>${learner.lastAt ? esc(new Date(learner.lastAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '—'}</span>
            </div>`;
          }).join('') : '<p class="muted lib-progress-empty">No learners assigned yet. Use Assign to share this material.</p>'}
        </div>
        <div class="lib-modal-actions">
          <a class="btn btn-soft" href="/api/teacher/library/export.csv?${teacherFileAuth()}">${icon('download')} Export all progress</a>
          <button class="btn btn-ghost" type="button" data-lib-action="close-overlay">Close</button>
        </div>
      </div>`;
  }

  /* ================================================================ */
  /*  API actions                                                      */
  /* ================================================================ */

  async function saveExerciseAnswer(exerciseId, value) {
    const student = state.student;
    const material = view.student.material;
    if (!student || !state.token || !material) return;
    const exercise = (material.content?.exercises || []).find((item) => item.id === exerciseId);
    if (!exercise) return;
    if (value === undefined || value === null || String(value).trim() === '') {
      toast('Add an answer first.', 'error');
      return;
    }
    view.student.savingExercise = exerciseId;
    rerender({ keepScroll: true });
    try {
      const result = await api(`/api/library/materials/${encodeURIComponent(material.id)}/progress`, {
        method: 'POST',
        token: state.token,
        body: { action: 'answer', exerciseId, value },
      });
      view.student.progress = result.progress;
      view.student.savingExercise = '';
      delete view.student.retry[exerciseId];
      delete view.student.draft[exerciseId];
      if (view.student.catalog?.progress) view.student.catalog.progress[material.id] = result.progress;
      if (result.result?.correct === true) playSuccess();
      else if (result.result?.correct === false) playSoftRetry?.();
      if (result.completed) {
        celebrate?.();
        toast('All questions answered — material finished!');
      }
      rerender({ keepScroll: true });
    } catch (error) {
      view.student.savingExercise = '';
      rerender({ keepScroll: true });
      toast(error.message || 'Your answer could not be saved.', 'error');
    }
  }

  async function completeMaterial() {
    const material = view.student.material;
    if (!material || !state.token) return;
    view.student.completing = true;
    rerender({ keepScroll: true });
    try {
      const result = await api(`/api/library/materials/${encodeURIComponent(material.id)}/progress`, {
        method: 'POST',
        token: state.token,
        body: { action: 'complete' },
      });
      view.student.progress = result.progress;
      view.student.completing = false;
      if (view.student.catalog?.progress) view.student.catalog.progress[material.id] = result.progress;
      playSuccess();
      celebrate?.();
      toast('Material finished — your teacher can see it.');
      rerender({ keepScroll: true });
    } catch (error) {
      view.student.completing = false;
      rerender({ keepScroll: true });
      toast(error.message || 'That could not be saved.', 'error');
    }
  }

  function materialById(id) {
    return view.teacher.data?.materials.find((item) => item.id === id) || null;
  }

  async function teacherPatchMaterial(id, patch, successMessage) {
    try {
      await api(`/api/teacher/library/materials/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        ...teacherAuthOptions(),
        body: patch,
      });
      if (successMessage) toast(successMessage);
      await reloadTeacher();
    } catch (error) {
      toast(error.message || 'That change could not be saved.', 'error');
    }
  }

  async function deleteMaterial(id) {
    const material = materialById(id);
    if (!material) return;
    if (!window.confirm(`Delete “${material.title}”? This also removes its files and learner progress. This cannot be undone.`)) return;
    try {
      await api(`/api/teacher/library/materials/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        ...teacherAuthOptions(),
      });
      toast('Material deleted.');
      await reloadTeacher();
    } catch (error) {
      toast(error.message || 'Could not delete that material.', 'error');
    }
  }

  async function duplicateMaterial(id) {
    try {
      await api(`/api/teacher/library/materials/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
        ...teacherAuthOptions(),
        body: {},
      });
      toast('A draft copy is ready.');
      await reloadTeacher();
    } catch (error) {
      toast(error.message || 'Could not copy that material.', 'error');
    }
  }

  async function removeAttachment(attachmentId) {
    const material = view.editor.material;
    if (!material?.id) return;
    if (!window.confirm('Remove this file from the material?')) return;
    try {
      const result = await api(`/api/teacher/library/materials/${encodeURIComponent(material.id)}/attachments/${encodeURIComponent(attachmentId)}`, {
        method: 'DELETE',
        ...teacherAuthOptions(),
      });
      view.editor.material.attachments = result.material.attachments;
      await reloadTeacher();
      const refreshed = view.teacher.data?.materials.find((item) => item.id === material.id);
      if (refreshed) view.editor.material = structuredClone(refreshed);
      rerender({ keepScroll: true });
      toast('File removed.');
    } catch (error) {
      toast(error.message || 'Could not remove that file.', 'error');
    }
  }

  async function uploadEditorFiles(files) {
    const material = view.editor.material;
    if (!material?.id || !files?.length) {
      if (!material?.id) toast('Save the material first, then add files.', 'error');
      return;
    }
    view.editor.attachBusy = true;
    rerender({ keepScroll: true });
    const form = new FormData();
    [...files].forEach((file) => form.append('files', file, file.name));
    try {
      const result = await fetch(`/api/teacher/library/materials/${encodeURIComponent(material.id)}/attachments`, {
        method: 'POST',
        headers: teacherAuthHeaders(),
        body: form,
      });
      const data = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(data.error || 'The files could not be uploaded.');
      view.editor.attachBusy = false;
      view.editor.material.attachments = data.material.attachments;
      await reloadTeacher();
      const refreshed = view.teacher.data?.materials.find((item) => item.id === material.id);
      if (refreshed) view.editor.material = structuredClone(refreshed);
      rerender({ keepScroll: true });
      toast(`${files.length} file${files.length === 1 ? '' : 's'} added.`);
    } catch (error) {
      view.editor.attachBusy = false;
      rerender({ keepScroll: true });
      toast(error.message || 'The files could not be uploaded.', 'error');
    }
  }

  async function saveEditor() {
    const material = view.editor.material;
    if (!material || view.editor.saving) return;
    if (!material.title.trim()) {
      view.editor.error = 'Please add a title.';
      rerender({ keepScroll: true });
      return;
    }
    view.editor.saving = true;
    view.editor.error = '';
    rerender({ keepScroll: true });
    const payload = {
      title: material.title,
      summary: material.summary,
      type: material.type,
      level: material.level,
      topic: material.topic,
      folderId: material.folderId || null,
      nceUnitId: material.nceUnitId || null,
      status: material.status,
      assign: material.assign,
      content: material.content,
    };
    try {
      const result = await api(material.id
        ? `/api/teacher/library/materials/${encodeURIComponent(material.id)}`
        : '/api/teacher/library/materials', {
        method: material.id ? 'PATCH' : 'POST',
        ...teacherAuthOptions(),
        body: payload,
      });
      view.editor.saving = false;
      view.editor.material = result.material;
      view.editor.key = null;
      await reloadTeacher();
      toast(material.id ? 'Material saved.' : 'Material created.');
      go('/teacher/library');
    } catch (error) {
      view.editor.saving = false;
      view.editor.error = error.message || 'Could not save the material.';
      rerender({ keepScroll: true });
    }
  }

  /* ================================================================ */
  /*  Action router                                                    */
  /* ================================================================ */

  function handleLibraryAction(action, element) {
    const id = element.dataset.id || '';
    switch (action) {
      case 'close-overlay':
        closeOverlay();
        break;
      case 'student-folder':
        view.student.filters.folderId = element.dataset.folder || 'all';
        rerender();
        break;
      case 'student-reset':
        view.student.filters = { folderId: 'all', type: 'all', level: 'all', query: '' };
        rerender();
        break;
      case 'choose-exercise': {
        const exId = element.dataset.exId;
        const value = Number(element.dataset.value);
        view.student.draft[exId] = value;
        const card = element.closest('[data-ex-card]');
        if (card) {
          card.querySelectorAll('.lib-option').forEach((button) => {
            button.classList.toggle('is-selected', Number(button.dataset.value) === value);
          });
          const check = card.querySelector('[data-lib-action="check-exercise"]');
          if (check) check.disabled = false;
        }
        break;
      }
      case 'check-exercise': {
        const exId = element.dataset.exId;
        const exercise = view.student.material?.content?.exercises?.find((item) => item.id === exId);
        if (!exercise) break;
        let value;
        if (exercise.kind === 'choice') value = view.student.draft[exId];
        else {
          const input = document.querySelector(`[data-ex-input="${CSS.escape(exId)}"]`);
          value = input?.value ?? '';
        }
        saveExerciseAnswer(exId, value);
        break;
      }
      case 'retry-exercise':
        view.student.retry[element.dataset.exId] = true;
        delete view.student.draft[element.dataset.exId];
        rerender({ keepScroll: true });
        break;
      case 'complete-material':
        completeMaterial();
        break;
      case 'toggle-cn-support': {
        const exId = element.dataset.exId;
        if (!exId) break;
        const willOpen = !view.student.cnOpen[exId];
        view.student.cnOpen[exId] = willOpen;
        rerender({ keepScroll: true });
        if (willOpen && state.student && state.token && view.student.materialId) {
          api(`/api/library/materials/${encodeURIComponent(view.student.materialId)}/progress`, {
            method: 'POST',
            token: state.token,
            body: { action: 'chinese-support', exerciseId: exId },
          }).then((res) => {
            if (res?.progress) {
              view.student.progress = res.progress;
              if (view.student.catalog?.progress) view.student.catalog.progress[view.student.materialId] = res.progress;
            }
          }).catch(() => {});
        }
        break;
      }
      case 'read-material': {
        const material = view.student.material;
        if (!material) break;
        const pieces = [material.title, material.summary, material.content?.intro || ''];
        (material.content?.blocks || []).forEach((block) => {
          if (block.type === 'vocab') (block.items || []).forEach((item) => pieces.push(`${item.term}. ${item.meaning}. ${item.example || ''}`));
          else pieces.push(block.title || '', block.text || '');
        });
        speak(pieces.filter(Boolean).join('. '));
        break;
      }
      case 'speak-text':
        speak(element.dataset.libText || '');
        break;
      case 'teacher-retry':
        view.teacher.data = null;
        ensureTeacherLibrary(true);
        break;
      case 'teacher-tab':
        view.teacher.tab = element.dataset.tab || 'materials';
        rerender();
        break;
      case 'teacher-folder':
        view.teacher.folderId = element.dataset.folder || 'all';
        rerender();
        break;
      case 'teacher-status':
        view.teacher.status = element.dataset.status || 'all';
        rerender();
        break;
      case 'teacher-logout':
        deps.teacherLogout?.();
        break;
      case 'upload':
        openOverlay({ type: 'upload', bulk: true });
        break;
      case 'import-markdown':
        openOverlay({ type: 'import-markdown' });
        break;
      case 'new-folder':
        openOverlay({ type: 'folder' });
        break;
      case 'edit-folder':
        openOverlay({ type: 'folder', id });
        break;
      case 'delete-folder': {
        const folder = view.teacher.data?.folders.find((item) => item.id === id);
        if (!folder) break;
        if (!window.confirm(`Delete the folder “${folder.name}”? Materials inside will move to Unfiled.`)) break;
        api(`/api/teacher/library/folders/${encodeURIComponent(id)}`, { method: 'DELETE', ...teacherAuthOptions() })
          .then(() => { toast('Folder deleted.'); return reloadTeacher(); })
          .catch((error) => toast(error.message || 'Could not delete the folder.', 'error'));
        break;
      }
      case 'new-material':
        view.editor.key = null;
        go('/teacher/library/edit');
        break;
      case 'edit-material':
        closeOverlay();
        view.editor.key = null;
        go(`/teacher/library/edit/${encodeURIComponent(id)}`);
        break;
      case 'preview-material':
        openOverlay({ type: 'preview', id });
        break;
      case 'preview-editor':
        openOverlay({ type: 'preview', material: structuredClone(view.editor.material) });
        break;
      case 'assign-material':
        openOverlay({ type: 'assign', id });
        break;
      case 'duplicate-material':
        duplicateMaterial(id);
        break;
      case 'set-status': {
        const status = element.dataset.status || 'draft';
        const labels = { published: 'Material published to its assigned learners.', draft: 'Material moved back to drafts.', archived: 'Material archived. It is hidden from learners.' };
        teacherPatchMaterial(id, { status }, labels[status] || 'Status updated.');
        break;
      }
      case 'delete-material':
        deleteMaterial(id);
        break;
      case 'progress-material':
        openOverlay({ type: 'progress', id });
        break;
      case 'add-block': {
        const type = element.dataset.type || 'text';
        view.editor.material.content.blocks.push(defaultBlock(type));
        rerender({ keepScroll: true });
        break;
      }
      case 'remove-block': {
        const index = Number(element.dataset.index);
        view.editor.material.content.blocks.splice(index, 1);
        rerender({ keepScroll: true });
        break;
      }
      case 'block-up': {
        const index = Number(element.dataset.index);
        if (index > 0) {
          const blocks = view.editor.material.content.blocks;
          [blocks[index - 1], blocks[index]] = [blocks[index], blocks[index - 1]];
          rerender({ keepScroll: true });
        }
        break;
      }
      case 'block-down': {
        const index = Number(element.dataset.index);
        const blocks = view.editor.material.content.blocks;
        if (index < blocks.length - 1) {
          [blocks[index + 1], blocks[index]] = [blocks[index], blocks[index + 1]];
          rerender({ keepScroll: true });
        }
        break;
      }
      case 'add-exercise': {
        const kind = element.dataset.kind || 'choice';
        view.editor.material.content.exercises.push(defaultExercise(kind));
        rerender({ keepScroll: true });
        break;
      }
      case 'remove-exercise': {
        const index = Number(element.dataset.index);
        view.editor.material.content.exercises.splice(index, 1);
        rerender({ keepScroll: true });
        break;
      }
      case 'remove-attachment':
        removeAttachment(id);
        break;
      case 'cancel-editor':
        go('/teacher/library');
        break;
      default:
        break;
    }
  }

  /* ================================================================ */
  /*  DOM events                                                       */
  /* ================================================================ */

  document.addEventListener('click', (event) => {
    const actionElement = event.target.closest('[data-lib-action]');
    if (!actionElement) {
      if (view.overlay && event.target.matches('[data-lib-overlay]')) closeOverlay();
      return;
    }
    if (actionElement.dataset.libAction === 'close-overlay') {
      closeOverlay();
      return;
    }
    if (event.target.closest('[data-lib-stop]') || !view.overlay) {
      handleLibraryAction(actionElement.dataset.libAction, actionElement);
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.id === 'lib-search') {
      view.student.filters.query = target.value;
      applyStudentSearch();
      return;
    }
    if (target.id === 'lib-teacher-search') {
      view.teacher.query = target.value;
      applyTeacherSearch();
      return;
    }
    if (view.editor.material && target.dataset.libField) {
      setPath(view.editor.material, target.dataset.libField, target.value);
      return;
    }
    if (view.editor.material && target.dataset.exIndex !== undefined) {
      const index = Number(target.dataset.exIndex);
      const exercise = view.editor.material.content.exercises[index];
      if (exercise && target.dataset.exField === 'tier') {
        const num = Number(target.value);
        exercise.tier = [1, 2, 3].includes(num) ? num : null;
      }
      return;
    }
    if (view.editor.material && target.dataset.blockIndex !== undefined) {
      const index = Number(target.dataset.blockIndex);
      const block = view.editor.material.content.blocks[index];
      if (!block) return;
      const field = target.dataset.blockField;
      if (field === 'vocab') block.items = textToVocab(target.value);
      else if (field === 'examples') block.examples = linesToArray(target.value);
      else block[field] = target.value;
      return;
    }
    if (view.editor.material && target.dataset.exIndex !== undefined) {
      const index = Number(target.dataset.exIndex);
      const exercise = view.editor.material.content.exercises[index];
      if (!exercise) return;
      const field = target.dataset.exField;
      if (field === 'options') exercise.options = linesToArray(target.value);
      else if (field === 'answer-number') exercise.answer = Math.max(0, Number(target.value || 1) - 1);
      else exercise[field] = target.value;
    }
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (view.editor.material && target.dataset.libField) {
      setPath(view.editor.material, target.dataset.libField, target.value);
      return;
    }
    if (view.editor.material && target.dataset.exIndex !== undefined) {
      const index = Number(target.dataset.exIndex);
      const exercise = view.editor.material.content.exercises[index];
      if (exercise && target.dataset.exField === 'tier') {
        const num = Number(target.value);
        exercise.tier = [1, 2, 3].includes(num) ? num : null;
      }
      return;
    }
    if (target.id === 'lib-type-filter') {
      view.student.filters.type = target.value;
      rerender();
      return;
    }
    if (target.id === 'lib-level-filter') {
      view.student.filters.level = target.value;
      rerender();
      return;
    }
    if (target.id === 'lib-teacher-type') {
      view.teacher.type = target.value;
      rerender();
      return;
    }
    if (target.id === 'lib-upload-files') {
      renderUploadList(target.files);
      return;
    }
    if (target.name === 'assignMode') {
      const form = target.closest('form');
      const picker = form?.querySelector('[data-lib-student-picker]');
      const classPicker = form?.querySelector('[data-lib-class-picker]');
      if (picker) picker.hidden = target.value !== 'students';
      if (classPicker) classPicker.hidden = target.value !== 'classes';
      return;
    }
    if (target.id === 'lib-editor-attach') {
      uploadEditorFiles(target.files);
      return;
    }
    if (view.editor.material && target.name === 'editorStudent') {
      const material = view.editor.material;
      material.assign ||= { mode: 'students', studentIds: [] };
      if (target.checked) {
        if (!material.assign.studentIds.includes(target.value)) material.assign.studentIds.push(target.value);
      } else {
        material.assign.studentIds = material.assign.studentIds.filter((studentId) => studentId !== target.value);
      }
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.id === 'lib-upload-form') {
      event.preventDefault();
      submitUpload(form);
    } else if (form.id === 'lib-import-md-form') {
      event.preventDefault();
      submitImportMarkdown(form);
    } else if (form.id === 'lib-assign-form') {
      event.preventDefault();
      submitAssign(form);
    } else if (form.id === 'lib-edit-folder-form') {
      event.preventDefault();
      submitFolder(form);
    } else if (form.id === 'lib-folder-form') {
      event.preventDefault();
      submitFolder(form, true);
    } else if (form.id === 'lib-editor-form') {
      event.preventDefault();
      saveEditor();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && view.overlay) closeOverlay();
  });

  function applyStudentSearch() {
    const query = view.student.filters.query.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll('.lib-card').forEach((card) => {
      const match = !query || (card.dataset.libSearch || '').includes(query);
      card.hidden = !match;
      if (match) visible += 1;
    });
    const count = document.querySelector('#lib-result-count');
    if (count) count.textContent = `${visible} material${visible === 1 ? '' : 's'}`;
  }

  function applyTeacherSearch() {
    const query = view.teacher.query.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll('.lib-manage-row').forEach((row) => {
      const match = !query || (row.dataset.libSearch || '').includes(query);
      row.hidden = !match;
      if (match) visible += 1;
    });
    const count = document.querySelector('#lib-manage-count');
    if (count) count.textContent = `${visible} material${visible === 1 ? '' : 's'}`;
  }

  function renderUploadList(files) {
    const host = document.querySelector('#lib-upload-list');
    if (!host) return;
    const list = [...(files || [])];
    host.innerHTML = list.length
      ? list.map((file) => `<span class="lib-upload-chip">${icon('file')} ${esc(file.name)} <small>${formatBytes(file.size)}</small></span>`).join('')
      : '';
  }

  async function submitUpload(form) {
    const fileInput = form.querySelector('#lib-upload-files');
    if (!fileInput?.files?.length) {
      showUploadError('Please choose at least one file.');
      return;
    }
    const submit = form.querySelector('#lib-upload-submit');
    const errorBox = form.querySelector('#lib-upload-error');
    if (errorBox) errorBox.hidden = true;
    if (submit) {
      submit.disabled = true;
      submit.innerHTML = '<span class="button-spinner"></span> Uploading…';
    }
    const formData = new FormData();
    [...fileInput.files].forEach((file) => formData.append('files', file, file.name));
    ['title', 'folderId', 'type', 'level', 'topic', 'nceUnitId', 'status', 'summary'].forEach((field) => {
      const input = form.elements.namedItem(field);
      if (input) formData.append(field, input.value);
    });
    const mode = form.querySelector('input[name="assignMode"]:checked')?.value || 'class';
    formData.append('assignMode', mode);
    const ids = [...form.querySelectorAll('input[name="studentIds"]:checked')].map((input) => input.value);
    formData.append('studentIds', JSON.stringify(ids));
    const classCodes = [...form.querySelectorAll('input[name="classCodes"]:checked')].map((input) => input.value);
    formData.append('classCodes', JSON.stringify(classCodes));
    try {
      const response = await fetch('/api/teacher/library/upload', {
        method: 'POST',
        headers: teacherAuthHeaders(),
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The upload could not be completed.');
      closeOverlay();
      toast(`${data.count} material${data.count === 1 ? '' : 's'} uploaded.`);
      await reloadTeacher();
    } catch (error) {
      if (submit) {
        submit.disabled = false;
        submit.innerHTML = `${icon('upload')} Try upload again`;
      }
      showUploadError(error.message || 'The upload could not be completed.');
    }
  }

  function showUploadError(message) {
    const errorBox = document.querySelector('#lib-upload-error');
    if (errorBox) {
      errorBox.hidden = false;
      errorBox.innerHTML = `${icon('sparkle')} ${esc(message)}`;
    } else {
      toast(message, 'error');
    }
  }

  async function submitImportMarkdown(form) {
    const markdown = String(form.elements.namedItem('markdown')?.value || '').trim();
    const errorBox = form.querySelector('#lib-md-error');
    const submit = form.querySelector('#lib-md-submit');
    if (!markdown) {
      if (errorBox) { errorBox.hidden = false; errorBox.textContent = 'Please paste Markdown content first.'; }
      return;
    }
    if (errorBox) errorBox.hidden = true;
    if (submit) { submit.disabled = true; submit.innerHTML = '<span class="button-spinner"></span> Importing…'; }
    const mode = form.querySelector('input[name="assignMode"]:checked')?.value || 'class';
    const studentIds = [...form.querySelectorAll('input[name="studentIds"]:checked')].map((input) => input.value);
    const classCodes = [...form.querySelectorAll('input[name="classCodes"]:checked')].map((input) => input.value);
    const payload = {
      markdown,
      folderId: form.elements.namedItem('folderId')?.value || null,
      status: form.elements.namedItem('status')?.value || 'published',
      replaceExisting: Boolean(form.querySelector('input[name="replaceExisting"]')?.checked),
      assign: { mode, studentIds, classCodes },
    };
    try {
      const data = await api('/api/teacher/library/import-markdown', {
        method: 'POST',
        ...teacherAuthOptions(),
        body: payload,
      });
      closeOverlay();
      toast(`Imported ${data.count} lesson${data.count === 1 ? '' : 's'}!`);
      await reloadTeacher();
    } catch (error) {
      if (submit) { submit.disabled = false; submit.innerHTML = `${icon('check')} Import lessons`; }
      if (errorBox) { errorBox.hidden = false; errorBox.textContent = error.message || 'Could not import Markdown.'; }
      else toast(error.message || 'Could not import Markdown.', 'error');
    }
  }

  async function submitAssign(form) {
    const id = form.dataset.id;
    const mode = form.querySelector('input[name="assignMode"]:checked')?.value || 'class';
    const studentIds = [...form.querySelectorAll('input[name="studentIds"]:checked')].map((input) => input.value);
    const classCodes = [...form.querySelectorAll('input[name="classCodes"]:checked')].map((input) => input.value);
    try {
      await api(`/api/teacher/library/materials/${encodeURIComponent(id)}/assign`, {
        method: 'POST',
        ...teacherAuthOptions(),
        body: { assign: { mode, studentIds, classCodes } },
      });
      closeOverlay();
      const msg = mode === 'class'
        ? 'Assigned to all classes.'
        : mode === 'classes'
          ? `Assigned to ${classCodes.length ? classCodes.join(', ') : 'no classes'}.`
          : `${studentIds.length} learner${studentIds.length === 1 ? '' : 's'} assigned.`;
      toast(msg);
      await reloadTeacher();
    } catch (error) {
      toast(error.message || 'Could not save the assignment.', 'error');
    }
  }

  async function submitFolder(form, inline = false) {
    const formData = new FormData(form);
    const name = String(formData.get('name') || '').trim();
    if (!name) {
      toast('Please add a folder name.', 'error');
      return;
    }
    const id = form.dataset.id;
    const payload = {
      name,
      description: String(formData.get('description') || ''),
      color: String(formData.get('color') || 'mint'),
    };
    try {
      if (id) {
        await api(`/api/teacher/library/folders/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          ...teacherAuthOptions(),
          body: payload,
        });
        toast('Folder updated.');
      } else {
        await api('/api/teacher/library/folders', {
          method: 'POST',
          ...teacherAuthOptions(),
          body: payload,
        });
        toast('Folder created.');
      }
      closeOverlay();
      await reloadTeacher();
    } catch (error) {
      toast(error.message || 'Could not save the folder.', 'error');
    }
  }

  return {
    init() {
      overlayRoot();
    },
    studentTabCount,
    prefetchStudent: () => ensureStudentCatalog(),
    renderStudent,
    renderStudentReader,
    renderLessonExtras,
    renderTeacher,
    renderEditor,
    handleLibraryAction,
  };
}
