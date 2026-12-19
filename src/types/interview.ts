export type ExperienceLevel = 'Student' | 'Fresher' | 'Mid-Level' | 'Senior';
export type InterviewMode = 'demo' | 'pro' | 'timed_mock';
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type DifficultyTier = 'Beginner' | 'Intermediate' | 'Advanced';
export type InterviewLanguage = 'en' | 'ta';
export type SessionStatus = 'in_progress' | 'completed';
export type TranscriptSource = 'gemini_audio' | 'web_speech' | 'manual_text' | 'unavailable';
export type VoiceClarityLabel = 'Clear' | 'Moderate' | 'Quiet' | 'Unavailable';
export type CodingLanguage = 'python' | 'javascript' | 'java' | 'c' | 'cpp';
export type ThemeMode = 'dark' | 'light';
export type InterviewerPersonality =
  | 'hr'
  | 'technical'
  | 'friendly'
  | 'strict'
  | 'senior_manager';

export function tierToDifficulty(tier: DifficultyTier): DifficultyLevel {
  if (tier === 'Beginner') return 'Easy';
  if (tier === 'Advanced') return 'Hard';
  return 'Medium';
}

export function difficultyToTier(diff: DifficultyLevel): DifficultyTier {
  if (diff === 'Easy') return 'Beginner';
  if (diff === 'Hard') return 'Advanced';
  return 'Intermediate';
}

export interface ResumeProject {
  name: string;
  techStack: string[];
  summary: string;
}

export interface RoleCompatibilityScore {
  score: number;
  summary: string;
}

export interface ResumeSummary {
  fileName?: string;
  parsedAt?: string;
  targetRoleEvaluated?: string;
  skills: string[];
  missingSkills?: string[];
  projects: ResumeProject[];
  education: string;
  experience: string;
  strengths?: string[];
  weaknesses?: string[];
  roleCompatibility?: RoleCompatibilityScore | null;
  suggestedFocusAreas: string[];
  improvementSuggestions?: string[];
}

