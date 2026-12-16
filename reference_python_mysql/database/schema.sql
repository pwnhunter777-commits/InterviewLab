CREATE DATABASE IF NOT EXISTS interview_lab_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE interview_lab_db;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  target_role VARCHAR(100) NOT NULL DEFAULT 'Software Engineer',
  experience_level ENUM('Student', 'Fresher', 'Mid-Level', 'Senior') NOT NULL DEFAULT 'Student',
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'en',
  target_score TINYINT UNSIGNED NOT NULL DEFAULT 75,
  current_streak_days INT UNSIGNED NOT NULL DEFAULT 0,
  longest_streak_days INT UNSIGNED NOT NULL DEFAULT 0,
  last_practice_date VARCHAR(20) NULL,
  badges_json JSON NULL,
  resume_summary_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(400) NOT NULL,
  difficulty_focus VARCHAR(60) NOT NULL DEFAULT 'Mixed',
  default_time_sec INT UNSIGNED NOT NULL DEFAULT 90,
  created_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_categories_user FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  prompt VARCHAR(600) NOT NULL,
  difficulty ENUM('Easy', 'Medium', 'Hard') NOT NULL DEFAULT 'Medium',
  expected_keywords JSON NOT NULL,
  ideal_answer_guide TEXT NOT NULL,
  is_coding BOOLEAN NOT NULL DEFAULT FALSE,
  starter_code_json JSON NULL,
  created_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_questions_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
  CONSTRAINT fk_questions_user FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  mode ENUM('demo', 'pro', 'timed_mock') NOT NULL DEFAULT 'demo',
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  role_pack_id VARCHAR(64) NULL,
  status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
  question_count INT UNSIGNED NOT NULL DEFAULT 0,
  overall_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  relevance_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  clarity_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  keyword_coverage_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  avg_wpm DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  total_duration_sec INT UNSIGNED NOT NULL DEFAULT 0,
  total_filler_count INT UNSIGNED NOT NULL DEFAULT 0,
  avg_filler_rate_per_100 DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  summary_feedback TEXT NULL,
  top_strengths_json JSON NULL,
  top_improvements_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sessions_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS recorded_responses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  is_follow_up BOOLEAN NOT NULL DEFAULT FALSE,
  parent_question_id BIGINT UNSIGNED NULL,
  recording_file_path VARCHAR(300) NOT NULL,
  transcript TEXT NOT NULL,
  transcript_source ENUM('gemini_audio', 'speech_recognition', 'manual_text', 'unavailable') NOT NULL,
  speaking_duration_sec INT UNSIGNED NOT NULL DEFAULT 0,
  word_count INT UNSIGNED NOT NULL DEFAULT 0,
  wpm DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  pause_count INT UNSIGNED NOT NULL DEFAULT 0,
  avg_silence_ratio DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  filler_count INT UNSIGNED NOT NULL DEFAULT 0,
  filler_rate_per_100 DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  voice_clarity_label ENUM('Clear', 'Moderate', 'Quiet', 'Unavailable') NOT NULL DEFAULT 'Unavailable',
  voice_clarity_db DECIMAL(6,2) NOT NULL DEFAULT -100.00,
  eye_contact_ratio DECIMAL(5,2) NOT NULL DEFAULT -1.00,
  eye_contact_status VARCHAR(80) NOT NULL DEFAULT 'Unavailable',
  face_presence_ratio DECIMAL(5,2) NOT NULL DEFAULT -1.00,
  code_language VARCHAR(30) NULL,
  submitted_code MEDIUMTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_responses_session FOREIGN KEY (session_id) REFERENCES interview_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_responses_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_responses_parent_question FOREIGN KEY (parent_question_id) REFERENCES questions(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS ai_evaluations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  response_id BIGINT UNSIGNED NOT NULL UNIQUE,
  relevance_score DECIMAL(5,2) NOT NULL,
  keyword_score DECIMAL(5,2) NOT NULL,
  communication_score DECIMAL(5,2) NOT NULL,
  overall_question_score DECIMAL(5,2) NOT NULL,
  matched_keywords JSON NOT NULL,
  missing_keywords JSON NOT NULL,
  ai_feedback TEXT NOT NULL,
  technical_feedback TEXT NULL,
  communication_feedback TEXT NULL,
  strengths JSON NOT NULL,
  improvements JSON NOT NULL,
  star_breakdown_json JSON NULL,
  model_answer TEXT NULL,
  improved_answer TEXT NULL,
  code_review_note TEXT NULL,
  mistakes_explanation TEXT NULL,
  better_solution TEXT NULL,
  better_solution_code MEDIUMTEXT NULL,
  measurement_notes VARCHAR(600) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_evaluations_response FOREIGN KEY (response_id) REFERENCES recorded_responses(id) ON DELETE CASCADE
);
