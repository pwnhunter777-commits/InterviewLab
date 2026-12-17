import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  LogIn,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  CodingLanguage,
  DifficultyLevel,
  DifficultyTier,
  EvaluationResult,
  InterviewCategory,
  InterviewerPersonality,
  InterviewLanguage,
  InterviewMode,
  InterviewQuestion,
  InterviewSession,
  SessionResponse,
  tierToDifficulty,
  TranscriptSource,
  UserProfile,
} from '../types/interview';
import {
  AudioTelemetryTracker,
  blobToBase64,
  buildMeasuredTelemetry,
  LiveAudioSnapshot,
  LiveVisualSnapshot,
  VisualCueTracker,
} from '../services/mediaAnalysis';
import {
  buildLocalCatalogEvaluation,
  evaluateCodingAnswer,
  evaluateInterviewAnswer,
  generateFollowUpQuestion,
  generateInterviewQuestion,
  isAuthRequiredError,
  synthesizeSessionSummary,
  transcribeAudioBlob,
} from '../services/interviewApi';
import {
  completeInterviewSession,
  createInterviewSession,
  saveSessionResponse,
} from '../services/firestoreService';
import {
  computeNextDifficulty,
  computeSessionAverages,
  countFillerWords,
} from '../utils/interviewAnalytics';
import { generateCodingPdfReport } from '../utils/pdfReport';
import { INTERVIEWER_PERSONALITIES, ROLE_PACKS } from '../data/rolePacks';
import { CODING_LANGUAGE_LABELS } from '../data/codingChallenges';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useInterviewTimer } from '../hooks/useInterviewTimer';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { LiveQuestionCard } from './live/LiveQuestionCard';
import { LiveSensorMonitor } from './live/LiveSensorMonitor';
import { LiveEvaluationCard } from './live/LiveEvaluationCard';
import { LazyCodeEditor } from './live/LazyCodeEditor';

interface LiveInterviewViewProps {
  userId: string;
  userProfile: UserProfile;
  catalogQuestions: InterviewQuestion[];
  mode: InterviewMode;
  category: InterviewCategory;
  questions: InterviewQuestion[];
  enableCamera: boolean;
  enableMic: boolean;
  enableWebSpeech?: boolean;
  allowFollowUps?: boolean;
  enableAdaptiveDifficulty?: boolean;
  useAiQuestions?: boolean;
  language?: InterviewLanguage;
  rolePackId?: string;
  personality?: InterviewerPersonality;
  difficultyTier?: DifficultyTier;
  targetDurationMin?: number;
  companyStyleId?: string;
  companyStyleName?: string;
  autoVoiceConversation?: boolean;
  isFirebaseAuthenticated?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  signingIn?: boolean;
  onExit: () => void;
  onCompleted: (session: InterviewSession, responses: SessionResponse[]) => void;
}

type QuestionPhase = 'ready' | 'recording' | 'transcribing' | 'reviewed' | 'evaluating' | 'evaluated';

function buildLocalSessionSummary(
  categoryName: string,
  responsesToFinalize: SessionResponse[]
): {
  summaryFeedback: string;
  topStrengths: string[];
  topImprovements: string[];
} {
  const avg =
    responsesToFinalize.length > 0
      ? Math.round(
          responsesToFinalize.reduce((sum, r) => sum + r.overallQuestionScore, 0) /
            responsesToFinalize.length
        )
      : 0;
  const strengths = Array.from(
    new Set(responsesToFinalize.flatMap((r) => r.strengths).filter(Boolean))
  ).slice(0, 3);
  const improvements = Array.from(
    new Set(responsesToFinalize.flatMap((r) => r.improvements).filter(Boolean))
  ).slice(0, 3);

  return {
    summaryFeedback: `Completed ${responsesToFinalize.length} question(s) in ${categoryName} using Local Practice Mode (average rubric score: ${avg}/100). Sign in with Google for personalized Gemini AI coaching summaries.`,
    topStrengths:
      strengths.length > 0 ? strengths : ['Completed local practice responses smoothly'],
    topImprovements:
      improvements.length > 0
        ? improvements
        : ['Sign in with Google to receive tailored Gemini AI improvements'],
  };
}