export interface UserPreferences {
  theme?: ThemeMode;
  defaultPersonality?: InterviewerPersonality;
  defaultDifficultyTier?: DifficultyTier;
  defaultDurationMin?: number;
  notificationsEnabled?: boolean;
  leaderboardOptIn?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  preferredLanguage?: InterviewLanguage;
  targetScore?: number;
  education?: string;
  skills?: string[];
  avatarUrl?: string;
  xp?: number;
  level?: number;
  weeklyGoalSessions?: number;
  preferences?: UserPreferences;
  currentStreakDays?: number;
  longestStreakDays?: number;
  lastPracticeDate?: string;
  badges?: string[];
  resumeSummary?: ResumeSummary | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InterviewCategory {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  difficultyFocus: string;
  defaultTimePerQuestionSec: number;
  isBuiltIn?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CodingTestCase {
  input: string;
  expectedOutput: string;
  explanation?: string;
  args?: unknown[];
  expectedValue?: unknown;
}

export interface InterviewQuestion {
  id: string;
  ownerId: string;
  categoryId: string;
  prompt: string;
  difficulty: DifficultyLevel;
  expectedKeywords: string[];
  idealAnswerGuide: string;
  isBuiltIn?: boolean;
  isFollowUp?: boolean;
  parentQuestionId?: string;
  isCoding?: boolean;
  sampleInput?: string;
  sampleOutput?: string;
  codingHints?: string[];
  testCases?: CodingTestCase[];
  starterCode?: Record<string, string>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MeasuredTelemetry {
  speakingDurationSec: number;
  wordCount: number;
  wpm: number;
  pauseCount: number;
  avgSilenceRatio: number;
  voiceClarityLabel: VoiceClarityLabel;
  voiceClarityDb: number;
  eyeContactRatio: number; // -1 if unavailable
  eyeContactStatus: string;
  facePresenceRatio: number; // -1 if unavailable
}

export interface StarBreakdownItem {
  met: boolean;
  note: string;
}

export interface StarBreakdown {
  situation: StarBreakdownItem;
  task: StarBreakdownItem;
  action: StarBreakdownItem;
  result: StarBreakdownItem;
}

export interface EvaluationResult {
  relevanceScore: number;
  keywordScore: number;
  communicationScore: number;
  overallQuestionScore: number;
  grammarScore?: number;
  vocabularyScore?: number;
  confidenceScore?: number;
  structureScore?: number;
  answerQualityScore?: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  aiFeedback: string;
  technicalFeedback?: string;
  communicationFeedback?: string;
  strengths: string[];
  improvements: string[];
  measurementNotes: string;
  outlierFlag?: boolean;
  modelAnswer?: string;
  improvedAnswer?: string;
  star?: StarBreakdown | null;
  correctness?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  edgeCases?: string;
  styleFeedback?: string;
  mistakesExplanation?: string;
  betterSolution?: string;
  betterSolutionCode?: string;
  evaluationDisclaimer?: string;
}

export interface SessionResponse {
  id?: string;
  userId: string;
  sessionId: string;
  questionId: string;
  questionPrompt: string;
  transcript: string;
  transcriptSource: TranscriptSource;
  speakingDurationSec: number;
  wordCount: number;
  wpm: number;
  pauseCount: number;
  avgSilenceRatio: number;
  voiceClarityLabel: VoiceClarityLabel;
  voiceClarityDb: number;
  eyeContactRatio: number;
  eyeContactStatus: string;
  facePresenceRatio: number;
  relevanceScore: number;
  keywordScore: number;
  communicationScore: number;
  overallQuestionScore: number;
  grammarScore?: number;
  vocabularyScore?: number;
  confidenceScore?: number;
  structureScore?: number;
  answerQualityScore?: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  aiFeedback: string;
  technicalFeedback?: string;
  communicationFeedback?: string;
  strengths: string[];
  improvements: string[];
  measurementNotes: string;
  recordingRef: string;
  isFollowUp?: boolean;
  parentQuestionId?: string;
  fillerCount?: number;
  fillerRatePer100?: number;
  modelAnswer?: string;
  improvedAnswer?: string;
  star?: StarBreakdown | null;
  codeLanguage?: string;
  submittedCode?: string;
  codeReviewNote?: string;
  mistakesExplanation?: string;
  betterSolution?: string;
  betterSolutionCode?: string;
  createdAt?: unknown;
}

export interface InterviewSession {
  id: string;
  userId: string;
  mode: InterviewMode;
  categoryId: string;
  categoryName: string;
  status: SessionStatus;
  questionCount: number;
  overallScore: number;
  relevanceScore: number;
  clarityScore: number;
  keywordCoverageScore: number;
  avgWpm: number;
  totalDurationSec: number;
  summaryFeedback: string;
  topStrengths: string[];
  topImprovements: string[];
  language?: InterviewLanguage;
  rolePackId?: string;
  personality?: InterviewerPersonality;
  difficultyTier?: DifficultyTier;
  targetDurationMin?: number;
  companyStyleId?: string;
  companyStyleName?: string;
  totalFillerCount?: number;
  avgFillerRatePer100?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedQuestionResult {
  prompt: string;
  difficulty: DifficultyLevel;
  expectedKeywords: string[];
  idealAnswerGuide: string;
  source: 'gemini' | 'catalog_fallback';
}

export interface FollowUpResult {
  followUpQuestion: string | null;
  expectedKeywords: string[];
  idealAnswerGuide: string;
}

export interface ResumeAtsAnalysis {
  id: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'text';
  targetRole: string;
  jobDescriptionSnippet?: string;
  atsScore: number;
  roleMatchScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  formattingIssues: string[];
  skills: string[];
  education: string;
  experience: string;
  projects: ResumeProject[];
  strengths: string[];
  weaknesses: string[];
  improvedSummary: string;
  suggestions: string[];
  createdAt?: unknown;
}

export interface RoadmapWeek {
  weekNumber: number;
  title: string;
  focusSkills: string[];
  tasks: string[];
  projectTask: string;
  interviewTask: string;
  completedTasks: string[];
}

export interface CareerRoadmap {
  id: string;
  userId: string;
  targetRole: string;
  currentEducation: string;
  currentSkills: string[];
  experienceLevel: ExperienceLevel;
  careerInterests: string;
  durationWeeks: number;
  overview: string;
  recommendedProjects: string[];
  weeks: RoadmapWeek[];
  progressPercent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CodingTestCaseResult {
  index: number;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  passed: boolean;
  error?: string;
}

export interface CodingSubmission {
  id: string;
  userId: string;
  questionId: string;
  questionTitle: string;
  questionPrompt: string;
  language: CodingLanguage;
  code: string;
  executionMode: 'browser_js_worker' | 'external_sandbox' | 'ai_static_review';
  passedCount: number;
  totalCount: number;
  runtimeMs?: number;
  memoryKb?: number;
  score: number;
  timeComplexity: string;
  spaceComplexity: string;
  aiFeedback: string;
  betterSolutionCode?: string;
  createdAt?: unknown;
}

export interface CoachSession {
  id: string;
  userId: string;
  questionPrompt: string;
  draftAnswer: string;
  useStar: boolean;
  language: InterviewLanguage;
  qualityScore: number;
  grammarFixes: string[];
  missingPoints: string[];
  rewrittenAnswer: string;
  whyStronger: string;
  starBreakdown?: StarBreakdown | null;
  createdAt?: unknown;
}

export interface CertificateRecord {
  id: string;
  userId: string;
  studentName: string;
  programName: string;
  score: number;
  completionDate: string;
  milestoneKey: string;
  issuedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  targetRole: string;
  xp: number;
  level: number;
  readinessScore: number;
  streakDays: number;
  updatedAt?: unknown;
}

export type GdRoomStatus = 'waiting' | 'preparing' | 'active' | 'ended';
export type GdParticipantRole = 'host' | 'participant';
export type GdParticipantStatus = 'approved' | 'left' | 'removed';
export type GdJoinRequestStatus = 'pending' | 'approved' | 'rejected';
export type GdEvaluationBasis = 'voice_and_chat' | 'voice_only' | 'text_only' | 'insufficient_data';

export interface GdRoom {
  roomId: string;
  roomCode: string;
  hostId: string;
  hostName: string;
  topic: string;
  description: string;
  maxParticipants: number;
  duration: number;
  preparationTime: number;
  status: GdRoomStatus;
  isLocked: boolean;
  participantIds: string[];
  roomSeal: string;
  serverExpiresAtMs: number;
  prepStartedAtMs?: number | null;
  prepEndsAtMs?: number | null;
  startedAtMs?: number | null;
  discussionEndsAtMs?: number | null;
  endedAtMs?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  expiresAt?: unknown;
  startedAt?: unknown;
  endedAt?: unknown;
}

export interface GdRoomCodeLookup {
  roomId: string;
  roomCode: string;
  hostId: string;
  hostName: string;
  topic: string;
  description: string;
  maxParticipants: number;
  activeParticipantCount: number;
  duration: number;
  preparationTime: number;
  status: GdRoomStatus;
  isLocked: boolean;
  roomSeal: string;
  serverExpiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  expiresAt?: unknown;
}

export interface GdParticipant {
  userId: string;
  displayName: string;
  role: GdParticipantRole;
  status: GdParticipantStatus;
  isMuted: boolean;
  isCameraOn: boolean;
  handRaised: boolean;
  accessGrant: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface GdJoinRequest {
  userId: string;
  displayName: string;
  status: GdJoinRequestStatus;
  requestedAt?: unknown;
  updatedAt?: unknown;
}

export interface GdMessage {
  messageId: string;
  senderId: string;
  senderName: string;
  message: string;
  createdAt?: unknown;
}

export interface GdCategoryScores {
  communication: number;
  contentRelevance: number;
  clarity: number;
  participation: number;
  leadership: number;
  teamwork: number;
  listeningAndInteraction: number;
}

export interface GdResult {
  id: string;
  userId: string;
  roomId: string;
  roomCode: string;
  topic: string;
  overallScore: number;
  categoryScores: GdCategoryScores;
  strengths: string[];
  weaknesses: string[];
  improvements: string[];
  summary: string;
  evaluationBasis: GdEvaluationBasis;
  evaluationNote: string;
  speakingDurationSec: number;
  chatMessageCount: number;
  createdAt?: unknown;
}

