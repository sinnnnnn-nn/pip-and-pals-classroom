import {
  APP,
  AVATARS,
  COURSE,
  LEVEL_TITLES,
  SKILL_META,
  getAvatar,
  getUnit,
  starsFor,
} from './data.js';
import { createLibraryUI } from './library.js';
import { renderQrSvg } from './qr.js';

/* ------------------------------------------------------------------ */
/*  Small helpers                                                      */
/* ------------------------------------------------------------------ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const SESSION_KEY = 'pipPals.session.v1';
const SETTINGS_KEY = 'pipPals.settings.v1';
const TEACHER_SESSION_KEY = 'pipPals.teacherPin';
const TEACHER_TOKEN_KEY = 'pipPals.teacherToken';
const PROFILES_KEY = 'pipPals.profiles.v1';
const DEFAULT_SETTINGS = {
  autoRead: true,
  bigText: false,
  calmMotion: false,
  wideText: false,
  sound: true,
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function cls(value) {
  return value ? ` ${value}` : '';
}

function icon(name, extra = '') {
  const paths = {
    speaker: '<path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="M15 8.5a5 5 0 0 1 0 7"/><path d="M18 5.5a9 9 0 0 1 0 13"/>',
    play: '<path d="m8 5 11 7-11 7V5Z" fill="currentColor" stroke="none"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    close: '<path d="m6 6 12 12"/><path d="m18 6-12 12"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" fill="currentColor" stroke="none"/>',
    sparkle: '<path d="M12 3v4"/><path d="M12 17v4"/><path d="M3 12h4"/><path d="M17 12h4"/><path d="m5.6 5.6 2.8 2.8"/><path d="m15.6 15.6 2.8 2.8"/><path d="m18.4 5.6-2.8 2.8"/><path d="m8.4 15.6-2.8 2.8"/>',
    settings: '<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h2"/><path d="M10 17h10"/><circle cx="8" cy="17" r="2"/>',
    refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.2A7 7 0 0 1 19.2 10"/><path d="M17.9 15.8A7 7 0 0 1 4.8 14"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    ear: '<path d="M6 9a6 6 0 0 1 12 0c0 3-2 4-3 6s-1 5-4 5a3 3 0 0 1-3-3"/><path d="M9 9a3 3 0 0 1 6 0c0 1.5-1 2-1.7 3"/>',
    build: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13v7"/><path d="M13 16.5h7"/>',
    leaf: '<path d="M20 4C13 4 5 7 5 14c0 3 2 5 5 5 7 0 10-8 10-15Z"/><path d="M4 21c2-5 6-8 11-10"/>',
    wave: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v7"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M6 14v-2a2 2 0 0 1 2-2"/><path d="M18 8a2 2 0 0 1 4 0v5a8 8 0 0 1-8 8h-1a8 8 0 0 1-7-4l-2-3a2 2 0 0 1 3-2.4l2 1.4"/>',
    pause: '<rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none"/>',
    library: '<path d="M3 5h5v14H3z"/><path d="M8 5h5v14H8z"/><path d="m14 6 4 1-3 12-4-1z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    chevronUp: '<path d="m18 15-6-6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="5" y="5" width="3" height="3" fill="currentColor" stroke="none"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="16" y="5" width="3" height="3" fill="currentColor" stroke="none"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="5" y="16" width="3" height="3" fill="currentColor" stroke="none"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
    tag: '<path d="M20 12 12 20l-8-8V4h8Z"/><circle cx="8" cy="8" r="1.5"/>',
  };
  return `<svg class="icon${cls(extra)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.sparkle}</svg>`;
}

function pipSvg(extra = '') {
  return `
    <svg class="pip-svg${cls(extra)}" viewBox="0 0 300 300" aria-hidden="true" focusable="false">
      <ellipse cx="150" cy="263" rx="86" ry="15" fill="#2F6B63" opacity=".12"/>
      <path d="M150 58c-2-17 6-27 18-31-1 13-6 24-18 31Z" fill="#7EB56C"/>
      <path d="M151 59c-10-11-10-23-3-34" fill="none" stroke="#4C8C47" stroke-width="5" stroke-linecap="round"/>
      <path d="M84 72c-2-19 9-31 24-27 5-16 23-16 29-2 15-7 28 4 24 20" fill="#3D8577"/>
      <ellipse cx="82" cy="177" rx="30" ry="54" transform="rotate(24 82 177)" fill="#3D8577"/>
      <ellipse cx="218" cy="177" rx="30" ry="54" transform="rotate(-24 218 177)" fill="#3D8577"/>
      <circle cx="150" cy="157" r="100" fill="#4C9B8C"/>
      <circle cx="150" cy="157" r="100" fill="none" stroke="#2F6B63" stroke-width="3" opacity=".35"/>
      <ellipse cx="150" cy="184" rx="68" ry="61" fill="#FFF4DD"/>
      <circle cx="118" cy="139" r="15" fill="#23324B"/>
      <circle cx="182" cy="139" r="15" fill="#23324B"/>
      <circle cx="123" cy="133" r="5" fill="#FFFFFF"/>
      <circle cx="187" cy="133" r="5" fill="#FFFFFF"/>
      <circle cx="96" cy="168" r="11" fill="#F19A8B" opacity=".65"/>
      <circle cx="204" cy="168" r="11" fill="#F19A8B" opacity=".65"/>
      <path d="M150 158 176 176l-26 21-26-21 26-18Z" fill="#F0A04B"/>
      <path d="M150 176v21" stroke="#D47D2D" stroke-width="3" stroke-linecap="round"/>
      <path d="M106 243c-17 1-26 7-27 15h42" fill="#F0A04B"/>
      <path d="M194 243c17 1 26 7 27 15h-42" fill="#F0A04B"/>
      <path d="M114 228c12 8 24 11 36 11s24-3 36-11" fill="none" stroke="#F4C65F" stroke-width="8" stroke-linecap="round"/>
      <path d="M178 224c9 1 16 4 20 9" fill="none" stroke="#D69B31" stroke-width="4" stroke-linecap="round"/>
      <path d="M214 105c11-10 25-8 27 2 2 9-11 16-30 11" fill="#FFF4DD"/>
    </svg>`;
}

function brandMark() {
  return `
    <span class="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <circle cx="24" cy="24" r="23" fill="#2F6B63"/>
        <path d="M16 17c0-6 5-8 8-5 2-5 8-3 8 2 4-1 6 3 4 7" fill="#79B7A5"/>
        <circle cx="24" cy="26" r="12" fill="#FFF4DD"/>
        <circle cx="20" cy="25" r="1.8" fill="#23324B"/>
        <circle cx="28" cy="25" r="1.8" fill="#23324B"/>
        <path d="m24 29 3.6 2.8-3.6 2.8-3.6-2.8L24 29Z" fill="#F0A04B"/>
        <path d="M17 39h14" stroke="#FFCF66" stroke-width="3" stroke-linecap="round"/>
      </svg>
    </span>`;
}

function brandBlock(link = true) {
  const inner = `${brandMark()}<span class="brand-copy"><strong>Pip <span>&amp;</span> Pals</strong><small>English, one little step at a time</small></span>`;
  return link
    ? `<a class="brand" href="#/" aria-label="Pip and Pals home">${inner}</a>`
    : `<div class="brand">${inner}</div>`;
}

function starsForUnit(entry) {
  if (!entry || !entry.quizAttempts) return 0;
  return starsFor(entry.bestScore ?? 0, entry.bestTotal || 5);
}

function starIcons(count, max = 3) {
  return `<span class="star-row" aria-label="${count} of ${max} stars">${Array.from({ length: max }, (_, index) => `<span class="star${index < count ? ' is-filled' : ''}">${icon('star')}</span>`).join('')}</span>`;
}

function levelInfo(student) {
  const xp = student?.xp || 0;
  const level = student?.level || Math.max(1, Math.floor(xp / 100) + 1);
  return {
    level,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
    current: xp % 100,
    next: 100 - (xp % 100),
  };
}

function dayKey(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isToday(dateInput) {
  return dayKey(dateInput) === dayKey(new Date());
}

function timeAgo(dateInput) {
  if (!dateInput) return 'No activity yet';
  const then = new Date(dateInput).getTime();
  if (Number.isNaN(then)) return 'No activity yet';
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(dateInput).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function shortDate(dateInput) {
  if (!dateInput) return '—';
  return new Date(dateInput).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function localTime(dateInput) {
  if (!dateInput) return '—';
  return new Date(dateInput).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function learningStreak(student, attempts = []) {
  const days = new Set();
  Object.values(student?.completedLessons || {}).forEach((entry) => {
    if (entry?.practiceAt) days.add(dayKey(entry.practiceAt));
  });
  attempts.forEach((attempt) => {
    if (attempt?.createdAt) days.add(dayKey(attempt.createdAt));
  });
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function getStoredSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (parsed && parsed.studentId && parsed.token) return parsed;
  } catch {
    // Ignore a broken local session.
  }
  return null;
}

function saveSession() {
  if (!state.student || !state.token) return;
  localStorage.setItem(SESSION_KEY, JSON.stringify({
    studentId: state.student.id,
    token: state.token,
  }));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  state.student = null;
  state.token = null;
  state.attempts = [];
}

function loadRecentProfiles() {
  try {
    const profiles = JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
    return Array.isArray(profiles) ? profiles.filter((profile) => profile?.id && profile?.token) : [];
  } catch {
    return [];
  }
}

function rememberProfile() {
  if (!state.student || !state.token) return;
  const profiles = loadRecentProfiles().filter((profile) => profile.id !== state.student.id);
  profiles.unshift({
    id: state.student.id,
    token: state.token,
    name: state.student.name,
    avatar: state.student.avatar,
    lastActive: new Date().toISOString(),
  });
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles.slice(0, 6)));
}

function forgetProfile(studentId) {
  const profiles = loadRecentProfiles().filter((profile) => profile.id !== studentId);
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function applySettings() {
  document.documentElement.classList.toggle('text-large', Boolean(state.settings.bigText));
  document.documentElement.classList.toggle('calm-motion', Boolean(state.settings.calmMotion));
  document.documentElement.classList.toggle('wide-text', Boolean(state.settings.wideText));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  applySettings();
}

/* ------------------------------------------------------------------ */
/*  App state + routing                                                */
/* ------------------------------------------------------------------ */

const state = {
  sessionReady: false,
  student: null,
  token: null,
  attempts: [],
  classInfo: { code: APP.defaultClassCode, name: APP.defaultClassName },
  classes: [
    { code: 'Y-8', name: 'Y-8' },
    { code: 'Y-9', name: 'Y-9' },
    { code: 'Y-10', name: 'Y-10' },
  ],
  route: { name: 'home' },
  settings: loadSettings(),
  joinAvatar: 'fox',
  joinName: '',
  joinCode: APP.defaultClassCode,
  joinBusy: false,
  joinError: '',
  practice: null,
  quiz: null,
  lastStepKey: '',
  pendingSpeech: '',
  focusTask: false,
  celebrate: false,
  overlay: null,
  teacher: {
    pin: sessionStorage.getItem(TEACHER_SESSION_KEY) || '',
    token: sessionStorage.getItem(TEACHER_TOKEN_KEY) || '',
    account: null,
    loginMode: 'account',
    loginId: '',
    signup: { displayName: '', teacherId: '' },
    authConfig: {
      loaded: false,
      signupOpen: true,
      pinEnabled: true,
      hasTeacherAccount: false,
    },
    shareUrlIndex: 0,
    selectedClassCode: sessionStorage.getItem('pipPals.teacherClass.v1') || '',
    settingsDraftClasses: null,
    settingsBusy: false,
    settingsError: '',
    data: null,
    loading: false,
    error: '',
    detail: null,
    detailLoading: false,
    query: '',
    filter: 'all',
    refreshing: false,
  },
};

function getShareEndpoints() {
  const urls = state.teacher.data?.network?.urls || [];
  if (urls.length) return urls;
  const shareClass = state.teacher.data?.shareClass || state.teacher.data?.class || state.classInfo;
  const code = encodeURIComponent(shareClass?.code || APP.defaultClassCode);
  const origin = location.origin;
  return [{
    name: 'current',
    address: location.hostname,
    url: origin,
    joinUrl: `${origin}/#/join?code=${code}`,
    kind: location.hostname === '127.0.0.1' || location.hostname === 'localhost' ? 'local' : 'lan',
  }];
}

function getSelectedShareEndpoint() {
  const list = getShareEndpoints();
  const idx = Math.max(0, Math.min(state.teacher.shareUrlIndex || 0, list.length - 1));
  return { endpoint: list[idx], list, index: idx };
}

function teacherAuthed() {
  return Boolean(state.teacher.token || state.teacher.pin);
}

function teacherAuthOptions() {
  return state.teacher.token
    ? { teacherToken: state.teacher.token }
    : { teacherPin: state.teacher.pin };
}

function teacherAuthHeaders() {
  return state.teacher.token
    ? { 'x-teacher-token': state.teacher.token }
    : { 'x-teacher-pin': state.teacher.pin };
}

function teacherDisplayName() {
  return state.teacher.account?.displayName
    || (state.teacher.pin ? 'Demo teacher' : 'Teacher');
}

function clearTeacherSession() {
  state.teacher.pin = '';
  state.teacher.token = '';
  state.teacher.account = null;
  state.teacher.data = null;
  state.teacher.error = '';
  state.teacher.detail = null;
  sessionStorage.removeItem(TEACHER_SESSION_KEY);
  sessionStorage.removeItem(TEACHER_TOKEN_KEY);
}

function blankPractice() {
  return {
    index: 0,
    selected: null,
    picked: [],
    checked: false,
    correct: false,
    wrongCount: 0,
    revealed: false,
    completed: false,
    finishing: false,
  };
}

function blankQuiz() {
  return {
    started: false,
    index: 0,
    selected: null,
    picked: [],
    checked: false,
    correct: false,
    answers: [],
    result: null,
    saving: false,
    error: '',
  };
}

