# InterviewLab — AI-Based Mock Interview System (Reference Guide)

## Architecture Overview
This project includes:
1. **Live Full-Stack Web Studio (`/src`, `/server.ts`)**:
   - React 19 + TypeScript + Tailwind CSS frontend with Firebase Authentication & Firestore persistence (plus optional local-name browser workspace mode).
   - Real-time browser Webcam & Microphone capture using lazy-loaded **MediaPipe FaceLandmarker** (`@mediapipe/tasks-vision`) and **Web Audio API** RMS/pause telemetry.
   - Server-side **Google Gemini API** integration (`GEMINI_MODEL` and `GEMINI_TRANSCRIBE_MODEL`, configurable via environment variables) for audio transcription, dynamic follow-ups, resume parsing, static code review, STAR/model-answer rubric evaluation, and session summaries.
2. **Python + MySQL Reference Backend (`/reference_python_mysql`)**:
   - Complete MySQL 8.x DDL (`database/schema.sql`) and seed data (`database/seed.sql`) synchronized with InterviewLab entities (language preferences, target scores, streaks, badges, resume summaries, `timed_mock` sessions, follow-up markers, filler counts, STAR breakdowns, model/rewritten answers, and coding submissions).
   - Modular Python 3.x OpenCV + MediaPipe (`vision_analyzer.py`) and SpeechRecognition + NumPy (`audio_analyzer.py`) modules for local academic demonstration.

---

## Running Locally

### A. Live Web Application (Node.js + Vite + Gemini)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` from `.env.example` (never commit secrets):
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   GEMINI_MODEL="gemini-4-hydrogen"
   GEMINI_TRANSCRIBE_MODEL="gemini-4-hydrogen"
   ALLOW_LOCAL_API="true"
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` in Chrome/Edge (allow Camera & Microphone permissions when prompted).

### B. Python + MySQL Local Reference Setup
1. Ensure **Python 3.10+** and **MySQL 8.x** are installed locally.
2. Create and seed the MySQL database:
   ```bash
   mysql -u root -p < reference_python_mysql/database/schema.sql
   mysql -u root -p < reference_python_mysql/database/seed.sql
   ```
3. Create a Python virtual environment and install dependencies:
   ```bash
   python -m venv .venv
   source .venv/bin/activate  # Windows: .venv\Scripts\activate
   pip install -r reference_python_mysql/requirements.txt
   ```
4. Set environment variables in `.env`:
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   MYSQL_HOST="localhost"
   MYSQL_USER="root"
   MYSQL_PASSWORD="your_mysql_password"
   MYSQL_DATABASE="interview_lab_db"
   ```
