# Adding more textbook content

Pip & Pals has **two separate content systems**:

1. **Built-in NCE course** — code-based, lives in `public/data.js`. This is the original New Concept English practice path. Nothing in the custom material library modifies it.
2. **Teacher Custom Material Library** — teacher-created content, uploaded or typed in the browser. It lives in `data/library.json` and `data/uploads/`. No code editing is needed.

If a teacher wants to add a textbook, worksheet, reading, vocabulary list, grammar note, audio file, video or exercise, use the library UI rather than editing `data.js`.

## Teacher Custom Material Library (no code needed)

Teachers can create their own account at `#/teacher/signup` (teacher ID + password) or use the legacy PIN under **PIN access**. Account passwords are salted and hashed with scrypt; sessions use signed tokens. The same teacher session opens both the dashboard and the material library.

Open **Teacher space → Material library** (`#/teacher/library`) and sign in.

- **Folders** keep materials tidy. Create one per unit, term or book.
- **Upload files** accepts several files at once (PDF, Word, images, MP3/M4A/WAV, short video, `.txt`, `.md`). Each file becomes a material.
- **New material** opens the online editor:
  - basics: title, description, type, level, topic, folder, optional NCE unit link, visibility;
  - content blocks: heading, text, reading passage, vocabulary (`word | meaning | example`), grammar explanation, note;
  - exercises: multiple choice (auto-marked), fill in the blank (auto-marked), question & answer (saved with a sample answer).
- **Publish** makes a material visible. **Assign** chooses the whole class or selected learners.
- **Progress** shows which learners opened and finished each material, plus scores and last activity. CSV export is available.

### Where custom content is stored

```text
data/library.json      folders, materials, assignments, learner progress
data/teachers.json     teacher accounts (password hashes only)
data/uploads/<id>/     uploaded PDFs, Word files, images, audio and video
```

Back up both together. The built-in NCE learner data stays in `data/store.json`.

### Copyright and file limits

Upload only material you have permission to use. The supplied Book 4 teacher's book is stored locally as a draft teacher reference and is not assigned to learners. Upload limits are 80 MB per file and 200 MB per request (up to 40 files).

## Built-in NCE course content

Pip & Pals is data-driven. **All built-in learner content lives in one file:**

```
public/data.js
```

Add a new unit to the `COURSE` array (starts at line 35). The learner path, quiz engine, scoring, XP, teacher unit statistics and CSV all adapt automatically.

## How to add a unit

1. Copy one existing unit object in `COURSE`.
2. Give it a **unique `id`** and the next `number`.
3. Change `lessonLabel`, `title`, `emoji`, `accent`, `focus` and `intro`.
4. Replace the `words`, `patterns`, `tasks` and `quiz` content.
5. Refresh the pupil app.
6. Restart the server if you want the teacher unit summary to pick up the new unit immediately (`npm run dev` watches for changes).

Keep **3 practice tasks** and **5 quiz questions** per unit unless you also change the labels in `public/app.js` that say “3 gentle tasks” and “5 quick questions”.

## Unit template

