import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  LogIn,
  Mic,
  Play,
  Sparkles,
  VideoOff,
  Volume2,
} from 'lucide-react';
import {
  DifficultyTier,
  ExperienceLevel,
  InterviewCategory,
  InterviewerPersonality,
  InterviewLanguage,
  InterviewMode,
  InterviewQuestion,
  ResumeSummary,
  tierToDifficulty,
} from '../types/interview';
import { LANGUAGE_LIST } from '../data/languages';
import {
  COMPANY_STYLE_PACKS,
  CompanyStylePack,
  INTERVIEWER_PERSONALITIES,
  ROLE_PACKS,
  RolePack,
} from '../data/rolePacks';
import { ResumeUploadPanel } from './ResumeUploadPanel';

interface InterviewSetupViewProps {
  categories: InterviewCategory[];
  questions: InterviewQuestion[];
  initialMode: InterviewMode;
  initialCategoryId?: string;
  preferredLanguage?: InterviewLanguage;
  targetRole?: string;
  experienceLevel?: ExperienceLevel;
  defaultPersonality?: InterviewerPersonality;
  defaultDifficultyTier?: DifficultyTier;
  defaultDurationMin?: number;
  resumeSummary?: ResumeSummary | null;
  onUpdateResume?: (resumeSummary: ResumeSummary | null) => Promise<void>;
  isFirebaseAuthenticated?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  signingIn?: boolean;
  onBack: () => void;
  onStartSession: (config: {
    mode: InterviewMode;
    category: InterviewCategory;
    selectedQuestions: InterviewQuestion[];
    enableCamera: boolean;
    enableMic: boolean;
    enableWebSpeech: boolean;
    allowFollowUps: boolean;
    enableAdaptiveDifficulty: boolean;
    useAiQuestions: boolean;
    language: InterviewLanguage;
    rolePackId?: string;
    personality: InterviewerPersonality;
    difficultyTier: DifficultyTier;
    targetDurationMin: number;
    companyStyleId?: string;
    companyStyleName?: string;
    autoVoiceConversation: boolean;
  }) => void;
}

