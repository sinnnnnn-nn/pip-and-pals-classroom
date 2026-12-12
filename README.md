# Pip & Pals

**English, one little step at a time.**

> ### 🍎 老师 Mac 一键部署提示词（直接点右上角复制，发给你的 AI Agent 即可）
>
> ````markdown
> 请帮我在当前这台 Mac 上部署并启动「Pip & Pals」课堂互动网页系统，同时阅读项目文档，担任我的“贴身技术助教”。
>
> 为了避免信息过载，请严格遵守以下【单步互动铁律】：
> 1. **每次只讲 1 步**：在拉取代码、通读文档并启动本地服务后，每次只引导我完成**当前这 1 步**，然后**立刻停止输出**，等待我回复“好了”或提出疑问后再讲下一步。
> 2. **严禁刷屏**：每条回复控制在 3–5 句话以内，不准提前剧透后面的步骤，不准长篇大论解释技术原理。
>
> ---
>
> ### 后台静默准备（先执行以下 3 件事，再开始向我提问）
> 1. **环境与代码拉取**：
>    - 检查 `git` 和 `node` 是否已安装（若未安装 Node.js，暂停并指导我安装 LTS 版）。
>    - 检查当前目录（或 `~/Desktop`）是否已有 `pip-and-pals-classroom`：不存在则运行 `git clone https://github.com/sinnnnnn-nn/pip-and-pals-classroom.git`；已存在则进入目录运行 `git pull`（切勿覆盖或删除 `data/` 目录）。
>    - 进入目录运行 `chmod +x Start_Classroom_Mac.command`。
> 2. **通读文档**：
>    - 完整阅读 `上课使用说明.md`、`README.md` 和 `package.json`，掌握本系统的所有功能与安全规则：
>      - 老师本机 `http://127.0.0.1:<端口>` 管理端 vs 学生平板局域网 IP 访问端（Y-8 / Y-9 / Y-10 多班级、班级码加入）。
>      - 安全红线：必须修改默认 PIN `2468`；API Key / Provider / Base URL 仅允许在老师本机 `http://127.0.0.1` 修改；绝不向 AI 发送学生姓名/ID。
>      - Phase 1 内容安全底座：Markdown 批量导入的 2 步 Dry-run 体检、保留原题 ID、改答案自动重算分、版本历史与一键 Undo、学生端 `🚩 Something wrong?` 报障与错题聚类（汇总至 `Needs attention`）、`zh-HK`（香港繁體）与 `zh-CN` 切换。
>      - Phase 2 自助修题：支持 Google Gemini / OpenAI 兼容接口（如 DeepSeek）的网页内单题 `✨ Fix` / 整课 `✨ Improve with AI`（Diff 对比勾选后 Apply），以及免 Key 免费的 `Copy repair prompt` 兜底。
> 3. **启动服务并给出地址**：
>    - 帮我启动 Node.js 服务（或引导双击 `Start_Classroom_Mac.command`，若被 macOS 拦截则教我右键「打开」或去「系统设置 → 隐私与安全性 → 仍要打开」放行）。
>    - 清晰列出两个地址：**老师专用本机地址**（`http://127.0.0.1:<端口>`）和**学生平板局域网地址**（`http://<局域网IP>:<端口>`）。
>
> ---
>
> ### 互动教学路线图（严格按顺序每次只带我做 1 步）
> - **第 1 步（初始化安全设置）**：带我用 `http://127.0.0.1:<端口>` 打开后台，创建老师账号并把默认 PIN `2468` 改掉。
> - **第 2 步（认识班级看板）**：带我查看 Y-8 / Y-9 / Y-10 班级码，以及学生进度与 CSV 导出位置。
> - **第 3 步（体验语法微课与 AI / 免费修题）**：带我进入 `Material library` 点开一节语法微课，体验单题 `✨ Fix`（改答案、调难度、转香港繁體中文）与顶部 `Undo`，并教我免 Key 时的 `Copy repair prompt` 用法。
> - **第 4 步（体验 Markdown 批量导入）**：带我点 `Import Markdown` 体验导入前体检，并给我一个最简单的 Markdown 出题模板示例（说明直接用普通文本或让 AI 按模板生成后粘贴即可）。
> - **第 5 步（模拟学生端与报障闭环）**：让我用手机或无痕窗口打开局域网地址进班答题并点一次 `🚩 Something wrong?`，再回后台 `Needs attention` 查看汇总。
> - **第 6 步（日常下课与更新）**：教我下课如何正常关闭服务、备份 `data/` 文件夹，以及以后用 `git pull` 无损更新。
>
> 现在请先完成“后台静默准备”，然后向我汇报两个访问地址，并只带我开始【第 1 步】。
> ````

