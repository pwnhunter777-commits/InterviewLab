import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  FileSearch,
  Gamepad2,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Play,
  Plus,
  RotateCcw,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { BUILT_IN_CATEGORIES, BUILT_IN_QUESTIONS } from './data/defaultCatalog';
import { getUiDict } from './data/i18n';
import { listSessionResponses } from './services/firestoreService';
import { extractGdRoomCodeFromUrl } from './services/gdService';
import {
  DifficultyTier,
  InterviewCategory,
  InterviewerPersonality,
  InterviewLanguage,
  InterviewMode,
  InterviewQuestion,
  InterviewSession,
  SessionResponse,
  ThemeMode,
} from './types/interview';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { ProfileSetupView } from './components/ProfileSetupView';
import { DashboardView } from './components/DashboardView';
import { InterviewSetupView } from './components/InterviewSetupView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { AppSidebar, NavGroup, NavItem } from './components/AppSidebar';
import { useAuthWorkspace } from './hooks/useAuthWorkspace';
import { useTheme } from './hooks/useTheme';

const LiveInterviewView = lazy(() =>
  import('./components/LiveInterviewView').then((m) => ({ default: m.LiveInterviewView }))
);
const ResultsReportView = lazy(() =>
  import('./components/ResultsReportView').then((m) => ({ default: m.ResultsReportView }))
);
const QuestionBankView = lazy(() =>
  import('./components/QuestionBankView').then((m) => ({ default: m.QuestionBankView }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const ResumeAnalyzerView = lazy(() =>
  import('./components/ResumeAnalyzerView').then((m) => ({ default: m.ResumeAnalyzerView }))
);
const CareerRoadmapView = lazy(() =>
  import('./components/CareerRoadmapView').then((m) => ({ default: m.CareerRoadmapView }))
);
const CodingArenaView = lazy(() =>
  import('./components/CodingArenaView').then((m) => ({ default: m.CodingArenaView }))
);
const InterviewQuestView = lazy(() =>
  import('./components/InterviewQuestView').then((m) => ({ default: m.InterviewQuestView }))
);
const AnswerCoachView = lazy(() =>
  import('./components/AnswerCoachView').then((m) => ({ default: m.AnswerCoachView }))
);
const ReadinessGamificationView = lazy(() =>
  import('./components/ReadinessGamificationView').then((m) => ({
    default: m.ReadinessGamificationView,
  }))
);
const CertificatesView = lazy(() =>
  import('./components/CertificatesView').then((m) => ({ default: m.CertificatesView }))
);
const GroupDiscussionArenaView = lazy(() =>
  import('./components/GroupDiscussionArenaView').then((m) => ({
    default: m.GroupDiscussionArenaView,
  }))
);

type AppRoute =
  | 'dashboard'
  | 'setup'
  | 'live'
  | 'report'
  | 'gd-arena'
  | 'coding'
  | 'quest'
  | 'resume-ats'
  | 'roadmap'
  | 'coach'
  | 'questions'
  | 'history'
  | 'readiness'
  | 'certificates'
  | 'profile';

export interface ActiveSetupConfig {
  mode: InterviewMode;
  category: InterviewCategory;
  selectedQuestions: InterviewQuestion[];
  enableCamera: boolean;
  enableMic: boolean;
  enableWebSpeech: boolean;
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
}

const VALID_TOP_ROUTES: ReadonlySet<AppRoute> = new Set([
  'dashboard',
  'setup',
  'gd-arena',
  'coding',
  'quest',
  'resume-ats',
  'roadmap',
  'coach',
  'questions',
  'history',
  'readiness',
  'certificates',
  'profile',
]);

function parseHashRoute(hashStr: string): AppRoute {
  const cleaned = hashStr.replace(/^#\/?/, '').trim().toLowerCase() as AppRoute;
  if (VALID_TOP_ROUTES.has(cleaned)) {
    return cleaned;
  }
  return 'dashboard';
}

function hashForRoute(nextRoute: AppRoute): string {
  const hashable: AppRoute = VALID_TOP_ROUTES.has(nextRoute) ? nextRoute : 'dashboard';
  return `#/${hashable}`;
}

export default function App() {
  return (
    <ErrorBoundary>
      <InterviewLabApp />
    </ErrorBoundary>
  );
}

function InterviewLabApp() {
  const [pendingGdRoomCode, setPendingGdRoomCode] = useState<string | null>(() =>
    extractGdRoomCodeFromUrl()
  );
  const [route, setRoute] = useState<AppRoute>(() =>
    extractGdRoomCodeFromUrl() ? 'gd-arena' : parseHashRoute(window.location.hash)
  );
  const [setupInitialMode, setSetupInitialMode] = useState<InterviewMode>('demo');
  const [setupInitialCategoryId, setSetupInitialCategoryId] = useState<string | undefined>(
    undefined
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [liveConfig, setLiveConfig] = useState<ActiveSetupConfig | null>(null);
  const [reportSession, setReportSession] = useState<InterviewSession | null>(null);
  const [reportResponses, setReportResponses] = useState<SessionResponse[]>([]);
  const [reportLoading, setReportLoading] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const resetTransientViews = useCallback(() => {
    setLiveConfig(null);
    setReportSession(null);
    setReportResponses([]);
    setRoute('dashboard');
  }, []);

  const {
    authReady,
    isFirebaseAuthenticated,
    signingIn,
    authError,
    activeUid,
    activeEmail,
    activeInitialName,
    profile,
    profileLoading,
    profileError,
    customCategories,
    customQuestions,
    sessions,
    resumeAnalyses,
    careerRoadmaps,
    codingSubmissions,
    coachSessions,
    certificates,
    leaderboardEntries,
    dataLoading,
    workspaceError,
    setWorkspaceError,
    loadWorkspaceData,
    loadProfileAndWorkspace,
    handleGoogleSignIn,
    handleNameSignIn,
    handleSignOut,
    handleSaveProfile,
    handleUpdateResumeSummary,
    handleDeleteSession,
    handleRecordSessionEngagement,
    handleSaveResumeAnalysis,
    handleDeleteResumeAnalysis,
    handleSaveRoadmap,
    handleToggleRoadmapTask,
    handleDeleteRoadmap,
    handleRecordCodingSubmission,
    handleSaveCoachSession,
    handleIssueCertificate,
  } = useAuthWorkspace(resetTransientViews);

  const { theme, setTheme } = useTheme(profile?.preferences?.theme);

  const handleSetTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setTheme(nextTheme);
      if (profile) {
        void handleSaveProfile({
          displayName: profile.displayName,
          targetRole: profile.targetRole,
          experienceLevel: profile.experienceLevel,
          preferences: {
            ...(profile.preferences || {}),
            theme: nextTheme,
          },
        }).catch(() => undefined);
      }
    },
    [handleSaveProfile, profile, setTheme]
  );

  const handleToggleTheme = useCallback(() => {
    handleSetTheme(theme === 'dark' ? 'light' : 'dark');
  }, [handleSetTheme, theme]);

  const allCategories = [...BUILT_IN_CATEGORIES, ...customCategories];
  const allQuestions = [...BUILT_IN_QUESTIONS, ...customQuestions];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    if (VALID_TOP_ROUTES.has(route)) {
      const targetHash = hashForRoute(route);
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, [route]);

  useEffect(() => {
    const handleHashChange = () => {
      const targetRoute = parseHashRoute(window.location.hash);
      if (route === 'live' && targetRoute !== 'live') {
        const confirmed = window.confirm(
          'Leave the active interview session? Any unsaved progress on the current question will be lost.'
        );
        if (!confirmed) {
          window.history.replaceState(null, '', hashForRoute('setup'));
          return;
        }
        setLiveConfig(null);
      }
      setRoute(targetRoute);
      setMobileMenuOpen(false);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [route]);

  const navigateTo = (nextRoute: AppRoute) => {
    if (route === 'live' && nextRoute !== 'live') {
      const confirmed = window.confirm(
        'Leave the active interview session? Any unsaved progress on the current question will be lost.'
      );
      if (!confirmed) return;
      setLiveConfig(null);
      if (activeUid) {
        loadWorkspaceData(activeUid);
      }
    }
    setRoute(nextRoute);
    setMobileMenuOpen(false);
  };

  const handleOpenReport = async (session: InterviewSession) => {
    if (!activeUid) return;
    setReportSession(session);
    setReportResponses([]);
    setReportLoading(true);
    navigateTo('report');
    try {
      const resps = await listSessionResponses(session.id, activeUid);
      setReportResponses(resps);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to load report details.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleLaunchSetup = (defaultMode: InterviewMode = 'demo', initialCategoryId?: string) => {
    if (route === 'live') {
      const confirmed = window.confirm(
        'Leave the active interview session? Any unsaved progress on the current question will be lost.'
      );
      if (!confirmed) return;
      setLiveConfig(null);
    }
    setSetupInitialMode(defaultMode);
    setSetupInitialCategoryId(initialCategoryId);
    setRoute('setup');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3">
        <img
          src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
          alt="InterviewLab logo"
          className="w-16 h-16 rounded-2xl bg-white p-1 border border-line object-contain shadow-sm"
        />
        <div className="text-sm text-muted">
          Initializing InterviewLab...
        </div>
      </div>
    );
  }

  if (!activeUid) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onNameSignIn={handleNameSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-sm text-muted">
          Loading candidate workspace...
        </div>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div>
              <h1 className="text-base font-bold text-ink">
                Unable to Load Profile
              </h1>
              <p className="text-xs text-muted mt-1">{profileError}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => loadProfileAndWorkspace(activeUid)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-medium btn-brand-secondary rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="border-b border-line bg-surface px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
              alt="InterviewLab logo"
              className="w-9 h-9 rounded-lg bg-white p-0.5 border border-line object-contain shrink-0"
            />
            <span className="text-lg font-bold tracking-tight text-ink font-display">
              InterviewLab
            </span>
          </div>
          <button
            onClick={handleSignOut}
            className="text-xs font-medium text-muted hover:text-ink px-3 py-2 rounded-lg hover:bg-canvas cursor-pointer"
          >
            Sign Out
          </button>
        </header>
        <ProfileSetupView
          initialName={activeInitialName}
          email={activeEmail}
          isFirebaseAuthenticated={isFirebaseAuthenticated}
          onGoogleSignIn={handleGoogleSignIn}
          signingIn={signingIn}
          theme={theme}
          onChangeTheme={setTheme}
          onSave={async (d) => {
            await handleSaveProfile(d);
            notify('Workspace profile created.');
          }}
        />
      </div>
    );
  }

  const ui = getUiDict(profile.preferredLanguage || 'en');

  const navGroups: NavGroup<AppRoute>[] = [
    {
      title: 'Overview',
      items: [
        {
          id: 'dashboard',
          label: ui.navDashboard,
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'Practice Studios',
      items: [
        { id: 'setup', label: ui.navSetup, icon: <Play className="w-4 h-4" /> },
        { id: 'gd-arena', label: ui.navGdArena, icon: <Users className="w-4 h-4" /> },
        { id: 'coding', label: ui.navCoding, icon: <Code2 className="w-4 h-4" /> },
        { id: 'quest', label: ui.navQuest, icon: <Gamepad2 className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Career & Prep Tools',
      items: [
        { id: 'resume-ats', label: ui.navResumeAts, icon: <FileSearch className="w-4 h-4" /> },
        { id: 'roadmap', label: ui.navRoadmap, icon: <Compass className="w-4 h-4" /> },
        { id: 'coach', label: ui.navCoach, icon: <MessageSquareText className="w-4 h-4" /> },
        { id: 'questions', label: ui.navQuestions, icon: <BookOpen className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Progress & Account',
      items: [
        { id: 'history', label: ui.navHistory, icon: <History className="w-4 h-4" /> },
        { id: 'readiness', label: ui.navReadiness, icon: <Trophy className="w-4 h-4" /> },
        { id: 'certificates', label: ui.navCertificates, icon: <Award className="w-4 h-4" /> },
        { id: 'profile', label: ui.navSettings, icon: <UserIcon className="w-4 h-4" /> },
      ],
    },
  ];

  const navItems: NavItem<AppRoute>[] = navGroups.flatMap((g) => g.items);

  const isNavItemActive = (itemId: AppRoute) =>
    route === itemId ||
    (itemId === 'setup' && route === 'live') ||
    (itemId === 'history' && route === 'report');

  return (
    <div className="min-h-screen bg-canvas text-ink flex print:bg-surface print:text-ink">
      <AppSidebar
        navItems={navItems}
        navGroups={navGroups}
        isNavItemActive={isNavItemActive}
        onNavigate={navigateTo}
        onSignOut={handleSignOut}
        onGoogleSignIn={handleGoogleSignIn}
        isFirebaseAuthenticated={isFirebaseAuthenticated}
        signingIn={signingIn}
        profile={profile}
        mobileMenuOpen={mobileMenuOpen}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-line px-4 sm:px-6 py-3 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:text-ink rounded-lg hover:bg-surface-tint cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="lg:hidden flex items-center gap-2 text-base font-bold tracking-tight text-ink font-display whitespace-nowrap cursor-pointer"
            >
              <img
                src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
                alt={`${ui.appName} logo`}
                className="w-8 h-8 rounded-lg bg-white p-0.5 border border-line object-contain shrink-0"
              />
              <span>{ui.appName}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <PWAInstallButton />
            {route !== 'live' && (
              <button
                type="button"
                onClick={() => handleLaunchSetup('pro')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{ui.newInterview}</span>
              </button>
            )}
          </div>
        </header>
        <OfflineIndicator />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {toastMessage && (
            <div
              role="status"
              className="mb-5 p-3.5 rounded-lg bg-brand-soft border border-accent/35 text-xs text-ink flex items-center justify-between gap-4 print:hidden"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-accent-purple shrink-0" />
                <span>{toastMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss notification"
                className="text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {workspaceError && (
            <div className="mb-6 p-3.5 rounded-lg bg-surface border border-ink/40 text-xs text-ink flex items-center justify-between gap-4">
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="font-semibold text-accent hover:underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {route === 'dashboard' && (
            <DashboardView
              profile={profile}
              sessions={sessions}
              resumeAnalyses={resumeAnalyses}
              careerRoadmaps={careerRoadmaps}
              codingSubmissions={codingSubmissions}
              coachSessions={coachSessions}
              loading={dataLoading}
              onStartSetup={handleLaunchSetup}
              onOpenReport={handleOpenReport}
              onOpenQuestionBank={() => navigateTo('questions')}
              onOpenHistory={() => navigateTo('history')}
              onNavigate={(r) => navigateTo(r)}
            />
          )}

          {route === 'setup' && (
            <InterviewSetupView
              categories={allCategories}
              questions={allQuestions}
              initialMode={setupInitialMode}
              initialCategoryId={setupInitialCategoryId}
              preferredLanguage={profile.preferredLanguage}
              targetRole={profile.targetRole}
              experienceLevel={profile.experienceLevel}
              defaultPersonality={profile.preferences?.defaultPersonality}
              defaultDifficultyTier={profile.preferences?.defaultDifficultyTier}
              defaultDurationMin={profile.preferences?.defaultDurationMin}
              resumeSummary={profile.resumeSummary}
              onUpdateResume={handleUpdateResumeSummary}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              onBack={() => navigateTo('dashboard')}
              onStartSession={(config) => {
                setLiveConfig(config);
                setRoute('live');
              }}
            />
          )}

          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted">
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
                <span>Loading workspace view...</span>
              </div>
            }
          >
            {route === 'live' &&
              (liveConfig ? (
                <LiveInterviewView
                  userId={activeUid}
                  userProfile={profile}
                  catalogQuestions={allQuestions}
                  mode={liveConfig.mode}
                  category={liveConfig.category}
                  questions={liveConfig.selectedQuestions}
                  enableCamera={liveConfig.enableCamera}
                  enableMic={liveConfig.enableMic}
                  enableWebSpeech={liveConfig.enableWebSpeech}
                  allowFollowUps={liveConfig.allowFollowUps}
                  enableAdaptiveDifficulty={liveConfig.enableAdaptiveDifficulty}
                  useAiQuestions={liveConfig.useAiQuestions}
                  language={liveConfig.language || profile.preferredLanguage || 'en'}
                  rolePackId={liveConfig.rolePackId}
                  personality={liveConfig.personality}
                  difficultyTier={liveConfig.difficultyTier}
                  targetDurationMin={liveConfig.targetDurationMin}
                  companyStyleId={liveConfig.companyStyleId}
                  companyStyleName={liveConfig.companyStyleName}
                  autoVoiceConversation={liveConfig.autoVoiceConversation}
                  isFirebaseAuthenticated={isFirebaseAuthenticated}
                  onGoogleSignIn={handleGoogleSignIn}
                  signingIn={signingIn}
                  onExit={() => {
                    setLiveConfig(null);
                    setRoute('dashboard');
                    loadWorkspaceData(activeUid);
                  }}
                  onCompleted={async (session, resps) => {
                    setLiveConfig(null);
                    setReportSession(session);
                    setReportResponses(resps);
                    setReportLoading(false);
                    setRoute('report');
                    notify(`Session completed — Overall score: ${session.overallScore}/100`);
                    await handleRecordSessionEngagement(session);
                    void loadWorkspaceData(activeUid);
                  }}
                />
              ) : (
                <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-4">
                  <h2 className="text-base font-bold text-ink">
                    No Active Interview Session
                  </h2>
                  <p className="text-xs text-muted">
                    Configure a new mock interview session before entering the Live Studio.
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleLaunchSetup('pro')}
                      className="px-4 py-2 text-xs font-semibold btn-brand-primary rounded-lg cursor-pointer"
                    >
                      Configure Interview
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('dashboard')}
                      className="px-4 py-2 text-xs font-medium btn-brand-secondary rounded-lg cursor-pointer"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                </div>
              ))}

            {route === 'report' &&
              (reportSession ? (
                <ResultsReportView
                  session={reportSession}
                  responses={reportResponses}
                  profile={profile}
                  loading={reportLoading}
                  onBack={() => navigateTo('dashboard')}
                  onStartNew={() => handleLaunchSetup('pro')}
                />
              ) : (
                <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-4">
                  <h2 className="text-base font-bold text-ink">
                    Report Not Loaded
                  </h2>
                  <p className="text-xs text-muted">
                    Select any completed interview from History to open its full performance report.
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('history')}
                      className="px-4 py-2 text-xs font-semibold btn-brand-primary rounded-lg cursor-pointer"
                    >
                      View History
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('dashboard')}
                      className="px-4 py-2 text-xs font-medium btn-brand-secondary rounded-lg cursor-pointer"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                </div>
              ))}

          {route === 'gd-arena' && (
            <GroupDiscussionArenaView
              profile={profile}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              signingIn={signingIn}
              initialRoomCode={pendingGdRoomCode}
              onConsumeInitialRoomCode={() => {
                setPendingGdRoomCode(null);
                const cleanUrl = new URL(window.location.href);
                if (cleanUrl.searchParams.has('gdRoom')) {
                  cleanUrl.searchParams.delete('gdRoom');
                  window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + '#/gd-arena');
                }
              }}
              onGoogleSignIn={handleGoogleSignIn}
              onNotify={notify}
            />
          )}

          {route === 'coding' && (
            <CodingArenaView
              profile={profile}
              submissions={codingSubmissions}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              onSaveSubmission={handleRecordCodingSubmission}
              onNotify={notify}
            />
          )}

          {route === 'quest' && <InterviewQuestView userId={activeUid} />}

          {route === 'resume-ats' && (
            <ResumeAnalyzerView
              profile={profile}
              analyses={resumeAnalyses}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              onSaveAnalysis={handleSaveResumeAnalysis}
              onDeleteAnalysis={handleDeleteResumeAnalysis}
              onUpdateProfileResume={handleUpdateResumeSummary}
              onNotify={notify}
            />
          )}

          {route === 'roadmap' && (
            <CareerRoadmapView
              profile={profile}
              roadmaps={careerRoadmaps}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              onSaveRoadmap={handleSaveRoadmap}
              onToggleTask={handleToggleRoadmapTask}
              onDeleteRoadmap={handleDeleteRoadmap}
              onNotify={notify}
            />
          )}

          {route === 'coach' && (
            <AnswerCoachView
              profile={profile}
              coachSessions={coachSessions}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              onSaveCoachSession={handleSaveCoachSession}
              onPracticeInStudio={() => handleLaunchSetup('pro')}
              onNotify={notify}
            />
          )}

          {route === 'questions' && (
            <QuestionBankView
              userId={activeUid}
              categories={allCategories}
              questions={allQuestions}
              onRefreshCatalog={() => loadWorkspaceData(activeUid)}
            />
          )}

          {route === 'history' && (
            <HistoryView
              userId={activeUid}
              sessions={sessions}
              loading={dataLoading}
              onOpenReport={handleOpenReport}
              onDeleteSession={handleDeleteSession}
              onStartNew={() => handleLaunchSetup('demo')}
            />
          )}

          {route === 'readiness' && (
            <ReadinessGamificationView
              profile={profile}
              sessions={sessions}
              codingSubmissions={codingSubmissions}
              resumeAnalyses={resumeAnalyses}
              coachSessions={coachSessions}
              roadmaps={careerRoadmaps}
              leaderboardEntries={leaderboardEntries}
              onNavigate={(r) => navigateTo(r)}
              onToggleLeaderboardOptIn={async (optIn) => {
                await handleSaveProfile({
                  displayName: profile.displayName,
                  targetRole: profile.targetRole,
                  experienceLevel: profile.experienceLevel,
                  preferences: {
                    ...(profile.preferences || {}),
                    leaderboardOptIn: optIn,
                  },
                });
                notify(
                  optIn
                    ? 'Opted in to optional readiness leaderboard.'
                    : 'Removed from readiness leaderboard.'
                );
              }}
            />
          )}

          {route === 'certificates' && (
            <CertificatesView
              profile={profile}
              sessions={sessions}
              codingSubmissions={codingSubmissions}
              resumeAnalyses={resumeAnalyses}
              roadmaps={careerRoadmaps}
              certificates={certificates}
              onIssueCertificate={handleIssueCertificate}
              onNotify={notify}
            />
          )}

          {route === 'profile' && (
            <ProfileSetupView
              initialName={profile.displayName}
              email={profile.email}
              existingProfile={profile}
              isFirebaseAuthenticated={isFirebaseAuthenticated}
              onGoogleSignIn={handleGoogleSignIn}
              signingIn={signingIn}
              theme={theme}
              onChangeTheme={handleSetTheme}
              onSave={async (d) => {
                await handleSaveProfile(d);
                notify('Profile & preferences saved.');
                navigateTo('dashboard');
              }}
              onUpdateResume={handleUpdateResumeSummary}
              onCancel={() => navigateTo('dashboard')}
            />
          )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