function parseRoute() {
  const raw = (location.hash || '#/').replace(/^#\/?/, '');
  const [pathPart, queryString = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  if (!segments.length) return { name: 'home' };
  if (segments[0] === 'join') {
    const code = new URLSearchParams(queryString).get('code') || new URLSearchParams(location.search).get('code') || '';
    return { name: 'join', code: code.trim().toUpperCase() };
  }
  if (segments[0] === 'map') return { name: 'map' };
  if (segments[0] === 'library') {
    return segments[1] ? { name: 'library-material', materialId: segments[1] } : { name: 'library' };
  }
  if (segments[0] === 'teacher') {
    if (segments[1] === 'signup') return { name: 'teacher-signup' };
    if (segments[1] === 'library') {
      if (segments[2] === 'edit') return { name: 'teacher-library-edit', materialId: segments[3] || null };
      return { name: 'teacher-library' };
    }
    return { name: 'teacher' };
  }
  if (segments[0] === 'lesson' && segments[1]) {
    const step = new URLSearchParams(queryString).get('step') || 'learn';
    return { name: 'lesson', lessonId: segments[1], step: ['learn', 'practice', 'quiz'].includes(step) ? step : 'learn' };
  }
  return { name: 'home' };
}

function go(path) {
  const target = path.startsWith('#') ? path : `#${path}`;
  if (location.hash === target) {
    handleRoute();
    return;
  }
  location.hash = target;
}

function replacePath(path) {
  const target = path.startsWith('#') ? path : `#${path}`;
  history.replaceState(null, '', target);
}

function resolvedRoute() {
  let route = parseRoute();
  if ((route.name === 'map' || route.name === 'lesson' || route.name === 'library' || route.name === 'library-material') && !state.student) {
    route = { name: 'join' };
    replacePath('/join');
  }
  if (route.name === 'lesson' && !getUnit(route.lessonId)) {
    route = state.student ? { name: 'map' } : { name: 'join' };
    replacePath(state.student ? '/map' : '/join');
  }
  if (route.name === 'teacher-signup' && teacherAuthed()) {
    route = { name: 'teacher' };
    replacePath('/teacher');
  }
  return route;
}

function currentUnit() {
  return state.route.name === 'lesson' ? getUnit(state.route.lessonId) : null;
}

function currentTask() {
  const unit = currentUnit();
  if (!unit) return null;
  if (state.route.step === 'practice') return unit.tasks[state.practice?.index ?? 0] || null;
  if (state.route.step === 'quiz' && state.quiz?.started && !state.quiz.result) return unit.quiz[state.quiz.index] || null;
  return null;
}

function currentInteraction() {
  if (state.route.step === 'practice') return state.practice;
  if (state.route.step === 'quiz') return state.quiz;
  return null;
}

function practiceComplete(unit = currentUnit()) {
  if (!unit) return false;
  return Boolean(state.student?.completedLessons?.[unit.id]?.practice);
}

function queueSpeech(text) {
  state.pendingSpeech = text || '';
}

function speechForTask(task) {
  if (!task) return '';
  const pieces = [];
  if (task.passage) {
    task.passage.forEach((line) => pieces.push(`${line.speaker} says: ${line.text}`));
  }
  pieces.push(task.prompt);
  if (task.mode === 'choice' && task.options && !task.pictureOnly) {
    pieces.push(`Your choices are: ${task.options.map((option) => option.label).join(', ')}.`);
  }
  return pieces.join(' ');
}

function handleRoute() {
  const nextRoute = resolvedRoute();
  const needsTeacherLoad = ['teacher', 'teacher-library', 'teacher-library-edit'].includes(nextRoute.name)
    && teacherAuthed() && !state.teacher.data && !state.teacher.loading;
  if (needsTeacherLoad) state.teacher.loading = true;
  state.route = nextRoute;
  if (nextRoute.name === 'join' && nextRoute.code) {
    state.joinCode = nextRoute.code;
  }
  if (nextRoute.name === 'lesson') {
    const unit = getUnit(nextRoute.lessonId);
    const key = `${unit.id}:${nextRoute.step}`;
    if (state.lastStepKey !== key) {
      state.lastStepKey = key;
      if (nextRoute.step === 'practice') {
        state.practice = blankPractice();
        state.quiz = null;
        state.focusTask = true;
        queueSpeech(speechForTask(unit.tasks[0]));
      } else if (nextRoute.step === 'quiz') {
        state.quiz = blankQuiz();
        state.practice = null;
      } else {
        state.practice = null;
        state.quiz = null;
      }
    }
  } else {
    state.lastStepKey = '';
    state.practice = null;
    state.quiz = null;
    state.pendingSpeech = '';
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (needsTeacherLoad) {
    loadTeacherData();
  }
}

/* ------------------------------------------------------------------ */
/*  Network                                                            */
/* ------------------------------------------------------------------ */

async function api(path, { method = 'GET', body, token, teacherPin, teacherToken, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (body) requestHeaders['Content-Type'] = 'application/json';
  if (token) requestHeaders['x-student-token'] = token;
  if (teacherPin) requestHeaders['x-teacher-pin'] = teacherPin;
  if (teacherToken) requestHeaders['x-teacher-token'] = teacherToken;
  const response = await fetch(path, {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(data?.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function fetchHealth() {
  try {
    const data = await api('/api/health');
    if (Array.isArray(data?.classes) && data.classes.length) {
      state.classes = data.classes;
    }
    if (data?.class) {
      state.classInfo = data.class;
      if (state.joinCode === APP.defaultClassCode) state.joinCode = data.class.code;
    }
  } catch {
    // The app still works with its built-in demo class label.
  }
}

async function fetchTeacherAuthConfig() {
  try {
    const cfg = await api('/api/teacher/auth-config');
    state.teacher.authConfig = {
      loaded: true,
      signupOpen: Boolean(cfg?.signupOpen),
      pinEnabled: Boolean(cfg?.pinEnabled),
      hasTeacherAccount: Boolean(cfg?.hasTeacherAccount),
    };
    if (!state.teacher.authConfig.pinEnabled && state.teacher.loginMode === 'pin') {
      state.teacher.loginMode = 'account';
    }
  } catch {
    // Keep defaults if offline or older server.
  }
}

async function copyTextToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // HTTP LAN pages often restrict navigator.clipboard; fall back below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function saveClassroomSettings(payload) {
  state.teacher.settingsBusy = true;
  state.teacher.settingsError = '';
  renderOverlay();
  try {
    const result = await api('/api/teacher/settings', {
      method: 'PUT',
      ...teacherAuthOptions(),
      body: payload,
    });
    if (result.pinChanged && state.teacher.pin && payload.newPin) {
      state.teacher.pin = payload.newPin;
      sessionStorage.setItem(TEACHER_SESSION_KEY, payload.newPin);
    }
    if (result.class) {
      state.classInfo = result.class;
    }
    if (Array.isArray(result.classes) && result.classes.length) {
      state.classes = result.classes.map(({ code, name }) => ({ code, name }));
    }
    state.teacher.settingsBusy = false;
    state.teacher.settingsError = '';
    state.teacher.settingsDraftClasses = null;
    await fetchTeacherAuthConfig();
    closeOverlay();
    await loadTeacherData({ quiet: true });
    toast('Classroom settings saved.');
  } catch (error) {
    state.teacher.settingsBusy = false;
    state.teacher.settingsError = error.message || 'Could not save classroom settings.';
    renderOverlay();
  }
}

async function restoreStudent() {
  const session = getStoredSession();
  if (!session) return;
  try {
    const data = await api(`/api/students/${session.studentId}`, { token: session.token });
    state.student = data.student;
    state.token = session.token;
    state.attempts = data.attempts || [];
    if (data.class) state.classInfo = data.class;
    saveSession();
    rememberProfile();
  } catch (error) {
    if (error.status === 401 || error.status === 404) {
      localStorage.removeItem(SESSION_KEY);
    }
  }
}

async function addPracticeCompletion(unit) {
  if (!state.student || !state.token) return false;
  state.practice.finishing = true;
  render();
  try {
    const result = await api(`/api/students/${state.student.id}/practice`, {
      method: 'POST',
      token: state.token,
      body: { lessonId: unit.id },
    });
    state.student = result.student;
    state.practice.completed = true;
    state.practice.finishing = false;
    state.practice.xpEarned = result.firstTime ? 20 : 0;
    state.celebrate = true;
    playSuccess();
    toast(result.firstTime ? 'Practice complete — +20 XP!' : 'Practice complete. Lovely work!');
    render();
    return true;
  } catch (error) {
    state.practice.finishing = false;
    render();
    toast(error.message || 'Could not save your practice. Please try again.', 'error');
    return false;
  }
}

async function submitQuiz(unit) {
  if (!state.student || state.quiz.saving) return;
  state.quiz.saving = true;
  state.quiz.error = '';
  render();
  try {
    const result = await api(`/api/students/${state.student.id}/quiz`, {
      method: 'POST',
      token: state.token,
      body: {
        lessonId: unit.id,
        answers: state.quiz.answers,
      },
    });
    state.student = result.student;
    state.attempts = [result.attempt, ...state.attempts];
    state.quiz.result = {
      score: result.attempt.score,
      total: result.attempt.total,
      stars: result.stars,
      attempt: result.attempt,
      answers: [...state.quiz.answers],
    };
    state.quiz.saving = false;
    state.celebrate = true;
    playSuccess();
    render();
    announce(`Quiz finished. You got ${result.attempt.score} out of ${result.attempt.total}.`);
  } catch (error) {
    state.quiz.saving = false;
    state.quiz.error = error.message || 'Could not save your quiz.';
    render();
  }
}

async function restoreTeacherSession() {
  if (state.teacher.token) {
    try {
      const data = await api('/api/teacher/me', { teacherToken: state.teacher.token });
      state.teacher.account = data.teacher;
      state.teacher.pin = '';
      sessionStorage.removeItem(TEACHER_SESSION_KEY);
      return;
    } catch {
      state.teacher.token = '';
      sessionStorage.removeItem(TEACHER_TOKEN_KEY);
    }
  }
  if (state.teacher.pin) {
    state.teacher.account = {
      teacherId: 'pin-access',
      displayName: 'Demo teacher',
      role: 'teacher',
      legacy: true,
      authType: 'pin',
    };
  }
}

async function loadTeacherData({ quiet = false } = {}) {
  if (!teacherAuthed()) return;
  if (quiet) state.teacher.refreshing = true;
  else state.teacher.loading = true;
  state.teacher.error = '';
  if (!quiet) render();
  try {
    const query = state.teacher.selectedClassCode
      ? `?classCode=${encodeURIComponent(state.teacher.selectedClassCode)}`
      : '';
    const data = await api(`/api/teacher/overview${query}`, teacherAuthOptions());
    state.teacher.data = data;
    if (data.selectedClassCode) {
      state.teacher.selectedClassCode = data.selectedClassCode;
      sessionStorage.setItem('pipPals.teacherClass.v1', data.selectedClassCode);
    }
    if (Array.isArray(data.classes) && data.classes.length) {
      state.classes = data.classes.map(({ code, name }) => ({ code, name }));
    }
    state.teacher.loading = false;
    state.teacher.refreshing = false;
    render();
  } catch (error) {
    state.teacher.loading = false;
    state.teacher.refreshing = false;
    if (error.status === 401) {
      clearTeacherSession();
      state.teacher.error = 'Your teacher session has ended. Please sign in again.';
    } else {
      state.teacher.error = error.message;
    }
    render();
  }
}

async function loginTeacher(pin) {
  state.teacher.loading = true;
  state.teacher.error = '';
  state.teacher.pin = pin;
  state.teacher.token = '';
  state.teacher.account = null;
  sessionStorage.removeItem(TEACHER_TOKEN_KEY);
  render();
  try {
    const result = await api('/api/teacher/login', { method: 'POST', body: { pin } });
    state.teacher.account = result.teacher || {
      teacherId: 'pin-access',
      displayName: 'Demo teacher',
      legacy: true,
      authType: 'pin',
    };
    sessionStorage.setItem(TEACHER_SESSION_KEY, pin);
    await loadTeacherData();
  } catch (error) {
    state.teacher.pin = '';
    state.teacher.loading = false;
    state.teacher.error = error.message || 'That PIN does not match.';
    sessionStorage.removeItem(TEACHER_SESSION_KEY);
    render();
  }
}

async function loginTeacherAccount(teacherId, password) {
  state.teacher.loading = true;
  state.teacher.error = '';
  state.teacher.loginId = teacherId;
  state.teacher.pin = '';
  state.teacher.token = '';
  state.teacher.account = null;
  sessionStorage.removeItem(TEACHER_SESSION_KEY);
  render();
  try {
    const result = await api('/api/teacher/account/login', {
      method: 'POST',
      body: { teacherId, password },
    });
    state.teacher.token = result.token;
    state.teacher.account = result.teacher;
    sessionStorage.setItem(TEACHER_TOKEN_KEY, result.token);
    await loadTeacherData();
  } catch (error) {
    state.teacher.token = '';
    state.teacher.loading = false;
    state.teacher.error = error.message || 'That teacher ID and password do not match.';
    sessionStorage.removeItem(TEACHER_TOKEN_KEY);
    render();
  }
}

async function signupTeacher({ displayName, teacherId, password }) {
  state.teacher.loading = true;
  state.teacher.error = '';
  state.teacher.signup = { displayName, teacherId };
  state.teacher.pin = '';
  state.teacher.token = '';
  state.teacher.account = null;
  sessionStorage.removeItem(TEACHER_SESSION_KEY);
  render();
  try {
    const result = await api('/api/teacher/signup', {
      method: 'POST',
      body: { displayName, teacherId, password },
    });
    state.teacher.token = result.token;
    state.teacher.account = result.teacher;
    sessionStorage.setItem(TEACHER_TOKEN_KEY, result.token);
    await fetchTeacherAuthConfig();
    await loadTeacherData();
    go('/teacher');
    toast('Teacher account created. Public sign-up is now locked.');
  } catch (error) {
    state.teacher.token = '';
    state.teacher.loading = false;
    state.teacher.error = error.message || 'Your teacher account could not be created.';
    sessionStorage.removeItem(TEACHER_TOKEN_KEY);
    render();
  }
}

function handleTeacherSignupSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const displayName = String(form.get('displayName') || '').trim();
  const teacherId = String(form.get('teacherId') || '').trim();
  const password = String(form.get('password') || '');
  const confirm = String(form.get('confirmPassword') || '');
  state.teacher.signup = { displayName, teacherId };
  if (password !== confirm) {
    state.teacher.error = 'The two passwords do not match.';
    render();
    return;
  }
  if (password.length < 8) {
    state.teacher.error = 'Your password needs at least 8 characters.';
    render();
    return;
  }
  signupTeacher({ displayName, teacherId, password });
}

async function openTeacherStudent(studentId) {
  state.overlay = 'teacher-student';
  state.teacher.detail = null;
  state.teacher.detailLoading = true;
  renderOverlay();
  try {
    const detail = await api(`/api/teacher/student/${studentId}`, teacherAuthOptions());
    state.teacher.detail = detail;
  } catch (error) {
    state.overlay = null;
    toast(error.message || 'Could not load learner details.', 'error');
    renderOverlay();
    return;
  } finally {
    state.teacher.detailLoading = false;
  }
  renderOverlay();
}

async function exportProgress() {
  if (!teacherAuthed()) return;
  try {
    const selected = state.teacher.selectedClassCode || 'ALL';
    const response = await fetch(`/api/teacher/export?classCode=${encodeURIComponent(selected)}`, {
      headers: teacherAuthHeaders(),
    });
    if (!response.ok) throw new Error('Could not prepare the CSV.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = selected === 'ALL' ? 'all' : selected.toLowerCase();
    link.download = `pip-and-pals-${slug}-progress.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Progress sheet downloaded.');
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/*  Sound, speech, celebration, feedback                               */
/* ------------------------------------------------------------------ */

let audioContext = null;

function soundContext() {
  if (!state.settings.sound) return null;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

function playTone(frequency, startOffset, duration, type = 'sine', volume = 0.045) {
  const ctx = soundContext();
  if (!ctx) return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, ctx.currentTime + startOffset);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(ctx.currentTime + startOffset);
  oscillator.stop(ctx.currentTime + startOffset + duration + 0.05);
}

function playSuccess() {
  playTone(523.25, 0, 0.18, 'sine', 0.04);
  playTone(659.25, 0.1, 0.2, 'sine', 0.035);
  playTone(783.99, 0.2, 0.28, 'sine', 0.03);
}

function playSoftRetry() {
  playTone(392, 0, 0.16, 'sine', 0.025);
  playTone(329.63, 0.12, 0.22, 'sine', 0.02);
}

function playTap() {
  playTone(540, 0, 0.05, 'triangle', 0.012);
}

function speak(text) {
  if (!text || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  const voices = window.speechSynthesis.getVoices();
  const englishVoice = voices.find((voice) => /^en-GB/i.test(voice.lang))
    || voices.find((voice) => /^en/i.test(voice.lang));
  if (englishVoice) utterance.voice = englishVoice;
  utterance.lang = englishVoice?.lang || 'en-GB';
  utterance.rate = 0.82;
  utterance.pitch = 1.03;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
}

function announce(message) {
  const region = $('#live-region');
  if (region) {
    region.textContent = '';
    setTimeout(() => {
      region.textContent = message;
    }, 30);
  }
}

function flushPendingSpeech() {
  const text = state.pendingSpeech;
  state.pendingSpeech = '';
  if (!state.settings.autoRead || !text) return;
  setTimeout(() => speak(text), 240);
}

let toastTimer = null;
function toast(message, type = 'success') {
  const root = $('#toast-root');
  if (!root) return;
  clearTimeout(toastTimer);
  root.innerHTML = `<div class="toast toast-${type}">${icon(type === 'error' ? 'sparkle' : 'check')}<span>${esc(message)}</span></div>`;
  toastTimer = setTimeout(() => {
    root.innerHTML = '';
  }, 4200);
}

function celebrate() {
  if (state.settings.calmMotion) return;
  const root = $('#celebration-root');
  if (!root) return;
  root.innerHTML = '';
  const colours = ['#F4C65F', '#F08A6E', '#4C9B8C', '#8B7EC8', '#F4A9B8'];
  for (let i = 0; i < 28; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colours[i % colours.length];
    piece.style.animationDelay = `${Math.random() * 0.55}s`;
    piece.style.animationDuration = `${1.9 + Math.random() * 1.5}s`;
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 220}px`);
    piece.style.setProperty('--spin', `${Math.random() * 720 - 360}deg`);
    piece.style.borderRadius = i % 3 === 0 ? '50%' : '3px';
    root.appendChild(piece);
  }
  setTimeout(() => {
    root.innerHTML = '';
  }, 3700);
}

function showOverlay(kind) {
  state.overlay = kind;
  renderOverlay();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function closeOverlay() {
  state.overlay = null;
  state.teacher.detail = null;
  renderOverlay();
}

/* ------------------------------------------------------------------ */
/*  Render: shared pieces                                              */
/* ------------------------------------------------------------------ */

const app = $('#app');
const overlayRoot = $('#overlay-root');
let libraryUI = null;

function guestHeader({ minimal = false } = {}) {
  if (minimal) {
    return `
      <header class="site-header minimal-header">
        <div class="header-inner">
          ${brandBlock()}
          <a class="text-link" href="#/">${icon('arrowLeft')} Back home</a>
        </div>
      </header>`;
  }
  return `
    <header class="site-header">
      <div class="header-inner">
        ${brandBlock()}
        <nav class="guest-nav" aria-label="Main navigation">
          <button class="nav-link" type="button" data-action="scroll-how">How it works</button>
          <button class="nav-link" type="button" data-action="go-teacher">For teachers</button>
          <button class="btn btn-primary btn-small" type="button" data-action="begin">
            ${state.student ? 'Continue learning' : 'Start learning'}
            ${icon('arrowRight')}
          </button>
        </nav>
      </div>
    </header>`;
}

function studentHeader() {
  const student = state.student;
  const avatar = getAvatar(student?.avatar);
  const stars = student?.stars || 0;
  const routeName = state.route?.name || 'map';
  const pathActive = routeName === 'map' || routeName === 'lesson';
  const libraryActive = routeName === 'library' || routeName === 'library-material';
  const libraryCount = libraryUI?.studentTabCount?.() || 0;
  return `
    <header class="site-header app-header">
      <div class="header-inner">
        ${brandBlock()}
        <div class="student-header-actions">
          <span class="class-pill hide-small">${icon('leaf')} ${esc(state.classInfo.name)}</span>
          <span class="stars-pill" title="Stars earned from quizzes">${icon('star')} <strong>${stars}</strong><span class="sr-only">stars</span></span>
          <button class="icon-button" type="button" data-action="open-settings" aria-label="Open learning settings">
            ${icon('settings')}
          </button>
          <button class="avatar-button" type="button" data-action="open-settings" aria-label="${esc(student?.name || 'Learner')} — open settings">
            <span class="avatar-bubble" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
            <span class="avatar-name hide-small">${esc(student?.name || '')}</span>
          </button>
        </div>
      </div>
      <nav class="student-nav" aria-label="Learner sections">
        <div class="header-inner student-nav-inner">
          <a class="student-nav-tab${pathActive ? ' is-active' : ''}" href="#/map">${icon('home')} My learning path</a>
          <a class="student-nav-tab${libraryActive ? ' is-active' : ''}" href="#/library">${icon('library')} Extended materials${libraryCount ? ` <span class="student-nav-count">${libraryCount}</span>` : ''}</a>
        </div>
      </nav>
    </header>`;
}

function appFooter() {
  return `
    <footer class="site-footer app-footer">
      <p>${icon('heart')} Made for calm, confident learning. Inspired by the themes of New Concept English, Book 1.</p>
      <p class="footer-small">Pip &amp; Pals · An independent learning companion</p>
    </footer>`;
}

/* ------------------------------------------------------------------ */
/*  Render: landing + join                                            */
/* ------------------------------------------------------------------ */

function renderLanding() {
  const hasStudent = Boolean(state.student);
  const studentName = state.student?.name;
  return `
    <div class="landing-page">
      ${guestHeader()}
      <main id="main">
        <section class="hero container">
          <div class="hero-copy">
            <p class="eyebrow"><span class="eyebrow-dot"></span> Made for gentle learning</p>
            <h1>Little steps.<br><span class="highlight">Big confidence.</span></h1>
            <p class="hero-lede">A friendly English companion for every kind of learner. Listen, play and grow — one calm little step at a time.</p>
            <div class="hero-actions">
              <button class="btn btn-primary btn-hero" type="button" data-action="begin">
                ${hasStudent ? `Keep going, ${esc(studentName)}` : 'Start my adventure'}
                ${icon('arrowRight')}
              </button>
              <button class="btn btn-ghost btn-hero" type="button" data-action="go-teacher">
                ${icon('users')} I’m a teacher
              </button>
            </div>
            <ul class="hero-checks" aria-label="Learning features">
              <li>${icon('check')} No timers</li>
              <li>${icon('check')} Read aloud</li>
              <li>${icon('check')} Go at your pace</li>
            </ul>
            <p class="hero-footnote">Inspired by New Concept English, Book 1 · Made for SEN and early English learners</p>
          </div>
          <div class="hero-art" aria-label="Pip the bird cheering you on">
            <div class="art-blob blob-one"></div>
            <div class="art-blob blob-two"></div>
            <div class="art-frame">
              <div class="speech-bubble">
                <span class="tiny-spark">✦</span>
                One little step<br>is still a step!
              </div>
              <div class="pip-stage">${pipSvg()}</div>
              <div class="word-float word-float-one"><span>hello!</span><span class="mini-sound">${icon('speaker')}</span></div>
              <div class="word-float word-float-two"><span>My name is…</span><span class="tiny-star">${icon('star')}</span></div>
              <div class="floating-spark spark-one">✦</div>
              <div class="floating-spark spark-two">✦</div>
              <div class="art-caption"><span class="online-dot"></span> Pip is cheering you on</div>
            </div>
          </div>
        </section>

        <section class="how-section" id="how">
          <div class="container">
            <div class="section-heading centered">
              <p class="eyebrow">How it works</p>
              <h2>Grow at your own pace</h2>
              <p>Three small steps, always in the same order — so every learner knows what comes next.</p>
            </div>
            <div class="how-grid">
              <article class="how-card how-sun">
                <span class="how-icon">${icon('book')}</span>
                <span class="how-number">01</span>
                <h3>Meet the words</h3>
                <p>Look, listen and tap to hear friendly words and short sentences from each lesson theme.</p>
              </article>
              <article class="how-card how-mint">
                <span class="how-icon">${icon('build')}</span>
                <span class="how-number">02</span>
                <h3>Play with practice</h3>
                <p>Three tiny challenges with hints, gentle retries and absolutely no timer.</p>
              </article>
              <article class="how-card how-rose">
                <span class="how-icon">${icon('star')}</span>
                <span class="how-number">03</span>
                <h3>Show what you know</h3>
                <p>A short five-question quiz. Every finished quiz earns a star and helps the teacher support you.</p>
              </article>
            </div>
            <div class="support-strip">
              <div class="support-intro">
                <span class="support-icon">${icon('heart')}</span>
                <div>
                  <strong>Made with SEN-friendly design</strong>
                  <p>Simple words, one thing at a time, and plenty of ways to feel successful.</p>
                </div>
              </div>
              <div class="support-pills">
                <span>🔊 Listen to everything</span>
                <span>🫧 Calm motion</span>
                <span>🔠 Bigger text</span>
                <span>🌱 Gentle feedback</span>
              </div>
            </div>
          </div>
        </section>

        <section class="teacher-teaser container">
          <div class="teacher-teaser-copy">
            <p class="eyebrow eyebrow-dark">For teachers</p>
            <h2>See the small wins.<br>Spot who needs a hand.</h2>
            <p>Quiz outcomes turn into a clear, kind picture of progress — no extra marking, no complicated setup.</p>
            <button class="btn btn-dark" type="button" data-action="go-teacher">Open teacher space ${icon('arrowRight')}</button>
          </div>
          <div class="teacher-teaser-card" aria-hidden="true">
            <div class="mini-dash-head">
              <span>Sunflower Class</span><span class="mini-pill">This week</span>
            </div>
            <div class="mini-bars">
              <div class="mini-bar-row"><span class="mini-avatar">🦊</span><span class="mini-name">Mia</span><span class="mini-track"><i style="width:80%"></i></span><strong>80%</strong></div>
              <div class="mini-bar-row"><span class="mini-avatar">🐼</span><span class="mini-name">Leo</span><span class="mini-track"><i style="width:60%"></i></span><strong>60%</strong></div>
              <div class="mini-bar-row"><span class="mini-avatar">🦉</span><span class="mini-name">Isla</span><span class="mini-track"><i style="width:97%"></i></span><strong>97%</strong></div>
            </div>
            <div class="mini-toast">🌱 3 learners to check in with</div>
          </div>
        </section>

        <section class="final-cta container">
          <div class="final-cta-card">
            <div class="final-cta-pip">${pipSvg('pip-small')}</div>
            <div>
              <p class="eyebrow eyebrow-dark">Ready when you are</p>
              <h2>Every big learner starts with one little step.</h2>
            </div>
            <button class="btn btn-primary" type="button" data-action="begin">
              ${hasStudent ? 'Back to my path' : 'Let’s begin'} ${icon('arrowRight')}
            </button>
          </div>
        </section>
      </main>
      ${appFooter()}
    </div>`;
}

function renderJoin() {
  const avatars = AVATARS.map((avatar) => `
    <button
      class="avatar-choice${state.joinAvatar === avatar.id ? ' is-selected' : ''}"
      type="button"
      data-action="choose-avatar"
      data-avatar="${esc(avatar.id)}"
      aria-label="${esc(avatar.name)} buddy"
      aria-pressed="${state.joinAvatar === avatar.id}"
      style="--avatar-bg:${esc(avatar.bg)}">
      <span>${avatar.emoji}</span>
      <small>${esc(avatar.name)}</small>
    </button>`).join('');

  const recentProfiles = loadRecentProfiles().filter((profile) => profile.id !== state.student?.id);
  const recentLearners = recentProfiles.length
    ? `<div class="recent-learners">
        <span class="mini-label">Learning here before?</span>
        <div class="recent-learner-grid">
          ${recentProfiles.map((profile) => {
            const avatar = getAvatar(profile.avatar);
            return `<button class="recent-learner" type="button" data-action="resume-profile" data-profile="${esc(profile.id)}">
              <span class="avatar-bubble" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
              <span>${esc(profile.name)}</span>
              ${icon('arrowRight')}
            </button>`;
          }).join('')}
        </div>
      </div>`
    : '';

  const returning = state.student
    ? `<div class="returning-note">
        <span class="avatar-bubble" style="--avatar-bg:${esc(getAvatar(state.student.avatar).bg)}">${getAvatar(state.student.avatar).emoji}</span>
        <div><strong>You’re already signed in as ${esc(state.student.name)}.</strong><span>Jump back onto your learning path whenever you’re ready.</span></div>
        <button class="btn btn-soft btn-small" type="button" data-action="begin">Continue ${icon('arrowRight')}</button>
      </div>`
    : '';

  return `
    <div class="join-page">
      ${guestHeader({ minimal: true })}
      <main id="main" class="join-shell container">
        <div class="join-layout">
          <section class="join-story">
            <div class="join-story-blob"></div>
            <div class="join-story-pip">${pipSvg()}</div>
            <div class="join-quote">
              <span class="quote-mark">“</span>
              <p>Every word you try is a little seed. Let’s grow it together.</p>
              <span class="quote-by">— Pip</span>
            </div>
            <ul class="join-promises">
              <li>${icon('check')} Go slowly. There is no clock.</li>
              <li>${icon('check')} Listen as often as you like.</li>
              <li>${icon('check')} Mistakes are part of learning.</li>
            </ul>
          </section>
          <section class="join-card">
            ${returning}
            ${recentLearners}
            <p class="eyebrow">Let’s get to know you</p>
            <h1>What should we call you?</h1>
            <p class="join-lede">A few quick choices, then your little English adventure begins.</p>
            <form id="join-form" class="join-form" autocomplete="off">
              <div class="field-group">
                <label for="learner-name">My name</label>
                <input id="learner-name" name="name" type="text" maxlength="24" required placeholder="e.g. Mia" value="${esc(state.joinName)}" />
              </div>
              <fieldset class="avatar-field">
                <legend>Pick your buddy</legend>
                <div class="avatar-grid">${avatars}</div>
              </fieldset>
              <div class="field-group class-code-group">
                <label for="class-code">Class code <span class="optional">(from your teacher)</span></label>
                ${state.classes.length > 1 ? `
                  <div class="join-class-chips" role="group" aria-label="Choose your classroom">
                    ${state.classes.map((cls) => {
                      const active = String(state.joinCode || '').trim().toUpperCase() === cls.code.toUpperCase();
                      return `<button class="join-class-chip${active ? ' is-selected' : ''}" type="button" data-action="select-join-class" data-code="${esc(cls.code)}" aria-pressed="${active}">${esc(cls.name)}</button>`;
                    }).join('')}
                  </div>` : ''}
                <input id="class-code" name="classCode" type="text" maxlength="16" value="${esc(state.joinCode)}" />
                <p class="field-hint">${state.joinError ? '' : (() => {
                  const matched = state.classes.find((c) => c.code.toUpperCase() === String(state.joinCode || '').trim().toUpperCase());
                  const label = matched ? matched.name : state.classInfo.name;
                  return `Your class is <strong>${esc(label)}</strong>.${state.route?.code ? ' Class code filled automatically from the QR code.' : ''}`;
                })()}</p>
              </div>
              ${state.joinError ? `<div class="form-error" role="alert">${icon('sparkle')} ${esc(state.joinError)}</div>` : ''}
              <button class="btn btn-primary btn-full" type="submit" ${state.joinBusy ? 'disabled' : ''}>
                ${state.joinBusy ? '<span class="button-spinner"></span> Making your space…' : `Start my adventure ${icon('arrowRight')}`}
              </button>
            </form>
            <p class="privacy-note">${icon('lock')} Your name and quiz results are only shared with your teacher.</p>
          </section>
        </div>
      </main>
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Render: student map                                               */
/* ------------------------------------------------------------------ */

function unitCta(unit, entry) {
  if (!entry?.practice) {
    return { label: 'Start this step', step: 'learn', style: 'btn-primary' };
  }
  if (!entry?.quizAttempts) {
    return { label: 'Try the quiz', step: 'quiz', style: 'btn-primary' };
  }
  return { label: 'Keep practising', step: 'learn', style: 'btn-soft' };
}

function unitStatus(entry) {
  if (!entry?.practice) return { label: 'New', className: 'status-new' };
  if (!entry?.quizAttempts) return { label: 'Practised', className: 'status-progress' };
  return { label: 'Quiz done', className: 'status-done' };
}

function renderMap() {
  const student = state.student;
  const avatar = getAvatar(student.avatar);
  const level = levelInfo(student);
  const entries = student.completedLessons || {};
  const practiced = Object.values(entries).filter((entry) => entry?.practice).length;
  const quizzed = Object.values(entries).filter((entry) => entry?.quizAttempts).length;
  const streak = learningStreak(student, state.attempts);
  const didSomethingToday = Object.values(entries).some((entry) => entry?.practiceAt && isToday(entry.practiceAt))
    || state.attempts.some((attempt) => isToday(attempt.createdAt));
  const nextUnit = COURSE.find((unit) => !entries[unit.id]?.quizAttempts) || COURSE[COURSE.length - 1];
  const allDone = COURSE.every((unit) => entries[unit.id]?.quizAttempts);
  const allWords = COURSE.flatMap((unit) => unit.words.map((word) => ({ ...word, unitTitle: unit.title })));
  const word = allWords[Math.floor(Date.now() / 86400000) % allWords.length];
  const totalStars = student.stars || 0;

  const path = COURSE.map((unit) => {
    const entry = entries[unit.id] || null;
    const stars = starsForUnit(entry);
    const status = unitStatus(entry);
    const cta = unitCta(unit, entry);
    const isNext = !allDone && unit.id === nextUnit.id;
    return `
      <article class="path-item accent-${unit.accent}${isNext ? ' is-next' : ''}">
        <div class="path-marker" aria-hidden="true">
          <span class="path-emoji">${unit.emoji}</span>
          ${entry?.quizAttempts ? `<span class="path-check">${icon('check')}</span>` : ''}
        </div>
        <div class="unit-card">
          <div class="unit-topline">
            <span class="unit-lesson">${esc(unit.lessonLabel)}</span>
            <span class="status-pill ${status.className}">${status.label}</span>
          </div>
          <div class="unit-title-row">
            <div>
              <h3>${esc(unit.title)}</h3>
              <p>${esc(unit.intro)}</p>
            </div>
            ${entry?.quizAttempts ? starIcons(stars) : `<span class="unit-star-ghost" aria-label="Stars to earn">${[1, 2, 3].map(() => `<span class="star">${icon('star')}</span>`).join('')}</span>`}
          </div>
          <div class="unit-meta">
            <span class="unit-chip">${icon('ear')} Listen</span>
            <span class="unit-chip">${icon('build')} Build</span>
            <span class="unit-chip">${icon('book')} Read</span>
            ${entry?.bestScore != null ? `<span class="unit-score">Best quiz: <strong>${entry.bestScore}/${entry.bestTotal || 5}</strong></span>` : ''}
          </div>
          <div class="unit-bottom">
            <div class="unit-progress">
              <span class="mini-label">${entry?.quizAttempts ? 'Step complete' : entry?.practice ? 'Practice complete' : '3 little tasks'}</span>
              <div class="progress-track small"><span style="width:${entry?.quizAttempts ? 100 : entry?.practice ? 55 : 8}%"></span></div>
            </div>
            <button class="btn btn-small ${cta.style}" type="button" data-action="open-lesson" data-lesson="${unit.id}" data-step="${cta.step}">
              ${cta.label} ${icon('arrowRight')}
            </button>
          </div>
        </div>
      </article>`;
  }).join('');

  return `
    <div class="student-page">
      ${studentHeader()}
      <main id="main" class="app-main container">
        <section class="welcome-card">
          <div class="welcome-decor welcome-decor-one"></div>
          <div class="welcome-decor welcome-decor-two"></div>
          <div class="welcome-copy">
            <div class="welcome-topline">
              <p class="eyebrow eyebrow-light">Welcome back</p>
              ${streak >= 2 ? `<span class="streak-pill">🔥 ${streak}-day streak</span>` : ''}
            </div>
            <h1>Hi, ${esc(student.name)}! <span class="wave-hand">👋</span></h1>
            <p>${allDone
              ? 'You have explored every little path. Revisit any step and keep your English growing.'
              : `Your next little step is <strong>${esc(nextUnit.title)}</strong>. You don’t have to rush — Pip is right here.`}</p>
            <div class="level-row">
              <span class="level-badge">${icon('leaf')} Level ${level.level} · ${esc(level.title)}</span>
              <div class="level-progress">
                <div class="progress-track light"><span style="width:${level.current}%"></span></div>
                <span>${level.next} XP to next level</span>
              </div>
            </div>
          </div>
          <div class="welcome-pip">
            <div class="welcome-bubble">You’re doing<br>great! ${icon('star')}</div>
            ${pipSvg('pip-hero-small')}
          </div>
        </section>

        <div class="map-layout">
          <section class="path-section" aria-labelledby="path-heading">
            <div class="section-heading-row">
              <div>
                <p class="eyebrow">Your learning path</p>
                <h2 id="path-heading">Pick a little step</h2>
              </div>
              <span class="class-pill">${icon('leaf')} ${esc(state.classInfo.name)}</span>
            </div>
            <div class="learning-path">${path}</div>
          </section>

          <aside class="map-sidebar">
            <section class="side-card goal-card">
              <div class="side-card-top">
                <span class="side-icon sun">${icon('star')}</span>
                <span class="mini-label">Today’s little goal</span>
              </div>
              <h3>${didSomethingToday ? 'Goal complete!' : 'One practice or quiz'}</h3>
              <p>${didSomethingToday ? 'You showed up today. That counts.' : 'A tiny step is plenty. You’ve got this.'}</p>
              <div class="goal-progress">
                <div class="progress-track"><span style="width:${didSomethingToday ? 100 : 0}%"></span></div>
                <span>${didSomethingToday ? '1 of 1 done' : '0 of 1 done'}</span>
              </div>
              ${didSomethingToday ? `<div class="goal-stamp">${icon('check')} Nice one</div>` : ''}
            </section>

            <section class="side-card word-card-side">
              <div class="side-card-top">
                <span class="side-icon mint">${icon('book')}</span>
                <span class="mini-label">Word pocket</span>
              </div>
              <div class="pocket-word">
                <span class="pocket-emoji">${word.emoji}</span>
                <div>
                  <strong>${esc(word.word)}</strong>
                  <span>${esc(word.meaning)}</span>
                </div>
                <button class="speak-button" type="button" data-action="speak" data-speak="${esc(word.word)}" aria-label="Hear the word ${esc(word.word)}">${icon('speaker')}</button>
              </div>
              <p class="pocket-from">From ${esc(word.unitTitle)}</p>
            </section>

            <section class="side-card wins-card">
              <div class="side-card-top">
                <span class="side-icon rose">${icon('heart')}</span>
                <span class="mini-label">My little wins</span>
              </div>
              <div class="wins-grid">
                <div><strong>${totalStars}</strong><span>stars</span></div>
                <div><strong>${quizzed}</strong><span>quizzes</span></div>
                <div><strong>${practiced}</strong><span>practised</span></div>
              </div>
              <div class="wins-mascot">
                <span>${avatar.emoji}</span>
                <p>${esc(student.name)}’s little garden is growing.</p>
              </div>
            </section>
          </aside>
        </div>
      </main>
      ${appFooter()}
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Render: lesson shell                                              */
/* ------------------------------------------------------------------ */

function lessonHeader(unit) {
  const entry = state.student.completedLessons?.[unit.id] || {};
  const best = entry.quizAttempts ? starIcons(starsForUnit(entry)) : '';
  return `
    <div class="lesson-topline">
      <button class="text-link" type="button" data-action="back-map">${icon('arrowLeft')} My path</button>
      <span class="lesson-order">Unit ${unit.number} of ${COURSE.length}</span>
    </div>
    <section class="lesson-hero accent-${unit.accent}">
      <div class="lesson-hero-icon" aria-hidden="true">${unit.emoji}</div>
      <div class="lesson-hero-copy">
        <p class="eyebrow">${esc(unit.lessonLabel)} · ${esc(unit.focus)}</p>
        <h1>${esc(unit.title)}</h1>
        <p>${esc(unit.intro)}</p>
      </div>
      ${best ? `<div class="lesson-best">${best}<span>Your best quiz</span></div>` : `<div class="lesson-best subtle">${icon('sparkle')}<span>New little step</span></div>`}
    </section>
    <nav class="step-rail" aria-label="Lesson steps">
      ${[
        { id: 'learn', number: 1, title: 'Learn', note: 'Words & sentences' },
        { id: 'practice', number: 2, title: 'Practise', note: '3 gentle tasks' },
        { id: 'quiz', number: 3, title: 'Quiz', note: '5 quick questions' },
      ].map((step) => {
        const active = state.route.step === step.id;
        const locked = step.id === 'quiz' && !practiceComplete(unit);
        return `
          <button class="step-tab${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}" type="button" data-action="set-step" data-step="${step.id}" aria-current="${active ? 'step' : 'false'}">
            <span class="step-number">${locked ? icon('lock') : step.number}</span>
            <span class="step-text"><strong>${step.title}</strong><small>${step.note}</small></span>
            ${active ? `<span class="step-active-dot"></span>` : ''}
          </button>`;
      }).join('')}
    </nav>`;
}

function renderLearn(unit) {
  return `
    <section class="learn-section">
      <div class="learn-heading">
        <div>
          <p class="eyebrow">Step 1 · Meet the words</p>
          <h2>Words to know</h2>
          <p>Tap any word to hear it. Listen as many times as you like.</p>
        </div>
        <span class="listen-reminder">${icon('speaker')} Sound on</span>
      </div>
      <div class="word-grid">
        ${unit.words.map((word) => `
          <button class="word-tile" type="button" data-action="speak" data-speak="${esc(word.word)}" aria-label="Hear the word ${esc(word.word)}">
            <span class="word-emoji" aria-hidden="true">${word.emoji}</span>
            <span class="word-main"><strong>${esc(word.word)}</strong><span>${esc(word.meaning)}</span></span>
            <span class="word-speaker">${icon('speaker')}</span>
          </button>`).join('')}
      </div>

      <div class="patterns-panel">
        <div class="panel-heading">
          <div>
            <span class="pattern-badge">${icon('sparkle')} Little sentences</span>
            <h2>Say it with Pip</h2>
          </div>
          <span class="hint-copy">Tap the speaker, then try saying it.</span>
        </div>
        <div class="pattern-list">
          ${unit.patterns.map((pattern, index) => `
            <div class="pattern-row">
              <span class="pattern-number">0${index + 1}</span>
              <div class="pattern-text">
                <strong>${esc(pattern.text)}</strong>
                <span>${esc(pattern.hint)}</span>
              </div>
              <button class="speak-button" type="button" data-action="speak" data-speak="${esc(pattern.text)}" aria-label="Hear the sentence ${esc(pattern.text)}">${icon('speaker')}</button>
            </div>`).join('')}
        </div>
      </div>

      <div class="learn-tip">
        <span class="tip-icon">${icon('heart')}</span>
        <p><strong>A gentle tip:</strong> You don’t need to remember everything. Just say the words out loud once or twice.</p>
      </div>

      <div class="learn-action">
        <button class="btn btn-primary btn-large" type="button" data-action="set-step" data-step="practice">
          I’m ready to practise ${icon('arrowRight')}
        </button>
        <span class="hint-copy">3 tiny tasks · no timer</span>
      </div>
    </section>`;
}

function optionMarkup(task, sub, { quiz = false } = {}) {
  const checked = sub.checked;
  return `
    <div class="options-grid${task.pictureOnly ? ' picture-only' : ''}${checked ? ' is-checked' : ''}">
      ${task.options.map((option, index) => {
        const selected = sub.selected === index;
        const revealCorrect = quiz || sub.correct || sub.revealed;
        const isCorrect = checked && revealCorrect && index === task.answer;
        const isWrong = checked && selected && index !== task.answer;
        const showLabel = !task.pictureOnly || checked;
        return `
          <button
            class="answer-card${selected ? ' is-selected' : ''}${isCorrect ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}"
            type="button"
            data-action="select-option"
            data-index="${index}"
            aria-pressed="${selected}"
            ${checked ? 'disabled' : ''}>
            ${option.emoji ? `<span class="answer-emoji" aria-hidden="true">${option.emoji}</span>` : ''}
            ${showLabel ? `<span class="answer-label">${esc(option.label)}</span>` : `<span class="sr-only">${esc(option.label)}</span>`}
            ${checked && isCorrect ? `<span class="answer-state state-correct">${icon('check')}<span class="sr-only">Correct answer</span></span>` : ''}
            ${isWrong ? `<span class="answer-state state-wrong">${icon('close')}<span class="sr-only">Your answer</span></span>` : ''}
            ${selected && !checked ? `<span class="answer-state state-selected">${icon('check')}</span>` : ''}
          </button>`;
      }).join('')}
    </div>`;
}

function buildMarkup(task, sub) {
  const selectedWords = sub.picked.map((bankIndex, position) => {
    const token = task.bank[bankIndex];
    return `<button class="word-token is-selected${sub.checked ? (sub.correct ? ' is-correct' : ' is-wrong') : ''}" type="button" data-action="remove-token" data-index="${position}" aria-label="Remove ${esc(token)}" ${sub.checked ? 'disabled' : ''}>${esc(token)}<span aria-hidden="true">×</span></button>`;
  }).join('');
  return `
    <div class="build-area">
      <div class="build-label">Your sentence</div>
      <div class="selected-words${sub.picked.length ? ' has-words' : ''}" aria-live="polite">
        ${selectedWords || '<span class="build-placeholder">Tap the words below in the right order…</span>'}
      </div>
      <div class="build-label">Word pieces</div>
      <div class="word-bank">
        ${task.bank.map((token, index) => {
          const used = sub.picked.includes(index);
          return `<button class="word-token${used ? ' is-used' : ''}" type="button" data-action="add-token" data-index="${index}" ${used || sub.checked ? 'disabled' : ''}>${esc(token)}</button>`;
        }).join('')}
      </div>
      <p class="build-hint">${icon('sparkle')} Tap a word to add it. Tap your sentence to take a word away.</p>
    </div>`;
}

function correctAnswerText(task) {
  if (task.mode === 'build') return task.answerTokens.join(' ');
  return task.options[task.answer]?.label || '';
}

function passageMarkup(passage) {
  return `
    <div class="reading-card">
      <span class="reading-label">${icon('book')} Read together</span>
      ${passage.map((line) => `<p><span class="speaker-name">${esc(line.speaker)}</span><span>${esc(line.text)}</span></p>`).join('')}
    </div>`;
}

function feedbackMarkup(task, sub, { quiz = false } = {}) {
  if (!sub.checked) return '';
  const correctText = correctAnswerText(task);
  if (sub.correct) {
    return `
      <div class="feedback feedback-success" role="status">
        <span class="feedback-icon">${icon('check')}</span>
        <div>
          <strong>${quiz ? 'Yes! That’s right.' : 'Yes! Lovely work.'}</strong>
          <p>${esc(task.explanation || 'You found it.')}</p>
        </div>
      </div>`;
  }
  if (quiz) {
    return `
      <div class="feedback feedback-kind" role="status">
        <span class="feedback-icon">${icon('sparkle')}</span>
        <div>
          <strong>Good try. Let’s keep going.</strong>
          <p>${esc(task.explanation || '')}</p>
          <p class="answer-reveal">The answer: <strong>${esc(correctText)}</strong></p>
        </div>
      </div>`;
  }
  if (sub.revealed) {
    return `
      <div class="feedback feedback-kind" role="status">
        <span class="feedback-icon">${icon('sparkle')}</span>
        <div>
          <strong>Here it is.</strong>
          <p class="answer-reveal">The answer: <strong>${esc(correctText)}</strong></p>
          <p>${esc(task.explanation || '')}</p>
        </div>
      </div>`;
  }
  return `
    <div class="feedback feedback-try" role="status">
      <span class="feedback-icon">${icon('heart')}</span>
      <div>
        <strong>Almost! Let’s try once more.</strong>
        <p>${esc(task.hint || 'Take your time. You can do this.')}</p>
      </div>
    </div>`;
}

function taskShell(unit, task, sub, { quiz = false } = {}) {
  const skill = SKILL_META[task.skill] || SKILL_META.vocabulary;
  const canCheck = task.mode === 'build'
    ? sub.picked.length === task.bank.length
    : sub.selected !== null;
  return `
    <div class="task-card accent-${unit.accent}">
      <div class="task-topline">
        <span class="skill-chip skill-${skill.color}">${skill.emoji} ${esc(skill.label)}</span>
        <button class="read-button" type="button" data-action="read-task">
          ${icon('speaker')} Read it to me
        </button>
      </div>
      <h2 class="task-prompt">${esc(task.prompt)}</h2>
      ${task.audio ? `
        <button class="audio-card" type="button" data-action="speak" data-speak="${esc(task.audio)}">
          <span class="audio-play">${icon('play')}</span>
          <span class="audio-copy"><strong>Play the sentence</strong><span>Tap to listen again</span></span>
          <span class="audio-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        </button>` : ''}
      ${task.passage ? passageMarkup(task.passage) : ''}
      ${task.mode === 'build' ? buildMarkup(task, sub) : optionMarkup(task, sub, { quiz })}
      ${feedbackMarkup(task, sub, { quiz })}
      <div class="task-actions">
        ${!sub.checked
          ? `<span class="task-hint">${icon('heart')} ${task.mode === 'build' ? 'There’s no rush.' : 'Choose one answer.'}</span>
             <button class="btn btn-primary" type="button" data-action="check-answer" ${canCheck ? '' : 'disabled'}>Check my answer ${icon('check')}</button>`
          : quiz
            ? `<span class="task-hint">${icon('sparkle')} Every question helps your teacher help you.</span>
               <button class="btn btn-primary" type="button" data-action="next-question">${sub === state.quiz && state.quiz.index === unit.quiz.length - 1 ? 'See my results' : 'Next question'} ${icon('arrowRight')}</button>`
            : sub.correct || sub.revealed
              ? `<span class="task-hint">${icon('star')} A little win.</span>
                 <button class="btn btn-primary" type="button" data-action="${sub === state.practice && state.practice.index === unit.tasks.length - 1 ? 'finish-practice' : 'next-task'}">${sub === state.practice && state.practice.index === unit.tasks.length - 1 ? 'Finish practice' : 'Next task'} ${icon('arrowRight')}</button>`
              : `<button class="btn btn-soft" type="button" data-action="retry-task">Try again ${icon('refresh')}</button>
                 <button class="btn btn-ghost" type="button" data-action="reveal-answer">Show me ${icon('sparkle')}</button>`}
      </div>
    </div>`;
}

function renderPractice(unit) {
  if (!state.practice) state.practice = blankPractice();
  const sub = state.practice;
  if (sub.finishing) {
    return `
      <section class="practice-complete">
        <div class="complete-pip">${pipSvg()}</div>
        <span class="big-star">${icon('star')}</span>
        <h2>Saving your little win…</h2>
        <p>Just a moment while Pip puts your practice in your garden.</p>
      </section>`;
  }
  if (sub.completed) {
    return `
      <section class="practice-complete">
        <div class="complete-pip">${pipSvg()}</div>
        <span class="complete-badge">${icon('check')} Practice complete</span>
        <h2>Look at you grow!</h2>
        <p>You finished all three practice tasks. Your quiz is ready whenever you are — and there’s no timer.</p>
        <div class="complete-stats">
          <div><strong>${sub.xpEarned ? `+${sub.xpEarned}` : '✓'}</strong><span>${sub.xpEarned ? 'XP' : 'revisited'}</span></div>
          <div><strong>3/3</strong><span>tasks</span></div>
          <div><strong>⭐</strong><span>quiz unlocked</span></div>
        </div>
        <div class="complete-actions">
          <button class="btn btn-primary btn-large" type="button" data-action="set-step" data-step="quiz">Try the quiz ${icon('arrowRight')}</button>
          <button class="btn btn-ghost" type="button" data-action="back-map">Back to my path</button>
        </div>
      </section>`;
  }
  const task = unit.tasks[sub.index];
  return `
    <section class="task-section">
      <div class="task-progress">
        <div class="task-progress-copy">
          <span class="mini-label">Practice ${sub.index + 1} of ${unit.tasks.length}</span>
          <span>One thing at a time</span>
        </div>
        <div class="task-dots" aria-hidden="true">
          ${unit.tasks.map((_, index) => `<span class="${index < sub.index ? 'is-done' : ''}${index === sub.index ? ' is-current' : ''}"></span>`).join('')}
        </div>
      </div>
      ${taskShell(unit, task, sub)}
      <p class="task-footnote">${icon('heart')} It’s okay to try again. That’s how we learn.</p>
    </section>`;
}

function quizIntro(unit) {
  if (!practiceComplete(unit)) {
    return `
      <section class="locked-card">
        <div class="lock-illustration">${icon('lock')}</div>
        <h2>One little step first</h2>
        <p>Finish the three practice tasks, then your quiz will be ready. Practice helps your brain feel safe with the words.</p>
        <div class="locked-actions">
          <button class="btn btn-primary" type="button" data-action="set-step" data-step="practice">Go to practice ${icon('arrowRight')}</button>
          <button class="btn btn-ghost" type="button" data-action="back-map">Back to my path</button>
        </div>
      </section>`;
  }
  if (!state.quiz) state.quiz = blankQuiz();
  if (!state.quiz.started) {
    return `
      <section class="quiz-intro-card">
        <div class="quiz-intro-pip">${pipSvg('pip-small')}</div>
        <span class="eyebrow">Step 3 · A gentle check-in</span>
        <h2>Ready for a tiny quiz?</h2>
        <p>Five quick questions about <strong>${esc(unit.title)}</strong>. It is not a race, and there is no timer.</p>
        <div class="quiz-promises">
          <span>${icon('clock')} No timer</span>
          <span>${icon('speaker')} Listen again anytime</span>
          <span>${icon('heart')} Mistakes are okay</span>
        </div>
        <button class="btn btn-primary btn-large" type="button" data-action="start-quiz">I’m ready ${icon('arrowRight')}</button>
        <button class="text-link centered-link" type="button" data-action="set-step" data-step="learn">${icon('book')} Review the words first</button>
      </section>`;
  }
  return null;
}

function skillSummaryFromAnswers(answers) {
  const summary = {};
  answers.forEach((answer) => {
    if (!summary[answer.skill]) summary[answer.skill] = { correct: 0, total: 0 };
    summary[answer.skill].total += 1;
    if (answer.correct) summary[answer.skill].correct += 1;
  });
  return summary;
}

function quizResultMarkup(unit) {
  const result = state.quiz.result;
  if (!result) return '';
  const percent = Math.round((result.score / result.total) * 100);
  const message = percent === 100
    ? 'A perfect little quiz. Your garden is blooming!'
    : percent >= 70
      ? 'Wonderful work. You are growing with every try.'
      : 'You finished — and that is something to be proud of. Let’s practise together next time.';
  const skills = skillSummaryFromAnswers(result.answers);
  return `
    <section class="result-card">
      <div class="result-top">
        <div class="result-emoji">${percent === 100 ? '🌟' : percent >= 70 ? '🌱' : '💛'}</div>
        <div>
          <p class="eyebrow">Quiz complete</p>
          <h2>${percent === 100 ? 'Perfect!' : percent >= 70 ? 'Beautiful work!' : 'You did it!'}</h2>
          <p>${esc(message)}</p>
        </div>
        <div class="result-score">
          <strong>${result.score}<span>/${result.total}</span></strong>
          <span>correct</span>
        </div>
      </div>
      <div class="result-stars">${starIcons(result.stars)}<span>${result.stars} star${result.stars === 1 ? '' : 's'} earned</span></div>
      <div class="result-skills">
        <div class="result-section-title">How each little skill went</div>
        ${Object.entries(skills).map(([skillId, value]) => {
          const meta = SKILL_META[skillId] || SKILL_META.vocabulary;
          const skillPercent = value.total ? Math.round((value.correct / value.total) * 100) : 0;
          return `
            <div class="skill-result-row">
              <span class="skill-chip skill-${meta.color}">${meta.emoji} ${esc(meta.label)}</span>
              <div class="progress-track small"><span style="width:${skillPercent}%"></span></div>
              <strong>${value.correct}/${value.total}</strong>
            </div>`;
        }).join('')}
      </div>
      <p class="teacher-share-note">${icon('users')} Your teacher can see this result, so they can celebrate your wins and help with the tricky bits.</p>
      <div class="result-actions">
        <button class="btn btn-primary" type="button" data-action="back-map">Back to my path ${icon('arrowRight')}</button>
        <button class="btn btn-soft" type="button" data-action="review-quiz">Review the words</button>
        <button class="btn btn-ghost" type="button" data-action="retry-quiz">Try quiz again</button>
      </div>
    </section>`;
}

function renderQuiz(unit) {
  if (!state.quiz) state.quiz = blankQuiz();
  const sub = state.quiz;
  const intro = quizIntro(unit);
  if (intro) return intro;
  if (sub.saving && !sub.result) {
    return `
      <section class="practice-complete">
        <div class="complete-pip">${pipSvg()}</div>
        <span class="big-star">${icon('star')}</span>
        <h2>Saving your quiz…</h2>
        <p>Pip is writing your stars into your learning garden.</p>
      </section>`;
  }
  if (sub.result) {
    return quizResultMarkup(unit);
  }
  if (sub.error) {
    return `
      <section class="locked-card error-card">
        <div class="lock-illustration">${icon('heart')}</div>
        <h2>Your quiz is safe.</h2>
        <p>${esc(sub.error)} Your answers are still here — let’s try saving once more.</p>
        <button class="btn btn-primary" type="button" data-action="save-quiz">Try saving again ${icon('refresh')}</button>
      </section>`;
  }
  const task = unit.quiz[sub.index];
  return `
    <section class="task-section quiz-section">
      <div class="task-progress">
        <div class="task-progress-copy">
          <span class="mini-label">Question ${sub.index + 1} of ${unit.quiz.length}</span>
          <span>Take all the time you need</span>
        </div>
        <div class="quiz-pips" aria-hidden="true">
          ${unit.quiz.map((_, index) => `<span class="${index < sub.index ? 'is-done' : ''}${index === sub.index ? ' is-current' : ''}"></span>`).join('')}
        </div>
      </div>
      ${taskShell(unit, task, sub, { quiz: true })}
      <p class="task-footnote">${icon('heart')} One question at a time. That’s all.</p>
    </section>`;
}

function renderLesson() {
  const unit = currentUnit();
  if (!unit) return '';
  return `
    <div class="student-page lesson-page">
      ${studentHeader()}
      <main id="main" class="lesson-main container">
        ${lessonHeader(unit)}
        <div class="lesson-content">
          ${state.route.step === 'learn' ? renderLearn(unit) : state.route.step === 'practice' ? renderPractice(unit) : renderQuiz(unit)}
        </div>
        ${libraryUI ? libraryUI.renderLessonExtras(unit) : ''}
      </main>
      ${appFooter()}
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Render: teacher                                                   */
/* ------------------------------------------------------------------ */

function statusClass(status) {
  if (status === 'Needs support') return 'status-support';
  if (status === 'Check in') return 'status-check';
  if (status === 'Getting started') return 'status-new';
  return 'status-done';
}

function safeQrSvg(url, opts = {}) {
  try {
    return renderQrSvg(url, opts);
  } catch {
    return '<div class="qr-fallback">QR unavailable for this URL length</div>';
  }
}

function renderTeacherLogin() {
  const authCfg = state.teacher.authConfig;
  const pinEnabled = authCfg.pinEnabled;
  const signupOpen = authCfg.signupOpen;
  const mode = pinEnabled && state.teacher.loginMode === 'pin' ? 'pin' : 'account';
  return `
    <div class="teacher-page teacher-login-page">
      <header class="site-header minimal-header">
        <div class="header-inner">
          ${brandBlock()}
          <a class="text-link" href="#/">${icon('arrowLeft')} Pupil app</a>
        </div>
      </header>
      <main id="main" class="teacher-login-shell container">
        <div class="teacher-login-card">
          <div class="teacher-login-art">
            <span class="teacher-chip">${icon('chart')} Teacher space</span>
            <div class="teacher-art-pip">${pipSvg()}</div>
            <div class="teacher-art-note">Small wins, clearly seen.</div>
          </div>
          <div class="teacher-login-form-wrap">
            <p class="eyebrow">Welcome, teacher</p>
            <h1>Your teaching space.</h1>
            <p>Sign in to share your classroom QR code, manage class settings, review learner progress and add custom materials.</p>
            ${pinEnabled ? `
              <div class="teacher-auth-tabs" role="tablist" aria-label="Teacher sign-in method">
                <button class="teacher-auth-tab${mode === 'account' ? ' is-active' : ''}" type="button" role="tab" aria-selected="${mode === 'account'}" data-action="teacher-login-mode" data-mode="account">Teacher account</button>
                <button class="teacher-auth-tab${mode === 'pin' ? ' is-active' : ''}" type="button" role="tab" aria-selected="${mode === 'pin'}" data-action="teacher-login-mode" data-mode="pin">PIN access</button>
              </div>` : ''}
            ${state.teacher.error ? `<div class="form-error" role="alert">${icon('sparkle')} ${esc(state.teacher.error)}</div>` : ''}
            ${mode === 'pin' ? `
              <form id="teacher-form" class="teacher-form">
                <label for="teacher-pin">Teacher PIN</label>
                <div class="pin-row">
                  <input id="teacher-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="20" placeholder="Enter your classroom PIN" required />
                  <button class="btn btn-primary" type="submit" ${state.teacher.loading ? 'disabled' : ''}>${state.teacher.loading ? '<span class="button-spinner"></span> Opening…' : `Enter ${icon('arrowRight')}`}</button>
                </div>
                <p class="pin-hint">${icon('lock')} You can change or turn off PIN access anytime in Classroom Settings.</p>
              </form>` : `
              <form id="teacher-account-form" class="teacher-form">
                <label for="teacher-account-id">Teacher ID</label>
                <input id="teacher-account-id" name="teacherId" type="text" autocomplete="username" maxlength="40" placeholder="e.g. ms.chen" required value="${esc(state.teacher.loginId)}" />
                <label for="teacher-account-password">Password</label>
                <input id="teacher-account-password" name="password" type="password" autocomplete="current-password" maxlength="200" placeholder="Your password" required />
                <button class="btn btn-primary btn-full" type="submit" ${state.teacher.loading ? 'disabled' : ''}>${state.teacher.loading ? '<span class="button-spinner"></span> Signing in…' : `Sign in ${icon('arrowRight')}`}</button>
                <p class="pin-hint">${icon('lock')} Passwords are stored as a secure hash, never as plain text.</p>
              </form>`}
            ${signupOpen ? `<p class="teacher-auth-switch">First time setting up this classroom? <a href="#/teacher/signup">Create your teacher account</a></p>` : ''}
          </div>
        </div>
      </main>
    </div>`;
}

function renderTeacherSignup() {
  const locked = state.teacher.authConfig.loaded && !state.teacher.authConfig.signupOpen;
  return `
    <div class="teacher-page teacher-login-page teacher-signup-page">
      <header class="site-header minimal-header">
        <div class="header-inner">
          ${brandBlock()}
          <a class="text-link" href="#/teacher">${icon('arrowLeft')} Back to sign in</a>
        </div>
      </header>
      <main id="main" class="teacher-login-shell container">
        <div class="teacher-login-card teacher-signup-card">
          <div class="teacher-login-art teacher-signup-art">
            <span class="teacher-chip">${icon('lock')} ${locked ? 'Sign-up locked' : 'New teacher account'}</span>
            <div class="teacher-art-pip">${pipSvg()}</div>
            <div class="teacher-art-note">${locked ? 'Protected classroom space.' : 'Your own little staffroom.'}</div>
          </div>
          <div class="teacher-login-form-wrap">
            ${locked ? `
              <p class="eyebrow">Classroom protection</p>
              <h1>Teacher sign-up is locked.</h1>
              <p>A teacher account has already been created for this classroom, so public sign-up is turned off to keep learner data safe.</p>
              <p class="pin-hint">${icon('lock')} If you need to add another teacher, sign in first and temporarily open sign-up in <strong>Classroom Settings</strong>.</p>
              <a class="btn btn-primary btn-full" href="#/teacher">Go to teacher sign in ${icon('arrowRight')}</a>
            ` : `
              <p class="eyebrow">Create your account</p>
              <h1>Make your teacher space.</h1>
              <p>Choose a teacher ID and password. Once your account is created, public sign-up will lock automatically.</p>
              ${state.teacher.error ? `<div class="form-error" role="alert">${icon('sparkle')} ${esc(state.teacher.error)}</div>` : ''}
              <form id="teacher-signup-form" class="teacher-form">
                <label for="teacher-signup-name">Your name <span class="optional">(shown in the dashboard)</span></label>
                <input id="teacher-signup-name" name="displayName" type="text" autocomplete="name" maxlength="60" minlength="2" placeholder="e.g. Ms Chen" required value="${esc(state.teacher.signup.displayName)}" />
                <label for="teacher-signup-id">Teacher ID</label>
                <input id="teacher-signup-id" name="teacherId" type="text" autocomplete="username" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._@-]{2,39}" title="3–40 letters, numbers, dots, dashes, underscores or @" placeholder="e.g. ms.chen" required value="${esc(state.teacher.signup.teacherId)}" />
                <p class="field-hint">3–40 characters. Letters, numbers, dots, dashes, underscores or @. Not case-sensitive.</p>
                <label for="teacher-signup-password">Password</label>
                <input id="teacher-signup-password" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="200" placeholder="At least 8 characters" required />
                <label for="teacher-signup-confirm">Confirm password</label>
                <input id="teacher-signup-confirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="200" placeholder="Type it again" required />
                <button class="btn btn-primary btn-full" type="submit" ${state.teacher.loading ? 'disabled' : ''}>${state.teacher.loading ? '<span class="button-spinner"></span> Creating your account…' : `Create teacher account ${icon('arrowRight')}`}</button>
                <p class="pin-hint">${icon('lock')} Your password is salted and hashed on the server. We never store or show it in plain text.</p>
              </form>
              <p class="teacher-auth-switch">Already have an account? <a href="#/teacher">Sign in</a></p>
            `}
          </div>
        </div>
      </main>
    </div>`;
}

function teacherSkillTotals(attempts) {
  const totals = {};
  attempts.forEach((attempt) => {
    Object.entries(attempt.skills || {}).forEach(([skill, value]) => {
      if (!totals[skill]) totals[skill] = { correct: 0, total: 0 };
      totals[skill].correct += value.correct || 0;
      totals[skill].total += value.total || 0;
    });
  });
  return totals;
}

function renderTeacherDashboard() {
  const data = state.teacher.data;
  if (!data) return '';
  const { kpis, students, unitStats, recentAttempts, activity, class: classInfo } = data;
  const shareClass = data.shareClass || classInfo;
  const classList = Array.isArray(data.classes) && data.classes.length ? data.classes : state.classes.map((c) => ({ ...c, studentCount: 0 }));
  const selectedClassCode = data.selectedClassCode || shareClass.code;
  const showingAll = selectedClassCode === 'ALL';
  const totalAllStudents = data.totalAllStudents ?? students.length;
  const allCount = students.length;
  const supportCount = students.filter((student) => ['Needs support', 'Check in'].includes(student.status)).length;
  const newCount = students.filter((student) => student.status === 'Getting started').length;
  const maxActivity = Math.max(1, ...activity.map((day) => day.count));

  const learnerRows = students.map((student) => {
    const avatar = getAvatar(student.avatar);
    const avg = student.avgPct;
    return `
      <button class="learner-row" type="button" data-action="teacher-student" data-student="${esc(student.id)}" data-name="${esc(student.name.toLowerCase())}" data-status="${esc(student.status)}" data-support="${['Needs support', 'Check in'].includes(student.status)}" data-new="${student.status === 'Getting started'}">
        <span class="learner-person">
          <span class="avatar-bubble" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
          <span class="learner-name-wrap">
            <strong>${esc(student.name)}${showingAll && student.classCode ? ` <span class="learner-class-badge">${esc(student.classCode)}</span>` : ''}</strong>
            <span class="status-pill ${statusClass(student.status)}">${esc(student.status)}</span>
          </span>
        </span>
        <span class="learner-progress-cell">
          <span class="cell-label">Path</span>
          <span class="cell-value">${student.quizUnits} of ${COURSE.length} units</span>
          <span class="progress-track small"><span style="width:${Math.round((student.quizUnits / COURSE.length) * 100)}%"></span></span>
        </span>
        <span class="learner-average-cell">
          <span class="cell-label">Quiz average</span>
          <span class="cell-value">${avg == null ? '<span class="muted">No quizzes yet</span>' : `<strong>${avg}%</strong>`}</span>
          ${avg == null ? '<span class="progress-track small"><span style="width:0%"></span></span>' : `<span class="progress-track small"><span style="width:${avg}%"></span></span>`}
        </span>
        <span class="learner-active-cell">
          <span class="cell-label">Last active</span>
          <span class="cell-value">${esc(timeAgo(student.lastActive))}</span>
          <span class="cell-sub">${student.quizAttempts} quiz${student.quizAttempts === 1 ? '' : 'zes'} taken</span>
        </span>
        <span class="learner-arrow">${icon('chevron')}</span>
      </button>`;
  }).join('');

  const { endpoint: shareEndpoint, list: shareList, index: shareIdx } = getSelectedShareEndpoint();
  const cfg = data.settings || {};
  const needsSecurityAction = Boolean(cfg.usingDefaultPin || cfg.teacherAccountCount === 0);
  const inlineQr = safeQrSvg(shareEndpoint.joinUrl, { margin: 3, label: `Scan to join ${shareClass.name}` });

  return `
    <div class="teacher-page">
      <header class="site-header teacher-header">
        <div class="header-inner">
          ${brandBlock()}
          <div class="teacher-header-actions">
            <span class="teacher-chip">${icon('chart')} Teacher space</span>
            <span class="class-pill hide-small">${icon('users')} ${esc(teacherDisplayName())}</span>
            <a class="text-link hide-small" href="#/teacher/library">${icon('library')} Material library</a>
            <a class="text-link hide-small" href="#/">${icon('home')} Pupil app</a>
            <button class="icon-button" type="button" data-action="open-classroom-settings" aria-label="Classroom settings" title="Classroom settings">${icon('settings')}</button>
            <button class="icon-button" type="button" data-action="teacher-logout" aria-label="Log out of teacher space">${icon('logout')}</button>
          </div>
        </div>
      </header>
      <main id="main" class="teacher-main container">
        <section class="teacher-intro">
          <div>
            <p class="eyebrow">${showingAll ? `All classrooms · ${classList.map((c) => c.code).join(' / ')}` : `${esc(classInfo.name)} · ${esc(classInfo.code)}`}</p>
            <h1>Every little win, <span class="highlight">in view.</span></h1>
            <p>Live quiz outcomes and clear next steps for your learners. No extra marking, just a kinder view of progress.</p>
          </div>
          <div class="teacher-intro-actions">
            <span class="updated-note">${icon('clock')} Updated ${esc(shortDate(data.generatedAt))} at ${esc(localTime(data.generatedAt))}</span>
            <button class="btn btn-soft btn-small" type="button" data-action="open-classroom-settings">${icon('settings')} Class settings</button>
            <button class="btn btn-soft btn-small" type="button" data-action="teacher-refresh" ${state.teacher.refreshing ? 'disabled' : ''}>${icon('refresh')} ${state.teacher.refreshing ? 'Refreshing…' : 'Refresh'}</button>
            <button class="btn btn-primary btn-small" type="button" data-action="teacher-export">${icon('download')} Export CSV</button>
          </div>
        </section>

        <section class="classroom-switcher-bar" aria-label="Switch classroom">
          <div class="classroom-switcher-label">${icon('users')} Classrooms</div>
          <div class="classroom-switcher-tabs" role="tablist" aria-label="Choose classroom">
            ${classList.map((cls) => {
              const isActive = !showingAll && selectedClassCode.toUpperCase() === cls.code.toUpperCase();
              return `
                <button class="classroom-tab${isActive ? ' is-active' : ''}" type="button" role="tab" aria-selected="${isActive}" data-action="teacher-select-class" data-code="${esc(cls.code)}">
                  <span class="classroom-tab-name">${esc(cls.name)}</span>
                  <span class="classroom-tab-count">${cls.studentCount ?? 0}</span>
                </button>`;
            }).join('')}
            <button class="classroom-tab classroom-tab-all${showingAll ? ' is-active' : ''}" type="button" role="tab" aria-selected="${showingAll}" data-action="teacher-select-class" data-code="ALL">
              <span class="classroom-tab-name">All classes</span>
              <span class="classroom-tab-count">${totalAllStudents}</span>
            </button>
          </div>
        </section>

        ${needsSecurityAction ? `
          <section class="classroom-security-banner" role="status">
            <div class="classroom-security-copy">
              <span class="classroom-security-icon">${icon('lock')}</span>
              <div>
                <strong>${cfg.teacherAccountCount === 0 ? 'Finish teacher protection before class' : 'Still using the default classroom PIN'}</strong>
                <p>${cfg.teacherAccountCount === 0
                  ? 'Sign out once to create your own teacher account (which automatically locks public sign-up), then change or turn off PIN access in Class settings.'
                  : 'Change your classroom PIN or turn PIN access off in Class settings so students cannot open the teacher dashboard.'}</p>
              </div>
            </div>
            <button class="btn btn-soft btn-small" type="button" data-action="open-classroom-settings">${icon('settings')} Open class settings</button>
          </section>` : ''}

        <section class="classroom-share-card" aria-label="Share classroom with students">
          <button class="classroom-qr-preview" type="button" data-action="open-classroom-qr" aria-label="Enlarge classroom QR code for projection" title="Click to enlarge QR code for the classroom screen">
            ${inlineQr}
            <span>${icon('expand')} Project QR</span>
          </button>
          <div class="classroom-share-body">
            <div class="classroom-share-top">
              <div>
                <p class="eyebrow">Same Wi-Fi classroom share</p>
                <h2>Scan to join ${esc(shareClass.name)}</h2>
              </div>
              <span class="classroom-code-pill">Class code: <strong>${esc(shareClass.code)}</strong></span>
            </div>
            <p class="classroom-share-hint">Students on the same Wi-Fi can scan this QR code with an iPad or phone camera to jump straight in with the class code pre-filled.</p>
            <div class="classroom-share-url-row">
              <code class="classroom-share-url">${esc(shareEndpoint.url)}/</code>
              ${shareList.length > 1 ? `
                <label class="classroom-net-picker">
                  <span class="sr-only">Choose network interface</span>
                  <select data-classroom-net="1" aria-label="Network address">
                    ${shareList.map((item, i) => `<option value="${i}" ${i === shareIdx ? 'selected' : ''}>${esc(item.address)} (${esc(item.name)}${item.kind === 'vpn' ? ' · VPN' : ' · Wi-Fi/LAN'})</option>`).join('')}
                  </select>
                </label>` : ''}
            </div>
            <div class="classroom-share-actions">
              <button class="btn btn-primary btn-small" type="button" data-action="open-classroom-qr">${icon('qr')} Project QR full screen</button>
              <button class="btn btn-soft btn-small" type="button" data-action="copy-share-url">${icon('copy')} Copy join link</button>
              <button class="btn btn-soft btn-small" type="button" data-action="open-classroom-settings">${icon('settings')} Edit class &amp; PIN</button>
            </div>
          </div>
        </section>

        <section class="kpi-grid" aria-label="Class overview">
          <article class="kpi-card kpi-sky">
            <span class="kpi-icon">${icon('users')}</span>
            <span class="kpi-label">Learners</span>
            <strong>${kpis.totalStudents}</strong>
            <span class="kpi-note">${esc(classInfo.name)}</span>
          </article>
          <article class="kpi-card kpi-mint">
            <span class="kpi-icon">${icon('clock')}</span>
            <span class="kpi-label">Active this week</span>
            <strong>${kpis.activeThisWeek}<span class="kpi-denominator">/${kpis.totalStudents}</span></strong>
            <span class="kpi-note">${kpis.activeThisWeek === kpis.totalStudents ? 'The whole class checked in' : 'Shown some activity in 7 days'}</span>
          </article>
          <article class="kpi-card kpi-sun">
            <span class="kpi-icon">${icon('star')}</span>
            <span class="kpi-label">Average quiz score</span>
            <strong>${kpis.avgScore}<span class="kpi-denominator">%</span></strong>
            <span class="kpi-note">${kpis.quizzesThisWeek} quiz${kpis.quizzesThisWeek === 1 ? '' : 'zes'} this week</span>
          </article>
          <article class="kpi-card kpi-rose">
            <span class="kpi-icon">${icon('heart')}</span>
            <span class="kpi-label">Need a check-in</span>
            <strong>${kpis.needsSupport}</strong>
            <span class="kpi-note">${kpis.needsSupport ? 'Gentle support may help' : 'Everyone is finding their feet'}</span>
          </article>
        </section>

        <div class="teacher-grid">
          <section class="panel learners-panel" aria-labelledby="learners-heading">
            <div class="panel-header">
              <div>
                <p class="eyebrow">Your learners</p>
                <h2 id="learners-heading">Progress at a glance</h2>
              </div>
              <span class="panel-count" id="filter-count">${allCount} learners</span>
            </div>
            <div class="learner-tools">
              <label class="search-box">
                ${icon('search')}
                <span class="sr-only">Search learners</span>
                <input id="student-search" type="search" placeholder="Search a learner…" value="${esc(state.teacher.query)}" />
              </label>
              <div class="filter-chips" role="group" aria-label="Filter learners">
                <button class="filter-chip${state.teacher.filter === 'all' ? ' is-active' : ''}" type="button" data-action="filter-students" data-filter="all" aria-pressed="${state.teacher.filter === 'all'}">All ${allCount}</button>
                <button class="filter-chip${state.teacher.filter === 'support' ? ' is-active' : ''}" type="button" data-action="filter-students" data-filter="support" aria-pressed="${state.teacher.filter === 'support'}">Check in ${supportCount}</button>
                <button class="filter-chip${state.teacher.filter === 'new' ? ' is-active' : ''}" type="button" data-action="filter-students" data-filter="new" aria-pressed="${state.teacher.filter === 'new'}">New ${newCount}</button>
              </div>
            </div>
            <div class="learner-list-head" aria-hidden="true">
              <span>Learner</span><span>Path</span><span>Quiz average</span><span>Activity</span><span></span>
            </div>
            <div id="learner-list" class="learner-list">${learnerRows || '<p class="empty-state">No learners have joined yet.</p>'}</div>
            <p class="empty-state empty-filter" id="filter-empty" hidden>No learners match that filter.</p>
            <p class="panel-footnote">${icon('sparkle')} Select a learner to see their quiz history, skills and a gentle support suggestion.</p>
          </section>

          <aside class="teacher-aside">
            <section class="panel activity-panel" aria-labelledby="activity-heading">
              <div class="panel-header compact">
                <div>
                  <p class="eyebrow">Class rhythm</p>
                  <h2 id="activity-heading">This week</h2>
                </div>
              </div>
              <div class="activity-chart" role="img" aria-label="Quiz attempts over the last seven days">
                ${activity.map((day) => `
                  <div class="activity-column">
                    <span class="activity-value">${day.count}</span>
                    <div class="activity-track"><span style="height:${Math.max(7, Math.round((day.count / maxActivity) * 100))}%"></span></div>
                    <span class="activity-day">${esc(day.label)}</span>
                  </div>`).join('')}
              </div>
              <p class="activity-note">${kpis.quizzesThisWeek} quiz attempts in the last 7 days.</p>
            </section>

            <section class="panel recent-panel" aria-labelledby="recent-heading">
              <div class="panel-header compact">
                <div>
                  <p class="eyebrow">Little wins</p>
                  <h2 id="recent-heading">Recent quizzes</h2>
                </div>
              </div>
              <ul class="recent-list">
                ${recentAttempts.length ? recentAttempts.slice(0, 6).map((attempt) => {
                  const avatar = getAvatar(attempt.avatar);
                  return `
                    <li class="recent-item">
                      <span class="avatar-bubble small" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
                      <span class="recent-copy">
                        <strong>${esc(attempt.name)}</strong>
                        <span>${esc(attempt.lessonTitle)} · ${esc(timeAgo(attempt.createdAt))}</span>
                      </span>
                      <span class="score-badge${attempt.score / attempt.total >= 0.8 ? ' is-high' : attempt.score / attempt.total < 0.6 ? ' is-low' : ''}">${attempt.score}/${attempt.total}</span>
                    </li>`;
                }).join('') : '<li class="empty-state">No quizzes yet. They’ll appear here as learners finish.</li>'}
              </ul>
            </section>
          </aside>
        </div>

        <section class="panel unit-panel" aria-labelledby="units-heading">
          <div class="panel-header">
            <div>
              <p class="eyebrow">Across the little path</p>
              <h2 id="units-heading">Where the class is growing</h2>
            </div>
            <span class="panel-count">${COURSE.length} units</span>
          </div>
          <div class="unit-stat-grid">
            ${unitStats.map((unit, index) => {
              const courseUnit = getUnit(unit.id);
              return `
                <article class="unit-stat-card accent-${courseUnit?.accent || 'sun'}">
                  <div class="unit-stat-top">
                    <span class="unit-stat-icon">${courseUnit?.emoji || '🌱'}</span>
                    <div><span>${esc(unit.lessonLabel)}</span><strong>${esc(unit.title)}</strong></div>
                    <span class="unit-stat-number">${String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <div class="unit-stat-metrics">
                    <div><strong>${unit.practiced}</strong><span>practised</span></div>
                    <div><strong>${unit.learnersQuizzed}</strong><span>quizzed</span></div>
                    <div><strong>${unit.avgPct == null ? '—' : `${unit.avgPct}%`}</strong><span>average</span></div>
                  </div>
                  <div class="progress-track small"><span style="width:${unit.avgPct == null ? 0 : unit.avgPct}%"></span></div>
                </article>`;
            }).join('')}
          </div>
        </section>
        <section class="teacher-library-banner">
          <div class="teacher-library-banner-copy">
            <span class="teacher-library-banner-icon">${icon('library')}</span>
            <div>
              <p class="eyebrow eyebrow-dark">Beyond the built-in course</p>
              <h2>Your custom material library</h2>
              <p>Upload textbooks, worksheets, readings, audio and exercises, link them to an NCE unit, and see who has opened or finished them.</p>
            </div>
          </div>
          <a class="btn btn-primary" href="#/teacher/library">Open material library ${icon('arrowRight')}</a>
        </section>
        <p class="teacher-footer-note">${icon('lock')} This dashboard is for the teacher’s eyes. Results save automatically when a learner completes a quiz.</p>
      </main>
    </div>`;
}

function renderTeacher() {
  if (!teacherAuthed() || !state.teacher.data) {
    if (state.teacher.loading && teacherAuthed()) {
      return `
        <div class="teacher-page teacher-login-page">
          <header class="site-header minimal-header"><div class="header-inner">${brandBlock()}</div></header>
          <main id="main" class="teacher-login-shell container">
            <div class="teacher-loading">
              <div class="loading-pip">${pipSvg('pip-small')}</div>
              <h2>Opening teacher space…</h2>
              <p>Gathering the latest little wins.</p>
            </div>
          </main>
        </div>`;
    }
    return renderTeacherLogin();
  }
  return renderTeacherDashboard();
}

/* ------------------------------------------------------------------ */
/*  Render: overlays                                                  */
/* ------------------------------------------------------------------ */

function settingsOverlay() {
  const student = state.student;
  const avatar = getAvatar(student?.avatar);
  const settingRows = [
    { key: 'autoRead', title: 'Read aloud automatically', note: 'Pip reads each question and the answer choices.' },
    { key: 'bigText', title: 'Bigger text', note: 'Make words larger and easier to see.' },
    { key: 'calmMotion', title: 'Calm motion', note: 'Turn off floating and celebration animations.' },
    { key: 'wideText', title: 'Extra word spacing', note: 'Add more space between letters and words.' },
    { key: 'sound', title: 'Gentle sounds', note: 'Soft chimes for answers and little wins.' },
  ];
  return `
    <div class="modal-layer" data-action="close-overlay">
      <div class="settings-card" role="dialog" aria-modal="true" aria-labelledby="settings-title" data-stop-overlay>
        <div class="settings-head">
          <div>
            <p class="eyebrow">Make it yours</p>
            <h2 id="settings-title">Learning settings</h2>
          </div>
          <button class="icon-button" type="button" data-action="close-overlay" aria-label="Close settings" data-autofocus>${icon('close')}</button>
        </div>
        ${student ? `<div class="settings-person">
          <span class="avatar-bubble" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
          <div><strong>${esc(student.name)}</strong><span>Level ${levelInfo(student).level} · ${esc(levelInfo(student).title)}</span></div>
          <span class="stars-pill">${icon('star')} ${student.stars || 0}</span>
        </div>` : ''}
        <div class="settings-list">
          ${settingRows.map((row) => `
            <label class="setting-row">
              <span>
                <strong>${esc(row.title)}</strong>
                <span>${esc(row.note)}</span>
              </span>
              <span class="toggle">
                <input type="checkbox" data-setting="${row.key}" ${state.settings[row.key] ? 'checked' : ''} />
                <span class="toggle-track" aria-hidden="true"><span></span></span>
              </span>
            </label>`).join('')}
        </div>
        <div class="settings-footer">
          <button class="text-button danger" type="button" data-action="sign-out">${icon('logout')} Switch learner</button>
          <button class="btn btn-primary" type="button" data-action="close-overlay">Done ${icon('check')}</button>
        </div>
        <p class="settings-note">${icon('heart')} These settings stay on this device. You can change them whenever you like.</p>
      </div>
    </div>`;
}

function teacherDrawer() {
  const loading = state.teacher.detailLoading;
  const detail = state.teacher.detail;
  let content = '';
  if (loading) {
    content = `<div class="drawer-loading"><div class="loading-pip">${pipSvg('pip-small')}</div><p>Gathering learner details…</p></div>`;
  } else if (detail) {
    const student = detail.student;
    const avatar = getAvatar(student.avatar);
    const skillTotals = teacherSkillTotals(detail.attempts);
    const skillRows = Object.entries(skillTotals).map(([skillId, value]) => {
      const meta = SKILL_META[skillId] || SKILL_META.vocabulary;
      const pct = value.total ? Math.round((value.correct / value.total) * 100) : 0;
      return `
        <div class="drawer-skill-row">
          <span class="skill-chip skill-${meta.color}">${meta.emoji} ${esc(meta.label)}</span>
          <div class="progress-track small"><span style="width:${pct}%"></span></div>
          <strong>${pct}%</strong>
        </div>`;
    }).join('');
    const notes = [];
    if (!student.quizAttempts) {
      notes.push('No quiz attempt yet. Begin with a supported practice session and read the questions aloud together.');
    } else {
      const weakest = Object.entries(skillTotals)
        .filter(([, value]) => value.total > 0)
        .sort((a, b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total))[0];
      if (weakest) {
        const meta = SKILL_META[weakest[0]] || SKILL_META.vocabulary;
        const pct = Math.round((weakest[1].correct / weakest[1].total) * 100);
        if (pct < 70) notes.push(`Focus next on ${meta.label.toLowerCase()} — ${pct}% correct so far. A short, repeated practice would help.`);
        else notes.push(`${meta.label} is a current strength at ${pct}%. Celebrate it and keep building confidence.`);
      }
      if (student.avgPct != null && student.avgPct < 65) {
        notes.push('Overall quiz scores are below 65%. Try shorter sessions, reading aloud and letting the learner retry practice before the quiz.');
      }
      if (student.daysInactive >= 4) {
        notes.push(`It has been ${student.daysInactive} days since the last activity. A gentle check-in may help re-engage them.`);
      }
      if (!notes.length) notes.push('Steady, positive progress. Keep offering encouragement and a little repetition.');
    }
    content = `
      <div class="drawer-person">
        <span class="avatar-bubble large" style="--avatar-bg:${esc(avatar.bg)}">${avatar.emoji}</span>
        <div>
          <h2>${esc(student.name)}</h2>
          <span class="status-pill ${statusClass(student.status)}">${esc(student.status)}</span>
          <span class="drawer-last-active">${icon('clock')} Last active ${esc(timeAgo(student.lastActive))}</span>
        </div>
      </div>
      <div class="drawer-kpis">
        <div><span>Quiz average</span><strong>${student.avgPct == null ? '—' : `${student.avgPct}%`}</strong></div>
        <div><span>Quizzes taken</span><strong>${student.quizAttempts}</strong></div>
        <div><span>Units quizzed</span><strong>${student.quizUnits}<small>/${COURSE.length}</small></strong></div>
        <div><span>Stars earned</span><strong>${student.stars} ⭐</strong></div>
      </div>
      <section class="drawer-section">
        <h3>${icon('heart')} What to notice</h3>
        <ul class="support-notes">${notes.map((note) => `<li>${esc(note)}</li>`).join('')}</ul>
      </section>
      <section class="drawer-section">
        <h3>${icon('ear')} Skills across all quizzes</h3>
        ${skillRows || '<p class="muted">Skills will appear after the first quiz.</p>'}
      </section>
      <section class="drawer-section">
        <h3>${icon('leaf')} Little path progress</h3>
        <div class="drawer-unit-list">
          ${detail.units.map((unit) => {
            const courseUnit = getUnit(unit.id);
            return `
              <div class="drawer-unit-row">
                <span class="drawer-unit-emoji">${courseUnit?.emoji || '🌱'}</span>
                <span class="drawer-unit-copy"><strong>${esc(unit.title)}</strong><span>${unit.practice ? 'Practised' : 'Not practised yet'}${unit.quizAttempts ? ` · best ${unit.bestScore}/${unit.bestTotal}` : ''}</span></span>
                <span class="drawer-unit-status ${unit.quizAttempts ? 'done' : unit.practice ? 'progress' : ''}">${unit.quizAttempts ? `${unit.bestScore}/${unit.bestTotal}` : unit.practice ? 'Ready' : '—'}</span>
              </div>`;
          }).join('')}
        </div>
      </section>
      <section class="drawer-section">
        <h3>${icon('clock')} Quiz history</h3>
        ${detail.attempts.length ? `<div class="attempt-list">
          ${detail.attempts.map((attempt) => `
            <div class="attempt-row">
              <span class="attempt-date">${esc(shortDate(attempt.createdAt))}<small>${esc(localTime(attempt.createdAt))}</small></span>
              <span class="attempt-lesson">${esc(attempt.lessonTitle)}</span>
              <span class="score-badge${attempt.score / attempt.total >= 0.8 ? ' is-high' : attempt.score / attempt.total < 0.6 ? ' is-low' : ''}">${attempt.score}/${attempt.total}</span>
            </div>`).join('')}
        </div>` : '<p class="muted">No quiz attempts yet. Their first one will appear here.</p>'}
      </section>`;
  }
  return `
    <div class="drawer-layer" data-action="close-overlay">
      <aside class="teacher-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-stop-overlay>
        <div class="drawer-topbar">
          <span class="eyebrow" id="drawer-title">Learner profile</span>
          <button class="icon-button" type="button" data-action="close-overlay" aria-label="Close learner profile" data-autofocus>${icon('close')}</button>
        </div>
        <div class="drawer-scroll">${content}</div>
      </aside>
    </div>`;
}

function classroomQrOverlay() {
  const data = state.teacher.data;
  const classInfo = data?.shareClass || data?.class || state.classInfo;
  const { endpoint, list, index } = getSelectedShareEndpoint();
  const bigQr = safeQrSvg(endpoint.joinUrl, { margin: 4, label: `Scan to join ${classInfo.name}` });
  return `
    <div class="modal-layer" data-action="close-overlay">
      <div class="settings-card classroom-qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title" data-stop-overlay>
        <div class="settings-head">
          <div>
            <p class="eyebrow">Classroom projection</p>
            <h2 id="qr-modal-title">Scan to join ${esc(classInfo.name)}</h2>
          </div>
          <button class="icon-button" type="button" data-action="close-overlay" aria-label="Close QR projection" data-autofocus>${icon('close')}</button>
        </div>
        <div class="qr-modal-grid">
          <div class="qr-modal-stage">
            <div class="qr-modal-frame">${bigQr}</div>
            <p class="qr-modal-caption">Point an iPad or phone camera at the QR code</p>
          </div>
          <div class="qr-modal-info">
            <div class="qr-info-block">
              <span class="qr-info-label">Class code</span>
              <strong class="qr-code-giant">${esc(classInfo.code)}</strong>
            </div>
            <div class="qr-info-block">
              <span class="qr-info-label">Or open in a browser</span>
              <code class="qr-url-giant">${esc(endpoint.url)}/</code>
            </div>
            ${list.length > 1 ? `
              <div class="qr-info-block">
                <label class="qr-info-label" for="qr-modal-net">Network address</label>
                <select id="qr-modal-net" class="qr-net-select" data-classroom-net="1">
                  ${list.map((item, i) => `<option value="${i}" ${i === index ? 'selected' : ''}>${esc(item.address)} (${esc(item.name)}${item.kind === 'vpn' ? ' · VPN' : ' · Wi-Fi/LAN'})</option>`).join('')}
                </select>
              </div>` : ''}
            <ol class="qr-steps">
              <li>Connect to the same classroom Wi-Fi.</li>
              <li>Scan the QR code (the class code fills in automatically).</li>
              <li>Type your name, pick a buddy and begin.</li>
            </ol>
            <div class="qr-modal-actions">
              <button class="btn btn-primary" type="button" data-action="copy-share-url">${icon('copy')} Copy join link</button>
              <button class="btn btn-soft" type="button" data-action="close-overlay">Close</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function classroomSettingsOverlay() {
  const data = state.teacher.data;
  const classInfo = data?.shareClass || data?.class || state.classInfo;
  const cfg = data?.settings || {
    classes: state.classes,
    className: classInfo.name,
    classCode: classInfo.code,
    pinEnabled: state.teacher.authConfig.pinEnabled,
    hasPin: true,
    usingDefaultPin: false,
    signupPolicy: 'auto',
    signupOpen: state.teacher.authConfig.signupOpen,
    teacherAccountCount: state.teacher.authConfig.hasTeacherAccount ? 1 : 0,
  };
  if (!Array.isArray(state.teacher.settingsDraftClasses) || !state.teacher.settingsDraftClasses.length) {
    const baseList = Array.isArray(cfg.classes) && cfg.classes.length ? cfg.classes : state.classes;
    state.teacher.settingsDraftClasses = baseList.map((item) => ({
      name: item.name,
      code: item.code,
      previousCode: item.code,
    }));
  }
  const draftClasses = state.teacher.settingsDraftClasses;
  const noTeacherAccount = !cfg.teacherAccountCount;
  return `
    <div class="modal-layer" data-action="close-overlay">
      <div class="settings-card classroom-settings-modal" role="dialog" aria-modal="true" aria-labelledby="classroom-settings-title" data-stop-overlay>
        <div class="settings-head">
          <div>
            <p class="eyebrow">Teacher backend</p>
            <h2 id="classroom-settings-title">Classroom settings</h2>
          </div>
          <button class="icon-button" type="button" data-action="close-overlay" aria-label="Close classroom settings" data-autofocus>${icon('close')}</button>
        </div>
        <p class="classroom-settings-lede">Manage your classrooms (e.g. Y-8, Y-9, Y-10) and teacher access. Changes update the classroom QR codes immediately and save to <code>data/classroom-settings.json</code>.</p>
        ${state.teacher.settingsError ? `<div class="form-error" role="alert">${icon('sparkle')} ${esc(state.teacher.settingsError)}</div>` : ''}
        <form id="classroom-settings-form" class="teacher-form classroom-settings-form" autocomplete="off">
          <div class="classroom-settings-box">
            <div class="classroom-list-head">
              <div>
                <strong>Classrooms &amp; join codes</strong>
                <p class="field-hint">Each classroom gets its own QR code, student list and analytics.</p>
              </div>
              <button class="btn btn-soft btn-small" type="button" data-action="add-classroom-row">+ Add classroom</button>
            </div>
            <div class="classroom-editor-list">
              ${draftClasses.map((cls, idx) => `
                <div class="classroom-editor-row" data-class-row="${idx}">
                  <input type="hidden" name="classPrevCode_${idx}" value="${esc(cls.previousCode || '')}" />
                  <div class="field-group">
                    <label for="cfg-cls-name-${idx}">Class name</label>
                    <input id="cfg-cls-name-${idx}" name="className_${idx}" type="text" minlength="2" maxlength="60" required value="${esc(cls.name)}" data-class-field="name" data-class-idx="${idx}" />
                  </div>
                  <div class="field-group">
                    <label for="cfg-cls-code-${idx}">Join code</label>
                    <input id="cfg-cls-code-${idx}" name="classCode_${idx}" type="text" minlength="2" maxlength="16" pattern="[A-Za-z0-9_-]{2,16}" required value="${esc(cls.code)}" data-class-field="code" data-class-idx="${idx}" />
                  </div>
                  ${draftClasses.length > 1 ? `<button class="icon-button classroom-row-remove" type="button" data-action="remove-classroom-row" data-idx="${idx}" aria-label="Remove ${esc(cls.name)}" title="Remove classroom">${icon('close')}</button>` : '<span class="classroom-row-spacer"></span>'}
                </div>`).join('')}
            </div>
          </div>

          <div class="classroom-settings-box">
            <label class="setting-row classroom-pin-toggle">
              <span>
                <strong>Allow PIN access</strong>
                <span>${noTeacherAccount
                  ? 'Create a teacher account first before turning PIN access off.'
                  : 'Turn off once you only want teacher ID & password sign-in.'}</span>
              </span>
              <span class="toggle">
                <input type="checkbox" name="pinEnabled" ${cfg.pinEnabled ? 'checked' : ''} ${noTeacherAccount ? 'data-no-account="1"' : ''} />
                <span class="toggle-track" aria-hidden="true"><span></span></span>
              </span>
            </label>
            <div class="field-group">
              <label for="cfg-new-pin">Set a new teacher PIN <span class="optional">(optional, 4–20 characters)</span></label>
              <input id="cfg-new-pin" name="newPin" type="password" inputmode="numeric" maxlength="20" placeholder="${cfg.hasPin ? 'Leave blank to keep current PIN' : 'Enter a new PIN to turn PIN access on'}" />
              ${cfg.usingDefaultPin ? '<p class="field-hint warning-text">Currently still using the default PIN (2468). Enter a new PIN or turn PIN access off.</p>' : ''}
            </div>
          </div>

          <div class="classroom-settings-box">
            <div class="field-group">
              <label for="cfg-zh-script">Optional Chinese support script (中文輔助字體)</label>
              <select id="cfg-zh-script" name="zhScript">
                <option value="zh-HK" ${(cfg.zhScript || 'zh-HK') === 'zh-HK' ? 'selected' : ''}>Traditional Chinese · Hong Kong (繁體中文 — Recommended)</option>
                <option value="zh-CN" ${cfg.zhScript === 'zh-CN' ? 'selected' : ''}>Simplified Chinese (简体中文)</option>
              </select>
              <p class="field-hint">Used by lint checks and AI tools when writing optional per-question Chinese support.</p>
            </div>
          </div>

          <div class="classroom-settings-box">
            <div class="field-group">
              <label for="cfg-signup-policy">Teacher account sign-up protection</label>
              <select id="cfg-signup-policy" name="signupPolicy">
                <option value="auto" ${cfg.signupPolicy === 'auto' ? 'selected' : ''}>Auto-lock after first teacher account (Recommended)</option>
                <option value="locked" ${cfg.signupPolicy === 'locked' ? 'selected' : ''}>Always locked (block all public sign-ups)</option>
                <option value="open" ${cfg.signupPolicy === 'open' ? 'selected' : ''}>Temporarily open (allow adding another teacher)</option>
              </select>
              <p class="field-hint">Registered teacher accounts: <strong>${cfg.teacherAccountCount || 0}</strong> · Sign-up page is currently <strong>${cfg.signupOpen ? 'open' : 'locked'}</strong>.</p>
            </div>
          </div>

          <div class="settings-footer">
            <button class="btn btn-soft" type="button" data-action="close-overlay">Cancel</button>
            <button class="btn btn-primary" type="submit" ${state.teacher.settingsBusy ? 'disabled' : ''}>${state.teacher.settingsBusy ? '<span class="button-spinner"></span> Saving…' : `Save settings ${icon('check')}`}</button>
          </div>
        </form>
      </div>
    </div>`;
}

function renderOverlay() {
  if (!overlayRoot) return;
  if (!state.overlay) {
    overlayRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    app.inert = Boolean(document.querySelector('#library-overlay-root')?.innerHTML);
    return;
  }
  document.body.classList.add('modal-open');
  app.inert = true;
  if (state.overlay === 'settings') overlayRoot.innerHTML = settingsOverlay();
  else if (state.overlay === 'classroom-qr') overlayRoot.innerHTML = classroomQrOverlay();
  else if (state.overlay === 'classroom-settings') overlayRoot.innerHTML = classroomSettingsOverlay();
  else overlayRoot.innerHTML = teacherDrawer();
  requestAnimationFrame(() => {
    const focusTarget = overlayRoot.querySelector('[data-autofocus]');
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  });
}

/* ------------------------------------------------------------------ */
/*  Main render                                                       */
/* ------------------------------------------------------------------ */

function loadingScreen() {
  return `
    <div class="loading-screen">
      ${brandBlock(false)}
      <div class="loading-pip">${pipSvg()}</div>
      <p>Warming up your little garden…</p>
    </div>`;
}

function render() {
  if (!state.sessionReady) {
    app.innerHTML = loadingScreen();
    return;
  }
  applySettings();
  const route = state.route;
  document.body.dataset.screen = route.name;
  let html;
  if (route.name === 'home') {
    html = renderLanding();
    document.title = 'Pip & Pals — English, one little step at a time';
  } else if (route.name === 'join') {
    html = renderJoin();
    document.title = 'Join Pip & Pals';
  } else if (route.name === 'map') {
    html = renderMap();
    document.title = `${state.student?.name || 'My'} learning path · Pip & Pals`;
  } else if (route.name === 'lesson') {
    html = renderLesson();
    const unit = currentUnit();
    document.title = unit ? `${unit.title} · Pip & Pals` : 'Pip & Pals';
  } else if (route.name === 'library') {
    html = libraryUI.renderStudent();
    document.title = 'Extended materials · Pip & Pals';
  } else if (route.name === 'library-material') {
    html = libraryUI.renderStudentReader(route.materialId);
    document.title = 'Extended material · Pip & Pals';
  } else if (route.name === 'teacher-signup') {
    html = renderTeacherSignup();
    document.title = 'Create a teacher account · Pip & Pals';
  } else if (route.name === 'teacher') {
    html = renderTeacher();
    document.title = 'Teacher space · Pip & Pals';
  } else if (route.name === 'teacher-library') {
    html = teacherAuthed() && state.teacher.data ? libraryUI.renderTeacher() : renderTeacher();
    document.title = 'Material library · Pip & Pals';
  } else if (route.name === 'teacher-library-edit') {
    html = teacherAuthed() && state.teacher.data ? libraryUI.renderEditor(route.materialId) : renderTeacher();
    document.title = 'Edit material · Pip & Pals';
  } else {
    html = renderLanding();
  }
  app.innerHTML = html;
  renderOverlay();
  if (state.focusTask) {
    state.focusTask = false;
    const prompt = app.querySelector('.task-prompt');
    if (prompt) {
      prompt.tabIndex = -1;
      requestAnimationFrame(() => prompt.focus({ preventScroll: true }));
    }
  }
  flushPendingSpeech();
  if (state.celebrate) {
    state.celebrate = false;
    celebrate();
  }
}

/* ------------------------------------------------------------------ */
/*  Interaction                                                       */
/* ------------------------------------------------------------------ */

function setAnswerSelection(index) {
  const sub = currentInteraction();
  if (!sub || sub.checked) return;
  sub.selected = index;
  $$('.answer-card').forEach((button) => {
    const isSelected = Number(button.dataset.index) === index;
    button.classList.toggle('is-selected', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
    const stateDot = $('.state-selected', button);
    if (stateDot) stateDot.remove();
    if (isSelected) {
      button.insertAdjacentHTML('beforeend', `<span class="answer-state state-selected">${icon('check')}</span>`);
    }
  });
  const checkButton = $('[data-action="check-answer"]');
  if (checkButton) checkButton.disabled = false;
  playTap();
}

function updateBuildSelection() {
  const sub = currentInteraction();
  const task = currentTask();
  if (!sub || !task) return;
  const selectedHost = $('.selected-words');
  if (selectedHost) {
    selectedHost.innerHTML = sub.picked.length
      ? sub.picked.map((bankIndex, position) => `<button class="word-token is-selected" type="button" data-action="remove-token" data-index="${position}" aria-label="Remove ${esc(task.bank[bankIndex])}">${esc(task.bank[bankIndex])}<span aria-hidden="true">×</span></button>`).join('')
      : '<span class="build-placeholder">Tap the words below in the right order…</span>';
    selectedHost.classList.toggle('has-words', sub.picked.length > 0);
  }
  $$('.word-bank .word-token').forEach((button) => {
    const used = sub.picked.includes(Number(button.dataset.index));
    button.disabled = used || sub.checked;
    button.classList.toggle('is-used', used);
  });
  const checkButton = $('[data-action="check-answer"]');
  if (checkButton) checkButton.disabled = sub.picked.length !== task.bank.length;
  playTap();
}

function addToken(bankIndex) {
  const sub = currentInteraction();
  const task = currentTask();
  if (!sub || !task || sub.checked || task.mode !== 'build') return;
  if (sub.picked.includes(bankIndex)) return;
  sub.picked.push(bankIndex);
  updateBuildSelection();
}

function removeToken(position) {
  const sub = currentInteraction();
  if (!sub || sub.checked) return;
  sub.picked.splice(position, 1);
  updateBuildSelection();
}

function evaluateTask(task, sub) {
  if (task.mode === 'build') {
    const attempt = sub.picked.map((index) => task.bank[index]).join(' ').replace(/\s+/g, ' ').trim();
    const target = task.answerTokens.join(' ').replace(/\s+/g, ' ').trim();
    return attempt === target;
  }
  return sub.selected === task.answer;
}

function checkAnswer() {
  const task = currentTask();
  const sub = currentInteraction();
  if (!task || !sub || sub.checked) return;
  if (task.mode === 'build' && sub.picked.length !== task.bank.length) return;
  if (task.mode === 'choice' && sub.selected === null) return;
  const correct = evaluateTask(task, sub);
  sub.checked = true;
  sub.correct = correct;
  if (correct) playSuccess();
  else playSoftRetry();

  if (state.route.step === 'quiz') {
    state.quiz.answers.push({ id: task.id, skill: task.skill, correct });
    state.quiz.checked = true;
    state.quiz.correct = correct;
    if (correct) announce('Correct. Lovely work.');
    else announce(`Good try. The answer is ${correctAnswerText(task)}.`);
  } else {
    if (!correct) sub.wrongCount += 1;
    announce(correct ? 'Correct. Lovely work.' : 'Not quite. Take your time and try again.');
  }
  render();
}

function retryTask() {
  const sub = state.practice;
  if (!sub) return;
  sub.checked = false;
  sub.correct = false;
  sub.selected = null;
  sub.picked = [];
  render();
  queueSpeech(speechForTask(currentTask()));
  flushPendingSpeech();
}

function revealAnswer() {
  const sub = state.practice;
  if (!sub) return;
  sub.revealed = true;
  render();
}

function nextPracticeTask() {
  const unit = currentUnit();
  if (!unit || !state.practice) return;
  state.practice.index += 1;
  if (state.practice.index >= unit.tasks.length) {
    state.practice.index = unit.tasks.length - 1;
    return;
  }
  state.practice = {
    ...blankPractice(),
    index: state.practice.index,
  };
  state.focusTask = true;
  queueSpeech(speechForTask(currentTask()));
  render();
}

function nextQuizQuestion() {
  const unit = currentUnit();
  if (!unit || !state.quiz) return;
  if (state.quiz.index >= unit.quiz.length - 1) {
    submitQuiz(unit);
    return;
  }
  state.quiz.index += 1;
  state.quiz.selected = null;
  state.quiz.picked = [];
  state.quiz.checked = false;
  state.quiz.correct = false;
  state.focusTask = true;
  queueSpeech(speechForTask(currentTask()));
  render();
}

function startQuiz() {
  const unit = currentUnit();
  if (!unit || !practiceComplete(unit)) return;
  state.quiz = blankQuiz();
  state.quiz.started = true;
  state.focusTask = true;
  queueSpeech(speechForTask(unit.quiz[0]));
  render();
}

function resetAndRetryQuiz() {
  const unit = currentUnit();
  if (!unit) return;
  state.quiz = blankQuiz();
  state.quiz.started = true;
  state.focusTask = true;
  queueSpeech(speechForTask(unit.quiz[0]));
  render();
}

async function finishPractice() {
  const unit = currentUnit();
  if (!unit || !state.practice) return;
  await addPracticeCompletion(unit);
}

function setStep(step) {
  const unit = currentUnit();
  if (!unit) return;
  go(`/lesson/${unit.id}?step=${step}`);
}

function handleJoinSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  state.joinName = String(formData.get('name') || '').trim();
  state.joinCode = String(formData.get('classCode') || '').trim();
  if (!state.joinName) {
    state.joinError = 'Please add your name first.';
    render();
    return;
  }
  state.joinBusy = true;
  state.joinError = '';
  render();
  joinClass({
    name: state.joinName,
    classCode: state.joinCode || state.classInfo.code,
    avatar: state.joinAvatar,
  });
}

async function joinClass(payload) {
  try {
    const result = await api('/api/join', { method: 'POST', body: payload });
    state.student = result.student;
    state.token = result.token;
    state.attempts = [];
    state.classInfo = result.class || state.classInfo;
    state.joinBusy = false;
    state.joinError = '';
    saveSession();
    rememberProfile();
    go('/map');
    toast(`Welcome, ${result.student.name}! Your little garden is ready.`);
  } catch (error) {
    state.joinBusy = false;
    state.joinError = error.message || 'Could not join the class.';
    render();
  }
}

async function resumeProfile(studentId) {
  const profile = loadRecentProfiles().find((entry) => entry.id === studentId);
  if (!profile) {
    toast('That learner space was not found. Please join again.', 'error');
    return;
  }
  try {
    const data = await api(`/api/students/${profile.id}`, { token: profile.token });
    state.student = data.student;
    state.token = profile.token;
    state.attempts = data.attempts || [];
    if (data.class) state.classInfo = data.class;
    saveSession();
    rememberProfile();
    closeOverlay();
    go('/map');
    toast(`Welcome back, ${data.student.name}!`);
  } catch (error) {
    forgetProfile(profile.id);
    render();
    toast(error.status === 401 ? 'That learner space has expired. Please join again.' : error.message, 'error');
  }
}

function signOutStudent() {
  rememberProfile();
  clearSession();
  closeOverlay();
  state.joinName = '';
  state.joinError = '';
  go('/join');
  toast('You’ve been signed out. See you soon!');
}

function teacherLogout() {
  closeOverlay();
  clearTeacherSession();
  state.teacher.loginMode = 'account';
  state.teacher.loginId = '';
  state.teacher.signup = { displayName: '', teacherId: '' };
  state.teacher.loading = false;
  fetchTeacherAuthConfig().then(() => render());
  go('/teacher');
  toast('Teacher space locked.');
}

function applyStudentFilter() {
  const query = state.teacher.query.trim().toLowerCase();
  const filter = state.teacher.filter;
  const rows = $$('.learner-row');
  let visible = 0;
  rows.forEach((row) => {
    const nameMatch = (row.dataset.name || '').includes(query);
    const supportMatch = filter === 'all'
      || (filter === 'support' && row.dataset.support === 'true')
      || (filter === 'new' && row.dataset.new === 'true');
    const show = nameMatch && supportMatch;
    row.hidden = !show;
    if (show) visible += 1;
  });
  $$('.filter-chip').forEach((chip) => {
    const active = chip.dataset.filter === filter;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
  const count = $('#filter-count');
  if (count) count.textContent = `${visible} learner${visible === 1 ? '' : 's'}`;
  const empty = $('#filter-empty');
  if (empty) empty.hidden = visible !== 0 || rows.length === 0;
}

function scrollToHow() {
  if (state.route.name !== 'home') {
    go('/');
    setTimeout(() => $('#how')?.scrollIntoView({ behavior: state.settings.calmMotion ? 'auto' : 'smooth', block: 'start' }), 120);
    return;
  }
  $('#how')?.scrollIntoView({ behavior: state.settings.calmMotion ? 'auto' : 'smooth', block: 'start' });
}

function handleAction(action, element) {
  switch (action) {
    case 'begin':
      go(state.student ? '/map' : '/join');
      break;
    case 'go-teacher':
      go('/teacher');
      break;
    case 'scroll-how':
      scrollToHow();
      break;
    case 'choose-avatar':
      state.joinAvatar = element.dataset.avatar || 'fox';
      $$('.avatar-choice').forEach((button) => {
        const selected = button.dataset.avatar === state.joinAvatar;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      playTap();
      break;
    case 'open-settings':
      showOverlay('settings');
      break;
    case 'close-overlay':
      closeOverlay();
      break;
    case 'sign-out':
      signOutStudent();
      break;
    case 'resume-profile':
      resumeProfile(element.dataset.profile);
      break;
    case 'open-lesson':
      go(`/lesson/${element.dataset.lesson}?step=${element.dataset.step || 'learn'}`);
      break;
    case 'back-map':
      go('/map');
      break;
    case 'set-step':
      setStep(element.dataset.step);
      break;
    case 'speak':
      speak(element.dataset.speak || '');
      break;
    case 'read-task': {
      const task = currentTask();
      if (task) speak(speechForTask(task));
      break;
    }
    case 'select-option':
      setAnswerSelection(Number(element.dataset.index));
      break;
    case 'add-token':
      addToken(Number(element.dataset.index));
      break;
    case 'remove-token':
      removeToken(Number(element.dataset.index));
      break;
    case 'check-answer':
      checkAnswer();
      break;
    case 'retry-task':
      retryTask();
      break;
    case 'reveal-answer':
      revealAnswer();
      break;
    case 'next-task':
      nextPracticeTask();
      break;
    case 'finish-practice':
      finishPractice();
      break;
    case 'start-quiz':
      startQuiz();
      break;
    case 'next-question':
      nextQuizQuestion();
      break;
    case 'retry-quiz':
      resetAndRetryQuiz();
      break;
    case 'save-quiz':
      if (currentUnit()) submitQuiz(currentUnit());
      break;
    case 'review-quiz':
      setStep('learn');
      break;
    case 'teacher-refresh':
      loadTeacherData({ quiet: true });
      break;
    case 'teacher-login-mode':
      state.teacher.loginMode = element.dataset.mode === 'pin' ? 'pin' : 'account';
      state.teacher.error = '';
      render();
      break;
    case 'teacher-student':
      openTeacherStudent(element.dataset.student);
      break;
    case 'teacher-export':
      exportProgress();
      break;
    case 'teacher-logout':
      teacherLogout();
      break;
    case 'open-classroom-qr':
      showOverlay('classroom-qr');
      break;
    case 'open-classroom-settings':
      state.teacher.settingsError = '';
      state.teacher.settingsDraftClasses = null;
      showOverlay('classroom-settings');
      break;
    case 'select-join-class': {
      const code = element.dataset.code || '';
      if (code) {
        state.joinCode = code;
        state.joinError = '';
        render();
      }
      break;
    }
    case 'teacher-select-class': {
      const code = element.dataset.code || '';
      if (code && code !== state.teacher.selectedClassCode) {
        state.teacher.selectedClassCode = code;
        sessionStorage.setItem('pipPals.teacherClass.v1', code);
        loadTeacherData({ quiet: true });
      }
      break;
    }
    case 'add-classroom-row': {
      if (!Array.isArray(state.teacher.settingsDraftClasses)) state.teacher.settingsDraftClasses = [];
      const nextNum = state.teacher.settingsDraftClasses.length + 1;
      state.teacher.settingsDraftClasses.push({ name: `Class ${nextNum}`, code: `C-${nextNum}`, previousCode: '' });
      renderOverlay();
      break;
    }
    case 'remove-classroom-row': {
      const idx = Number(element.dataset.idx);
      if (Array.isArray(state.teacher.settingsDraftClasses) && state.teacher.settingsDraftClasses.length > 1 && idx >= 0) {
        state.teacher.settingsDraftClasses.splice(idx, 1);
        renderOverlay();
      }
      break;
    }
    case 'copy-share-url': {
      const { endpoint } = getSelectedShareEndpoint();
      copyTextToClipboard(endpoint.joinUrl).then((ok) => {
        toast(ok ? 'Student join link copied!' : `Copy link: ${endpoint.joinUrl}`);
      });
      break;
    }
    case 'filter-students':
      state.teacher.filter = element.dataset.filter || 'all';
      applyStudentFilter();
      break;
    default:
      break;
  }
}

libraryUI = createLibraryUI({
  state,
  esc,
  icon,
  api,
  go,
  toast,
  speak,
  playSuccess,
  playSoftRetry,
  celebrate,
  render,
  getAvatar,
  COURSE,
  getUnit,
  brandBlock,
  studentHeader,
  appFooter,
  pipSvg,
  announce,
  teacherLogout,
});
libraryUI.init();

document.addEventListener('click', (event) => {
  const actionElement = event.target.closest('[data-action]');
  if (!actionElement) return;
  const action = actionElement.dataset.action;
  if (action === 'close-overlay') {
    if (event.target.closest('[data-stop-overlay]') && !event.target.closest('button[data-action="close-overlay"]')) {
      return;
    }
  }
  if (actionElement.tagName === 'A') event.preventDefault();
  handleAction(action, actionElement);
});

document.addEventListener('submit', (event) => {
  if (event.target.id === 'join-form') {
    handleJoinSubmit(event);
  } else if (event.target.id === 'teacher-form') {
    event.preventDefault();
    const pin = String(new FormData(event.target).get('pin') || '').trim();
    if (!pin) {
      state.teacher.error = 'Please enter the teacher PIN.';
      render();
      return;
    }
    loginTeacher(pin);
  } else if (event.target.id === 'teacher-account-form') {
    event.preventDefault();
    const form = new FormData(event.target);
    const teacherId = String(form.get('teacherId') || '').trim();
    const password = String(form.get('password') || '');
    if (!teacherId || !password) {
      state.teacher.error = 'Please enter your teacher ID and password.';
      render();
      return;
    }
    loginTeacherAccount(teacherId, password);
  } else if (event.target.id === 'teacher-signup-form') {
    handleTeacherSignupSubmit(event);
  } else if (event.target.id === 'classroom-settings-form') {
    event.preventDefault();
    const form = new FormData(event.target);
    const rows = [...event.target.querySelectorAll('[data-class-row]')];
    const classes = rows.map((row) => {
      const idx = row.dataset.classRow;
      return {
        name: String(form.get(`className_${idx}`) || '').trim(),
        code: String(form.get(`classCode_${idx}`) || '').trim().toUpperCase(),
        previousCode: String(form.get(`classPrevCode_${idx}`) || '').trim().toUpperCase(),
      };
    });
    const pinEnabled = event.target.querySelector('input[name="pinEnabled"]')?.checked ?? false;
    const newPin = String(form.get('newPin') || '').trim();
    const signupPolicy = String(form.get('signupPolicy') || 'auto');
    const zhScript = String(form.get('zhScript') || 'zh-HK');
    const activeClassCode = state.teacher.selectedClassCode && state.teacher.selectedClassCode !== 'ALL'
      ? state.teacher.selectedClassCode
      : classes[0]?.code;
    saveClassroomSettings({ classes, activeClassCode, pinEnabled, newPin, signupPolicy, zhScript });
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'student-search') {
    state.teacher.query = event.target.value;
    applyStudentFilter();
  } else if (event.target.name === 'name' && event.target.closest('#join-form')) {
    state.joinName = event.target.value;
  } else if (event.target.name === 'classCode' && event.target.closest('#join-form')) {
    state.joinCode = event.target.value;
  } else if (event.target.dataset?.classField && Array.isArray(state.teacher.settingsDraftClasses)) {
    const idx = Number(event.target.dataset.classIdx);
    const field = event.target.dataset.classField;
    if (state.teacher.settingsDraftClasses[idx]) {
      state.teacher.settingsDraftClasses[idx][field] = field === 'code' ? event.target.value.toUpperCase() : event.target.value;
    }
  }
});

document.addEventListener('change', (event) => {
  if (event.target.dataset?.classroomNet) {
    state.teacher.shareUrlIndex = Number(event.target.value) || 0;
    render();
    if (state.overlay === 'classroom-qr') renderOverlay();
    return;
  }
  const key = event.target.dataset?.setting;
  if (!key) return;
  state.settings[key] = event.target.checked;
  saveSettings();
  const labels = {
    autoRead: 'Automatic reading',
    bigText: 'Bigger text',
    calmMotion: 'Calm motion',
    wideText: 'Extra word spacing',
    sound: 'Gentle sounds',
  };
  toast(`${labels[key] || 'Setting'} ${event.target.checked ? 'on' : 'off'}.`);
  if (key === 'bigText' || key === 'wideText' || key === 'calmMotion') renderOverlay();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.overlay) {
    closeOverlay();
    return;
  }
  if (event.key === 'Tab' && state.overlay) {
    const dialog = overlayRoot.querySelector('[role="dialog"]');
    if (!dialog) return;
    const focusables = [...dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.disabled && element.getClientRects().length > 0);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }
});

window.addEventListener('hashchange', handleRoute);

/* ------------------------------------------------------------------ */
/*  Boot                                                               */
/* ------------------------------------------------------------------ */

async function init() {
  applySettings();
  if ('speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices());
  }
  await fetchHealth();
  await fetchTeacherAuthConfig();
  const queryCode = new URLSearchParams(location.search).get('code');
  if (queryCode && queryCode.trim()) {
    state.joinCode = queryCode.trim().toUpperCase();
  }
  await restoreStudent();
  await restoreTeacherSession();
  state.sessionReady = true;
  handleRoute();
  if (state.student) libraryUI?.prefetchStudent();
}

init();