A calm, friendly English practice website for SEN learners and early English learners, inspired by the themes of *New Concept English, Book 1*. Learners meet a few words, complete three tiny practice tasks, then unlock a gentle five-question quiz. A teacher dashboard turns quiz outcomes into simple progress insights.

The app now also includes a **Teacher Custom Material Library** so teachers can add their own textbooks, worksheets, reading passages, vocabulary lists, grammar notes, audio, video and exercises — without changing the built-in New Concept English course.

The app is deliberately framework-free, runs on Node's built-in HTTP server, and has no external dependencies.

## A look inside

![Pip & Pals landing page](screenshots/01-landing.png)

| Learner path | Teacher space |
| --- | --- |
| ![Learner learning path](screenshots/03-learner-home.png) | ![Teacher progress dashboard](screenshots/07-teacher-dashboard.png) |

| Extended materials | Custom material library |
| --- | --- |
| ![Student extended materials shelf](screenshots/11-library-student.png) | ![Teacher custom material library](screenshots/15-library-teacher.png) |

| Reading and practice | Teacher progress |
| --- | --- |
| ![Custom material reader with exercises](screenshots/12-library-reader.png) | ![Custom material progress by learner](screenshots/16-library-progress.png) |

| Online exercises | Linked inside an NCE lesson |
| --- | --- |
| ![Online exercise cards](screenshots/13-library-exercises.png) | ![Supplementary material panel in an NCE lesson](screenshots/14-library-lesson-extras.png) |

| Teacher sign-up | Signed in with a teacher account |
| --- | --- |
| ![Teacher account sign-up page](screenshots/20-teacher-signup.png) | ![Teacher dashboard with account name](screenshots/21-teacher-account-dashboard.png) |

## Start it

```bash
./start.sh
```

or, if Node.js 18+ is on your PATH:

```bash
npm start
```

Then open **http://127.0.0.1:4173**.

| What | Demo value |
| --- | --- |
| Classrooms | `Y-8`, `Y-9`, `Y-10` (2 test learners per grade on first run) |
| Teacher PIN | `2468` (change or turn off after creating your teacher account) |
| Teacher space | `http://127.0.0.1:4173/#/teacher` |
| Teacher sign-up | `http://127.0.0.1:4173/#/teacher/signup` |
| Custom material library | `http://127.0.0.1:4173/#/teacher/library` |
| Student extended materials | `http://127.0.0.1:4173/#/library` |

On first run, three classrooms (**Y-8**, **Y-9**, **Y-10**) with two sample test learners per grade (`Mia (测试)`, `Leo (测试)`, `Ava (测试)`, `Ben (测试)`, `Isla (测试)`, `Noah (测试)`) and five starter EMI grammar micro-lessons (`01 · Present Simple` – `05 · Past Continuous`) are created automatically. No teacher account is seeded — create your own from `#/teacher/signup` on first launch, then change or disable the default PIN `2468` in Classroom Settings.

### For classroom tablets

To allow other devices on the same network to connect:

```bash
HOST=0.0.0.0 ./start.sh
```

Then use the host computer's local network address (for example `http://192.168.1.20:4173`). Student progress is stored on the host in `data/store.json`, and custom material progress in `data/library.json`, so every device sees the same class.

### Configuration

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | Server port |
| `HOST` | `127.0.0.1` | Listen address (`0.0.0.0` for LAN access) |
| `TEACHER_PIN` | `2468` | Legacy teacher PIN (backup access) |
| `TEACHER_SECRET` | auto-generated in `data/teacher-secret` | Optional secret for signing teacher session tokens |
| `CLASS_CODE` | `SUN1` | Join code shown to learners |
| `CLASS_NAME` | `Sunflower Class` | Name shown on learner and teacher screens |
| `DATA_FILE` | `data/store.json` | Where NCE progress is persisted |
| `UPLOADS_DIR` | `data/uploads` | Where custom material files are stored |

Example:

```bash
TEACHER_PIN=4821 CLASS_CODE=OAK2 CLASS_NAME="Oak Class" ./start.sh
```

## What is included

### Learner experience

- **Friendly onboarding** — name, animal buddy and class code. No password or email needed.
- **Six ready-made little paths** based on early *New Concept English* themes:
  1. Greetings and names
  2. Everyday objects and polite questions
  3. Friends, introductions, he/she
  4. Jobs and his/her
  5. Feelings and how are you?
  6. Clothes and whose is it?
