# InterviewLab

**InterviewLab** is a full-stack AI mock interview studio built with React 19, TypeScript, Vite, Tailwind CSS, Express (`server.ts`), Firebase Auth & Firestore, and Google Gemini (`@google/genai`). It supports voice/text practice, optional MediaPipe face-position tracking, coding problem review, resume-tailored interviews, English/Tamil modes, PDF/PNG scorecard exports, and practice streaks.

---

## Architecture

```text
+--------------------------+        Bearer Firebase ID Token         +-----------------------------+
|  React 19 + Vite Client  | --------------------------------------> |  Express API (server.ts)    |
|  - Live Audio/MediaPipe  |                                         |  - Firebase Admin Auth      |
|  - Web Speech / TTS      | <-------------------------------------- |  - Rate Limits & Daily Caps |
|  - Lazy CodeMirror 6     |        Validated JSON Responses         |  - Prompt Guardrails        |
|  - Lazy jsPDF & Canvas   |                                         |  - @google/genai Proxy      |
+------------+-------------+                                         +--------------+--------------+
             |                                                                      |
             | Owner-isolated SDK reads/writes                                      | Server-side API key
             v                                                                      v
+--------------------------+                                         +-----------------------------+
|  Firebase Firestore      |  (Dual-mode parity with Local Storage)  |  Google Gemini API          |
|  & Firebase Auth         |                                         |  (Transcribe / Eval / Qs)   |
+--------------------------+                                         +-----------------------------+
```

```mermaid
flowchart LR
  C[React 19 + Vite SPA] -->|Firebase ID Token / Local Guard| S[Express server.ts]
  S -->|Server-Side Only| G[Google Gemini API]
  C -->|Owner-Only Firestore Rules| F[(Cloud Firestore & Auth)]
  C -->|Local-Name Mode| L[(Browser localStorage)]
```

---

## Key Features

- **Adaptive AI Interviewer**:
  - Real-time AI question generation (`/api/interview/generate-question`) and max-1 dynamic follow-up probing per main question (`/api/interview/follow-up`).
  - Automatic difficulty escalation/step-down (`Easy` ↔ `Medium` ↔ `Hard`) based on consecutive evaluation scores.
  - Web Speech Synthesis question playback with voice selector, mute, and replay controls, plus live Pause/Resume timer & mic/camera toggles.
- **Resume Analyzer & Deep-Dive Mode**:
  - Upload a PDF resume (strict 5 MB client/server cap + magic-byte validation) parsed via `/api/interview/parse-resume` into structured skills, missing gap skills, projects, role compatibility score, strengths, weaknesses, and improvement suggestions without ever storing raw PDF files.
  - Generates tailored interview questions directly from your parsed resume and target role.
- **Multiple Practice Modes & Coding Studio**:
  - **Demo Mode (2 Qs)**, **Pro Mode (5 Qs)**, and **Timed Full Mock** (continuous 20-minute mock sequence: HR Intro → Technical → Behavioral).
  - **Role Packs** (SWE Fresher, Backend Python, Data Analyst, Service-Company HR, Frontend React) and **Coding & Problem Solving** with lazy-loaded CodeMirror 6 (`Python`, `JavaScript`, `Java`), sample I/O, test cases, progressive hints, and static AI review (`/api/interview/evaluate-code`, code is never executed) with **Coding PDF** export.
  - **Bilingual Support**: English (`en`) and Tamil (`ta`) question generation, transcription, filler-word tracking, and feedback.
- **Reports, Analytics & Engagement**:
  - Honest sensor notes separating measured audio/face telemetry (including live Web Audio mic level meter in pre-flight check) from AI rubric scoring (camera eye contact never affects the main score).
  - Separate **Technical Feedback** vs **Communication Feedback**, coding mistakes & better solution review, STAR breakdown, model benchmark answers, and rewritten candidate answers.
  - Weekly & monthly activity bar charts, communication trend sparkline, multi-line skill trends, 2-session comparison, strongest/weakest topics, printable/PDF reports (`jsPDF`), and privacy-safe **PNG Scorecard** download (excludes transcripts and Q&A text).
  - Candidate Target Readiness Score, daily practice streaks, and earned milestone badges.

---

## Environment Variables

Configure via `.env` (see `.env.example`):

| Variable | Description | Default / Example |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server-side Google Gemini API key (never exposed to browser) | Required |
| `GEMINI_MODEL` | Gemini model used for generation, evaluation, coding review & resume parsing | `gemini-4-hydrogen` |
| `GEMINI_TRANSCRIBE_MODEL` | Optional override for audio transcription | Falls back to `GEMINI_MODEL` |
| `GEMINI_DAILY_USER_CAP` | Max Gemini API requests per authenticated user per UTC day | `100` (local capped at `15`) |
| `ALLOW_LOCAL_API` | Set `"true"` in dev/testing to allow local-name sessions to call `/api/interview/*` | `"false"` |
| `VITE_ALLOW_LOCAL_LOGIN` | Set `"false"` to restrict UI to Google Sign-In only | `"true"` when omitted |
| `APP_URL` | Public URL where the app is hosted | App URL |

---

## Setup & Commands

```bash
# Install dependencies
npm install

# Run full-stack development server (port 3000)
npm run dev

# TypeScript typecheck
npm run lint

# Run Vitest unit & security tests
npm test

# Lint Firestore security rules
npx eslint firestore.rules

# Production frontend build
npm run build
```

---

## Security & Privacy Model

- **Authentication & API Protection**: `/api/interview/*` routes verify Firebase ID tokens via `firebase-admin` (or strictly gated local sessions only when `ALLOW_LOCAL_API="true"`), enforce per-IP rate limiting, per-user daily caps, prompt-injection delimiter escaping, and strict payload bounds.
- **Firestore Security (`firestore.rules`)**: Verified-owner isolation across `/users`, `/categories`, `/questions`, `/sessions`, and `/sessions/{id}/responses`, strict key allow-lists (`hasOnly`), size limits, immutable creator/timestamp fields, and terminal state locking once a session is marked `completed`.
- **No Raw Audio or PDF Persistence**: Raw microphone recordings and uploaded PDF files are never stored in Firestore or browser storage.
- **Reference SQL Schema**: `/reference_python_mysql` provides a synchronized MySQL 8 DDL + seed script for academic/reference deployments.