export const LiveInterviewView: React.FC<LiveInterviewViewProps> = ({
  userId,
  userProfile,
  catalogQuestions,
  mode,
  category,
  questions,
  enableCamera,
  enableMic,
  enableWebSpeech = true,
  allowFollowUps = true,
  enableAdaptiveDifficulty = true,
  useAiQuestions = false,
  language = 'en',
  rolePackId,
  personality = 'technical',
  difficultyTier = 'Intermediate',
  targetDurationMin = 15,
  companyStyleId,
  companyStyleName,
  autoVoiceConversation: initialAutoVoice = false,
  isFirebaseAuthenticated = true,
  onGoogleSignIn,
  signingIn = false,
  onExit,
  onCompleted,
}) => {
  const isOnline = useOnlineStatus();
  const activeRolePackName = rolePackId
    ? ROLE_PACKS.find((p) => p.id === rolePackId)?.name
    : undefined;
  const personalityLabel =
    INTERVIEWER_PERSONALITIES.find((p) => p.id === personality)?.label || 'Technical Interviewer';

  const targetQuestionCount = mode === 'demo' ? 2 : Math.max(questions.length, 5);
  const [questionQueue, setQuestionQueue] = useState<InterviewQuestion[]>(questions);
  const [preparingQuestion, setPreparingQuestion] = useState(false);
  const [prepareError, setPrepareError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionCreateFailed, setSessionCreateFailed] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<QuestionPhase>('ready');
  const [showHint, setShowHint] = useState(false);
  const [autoSubmitOnExpire, setAutoSubmitOnExpire] = useState(false);
  const [autoVoiceMode, setAutoVoiceMode] = useState<boolean>(initialAutoVoice);

  const [activeDifficulty, setActiveDifficulty] = useState<DifficultyLevel>(
    questions[0]?.difficulty || tierToDifficulty(difficultyTier)
  );
  const [difficultyNotice, setDifficultyNotice] = useState<string | null>(null);
  const [recentScores, setRecentScores] = useState<number[]>([]);

  const timeLimitSec =
    mode === 'demo'
      ? 60
      : category.id === 'cat_coding'
      ? 300
      : Math.max(90, category.defaultTimePerQuestionSec || 120);

  const [mockSecondsLeft, setMockSecondsLeft] = useState<number>(
    mode === 'timed_mock' ? Math.max(600, targetDurationMin * 60) : 0
  );

  const [transcript, setTranscript] = useState('');
  const [transcriptSource, setTranscriptSource] = useState<TranscriptSource>('unavailable');
  const [recordingRef, setRecordingRef] = useState('Audio not stored');

  const [codeLanguage, setCodeLanguage] = useState<CodingLanguage>('python');
  const [submittedCode, setSubmittedCode] = useState<string>(
    questions[0]?.starterCode?.python || ''
  );

  const [audioSnap, setAudioSnap] = useState<LiveAudioSnapshot>({
    db: -80,
    rmsNormalized: 0,
    clarityLabel: enableMic ? 'Moderate' : 'Unavailable',
    isSpeaking: false,
    pauseCount: 0,
  });
  const [visualSnap, setVisualSnap] = useState<LiveVisualSnapshot>({
    status: enableCamera ? 'Initializing MediaPipe...' : 'Unavailable (Camera Off)',
    faceDetected: false,
    centeredGaze: false,
    eyeContactRatio: -1,
  });

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [authPromptRequired, setAuthPromptRequired] = useState(false);
  const [currentEval, setCurrentEval] = useState<EvaluationResult | null>(null);
  const [currentFillerStats, setCurrentFillerStats] = useState<{
    fillerCount: number;
    fillerRatePer100Words: number;
  } | null>(null);
  const [savedResponses, setSavedResponses] = useState<SessionResponse[]>([]);
  const [finalizing, setFinalizing] = useState(false);
  const [exportingCodingPdf, setExportingCodingPdf] = useState(false);

  useEffect(() => {
    if (isFirebaseAuthenticated) {
      setAuthPromptRequired(false);
      setErrorBanner((prev) =>
        prev && /sign in with google|authentication required/i.test(prev) ? null : prev
      );
    }
  }, [isFirebaseAuthenticated]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioTrackerRef = useRef<AudioTelemetryTracker>(new AudioTelemetryTracker());
  const visualTrackerRef = useRef<VisualCueTracker>(new VisualCueTracker());
  const isRecordingRef = useRef<boolean>(false);
  const hasRecordedCurrentRef = useRef<boolean>(false);
  const autoFinalizedMockRef = useRef<boolean>(false);
  const autoTriggeredForQRef = useRef<string>('');
  const prevTtsSpeakingRef = useRef<boolean>(false);
  const savedQuestionIdsRef = useRef<Set<string>>(new Set());

  const speechRec = useSpeechRecognition();
  const tts = useSpeechSynthesis(language);

  const lastAudioStatsRef = useRef<{
    pauseCount: number;
    avgSilenceRatio: number;
    voiceClarityLabel: 'Clear' | 'Moderate' | 'Quiet' | 'Unavailable';
    voiceClarityDb: number;
  }>({
    pauseCount: 0,
    avgSilenceRatio: 0,
    voiceClarityLabel: 'Unavailable',
    voiceClarityDb: -100,
  });

  const lastVisualStatsRef = useRef<{
    eyeContactRatio: number;
    eyeContactStatus: string;
    facePresenceRatio: number;
  }>({
    eyeContactRatio: -1,
    eyeContactStatus: enableCamera ? 'Unavailable' : 'Unavailable (Camera Off)',
    facePresenceRatio: -1,
  });

  const {
    videoRef,
    streamRef,
    hasAudioTrack,
    hasVideoTrack,
    cameraMuted,
    micMuted,
    mediaWarning,
    visualInitSnap,
    toggleCameraMuted,
    toggleMicMuted,
    retryDevices,
  } = useMediaDevices({
    enableCamera,
    enableMic,
    visualTrackerRef,
    onAudioUnavailable: () => setAudioSnap((prev) => ({ ...prev, clarityLabel: 'Unavailable' })),
    onCleanupExtras: () => {
      isRecordingRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      audioTrackerRef.current.stop();
      visualTrackerRef.current.stop(false);
      speechRec.stop();
      tts.stop();
    },
  });

  useEffect(() => {
    setVisualSnap(visualInitSnap);
  }, [visualInitSnap]);

  useEffect(() => {
    const tracker = visualTrackerRef.current;
    return () => {
      tracker.dispose();
    };
  }, []);

  useEffect(() => {
    const shouldGenerateResumeQuestions =
      category.id === 'cat_resume_deep_dive' && Boolean(userProfile.resumeSummary);
    const count = mode === 'demo' ? 2 : targetDurationMin >= 25 ? 6 : 5;
    const applyCatalogFallback = (errMsg?: string) => {
      const fallbackPool = catalogQuestions.filter((q) => q.categoryId === category.id);
      if (fallbackPool.length > 0) {
        const picked = fallbackPool.slice(0, count);
        setQuestionQueue(picked);
        setActiveDifficulty(picked[0].difficulty);
        setPrepareError(null);
      } else if (questionQueue.length === 0) {
        setPrepareError(
          errMsg || 'No questions are available for this category. Return to setup or add questions in Question Bank.'
        );
      }
    };

    if (!useAiQuestions && !shouldGenerateResumeQuestions && questionQueue.length > 0) return;
    if (!isFirebaseAuthenticated) {
      if (useAiQuestions || shouldGenerateResumeQuestions) {
        setAuthPromptRequired(true);
        setErrorBanner(
          'AI question generation requires Google Sign-In. Practicing with standard catalog questions.'
        );
      }
      if (questionQueue.length === 0) {
        applyCatalogFallback(
          'Sign in with Google to generate AI questions for this category, or choose another category.'
        );
      }
      return;
    }
    let cancelled = false;
    (async () => {
      setPreparingQuestion(true);
      setPrepareError(null);
      try {
        const baseDiff = tierToDifficulty(difficultyTier);
        const generated: InterviewQuestion[] = [];
        const askedPrompts: string[] = [];
        for (let i = 0; i < count; i++) {
          const item = await generateInterviewQuestion({
            targetRole: userProfile.targetRole,
            experienceLevel: userProfile.experienceLevel,
            categoryId: category.id,
            categoryName: category.name,
            difficulty: i === 0 && baseDiff !== 'Hard' ? 'Easy' : i === count - 1 && baseDiff !== 'Easy' ? 'Hard' : baseDiff,
            previousPrompts: askedPrompts,
            resumeSummary: userProfile.resumeSummary,
            language,
            rolePackName: activeRolePackName,
            personality,
            companyStyleName,
            catalogQuestions,
          });
          askedPrompts.push(item.prompt);
          generated.push({
            id: `ai_q_${Date.now()}_${i}`,
            ownerId: userId,
            categoryId: category.id,
            prompt: item.prompt,
            difficulty: item.difficulty,
            expectedKeywords: item.expectedKeywords,
            idealAnswerGuide: item.idealAnswerGuide,
            isBuiltIn: false,
          });
        }
        if (!cancelled) {
          if (generated.length > 0) {
            setQuestionQueue(generated);
            setActiveDifficulty(generated[0].difficulty);
          } else if (questionQueue.length === 0) {
            applyCatalogFallback();
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (isAuthRequiredError(err)) {
            setAuthPromptRequired(true);
            setErrorBanner(
              err instanceof Error
                ? err.message
                : 'Authentication required. Sign in with Google to use AI interview endpoints.'
            );
          } else if (questionQueue.length > 0) {
            setErrorBanner(
              err instanceof Error
                ? `${err.message} Continuing with standard catalog questions.`
                : 'AI question generation failed. Continuing with standard catalog questions.'
            );
          }
          if (questionQueue.length === 0) {
            applyCatalogFallback(
              err instanceof Error ? err.message : 'Unable to prepare tailored interview questions.'
            );
          }
        }
      } finally {
        if (!cancelled) setPreparingQuestion(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentQuestion = questionQueue[currentIndex];
  const isCodingQuestion = Boolean(currentQuestion?.isCoding || category.id === 'cat_coding');

  useEffect(() => {
    if (currentQuestion && isCodingQuestion) {
      setSubmittedCode(currentQuestion.starterCode?.[codeLanguage] || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.id]);

  useEffect(() => {
    if (mode !== 'timed_mock' || finalizing) return;
    const id = window.setInterval(() => {
      setMockSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, finalizing]);

  useEffect(() => {
    if (
      mode === 'timed_mock' &&
      mockSecondsLeft === 0 &&
      !finalizing &&
      !autoFinalizedMockRef.current &&
      (phase === 'ready' || phase === 'evaluated') &&
      sessionId &&
      savedResponses.length > 0
    ) {
      autoFinalizedMockRef.current = true;
      void finalizeSession(sessionId, savedResponses);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mockSecondsLeft, phase, finalizing, sessionId, savedResponses.length]);

  useEffect(() => {
    if (currentQuestion && phase === 'ready' && !preparingQuestion) {
      tts.speak(currentQuestion.prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.id, preparingQuestion]);

  useEffect(() => {
    const wasSpeaking = prevTtsSpeakingRef.current;
    prevTtsSpeakingRef.current = tts.speaking;
    if (
      autoVoiceMode &&
      hasAudioTrack &&
      currentQuestion &&
      phase === 'ready' &&
      !preparingQuestion &&
      wasSpeaking &&
      !tts.speaking &&
      autoTriggeredForQRef.current !== currentQuestion.id
    ) {
      autoTriggeredForQRef.current = currentQuestion.id;
      void handleStartRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tts.speaking, autoVoiceMode, hasAudioTrack, currentQuestion?.id, phase, preparingQuestion]);

  const handleStopRecordingRef = useRef<(fromExpiry?: boolean) => void>(() => {});
  const timer = useInterviewTimer({
    active: phase === 'recording',
    durationSec: timeLimitSec,
    onExpire: () => handleStopRecordingRef.current(true),
  });

  const resetQuestionTelemetry = (nextHasVideo: boolean, nextHasAudio: boolean) => {
    hasRecordedCurrentRef.current = false;
    speechRec.resetText();
    timer.reset(timeLimitSec);
    setRecordingRef('Audio not stored');
    lastAudioStatsRef.current = {
      pauseCount: 0,
      avgSilenceRatio: 0,
      voiceClarityLabel: 'Unavailable',
      voiceClarityDb: -100,
    };
    lastVisualStatsRef.current = {
      eyeContactRatio: -1,
      eyeContactStatus: nextHasVideo ? 'Unavailable' : 'Unavailable (Camera Off)',
      facePresenceRatio: -1,
    };
    setAudioSnap({
      db: -80,
      rmsNormalized: 0,
      clarityLabel: nextHasAudio ? 'Moderate' : 'Unavailable',
      isSpeaking: false,
      pauseCount: 0,
    });
    setVisualSnap({
      status: nextHasVideo ? 'Standby' : 'Unavailable (Camera Off)',
      faceDetected: false,
      centeredGaze: false,
      eyeContactRatio: -1,
    });
  };

  const handleStartRecording = async () => {
    const stream = streamRef.current;
    const liveAudioTracks = stream ? stream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
    const hasAudio = liveAudioTracks.length > 0;
    const hasVideo = Boolean(
      stream && stream.getVideoTracks().some((t) => t.readyState === 'live') && !cameraMuted
    );
    if (!hasAudio) {
      setErrorBanner(
        'Microphone track is not active. Grant Chrome microphone permission and click Retry Permissions, or type your answer directly in the transcript box.'
      );
      return;
    }

    tts.stop();
    setErrorBanner(null);
    setSessionCreateFailed(false);
    setCurrentEval(null);
    setCurrentFillerStats(null);
    setTranscript('');
    setTranscriptSource('unavailable');
    resetQuestionTelemetry(hasVideo, hasAudio);

    isRecordingRef.current = true;
    hasRecordedCurrentRef.current = true;
    audioChunksRef.current = [];
    setPhase('recording');

    if (stream && hasAudio) {
      audioTrackerRef.current.start(stream, (snap) => setAudioSnap(snap));
      speechRec.start({
        enabled: enableWebSpeech,
        language,
        isStillRecording: () => isRecordingRef.current,
        onTranscriptUpdate: (text) => {
          setTranscript(text);
          setTranscriptSource('web_speech');
        },
      });

      try {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('MediaRecorder is not supported in this browser.');
        }
        const audioOnlyStream = new MediaStream(liveAudioTracks);
        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
        const recorder = preferredMime
          ? new MediaRecorder(audioOnlyStream, { mimeType: preferredMime })
          : new MediaRecorder(audioOnlyStream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        try {
          recorder.start(500);
        } catch {
          recorder.start();
        }
        recorderRef.current = recorder;
      } catch (err) {
        console.warn('MediaRecorder start warning:', err);
        setErrorBanner(
          'Browser audio recorder could not start. Live speech recognition or manual text transcript still works normally.'
        );
      }
    }

    if (videoRef.current && hasVideo) {
      visualTrackerRef.current.start(videoRef.current, true, (snap) => setVisualSnap(snap));
    } else {
      setVisualSnap({
        status: 'Unavailable (Camera Off)',
        faceDetected: false,
        centeredGaze: false,
        eyeContactRatio: -1,
      });
    }
  };

  const handlePauseToggle = () => {
    if (phase !== 'recording') return;
    if (timer.isPaused) {
      timer.resume();
      audioTrackerRef.current.setPaused(false);
      try {
        if (recorderRef.current && recorderRef.current.state === 'paused') {
          recorderRef.current.resume();
        }
      } catch {
        // Optional MediaRecorder resume
      }
    } else {
      timer.pause();
      audioTrackerRef.current.setPaused(true);
      try {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.pause();
        }
      } catch {
        // Optional MediaRecorder pause
      }
    }
  };

  const handleStopRecording = async (fromExpiry = false) => {
    if (phase !== 'recording') return;
    isRecordingRef.current = false;
    setPhase('transcribing');
    timer.setAnnouncement('');

    speechRec.stop();

    const audioStats = audioTrackerRef.current.stop();
    lastAudioStatsRef.current = audioStats;

    const hasVideo = Boolean(
      streamRef.current &&
        streamRef.current.getVideoTracks().some((t) => t.readyState === 'live') &&
        !cameraMuted
    );
    const visualStats = visualTrackerRef.current.stop(hasVideo);
    lastVisualStatsRef.current = visualStats;

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(fallbackTimer);
          resolve();
        };
        const fallbackTimer = window.setTimeout(finish, 2000);
        recorder.onstop = finish;
        try {
          recorder.stop();
        } catch {
          finish();
        }
      });
    }

    setRecordingRef('Audio not stored');

    let nextTranscript = '';
    let nextTranscriptSource: TranscriptSource = 'unavailable';

    const chunks = audioChunksRef.current;
    if (chunks.length > 0) {
      if (!isFirebaseAuthenticated) {
        if (speechRec.liveTextRef.current) {
          nextTranscript = speechRec.liveTextRef.current;
          nextTranscriptSource = 'web_speech';
        } else {
          setAuthPromptRequired(true);
          setErrorBanner(
            'Gemini audio transcription requires Google Sign-In. Sign in with Google below or type your answer to continue in Local Practice Mode.'
          );
        }
      } else {
        const mimeType = recorder?.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunks, { type: mimeType });

        try {
          const b64 = await blobToBase64(audioBlob);
          const res = await transcribeAudioBlob(b64, mimeType, language);
          if (res.transcript) {
            nextTranscript = res.transcript;
            nextTranscriptSource = 'gemini_audio';
          } else if (speechRec.liveTextRef.current) {
            nextTranscript = speechRec.liveTextRef.current;
            nextTranscriptSource = 'web_speech';
          }
        } catch (err) {
          console.warn('Gemini transcription fallback:', err);
          if (isAuthRequiredError(err)) {
            setAuthPromptRequired(true);
          }
          if (speechRec.liveTextRef.current) {
            nextTranscript = speechRec.liveTextRef.current;
            nextTranscriptSource = 'web_speech';
          } else {
            setErrorBanner(
              err instanceof Error
                ? `${err.message} You can type or paste your answer below to continue evaluation.`
                : 'Audio transcription failed. Enter your response manually below.'
            );
          }
        }
      }
    }

    setTranscript(nextTranscript);
    setTranscriptSource(nextTranscriptSource);

    if (fromExpiry && autoSubmitOnExpire) {
      await handleEvaluateAnswer({
        transcriptOverride: nextTranscript,
        transcriptSourceOverride: nextTranscriptSource,
      });
      return;
    }

    setPhase('reviewed');
  };

  handleStopRecordingRef.current = handleStopRecording;

  const ensureSessionId = async (): Promise<string> => {
    if (sessionId) return sessionId;
    try {
      const created = await createInterviewSession({
        userId,
        mode,
        categoryId: category.id,
        categoryName: category.name,
        questionCount: Math.max(questionQueue.length, targetQuestionCount),
        language,
        rolePackId,
        personality,
        difficultyTier,
        targetDurationMin,
        companyStyleId,
        companyStyleName,
      });
      setSessionId(created.id);
      setSessionCreateFailed(false);
      return created.id;
    } catch (err) {
      setSessionCreateFailed(true);
      throw err;
    }
  };

  const handleEvaluateAnswer = async (overrides?: {
    transcriptOverride?: string;
    transcriptSourceOverride?: TranscriptSource;
    forceLocalRubric?: boolean;
  }) => {
    if (!currentQuestion) return;
    if (savedQuestionIdsRef.current.has(currentQuestion.id)) {
      setPhase('evaluated');
      return;
    }
    const prevPhase = phase;
    const activeTranscript = overrides?.transcriptOverride ?? transcript;
    const activeSource = overrides?.transcriptSourceOverride ?? transcriptSource;

    tts.stop();
    setErrorBanner(null);
    setAuthPromptRequired(false);
    setSessionCreateFailed(false);
    setPhase('evaluating');

    const measuredDurationSec =
      hasRecordedCurrentRef.current && timer.elapsedSec > 0 ? Math.max(1, timer.elapsedSec) : 0;

    const telemetry = buildMeasuredTelemetry({
      durationSec: measuredDurationSec,
      transcript: activeTranscript,
      audioStats: lastAudioStatsRef.current,
      visualStats: lastVisualStatsRef.current,
    });

    try {
      const useLocalRubric = Boolean(overrides?.forceLocalRubric) || !isFirebaseAuthenticated;
      const evaluation = useLocalRubric
        ? buildLocalCatalogEvaluation({
            transcript: activeTranscript,
            submittedCode: isCodingQuestion ? submittedCode : undefined,
            expectedKeywords: currentQuestion.expectedKeywords,
            idealAnswerGuide: currentQuestion.idealAnswerGuide,
            measuredTelemetry: telemetry,
          })
        : isCodingQuestion
        ? await evaluateCodingAnswer({
            questionPrompt: currentQuestion.prompt,
            difficulty: currentQuestion.difficulty,
            expectedKeywords: currentQuestion.expectedKeywords,
            idealAnswerGuide: currentQuestion.idealAnswerGuide,
            codeLanguage,
            submittedCode,
            transcript: activeTranscript,
            measuredTelemetry: telemetry,
            language,
          })
        : await evaluateInterviewAnswer({
            questionPrompt: currentQuestion.prompt,
            categoryName: category.name,
            categoryId: currentQuestion.categoryId || category.id,
            difficulty: currentQuestion.difficulty,
            expectedKeywords: currentQuestion.expectedKeywords,
            idealAnswerGuide: currentQuestion.idealAnswerGuide,
            transcript: activeTranscript,
            mode,
            measuredTelemetry: telemetry,
            language,
            targetRole: userProfile.targetRole,
            experienceLevel: userProfile.experienceLevel,
            personality,
            companyStyleName,
          });

      const activeSessionId = await ensureSessionId();
      const fillerStats = countFillerWords(activeTranscript, language);
      const codeReviewNote = isCodingQuestion
        ? [
            evaluation.evaluationDisclaimer,
            evaluation.timeComplexity ? `Time: ${evaluation.timeComplexity}` : '',
            evaluation.spaceComplexity ? `Space: ${evaluation.spaceComplexity}` : '',
            evaluation.correctness || '',
          ]
            .filter(Boolean)
            .join(', ')
        : '';

      const saved = await saveSessionResponse({
        userId,
        sessionId: activeSessionId,
        questionId: currentQuestion.id,
        questionPrompt: currentQuestion.prompt,
        transcript: activeTranscript.trim(),
        transcriptSource: activeTranscript.trim()
          ? activeSource === 'unavailable'
            ? 'manual_text'
            : activeSource
          : 'unavailable',
        speakingDurationSec: telemetry.speakingDurationSec,
        wordCount: telemetry.wordCount,
        wpm: telemetry.wpm,
        pauseCount: telemetry.pauseCount,
        avgSilenceRatio: telemetry.avgSilenceRatio,
        voiceClarityLabel: telemetry.voiceClarityLabel,
        voiceClarityDb: telemetry.voiceClarityDb,
        eyeContactRatio: telemetry.eyeContactRatio,
        eyeContactStatus: telemetry.eyeContactStatus,
        facePresenceRatio: telemetry.facePresenceRatio,
        relevanceScore: evaluation.relevanceScore,
        keywordScore: evaluation.keywordScore,
        communicationScore: evaluation.communicationScore,
        overallQuestionScore: evaluation.overallQuestionScore,
        grammarScore: evaluation.grammarScore,
        vocabularyScore: evaluation.vocabularyScore,
        confidenceScore: evaluation.confidenceScore,
        structureScore: evaluation.structureScore,
        answerQualityScore: evaluation.answerQualityScore,
        matchedKeywords: evaluation.matchedKeywords,
        missingKeywords: evaluation.missingKeywords,
        aiFeedback: evaluation.aiFeedback,
        technicalFeedback: evaluation.technicalFeedback || '',
        communicationFeedback: evaluation.communicationFeedback || '',
        strengths: evaluation.strengths,
        improvements: evaluation.improvements,
        measurementNotes: evaluation.measurementNotes,
        recordingRef,
        isFollowUp: Boolean(currentQuestion.isFollowUp),
        parentQuestionId: currentQuestion.parentQuestionId || '',
        fillerCount: fillerStats.fillerCount,
        fillerRatePer100: fillerStats.fillerRatePer100Words,
        modelAnswer: evaluation.modelAnswer || '',
        improvedAnswer: evaluation.improvedAnswer || '',
        star: evaluation.star ?? null,
        codeLanguage: isCodingQuestion ? codeLanguage : '',
        submittedCode: isCodingQuestion ? submittedCode : '',
        codeReviewNote,
        mistakesExplanation: evaluation.mistakesExplanation || '',
        betterSolution: evaluation.betterSolution || '',
        betterSolutionCode: evaluation.betterSolutionCode || '',
      });

      savedQuestionIdsRef.current.add(currentQuestion.id);
      setCurrentEval(evaluation);
      setCurrentFillerStats({
        fillerCount: fillerStats.fillerCount,
        fillerRatePer100Words: fillerStats.fillerRatePer100Words,
      });
      setSavedResponses((prev) => [...prev, saved]);

      const updatedScores = [...recentScores, evaluation.overallQuestionScore];
      setRecentScores(updatedScores);
      const nextQueue = [...questionQueue];

      try {
        if (isFirebaseAuthenticated && enableAdaptiveDifficulty) {
          const diffUpdate = computeNextDifficulty(activeDifficulty, updatedScores);
          if (diffUpdate.changed) {
            setActiveDifficulty(diffUpdate.next);
            setDifficultyNotice(`Difficulty adapted: ${activeDifficulty} → ${diffUpdate.next}`);
            const nextMainIdx = nextQueue.findIndex(
              (q, idx) => idx > currentIndex && !q.isFollowUp
            );
            if (nextMainIdx !== -1) {
              try {
                const adaptedQ = await generateInterviewQuestion({
                  targetRole: userProfile.targetRole,
                  experienceLevel: userProfile.experienceLevel,
                  categoryId: category.id,
                  categoryName: category.name,
                  difficulty: diffUpdate.next,
                  previousPrompts: nextQueue.map((q) => q.prompt),
                  resumeSummary: userProfile.resumeSummary,
                  language,
                  rolePackName: activeRolePackName,
                  personality,
                  companyStyleName,
                  catalogQuestions,
                });
                nextQueue[nextMainIdx] = {
                  ...nextQueue[nextMainIdx],
                  id: `adapted_q_${Date.now()}`,
                  prompt: adaptedQ.prompt,
                  difficulty: adaptedQ.difficulty,
                  expectedKeywords: adaptedQ.expectedKeywords,
                  idealAnswerGuide: adaptedQ.idealAnswerGuide,
                };
              } catch {
                // Keep existing queued question if adaptation fails
              }
            }
          }
        }

        if (
          isFirebaseAuthenticated &&
          allowFollowUps &&
          !currentQuestion.isFollowUp &&
          activeTranscript.trim().length >= 15
        ) {
          const fu = await generateFollowUpQuestion({
            questionPrompt: currentQuestion.prompt,
            transcript: activeTranscript,
            aiFeedback: evaluation.aiFeedback,
            categoryName: category.name,
            difficulty: currentQuestion.difficulty,
            targetRole: userProfile.targetRole,
            language,
          });
          if (fu.followUpQuestion) {
            const followUpItem: InterviewQuestion = {
              id: `followup_${currentQuestion.id}_${Date.now()}`,
              ownerId: userId,
              categoryId: currentQuestion.categoryId,
              prompt: fu.followUpQuestion,
              difficulty: currentQuestion.difficulty,
              expectedKeywords: fu.expectedKeywords,
              idealAnswerGuide: fu.idealAnswerGuide,
              isFollowUp: true,
              parentQuestionId: currentQuestion.id,
            };
            nextQueue.splice(currentIndex + 1, 0, followUpItem);
          }
        }
      } catch {
        // Non-fatal: response is already saved and evaluated
      }

      setQuestionQueue(nextQueue);
      setPhase('evaluated');
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthPromptRequired(true);
      }
      setErrorBanner(err instanceof Error ? err.message : 'Evaluation failed.');
      setPhase(prevPhase === 'ready' ? 'ready' : 'reviewed');
    }
  };

  const finalizeSession = async (
    activeSessionId: string,
    responsesToFinalize: SessionResponse[],
    forceLocalSummary = false
  ) => {
    setFinalizing(true);
    setErrorBanner(null);

    try {
      const averages = computeSessionAverages(responsesToFinalize);

      const summary =
        isFirebaseAuthenticated && !forceLocalSummary
          ? await synthesizeSessionSummary({
              categoryName: category.name,
              mode,
              language,
              questionSummaries: responsesToFinalize.map((r) => ({
                questionPrompt: r.questionPrompt,
                overallQuestionScore: r.overallQuestionScore,
                relevanceScore: r.relevanceScore,
                keywordScore: r.keywordScore,
                communicationScore: r.communicationScore,
                wpm: r.wpm,
                aiFeedback: r.aiFeedback,
              })),
            })
          : buildLocalSessionSummary(category.name, responsesToFinalize);

      await completeInterviewSession({
        sessionId: activeSessionId,
        questionCount: responsesToFinalize.length,
        overallScore: averages.overallScore,
        relevanceScore: averages.relevanceScore,
        clarityScore: averages.clarityScore,
        keywordCoverageScore: averages.keywordCoverageScore,
        avgWpm: averages.avgWpm,
        totalDurationSec: averages.totalDurationSec,
        summaryFeedback: summary.summaryFeedback,
        topStrengths: summary.topStrengths,
        topImprovements: summary.topImprovements,
        totalFillerCount: averages.totalFillerCount,
        avgFillerRatePer100: averages.avgFillerRatePer100,
      });

      const finalSession: InterviewSession = {
        id: activeSessionId,
        userId,
        mode,
        categoryId: category.id,
        categoryName: category.name,
        status: 'completed',
        questionCount: responsesToFinalize.length,
        overallScore: averages.overallScore,
        relevanceScore: averages.relevanceScore,
        clarityScore: averages.clarityScore,
        keywordCoverageScore: averages.keywordCoverageScore,
        avgWpm: averages.avgWpm,
        totalDurationSec: averages.totalDurationSec,
        summaryFeedback: summary.summaryFeedback,
        topStrengths: summary.topStrengths,
        topImprovements: summary.topImprovements,
        totalFillerCount: averages.totalFillerCount,
        avgFillerRatePer100: averages.avgFillerRatePer100,
        language,
        rolePackId,
        personality,
        difficultyTier,
        targetDurationMin,
        companyStyleId,
        companyStyleName,
      };

      onCompleted(finalSession, responsesToFinalize);
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthPromptRequired(true);
      }
      setErrorBanner(err instanceof Error ? err.message : 'Failed to finalize interview report.');
      setFinalizing(false);
    }
  };

  const advanceQuestion = () => {
    setCurrentIndex((i) => i + 1);
    setPhase('ready');
    setShowHint(false);
    setTranscript('');
    setTranscriptSource('unavailable');
    setCurrentEval(null);
    setCurrentFillerStats(null);
    setErrorBanner(null);
    setSessionCreateFailed(false);
    resetQuestionTelemetry(hasVideoTrack && !cameraMuted, hasAudioTrack);
  };

  const handleNextOrFinish = async () => {
    if (currentIndex + 1 < questionQueue.length) {
      advanceQuestion();
      return;
    }

    if (!sessionId || savedResponses.length === 0) {
      setErrorBanner(
        'No evaluated answers have been saved to this session yet. Please evaluate an answer before viewing your report.'
      );
      return;
    }

    await finalizeSession(sessionId, savedResponses);
  };

  const handleSkipQuestion = async () => {
    if (phase === 'recording' || phase === 'transcribing' || phase === 'evaluating' || finalizing) {
      return;
    }
    tts.stop();
    if (currentIndex + 1 < questionQueue.length) {
      advanceQuestion();
      return;
    }

    if (savedResponses.length > 0 && sessionId) {
      await finalizeSession(sessionId, savedResponses);
    } else {
      setErrorBanner(
        'All questions were skipped. Answer at least one question to generate a report, or click Exit Session.'
      );
    }
  };

  const handleConfirmExit = () => {
    const confirmed = window.confirm(
      'Exit this live interview session? Unfinished progress on the current question will not be saved.'
    );
    if (confirmed) {
      tts.stop();
      onExit();
    }
  };

  const handleDownloadCodingPdf = async () => {
    if (!currentQuestion || !currentEval) return;
    setExportingCodingPdf(true);
    try {
      await generateCodingPdfReport({
        question: currentQuestion,
        codeLanguage,
        submittedCode,
        transcript,
        evaluation: currentEval,
        candidateName: userProfile.displayName,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to generate coding report PDF.');
    } finally {
      setExportingCodingPdf(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (preparingQuestion) {
    return (
      <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-4">
        <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto" />
        <p className="text-sm font-medium text-ink">
          Preparing tailored interview questions...
        </p>
        <div>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
          >
            Exit Session
          </button>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-4">
        <AlertCircle className="w-6 h-6 text-accent mx-auto" />
        <p className="text-sm font-semibold text-ink">
          {prepareError || 'No interview questions are available for this session.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          {authPromptRequired && !isFirebaseAuthenticated && onGoogleSignIn && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <span className="sr-only" aria-live="polite">
        {timer.announcement}
      </span>

      {/* Studio Top Strip */}
      <div className="bg-surface border border-line rounded-xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span>
              {mode === 'pro' ? 'Pro Mode' : mode === 'timed_mock' ? 'Timed Full Mock' : 'Demo Mode'}, {personalityLabel}, {difficultyTier}, {category.name}
            </span>
            {mode === 'timed_mock' && (
              <span className="font-semibold text-accent">
                (
                {currentIndex === 0
                  ? 'Stage 1: HR Intro'
                  : currentIndex < questionQueue.length - 1
                  ? 'Stage 2: Technical'
                  : 'Stage 3: Behavioral'}
                )
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 ${
                isOnline ? 'text-accent' : 'text-muted'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
          <h1 className="text-base font-bold text-ink mt-0.5">
            {currentQuestion.isFollowUp
              ? `Follow-up (${currentIndex + 1} of ${questionQueue.length})`
              : `Question ${currentIndex + 1} of ${questionQueue.length}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          {mode === 'timed_mock' && (
            <div className="text-right font-mono tabular-nums" title="Mock Clock" aria-label="Mock Clock">
              <span
                className={`text-sm font-bold ${
                  mockSecondsLeft <= 120
                    ? 'text-ink'
                    : 'text-accent'
                }`}
              >
                {formatTimer(mockSecondsLeft)}
              </span>
            </div>
          )}

          <div className="text-right font-mono tabular-nums" title="Question Timer" aria-label="Question Timer">
            <div className="flex items-center gap-1.5 justify-end">
              <Clock
                className={`w-3.5 h-3.5 ${
                  timer.secondsLeft <= 15 && phase === 'recording'
                    ? 'text-accent'
                    : 'text-muted'
                }`}
              />
              <span
                className={`text-base font-semibold ${
                  timer.secondsLeft <= 15 && phase === 'recording'
                    ? 'text-accent'
                    : 'text-ink'
                }`}
              >
                {formatTimer(timer.secondsLeft)}
              </span>
            </div>
          </div>

          <div className="text-right font-mono tabular-nums" title="Answer Time" aria-label="Answer Time">
            <span className="text-base font-semibold text-accent">
              {formatTimer(timer.elapsedSec)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleConfirmExit}
            className="px-3.5 py-2 min-h-[40px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
          >
            Exit Session
          </button>
        </div>
      </div>

      {/* Question Stepper Progress */}
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${questionQueue.length}, minmax(0, 1fr))` }}
      >
        {questionQueue.map((q, idx) => (
          <div
            key={q.id}
            className={`h-1.5 rounded-full transition-colors ${
              idx < currentIndex
                ? 'bg-accent'
                : idx === currentIndex
                ? 'bg-accent/60'
                : 'bg-line'
            }`}
          />
        ))}
      </div>

      {mode === 'timed_mock' && mockSecondsLeft === 0 && (
        <div className="p-3.5 rounded-lg bg-surface border border-ink/40 text-xs text-ink flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
          <span>
            {targetDurationMin}-minute Timed Full Mock clock has elapsed. Finish evaluating your current answer or view your combined report.
          </span>
        </div>
      )}

      {mediaWarning && (
        <div className="p-3.5 rounded-lg bg-surface border border-ink/40 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
            <span>{mediaWarning}</span>
          </div>
          {(enableCamera || enableMic) && (
            <button
              type="button"
              onClick={retryDevices}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Permissions
            </button>
          )}
        </div>
      )}

      {speechRec.speechNotice && (
        <div className="p-3 rounded-lg bg-surface border border-line text-xs text-muted">
          {speechRec.speechNotice}
        </div>
      )}

      {!isFirebaseAuthenticated && !errorBanner && (
        <div className="p-3.5 rounded-lg bg-accent/10 border border-accent/40 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
          <span>
            Local Practice Mode active — catalog answers use an offline keyword rubric. Sign in with Google to unlock Gemini transcription and AI grading.
          </span>
          {onGoogleSignIn && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      )}

      {errorBanner && (
        <div className="p-3.5 rounded-lg bg-surface border border-ink/40 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-ink" />
            <span>{errorBanner}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(authPromptRequired || !isFirebaseAuthenticated) && onGoogleSignIn && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
            {sessionCreateFailed && (
              <button
                type="button"
                onClick={() => handleEvaluateAnswer()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <LiveQuestionCard
            question={currentQuestion}
            mode={mode}
            timeLimitSec={timeLimitSec}
            showHint={showHint}
            onToggleHint={() => setShowHint((h) => !h)}
            difficultyNotice={difficultyNotice}
            tts={{
              supported: tts.supported,
              muted: tts.muted,
              speaking: tts.speaking,
              voices: tts.voices,
              selectedVoiceUri: tts.selectedVoiceUri,
              onSelectVoice: tts.setSelectedVoiceUri,
              onToggleMute: tts.toggleMute,
              onReplay: () => tts.speak(currentQuestion.prompt, true),
            }}
          />

          {isCodingQuestion && (
            <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
              {(currentQuestion.sampleInput ||
                (currentQuestion.testCases && currentQuestion.testCases.length > 0)) && (
                <div className="space-y-3 pb-3 border-b border-line">
                  {currentQuestion.sampleInput && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-canvas border border-line">
                        <p className="text-[11px] font-semibold text-muted mb-1">
                          Sample Input
                        </p>
                        <code className="font-mono text-ink break-all">
                          {currentQuestion.sampleInput}
                        </code>
                      </div>
                      <div className="p-3 rounded-lg bg-canvas border border-line">
                        <p className="text-[11px] font-semibold text-muted mb-1">
                          Expected Output
                        </p>
                        <code className="font-mono text-accent break-all">
                          {currentQuestion.sampleOutput}
                        </code>
                      </div>
                    </div>
                  )}

                  {currentQuestion.testCases && currentQuestion.testCases.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-ink">
                        Reference Test Cases
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {currentQuestion.testCases.map((tc, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-canvas border border-line text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                          >
                            <div className="font-mono text-[11px] text-ink break-all">
                              <span className="text-muted">In:</span> {tc.input}{' '}
                              <span className="text-muted">→</span>{' '}
                              <span className="text-accent">
                                {tc.expectedOutput}
                              </span>
                            </div>
                            {tc.explanation && (
                              <span className="text-[11px] text-muted shrink-0">
                                {tc.explanation}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Code Solution Editor
                  </h3>
                  <p className="text-xs text-muted">
                    AI code review only — code is never executed on the server.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={phase === 'evaluating' || phase === 'evaluated'}
                    onClick={() => setSubmittedCode(currentQuestion.starterCode?.[codeLanguage] || '')}
                    className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 disabled:opacity-50 cursor-pointer"
                  >
                    Reset Code
                  </button>
                  <select
                    aria-label="Coding language"
                    value={codeLanguage}
                    disabled={phase === 'evaluating' || phase === 'evaluated'}
                    onChange={(e) => {
                      const nextLang = e.target.value as CodingLanguage;
                      const prevStarter = currentQuestion.starterCode?.[codeLanguage] || '';
                      setCodeLanguage(nextLang);
                      if (!submittedCode.trim() || submittedCode.trim() === prevStarter.trim()) {
                        setSubmittedCode(currentQuestion.starterCode?.[nextLang] || '');
                      }
                    }}
                    className="px-3 py-1.5 min-h-[36px] text-xs font-medium border border-line rounded-lg bg-canvas text-ink focus:border-accent focus:outline-none"
                  >
                    {(Object.keys(CODING_LANGUAGE_LABELS) as CodingLanguage[]).map((langKey) => (
                      <option key={langKey} value={langKey}>
                        {CODING_LANGUAGE_LABELS[langKey]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <LazyCodeEditor
                value={submittedCode}
                language={codeLanguage}
                disabled={phase === 'evaluating' || phase === 'evaluated'}
                onChange={setSubmittedCode}
              />
            </div>
          )}

          <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  {isCodingQuestion
                    ? 'Approach & Complexity Explanation (Optional)'
                    : 'Captured Response Transcript'}
                </h3>
                <p className="text-xs text-muted">
                  Source:{' '}
                  {transcriptSource === 'gemini_audio'
                    ? 'Gemini Audio Transcription'
                    : transcriptSource === 'web_speech'
                    ? 'Live Browser Speech Preview'
                    : transcriptSource === 'manual_text'
                    ? 'Manual Candidate Entry'
                    : 'Waiting for response'}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-muted">
                {transcript.trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>

            <textarea
              aria-label="Captured response transcript"
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                if (transcriptSource === 'unavailable') {
                  setTranscriptSource('manual_text');
                }
              }}
              disabled={
                phase === 'recording' ||
                phase === 'transcribing' ||
                phase === 'evaluating' ||
                phase === 'evaluated'
              }
              rows={isCodingQuestion ? 3 : 6}
              placeholder={
                phase === 'recording'
                  ? 'Listening... Gemini will transcribe your full audio cleanly when you stop recording.'
                  : isCodingQuestion
                  ? 'Speak or type your algorithm walkthrough, time/space complexity, and edge cases.'
                  : 'Click Start Recording to speak your answer, or type/edit your response here if microphone access is unavailable.'
              }
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-80"
            />

            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSubmitOnExpire}
                  onChange={(e) => setAutoSubmitOnExpire(e.target.checked)}
                  className="rounded border-line accent-accent"
                />
                <span>Auto-submit when timer expires</span>
              </label>

              {hasAudioTrack && (
                <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoVoiceMode}
                    onChange={(e) => setAutoVoiceMode(e.target.checked)}
                    className="rounded border-line accent-accent"
                  />
                  <span>Auto Voice Conversation</span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {phase === 'ready' && (
                <div className="flex flex-wrap items-center gap-3 w-full justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      disabled={!hasAudioTrack}
                      title={!hasAudioTrack ? 'Microphone unavailable — type your answer instead' : undefined}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Start Recording</span>
                    </button>
                    {(transcript.trim().length > 0 ||
                      (isCodingQuestion && submittedCode.trim().length > 0)) && (
                      <button
                        type="button"
                        onClick={() => handleEvaluateAnswer()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
                      >
                        {isCodingQuestion ? 'Submit Code for AI Review' : 'Evaluate Typed Answer'}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSkipQuestion}
                    disabled={finalizing}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-muted hover:text-ink hover:bg-canvas rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip question</span>
                  </button>
                </div>
              )}

              {phase === 'recording' && (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleStopRecording(false)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
                  >
                    <Square className="w-4 h-4" />
                    <span>Stop &amp; Transcribe</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePauseToggle}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
                  >
                    {timer.isPaused ? (
                      <>
                        <Play className="w-4 h-4 text-accent" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-4 h-4 text-muted" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {phase === 'transcribing' && (
                <div className="inline-flex items-center gap-2 text-sm font-medium text-ink py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Transcribing recorded audio with Gemini...</span>
                </div>
              )}

              {phase === 'reviewed' && (
                <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleEvaluateAnswer()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Evaluate &amp; Save Answer</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      disabled={!hasAudioTrack}
                      title={!hasAudioTrack ? 'Microphone unavailable — type your answer instead' : undefined}
                      className="px-3.5 py-2 min-h-[44px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Re-record Answer
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSkipQuestion}
                    disabled={finalizing}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-muted hover:text-ink hover:bg-canvas rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip question</span>
                  </button>
                </div>
              )}

              {phase === 'evaluating' && (
                <div className="inline-flex items-center gap-2 text-sm font-medium text-ink py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Analyzing relevance, keywords, and measured telemetry...</span>
                </div>
              )}

              {phase === 'evaluated' && (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleNextOrFinish}
                    disabled={finalizing}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {finalizing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Performance Report...</span>
                      </>
                    ) : currentIndex + 1 < questionQueue.length ? (
                      <>
                        <span>
                          {questionQueue[currentIndex + 1]?.isFollowUp
                            ? 'Continue to Follow-up'
                            : 'Next Question'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <span>Finish &amp; View Report</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {isCodingQuestion && currentEval && (
                    <button
                      type="button"
                      onClick={handleDownloadCodingPdf}
                      disabled={exportingCodingPdf}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 disabled:opacity-60 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-accent" />
                      <span>{exportingCodingPdf ? 'Exporting PDF...' : 'Download Coding Report'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {currentEval && (
            <LiveEvaluationCard
              evaluation={currentEval}
              fillerStats={currentFillerStats ?? undefined}
            />
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <LiveSensorMonitor
            videoRef={videoRef}
            hasVideoTrack={hasVideoTrack}
            hasAudioTrack={hasAudioTrack}
            cameraMuted={cameraMuted}
            micMuted={micMuted}
            onToggleCamera={toggleCameraMuted}
            onToggleMic={toggleMicMuted}
            isRecording={phase === 'recording'}
            isPaused={timer.isPaused}
            elapsedRecordingSec={timer.elapsedSec}
            audioSnap={audioSnap}
            visualSnap={visualSnap}
            formatTimer={formatTimer}
          />
        </div>
      </div>
    </div>
  );
};