- **Learn → Practise → Quiz** in the same predictable order every time.
- **Three practice tasks per unit** — listen-and-choose, picture matching, sentence building and short reading.
- **Gentle retries** — hints, “Show me”, and no red-cross failure state. Practice can be repeated freely.
- **Five-question quizzes** with no timer, read-aloud support and a positive completion result.
- **Extended materials tab** — a separate shelf for teacher-created reading, vocabulary, grammar, audio, video, files and exercises. Materials linked to an NCE unit also appear inside that lesson as “More for this lesson”.
- **Motivation** — XP, levels, stars, streaks, a daily goal, word pocket, Pip the bird and optional confetti.
- **Returning learners on a shared device** — recent profiles are remembered so a learner can switch back without losing progress.

### SEN-friendly design

- One question/action at a time with generous touch targets.
- Read-aloud prompt buttons, plus optional automatic reading in settings.
- Bigger-text, extra word-spacing, calm-motion and gentle-sound settings.
- High contrast, large type, simple language and strong focus outlines.
- No timers, no leaderboards, no public comparison between learners.
- Errors are framed as “try again” and explanations are always shown.

### Teacher experience

- **Teacher accounts** — create a teacher ID and password from `#/teacher/signup`, then sign in at `#/teacher`. The teacher name appears in the dashboard and library header.
- **Secure password storage** — passwords are salted and hashed with scrypt; the plain password is never stored. Sessions use signed, expiring tokens.
- **PIN fallback** — the original classroom PIN is still available under “PIN access” for quick demos and backwards compatibility.
- Sign-in-protected dashboard with class-level KPIs:
  - active learners this week
  - average quiz score
  - quizzes completed this week
  - learners who may need a check-in
- Learner list with search and filters (needs support / new starters).
- Per-learner drawer:
  - quiz average, quiz count, units quizzed and stars
  - listening / words / sentences / reading breakdown
  - unit-by-unit path progress
  - full quiz history
  - automatically generated, supportive “what to notice” notes
- Class-wide unit progress and daily activity chart.
- CSV export for records or parent conversations.
- A one-click route into the **Custom material library**.

Quiz outcomes are saved server-side as soon as a learner finishes a quiz. The dashboard can be refreshed manually; it does not rely on the learner's device staying open.

### Teacher Custom Material Library

The library is a separate module (`library.mjs` + `public/library.js`) and has its own data store. **The built-in NCE course in `public/data.js` is never modified or overwritten.** Teacher accounts and the material library share the same signed-in teacher session, so an account can open both the dashboard and the library.

**Teacher-only management**

- Enter with a teacher account (or the legacy PIN). The library page and every write API are gated; students never see management controls.
- Create folders / units with a name, description and colour.
- Upload one or many files at once: **PDF, Word (.doc/.docx), images, MP3/M4A/WAV audio, short MP4/WebM/MOV video**, plus `.txt`/`.md`.
- Create materials online with structured content blocks:
  - heading
  - text
  - reading passage
  - vocabulary list (`word | meaning | example`)
  - grammar explanation with examples
  - gentle note
- Add exercises:
  - multiple choice (auto-marked)
  - fill in the blank (auto-marked, accepts alternatives separated by `|`)
  - question & answer (saved, with a sample answer shown to the learner)
- Tag each material with **type, level (A1–C1), topic and folder**.
- Optionally link a material to a specific **NCE unit**. It then appears inside that lesson page as a supplementary resource.
- Manage the full lifecycle: **edit, preview, copy, archive, delete, publish / unpublish**.
- Assign to the **whole class** or **selected learners**.
- See which learners **opened** and **finished** each material, their auto-marked score and last activity. Export a CSV of custom-material progress.
- Progress is shown per material and by learner, so it is easy to spot who needs a nudge.

**Student read / self-study side**

- A separate **Extended materials** tab beside “My learning path”.
- Search, folder chips and type/level filters.
- A clean reader with read-aloud support, attached PDF/image/audio/video playback, vocabulary and grammar cards.
- Online exercises with gentle feedback. Answers save as the learner goes; progress is kept server-side.
- If a material is linked to an NCE unit, it also appears under that lesson (“More for this lesson”).
- Completed materials show a “Finished” badge and score where relevant.

### Bulk upload and storage