function shuffleQuestions(list: InterviewQuestion[]): InterviewQuestion[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildTimedMockQueue(questions: InterviewQuestion[]): InterviewQuestion[] {
  const hrIntro =
    questions.find((q) => q.id === 'q_beh_5') ||
    questions.find((q) => q.categoryId === 'cat_behavioral');
  const techPool = shuffleQuestions(
    questions.filter(
      (q) =>
        ['cat_swe_python', 'cat_dsa', 'cat_web_frontend', 'cat_ai_ml'].includes(q.categoryId) &&
        !q.isCoding
    )
  ).slice(0, 3);
  const closingBehavioral =
    questions.find((q) => q.id === 'q_beh_1' && q.id !== hrIntro?.id) ||
    questions.find((q) => q.categoryId === 'cat_behavioral' && q.id !== hrIntro?.id);

  const combined = [hrIntro, ...techPool, closingBehavioral].filter(
    (q): q is InterviewQuestion => Boolean(q)
  );
  return combined.slice(0, 5);
}

export const InterviewSetupView: React.FC<InterviewSetupViewProps> = ({
  categories,
  questions,
  initialMode,
  initialCategoryId,
  preferredLanguage = 'en',
  targetRole = 'Software Engineer',
  experienceLevel = 'Student',
  defaultPersonality = 'technical',
  defaultDifficultyTier = 'Intermediate',
  defaultDurationMin = 15,
  resumeSummary,
  onUpdateResume,
  isFirebaseAuthenticated = true,
  onGoogleSignIn,
  signingIn = false,
  onBack,
  onStartSession,
}) => {
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const [mode, setMode] = useState<InterviewMode>(initialMode);
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId && categories.some((c) => c.id === initialCategoryId)
      ? initialCategoryId
      : categories[0]?.id || ''
  );
  const [personality, setPersonality] = useState<InterviewerPersonality>(defaultPersonality);
  const [difficultyTier, setDifficultyTier] = useState<DifficultyTier>(defaultDifficultyTier);
  const [targetDurationMin, setTargetDurationMin] = useState<number>(defaultDurationMin);
  const [language, setLanguage] = useState<InterviewLanguage>(preferredLanguage);
  const [enableCamera, setEnableCamera] = useState(true);
  const [enableMic, setEnableMic] = useState(true);
  const [enableWebSpeech, setEnableWebSpeech] = useState(!isAndroid);
  const [autoVoiceConversation, setAutoVoiceConversation] = useState(false);
  const [allowFollowUps, setAllowFollowUps] = useState(true);
  const [enableAdaptiveDifficulty, setEnableAdaptiveDifficulty] = useState(true);
  const [useAiQuestions, setUseAiQuestions] = useState(false);
  const [hwStatus, setHwStatus] = useState<'idle' | 'testing' | 'ready' | 'error'>('idle');
  const [hwMessage, setHwMessage] = useState<string>('Run a quick device check or start directly.');
  const [micLevel, setMicLevel] = useState<number>(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialCategoryId && categories.some((c) => c.id === initialCategoryId)) {
      setSelectedCategoryId(initialCategoryId);
      setSelectedPackId('');
      setSelectedCompanyId('');
    }
  }, [categories, initialCategoryId]);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const testStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  const activePack = ROLE_PACKS.find((p) => p.id === selectedPackId) || null;
  const activeCompanyPack = COMPANY_STYLE_PACKS.find((c) => c.id === selectedCompanyId) || null;
  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) || categories[0];

  const categoryQuestions = questions.filter((q) => q.categoryId === selectedCategory?.id);
  const targetCount = mode === 'demo' ? 2 : targetDurationMin >= 25 ? 6 : 5;
  const sessionQuestionCount =
    mode === 'timed_mock'
      ? buildTimedMockQueue(questions).length
      : activeCompanyPack
      ? activeCompanyPack.questionIds.filter((id) => questions.some((q) => q.id === id)).length
      : activePack
      ? activePack.questionIds.filter((id) => questions.some((q) => q.id === id)).length
      : useAiQuestions
      ? targetCount
      : Math.min(targetCount, categoryQuestions.length);

  const stopTestStream = () => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);

    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((t) => t.stop());
      testStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTestStream();
    };
  }, []);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const startMicLevelMonitor = (stream: MediaStream) => {
    if (stream.getAudioTracks().length === 0) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const pct = Math.min(100, Math.round(rms * 320));
        setMicLevel(pct);
        meterRafRef.current = requestAnimationFrame(tick);
      };
      meterRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Audio meter optional
    }
  };

  const handleSelectPack = (pack: RolePack) => {
    if (selectedPackId === pack.id) {
      setSelectedPackId('');
      return;
    }
    setSelectedCompanyId('');
    setSelectedPackId(pack.id);
    setMode(pack.defaultMode);
    setSelectedCategoryId(pack.categoryId);
  };

  const handleSelectCompanyPack = (pack: CompanyStylePack) => {
    if (selectedCompanyId === pack.id) {
      setSelectedCompanyId('');
      return;
    }
    setSelectedPackId('');
    setSelectedCompanyId(pack.id);
    setMode('pro');
    setSelectedCategoryId(pack.categoryId);
    setPersonality(pack.recommendedPersonality);
    setDifficultyTier(pack.defaultTier);
  };

  const handleTestDevices = async () => {
    stopTestStream();
    if (!enableCamera && !enableMic) {
      setHwStatus('ready');
      setHwMessage('Text-only mode selected. Camera and microphone checks skipped.');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setHwStatus('error');
      setHwMessage(
        'Camera and microphone APIs require a secure HTTPS context. Open the app in Chrome over HTTPS or type answers manually.'
      );
      return;
    }

    setHwStatus('testing');
    setHwMessage('Requesting browser camera and microphone permissions...');
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: enableCamera
            ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
            : false,
          audio: enableMic ? { echoCancellation: true, noiseSuppression: true } : false,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof DOMException ? firstErr.name : '';
        if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({
            video: enableCamera ? { facingMode: 'user' } : false,
            audio: enableMic ? true : false,
          });
        } else {
          throw firstErr;
        }
      }

      testStreamRef.current = stream;
      if (enableCamera && previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
        previewVideoRef.current.play().catch(() => {});
      }
      startMicLevelMonitor(stream);

      const hasV = stream.getVideoTracks().length > 0;
      const hasA = stream.getAudioTracks().length > 0;
      setHwStatus('ready');
      setHwMessage(
        `Verified: ${hasA ? 'Microphone active' : 'Mic off'}, ${
          hasV ? 'Webcam feed active' : 'Camera off'
        }`
      );
    } catch (err) {
      if (enableCamera && enableMic) {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          testStreamRef.current = audioOnly;
          startMicLevelMonitor(audioOnly);
          setEnableCamera(false);
          setHwStatus('ready');
          setHwMessage(
            'Camera access denied or unavailable, but Microphone is active. Continuing in audio-only mode.'
          );
          return;
        } catch {
          // Fall through
        }
      }

      const errName = err instanceof DOMException ? err.name : '';
      const rawMsg =
        err instanceof Error ? err.message : 'Permission denied or device unavailable.';
      setHwStatus('error');
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        /denied/i.test(rawMsg)
      ) {
        setHwMessage(
          isInIframe
            ? 'Camera/Mic permission was blocked inside the embedded preview. Tap the lock icon in Chrome to Allow Camera & Microphone, or open in a dedicated Chrome tab.'
            : 'Camera/Mic permission was denied. Tap the lock icon in Chrome’s address bar → Permissions → Allow Camera & Microphone, then test again.'
        );
      } else {
        setHwMessage(
          `Device check note: ${rawMsg}. You can toggle Camera/Mic off or use manual text response fallback in the interview room.`
        );
      }
    }
  };

  const handleLaunch = (overrideCategoryId?: string) => {
    stopTestStream();
    const targetCategory = overrideCategoryId
      ? categories.find((c) => c.id === overrideCategoryId) || selectedCategory
      : selectedCategory;

    if (!targetCategory) return;

    let selectedQuestions: InterviewQuestion[] = [];
    let launchCategory = targetCategory;

    if (mode === 'timed_mock' && !overrideCategoryId) {
      selectedQuestions = buildTimedMockQueue(questions);
      launchCategory = {
        ...targetCategory,
        id: 'cat_behavioral',
        name: `Timed Full Mock (${targetDurationMin}m, HR → Tech → Behavioral)`,
      };
    } else if (activeCompanyPack && !overrideCategoryId) {
      selectedQuestions = activeCompanyPack.questionIds
        .map((id) => questions.find((q) => q.id === id))
        .filter((q): q is InterviewQuestion => Boolean(q));
      launchCategory = {
        ...targetCategory,
        name: `${activeCompanyPack.companyName}: ${activeCompanyPack.styleLabel}`,
      };
    } else if (activePack && !overrideCategoryId) {
      selectedQuestions = activePack.questionIds
        .map((id) => questions.find((q) => q.id === id))
        .filter((q): q is InterviewQuestion => Boolean(q));
    } else {
      const catPool = questions.filter((q) => q.categoryId === targetCategory.id);
      if (!useAiQuestions && !overrideCategoryId && catPool.length === 0) return;
      const tierMappedDifficulty = tierToDifficulty(difficultyTier);
      const preferredDiffMatches = catPool.filter((q) => q.difficulty === tierMappedDifficulty);
      const remainder = catPool.filter((q) => q.difficulty !== tierMappedDifficulty);
      const ordered = [...shuffleQuestions(preferredDiffMatches), ...shuffleQuestions(remainder)];
      selectedQuestions = ordered.slice(0, Math.min(targetCount, ordered.length));
    }

    const willUseAi =
      overrideCategoryId === 'cat_resume_deep_dive'
        ? Boolean(resumeSummary)
        : mode === 'timed_mock' || activePack || activeCompanyPack
        ? false
        : useAiQuestions;

    if (!willUseAi && selectedQuestions.length === 0) return;

    onStartSession({
      mode: overrideCategoryId ? (mode === 'timed_mock' ? 'pro' : mode) : mode,
      category: launchCategory,
      selectedQuestions,
      enableCamera,
      enableMic,
      enableWebSpeech: !isAndroid && enableMic && enableWebSpeech,
      allowFollowUps: mode === 'timed_mock' ? false : allowFollowUps,
      enableAdaptiveDifficulty: mode === 'timed_mock' ? false : enableAdaptiveDifficulty,
      useAiQuestions: willUseAi,
      language,
      rolePackId: overrideCategoryId ? undefined : activePack?.id,
      personality,
      difficultyTier,
      targetDurationMin,
      companyStyleId: overrideCategoryId ? undefined : activeCompanyPack?.id,
      companyStyleName: overrideCategoryId ? undefined : activeCompanyPack?.companyName,
      autoVoiceConversation: enableMic && autoVoiceConversation,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => {
            stopTestStream();
            onBack();
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] text-sm font-medium text-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Mode, Personality, Company-Style, Role Packs & Category */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-surface border border-line rounded-xl p-5 sm:p-6">
            <h1 className="text-xl font-bold text-ink mb-6">
              Configure AI Mock Interview
            </h1>

            {/* Mode Segmented Selection */}
            <div className="mb-6">
              <p className="block text-xs font-semibold text-ink mb-2.5">
                1. Interview Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('demo')}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    mode === 'demo'
                      ? 'border-accent bg-accent/10'
                      : 'border-line bg-canvas hover:border-accent/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      Demo Mode
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted">
                      2 Qs
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('pro')}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    mode === 'pro'
                      ? 'border-accent bg-accent/10'
                      : 'border-line bg-canvas hover:border-accent/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      Pro Mode
                    </span>
                    <span className="text-xs font-mono tabular-nums text-accent">
                      Up to {targetDurationMin >= 25 ? 6 : 5} Qs
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('timed_mock');
                    setSelectedPackId('');
                    setSelectedCompanyId('');
                  }}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    mode === 'timed_mock'
                      ? 'border-accent bg-accent/10'
                      : 'border-line bg-canvas hover:border-accent/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      Timed Mock
                    </span>
                    <span className="text-xs font-mono tabular-nums text-accent">
                      {targetDurationMin} Min
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Personality, Difficulty Tier & Target Duration */}
            <div className="mb-6 space-y-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  1b. AI Interviewer Personality
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {INTERVIEWER_PERSONALITIES.map((item) => {
                    const active = personality === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPersonality(item.id)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-accent bg-accent/10'
                            : 'border-line bg-canvas hover:border-accent/50'
                        }`}
                      >
                        <p className="text-xs font-semibold text-ink">
                          {item.label}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <p className="block text-xs font-semibold text-ink mb-2">
                    Difficulty Tier
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Beginner', 'Intermediate', 'Advanced'] as DifficultyTier[]).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setDifficultyTier(tier)}
                        className={`px-2.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          difficultyTier === tier
                            ? 'bg-accent text-on-accent border-accent'
                            : 'bg-canvas text-ink border-line hover:border-accent/50'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="grid grid-cols-4 gap-2">
                    {[10, 15, 20, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setTargetDurationMin(mins)}
                        className={`px-2 py-2 min-h-[38px] text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors cursor-pointer ${
                          targetDurationMin === mins
                            ? 'bg-accent text-on-accent border-accent'
                            : 'bg-canvas text-ink border-line hover:border-accent/50'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Company-Style Interview Prep Packs */}
            {mode !== 'timed_mock' && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Building2 className="w-3.5 h-3.5 text-accent" />
                    Company-Style Interview Prep (Optional)
                  </p>
                  {selectedCompanyId && (
                    <button
                      type="button"
                      onClick={() => setSelectedCompanyId('')}
                      className="text-xs text-accent hover:underline cursor-pointer"
                    >
                      Clear company style
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {COMPANY_STYLE_PACKS.map((comp) => {
                    const active = comp.id === selectedCompanyId;
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        onClick={() => handleSelectCompanyPack(comp)}
                        className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-on-accent border-accent'
                            : 'bg-canvas text-ink border-line hover:border-accent/50'
                        }`}
                      >
                        <p className="text-xs font-semibold">{comp.companyName}</p>
                      </button>
                    );
                  })}
                </div>
                {activeCompanyPack && (
                  <div className="text-xs text-ink bg-accent/10 border border-accent/40 rounded-lg px-3.5 py-2.5 mt-2.5 space-y-1">
                    <p>
                      <span className="font-semibold text-ink">
                        {activeCompanyPack.companyName}:
                      </span>{' '}
                      {activeCompanyPack.formatSummary}
                    </p>
                    <p className="text-[11px] text-accent">
                      Focus: {activeCompanyPack.focusAreas.join(', ')}
                    </p>
                    <p className="text-[10px] text-muted">
                      {activeCompanyPack.disclaimer}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Role Practice Packs */}
            {mode !== 'timed_mock' && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Briefcase className="w-3.5 h-3.5 text-accent" />
                    Role Practice Packs (Optional Preset)
                  </p>
                  {selectedPackId && (
                    <button
                      type="button"
                      onClick={() => setSelectedPackId('')}
                      className="text-xs text-accent hover:underline cursor-pointer"
                    >
                      Clear preset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {ROLE_PACKS.map((pack) => {
                    const active = pack.id === selectedPackId;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => handleSelectPack(pack)}
                        title={pack.description}
                        className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-on-accent border-accent'
                            : 'bg-canvas text-ink border-line hover:border-accent/50'
                        }`}
                      >
                        {pack.name}
                      </button>
                    );
                  })}
                </div>
                {activePack && (
                  <p className="text-xs text-ink bg-accent/10 border border-accent/40 rounded-lg px-3 py-2 mt-2.5">
                    <span className="font-semibold text-ink">
                      {activePack.name}:
                    </span>{' '}
                    {activePack.description} ({activePack.difficultyFocus})
                  </p>
                )}
              </div>
            )}

            {/* Category Selection */}
            {mode !== 'timed_mock' ? (
              <div>
                <p className="block text-xs font-semibold text-ink mb-2.5">
                  2. Interview Category
                </p>
                <div className="space-y-2.5">
                  {categories.map((cat) => {
                    const qCount = questions.filter((q) => q.categoryId === cat.id).length;
                    const active = cat.id === selectedCategory?.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategoryId(cat.id);
                          setSelectedPackId('');
                          setSelectedCompanyId('');
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-accent bg-accent/10'
                            : 'border-line bg-canvas hover:border-accent/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">
                            {cat.name}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-muted whitespace-nowrap">
                            {qCount} {qCount === 1 ? 'question' : 'questions'}, {cat.difficultyFocus}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-accent/10 border border-accent/40 text-xs text-ink space-y-1.5">
                <p className="font-semibold text-ink">
                  Timed Full Mock Sequence ({targetDurationMin}:00 Total)
                </p>
                <p className="text-muted">
                  Guided 5-question interview progressing automatically through{' '}
                  <span className="font-medium text-ink">
                    HR Introduction → 3 Technical Questions → STAR Behavioral
                  </span>{' '}
                  under a single {targetDurationMin}-minute countdown timer with zero hints.
                </p>
              </div>
            )}

            {/* Language & AI Interviewer Options */}
            <div className="mt-6 pt-5 border-t border-line space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="setup-language"
                  className="flex items-center gap-1.5 text-xs font-semibold text-ink"
                >
                  Interview Language
                </label>
                <select
                  id="setup-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as InterviewLanguage)}
                  className="px-3 py-2 min-h-[40px] text-xs font-medium border border-line rounded-lg bg-canvas text-ink focus:border-accent focus:outline-none"
                >
                  {LANGUAGE_LIST.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>

              {mode !== 'timed_mock' && (
                <>
                  <p className="block text-xs font-semibold text-ink pt-2">
                    2b. AI Interviewer Behavior
                  </p>
                  {!isFirebaseAuthenticated && (
                    <div className="p-3 rounded-lg bg-accent/10 border border-accent/40 text-xs text-ink flex flex-wrap items-center justify-between gap-2.5">
                      <span>
                        Gemini AI questions, audio transcription, and personalized grading require Google Sign-In. Catalog practice runs offline with local keyword scoring.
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
                  <label
                    htmlFor="setup-allow-followups"
                    className="flex items-center gap-2.5 text-xs text-ink cursor-pointer"
                  >
                    <input
                      id="setup-allow-followups"
                      type="checkbox"
                      checked={allowFollowUps}
                      onChange={(e) => setAllowFollowUps(e.target.checked)}
                      className="rounded border-line accent-accent"
                    />
                    <span className="font-medium text-ink">
                      Allow follow-up questions
                    </span>
                  </label>

                  <label
                    htmlFor="setup-adaptive-difficulty"
                    className="flex items-center gap-2.5 text-xs text-ink cursor-pointer"
                  >
                    <input
                      id="setup-adaptive-difficulty"
                      type="checkbox"
                      checked={enableAdaptiveDifficulty}
                      onChange={(e) => setEnableAdaptiveDifficulty(e.target.checked)}
                      className="rounded border-line accent-accent"
                    />
                    <span className="font-medium text-ink">
                      Adaptive difficulty
                    </span>
                  </label>

                  {selectedCategory?.id !== 'cat_coding' && !activePack && !activeCompanyPack && (
                    <label
                      htmlFor="setup-ai-questions"
                      className={`flex items-center gap-2.5 text-xs ${
                        isFirebaseAuthenticated
                          ? 'text-ink cursor-pointer'
                          : 'text-muted cursor-not-allowed'
                      }`}
                    >
                      <input
                        id="setup-ai-questions"
                        type="checkbox"
                        disabled={!isFirebaseAuthenticated}
                        checked={isFirebaseAuthenticated && useAiQuestions}
                        onChange={(e) => setUseAiQuestions(e.target.checked)}
                        className="rounded border-line accent-accent disabled:opacity-50"
                      />
                      <span className="font-medium text-ink">
                        Generate fresh AI questions
                      </span>
                    </label>
                  )}
                </>
              )}

              {onUpdateResume && (
                <div className="pt-2">
                  <ResumeUploadPanel
                    resumeSummary={resumeSummary}
                    onChange={onUpdateResume}
                    compact
                    targetRole={activeCompanyPack?.targetRole || activePack?.targetRole || targetRole}
                    experienceLevel={experienceLevel}
                    isFirebaseAuthenticated={isFirebaseAuthenticated}
                    onGoogleSignIn={onGoogleSignIn}
                    signingIn={signingIn}
                    onPracticeResumeDeepDive={
                      resumeSummary ? () => handleLaunch('cat_resume_deep_dive') : undefined
                    }
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Hardware Check & Launch */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-ink">
                3. Webcam &amp; Microphone Check
              </h2>
            </div>

            <div className="aspect-video bg-canvas border border-line rounded-lg overflow-hidden relative flex items-center justify-center">
              {enableCamera ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="text-center text-muted px-4">
                  <VideoOff className="w-8 h-8 mx-auto mb-2" />
                  <p className="text-xs">Camera disabled — visual cues will be marked Unavailable</p>
                </div>
              )}
              {hwStatus === 'idle' && enableCamera && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/90 text-ink px-4 text-center">
                  <p className="text-xs">Click &ldquo;Test Camera &amp; Mic&rdquo; below to preview</p>
                </div>
              )}
              {hwStatus === 'error' && enableCamera && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/95 text-ink px-4 text-center">
                  <VideoOff className="w-7 h-7 mb-2 text-accent" />
                  <p className="text-xs">
                    Preview unavailable — allow permissions in Chrome or continue without camera
                  </p>
                </div>
              )}
            </div>

            {enableMic && hwStatus === 'ready' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>Live Microphone Level</span>
                  <span className="font-mono tabular-nums text-ink">
                    {micLevel}%
                  </span>
                </div>
                <div className="w-full h-2 bg-canvas border border-line rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-75 rounded-full"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label
                  htmlFor="setup-enable-camera"
                  className="inline-flex items-center gap-2 min-h-[36px] text-sm text-ink cursor-pointer"
                >
                  <input
                    id="setup-enable-camera"
                    type="checkbox"
                    checked={enableCamera}
                    onChange={(e) => {
                      setEnableCamera(e.target.checked);
                      stopTestStream();
                      setHwStatus('idle');
                    }}
                    className="rounded border-line accent-accent"
                  />
                  <Camera className="w-4 h-4 text-muted" />
                  Enable Webcam
                </label>

                <label
                  htmlFor="setup-enable-mic"
                  className="inline-flex items-center gap-2 min-h-[36px] text-sm text-ink cursor-pointer"
                >
                  <input
                    id="setup-enable-mic"
                    type="checkbox"
                    checked={enableMic}
                    onChange={(e) => {
                      setEnableMic(e.target.checked);
                      stopTestStream();
                      setHwStatus('idle');
                    }}
                    className="rounded border-line accent-accent"
                  />
                  <Mic className="w-4 h-4 text-muted" />
                  Enable Microphone
                </label>
              </div>

              {enableMic && (
                <div className="pt-2 border-t border-line space-y-2.5">
                  <div>
                    <label
                      htmlFor="setup-enable-web-speech"
                      className={`inline-flex items-center gap-2 text-xs font-medium ${
                        isAndroid
                          ? 'text-muted cursor-not-allowed'
                          : 'text-ink cursor-pointer'
                      }`}
                    >
                      <input
                        id="setup-enable-web-speech"
                        type="checkbox"
                        disabled={isAndroid}
                        checked={!isAndroid && enableWebSpeech}
                        onChange={(e) => setEnableWebSpeech(e.target.checked)}
                        className="rounded border-line accent-accent disabled:opacity-50"
                      />
                      Use live browser speech preview
                    </label>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-auto-voice-conv"
                      className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer"
                    >
                      <input
                        id="setup-auto-voice-conv"
                        type="checkbox"
                        checked={autoVoiceConversation}
                        onChange={(e) => setAutoVoiceConversation(e.target.checked)}
                        className="rounded border-line accent-accent"
                      />
                      Auto Voice Conversation Mode
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleTestDevices}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-accent" />
                <span>Test Camera &amp; Mic</span>
              </button>
              {hwStatus === 'ready' && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </span>
              )}
            </div>

            <div
              className={`text-xs leading-relaxed p-3 rounded-lg border space-y-2 ${
                hwStatus === 'error'
                  ? 'bg-canvas border-ink/40 text-ink'
                  : 'bg-canvas border-line text-muted'
              }`}
            >
              <p>{hwMessage}</p>
              {hwStatus === 'error' && isInIframe && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-accent underline hover:opacity-85"
                >
                  Open app in a dedicated Chrome tab
                </a>
              )}
            </div>

            <div className="pt-2 border-t border-line space-y-3">

              {sessionQuestionCount === 0 ? (
                <p className="text-xs text-ink font-medium">
                  This category has no questions yet. Add a question in Question Bank first.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => handleLaunch()}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Begin Live Interview</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