```js
{
  id: 'book2-intro',             // unique, lowercase, no spaces
  number: 7,                     // display: Unit 7 of …
  lessonLabel: 'Book 2 · Lessons 1–2',
  title: 'A New Beginning',
  emoji: '🌤️',
  accent: 'sky',                 // sun | sky | rose | mint | lilac | peach
  focus: 'Introductions',
  intro: 'Meet new people and say where you are from.',
  words: [
    { word: 'country', meaning: 'a place like China or Brazil', emoji: '🌍' },
    { word: 'city', meaning: 'a big town', emoji: '🏙️' },
    { word: 'from', meaning: 'where you come from', emoji: '🧭' },
    { word: 'welcome', meaning: 'a friendly word when someone arrives', emoji: '🤗' },
  ],
  patterns: [
    { text: 'Where are you from?', hint: 'Ask about someone’s country.' },
    { text: 'I am from China.', hint: 'Say where you are from.' },
    { text: 'Welcome to our class!', hint: 'Make someone feel at home.' },
  ],
  tasks: [
    {
      id: 'book2-intro-p1',
      mode: 'choice',
      skill: 'listening',       // listening | vocabulary | grammar | reading
      audio: 'Where are you from?',
      prompt: 'Listen. What is the question?',
      options: [{ label: 'Where are you from?' }, { label: 'How are you?' }, { label: 'What is your name?' }],
      answer: 0,
      hint: 'Listen for the word “from”.',
      explanation: '“Where are you from?” asks about your country or city.',
    },
    {
      id: 'book2-intro-p2',
      mode: 'choice',
      skill: 'vocabulary',
      prompt: 'Which word means a big town?',
      options: [{ label: 'city', emoji: '🏙️' }, { label: 'country', emoji: '🌍' }, { label: 'welcome', emoji: '🤗' }],
      answer: 0,
      hint: 'It has many buildings and people.',
      explanation: 'A city is a big town.',
    },
    {
      id: 'book2-intro-p3',
      mode: 'build',
      skill: 'grammar',
      prompt: 'Make a sentence. Say where you are from.',
      answerTokens: ['I', 'am', 'from', 'China.'],
      bank: ['from', 'China.', 'I', 'am'],
      hint: 'Start with “I”.',
      explanation: '“I am from China.” tells someone your country.',
    },
  ],
  quiz: [
    {
      id: 'book2-intro-q1',
      mode: 'choice',
      skill: 'listening',
      audio: 'Where are you from?',
      prompt: 'Listen. Choose the best answer.',
      options: [{ label: 'I am from China.' }, { label: 'I am nine.' }, { label: 'I am fine.' }],
      answer: 0,
      explanation: 'This answer matches the question about where you are from.',
    },
    {
      id: 'book2-intro-q2',
      mode: 'choice',
      skill: 'vocabulary',
      pictureOnly: true,
      prompt: 'Which picture shows a city?',
      options: [{ label: 'city', emoji: '🏙️' }, { label: 'country', emoji: '🌍' }, { label: 'class', emoji: '🏫' }],
      answer: 0,
      explanation: 'A city has many buildings.',
    },
    {
      id: 'book2-intro-q3',
      mode: 'choice',
      skill: 'grammar',
      prompt: 'I ___ from China.',
      options: [{ label: 'am' }, { label: 'is' }, { label: 'are' }],
      answer: 0,
      explanation: 'We say “I am from …”.',
    },
    {
      id: 'book2-intro-q4',
      mode: 'build',
      skill: 'grammar',
      prompt: 'Make a question.',
      answerTokens: ['Where', 'are', 'you', 'from?'],
      bank: ['are', 'from?', 'Where', 'you'],
      explanation: '“Where are you from?” is the question.',
    },
    {
      id: 'book2-intro-q5',
      mode: 'choice',
      skill: 'reading',
      prompt: 'Read. Where is Lina from?',
      passage: [
        { speaker: 'Ben', text: 'Where are you from, Lina?' },
        { speaker: 'Lina', text: 'I am from Brazil.' },
      ],
      options: [{ label: 'Brazil' }, { label: 'China' }, { label: 'England' }],
      answer: 0,
      explanation: 'Lina says, “I am from Brazil.”',
    },
  ],
}
```

## Task shapes

| `mode` | Use it for | Required fields |
| --- | --- | --- |
| `choice` | Listening, vocabulary or reading multiple choice | `options`, `answer` (zero-based index) |
| `build` | Tap the words in order | `answerTokens`, `bank` |

Optional fields:

- `audio`: sentence spoken by the browser’s text-to-speech.
- `passage`: short dialogue shown as a reading card, e.g. `[{ speaker: 'Ben', text: '…' }]`.
- `pictureOnly`: for picture-match quiz questions, hides option words until the answer is checked.
- `hint` and `explanation`: shown during practice; `explanation` is also shown after quiz answers.

Every task/quiz item needs a unique `id`, a `skill` and an `explanation`. Practice tasks should also have a `hint`.

## Adding a second textbook

For teacher-supplied books and worksheets, **use the Custom Material Library** — no code change is needed, and the built-in NCE path stays untouched. Upload the book, tag it, optionally link chapters to an NCE unit, then publish and assign it.

If you specifically want new **built-in path units** (with stars, XP and quiz analytics), the current app shows one continuous learning path, so the simplest approach is to append those units after the existing six and use the `lessonLabel` to show the book, for example:

```js
lessonLabel: 'Book 2 · Lessons 1–2'
```

That requires no structural change and the teacher dashboard counts the new units automatically.

If you want separate books/courses with a book switcher on the learner home page, that is a larger data-model change (add a `book` field to each unit, group the path by book, and filter progress). It is possible, but it is not built yet. The custom library already gives teachers a separate shelf without changing the built-in path.

## Multiple classes

The app intentionally supports **one class code** (`SUN1` by default). Multiple simultaneous classes would require a server-side class model and class-scoped teacher logins. For now you can change the single class with:

```bash
CLASS_CODE=OAK2 CLASS_NAME="Oak Class" ./start.sh
```

## Keep content original

Use the textbook’s themes, vocabulary and language functions as inspiration, but write your own dialogues and reading passages rather than copying textbook text. This keeps the app usable and avoids reproducing copyrighted material.