- In the teacher library, choose **Upload files** or **Bulk upload** and select up to 40 files at once.
- Each file becomes its own material, with shared folder, type, level, topic, visibility and assignment settings.
- Limits: **80 MB per file**, **200 MB per request**.
- Files are stored under `data/uploads/<materialId>/` with generated, sanitised names. Metadata and learner progress are stored in `data/library.json`.
- Writes to `library.json` are atomic (write to a temporary file, then rename), so an interrupted save does not leave half a file. A corrupt library file is backed up before the demo shelf is reseeded.
- The supplied *New Concept English 4 Teacher's Book* PDF is imported into the demo library as a **draft teacher reference** (not assigned to learners). You can open it from the teacher library and replace or delete it at any time.
- Files are served through an authenticated endpoint with HTTP Range support, so audio/video can seek and large PDFs can be viewed without loading everything twice.

### Using the library in five steps

1. Open **Teacher space**, create an account (or use PIN access), and sign in.
2. Choose **Material library**. Optionally create a folder for the new unit.
3. Choose **Upload files** (for existing PDFs, Word, audio, video) or **New material** (to type content and exercises).
4. Tag the material, optionally link it to an NCE unit, then set **Visibility** to *Published* and **Assign** it to the whole class or selected learners.
5. Open **Progress** to see which learners opened and finished it. Use the per-material row for a learner-by-learner breakdown, or export the CSV.

### Backing up teacher content

Copy these paths together:

```text
data/library.json
data/uploads/
data/teachers.json
data/teacher-secret
```

`data/store.json` holds the built-in NCE learner/quiz data, which is separate. Keep `data/teacher-secret` private and stable if you want existing teacher sessions to survive a server restart.

## Adding your own textbook content

Built-in NCE units still live in `public/data.js`. The server imports the course metadata from that same file, so teacher unit statistics and quiz validation follow automatically when you add units. See [CONTENT_GUIDE.md](CONTENT_GUIDE.md) for a full field guide and a copyable unit template.

For teacher-made content, use the library UI instead of editing code. You do not need to touch `public/data.js`.

After adding content, refresh the pupil app. Restart the server to update teacher analytics immediately (`npm run dev` watches for changes).

## Project structure

```text
server.mjs             Node HTTP server, JSON persistence, teacher analytics API
library.mjs             Custom material library: storage, uploads, auth, progress, APIs
teachers.mjs            Teacher accounts: sign-up, scrypt passwords, signed sessions
start.sh                Convenience launcher
public/index.html       Shell
public/app.js           Learner journey, quiz engine, teacher dashboard
public/library.js       Extended materials UI for learners and teachers
public/data.js          Built-in NCE course content, avatars, skill metadata
public/styles.css       Responsive design system (including library UI)
data/store.json         Created at runtime; NCE class, learners and quiz attempts
data/library.json       Created at runtime; custom materials, folders, assignments, progress
data/uploads/           Created at runtime; uploaded custom material files
data/teachers.json      Created at runtime; teacher accounts (password hashes only)
data/teacher-secret     Created at runtime; signing secret for teacher sessions
```

## Resetting the demo

Stop the server, then delete the data you want to reset and start again:

```bash
rm -f data/store.json data/library.json data/teachers.json data/teacher-secret
rm -rf data/uploads
./start.sh
```

A fresh demo class and demo material shelf are seeded automatically. If you only want to reset the NCE progress but keep custom materials, delete only `data/store.json` — but note that library progress references learner IDs, so a full reset is cleaner.

Learner browser sessions pointing to old data will be asked to join again.

## Notes

- The built-in course content is original practice material written around the functional themes of *New Concept English, Book 1*. It is not an official New Concept English product and does not reproduce the textbook dialogues.
- Custom materials are teacher-supplied. Upload only content you have permission to use. The imported Book 4 teacher's book PDF is stored locally as a teacher reference and is not assigned to learners.
- Speech uses the browser's built-in `speechSynthesis`. Voice availability varies by browser and operating system; the “Read it to me” buttons keep the feature explicit and learner-controlled.
- Word documents and some file types download rather than render in place; PDF, image, audio and video have in-app previews.
- Teacher accounts use salted scrypt password hashes and HMAC-signed, 12-hour session tokens. The legacy PIN remains a simple classroom fallback. For deployment beyond a classroom, put the app behind HTTPS and a reverse proxy; file URLs include the current teacher/student token as a query parameter for media playback, so use a fully cookie-based production auth layer if you need stricter protection.
- For LAN use, keep the host machine's disk backed up; uploads and progress are stored locally, not in a cloud service.
