import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  clearActiveLocalSession,
  getActiveLocalSession,
  LocalUserSession,
  setActiveLocalSession,
} from '../services/localWorkspaceService';
import {
  deleteCareerRoadmap,
  deleteInterviewSession,
  deleteLeaderboardEntry,
  deleteResumeAtsAnalysis,
  getUserProfile,
  issueCertificate,
  listCareerRoadmaps,
  listCertificates,
  listCoachSessions,
  listCodingSubmissions,
  listCustomCategories,
  listCustomQuestions,
  listLeaderboardEntries,
  listResumeAtsAnalyses,
  listUserSessions,
  saveCareerRoadmap,
  saveCoachSession,
  saveCodingSubmission,
  saveResumeAtsAnalysis,
  saveUserEngagement,
  saveUserProfile,
  saveUserResumeSummary,
  updateCareerRoadmapProgress,
  upsertLeaderboardEntry,
} from '../services/firestoreService';
import {
  buildDeterministicCertificateId,
  computeEngagementUpdate,
  computePlacementReadiness,
  computeXpFromActivity,
  evaluateUnlockedBadges,
  getLocalDateYmd,
} from '../utils/interviewAnalytics';
import {
  CareerRoadmap,
  CertificateRecord,
  CoachSession,
  CodingSubmission,
  ExperienceLevel,
  InterviewCategory,
  InterviewLanguage,
  InterviewQuestion,
  InterviewSession,
  LeaderboardEntry,
  ResumeAtsAnalysis,
  ResumeSummary,
  RoadmapWeek,
  UserPreferences,
  UserProfile,
} from '../types/interview';

const ALLOW_LOCAL_LOGIN = import.meta.env.VITE_ALLOW_LOCAL_LOGIN !== 'false';

export function useAuthWorkspace(onSignedOutReset?: () => void) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<LocalUserSession | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isFirebaseAuthenticated = Boolean(user);
  const activeUid = user?.uid || (ALLOW_LOCAL_LOGIN ? localUser?.uid : '') || '';
  const activeEmail = user?.email || (ALLOW_LOCAL_LOGIN && localUser ? 'local@interviewlab.app' : '');
  const activeInitialName =
    user?.displayName || (ALLOW_LOCAL_LOGIN ? localUser?.displayName : '') || '';

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [customCategories, setCustomCategories] = useState<InterviewCategory[]>([]);
  const [customQuestions, setCustomQuestions] = useState<InterviewQuestion[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [resumeAnalyses, setResumeAnalyses] = useState<ResumeAtsAnalysis[]>([]);
  const [careerRoadmaps, setCareerRoadmaps] = useState<CareerRoadmap[]>([]);
  const [codingSubmissions, setCodingSubmissions] = useState<CodingSubmission[]>([]);
  const [coachSessions, setCoachSessions] = useState<CoachSession[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const activeUidRef = useRef<string>(activeUid);
  activeUidRef.current = activeUid;
  const workspaceReqSeqRef = useRef<number>(0);
  const profileReqSeqRef = useRef<number>(0);

  const clearWorkspaceState = useCallback(() => {
    profileReqSeqRef.current += 1;
    workspaceReqSeqRef.current += 1;
    activeUidRef.current = '';
    setProfile(null);
    setProfileError(null);
    setWorkspaceError(null);
    setCustomCategories([]);
    setCustomQuestions([]);
    setSessions([]);
    setResumeAnalyses([]);
    setCareerRoadmaps([]);
    setCodingSubmissions([]);
    setCoachSessions([]);
    setCertificates([]);
    setLeaderboardEntries([]);
  }, []);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    const reqSeq = ++workspaceReqSeqRef.current;
    setDataLoading(true);
    setWorkspaceError(null);
    try {
      const [cats, qs, sess, ats, roads, subs, coach, certs, board] = await Promise.all([
        listCustomCategories(uid),
        listCustomQuestions(uid),
        listUserSessions(uid),
        listResumeAtsAnalyses(uid),
        listCareerRoadmaps(uid),
        listCodingSubmissions(uid),
        listCoachSessions(uid),
        listCertificates(uid),
        listLeaderboardEntries(uid),
      ]);
      if (reqSeq !== workspaceReqSeqRef.current || activeUidRef.current !== uid) {
        return;
      }
      setCustomCategories(cats);
      setCustomQuestions(qs);
      setSessions(sess);
      setResumeAnalyses(ats);
      setCareerRoadmaps(roads);
      setCodingSubmissions(subs);
      setCoachSessions(coach);
      setCertificates(certs);
      setLeaderboardEntries(board);
    } catch (err) {
      if (reqSeq === workspaceReqSeqRef.current && activeUidRef.current === uid) {
        setWorkspaceError(err instanceof Error ? err.message : 'Failed to load workspace data.');
      }
    } finally {
      if (reqSeq === workspaceReqSeqRef.current || !activeUidRef.current) {
        setDataLoading(false);
      }
    }
  }, []);

  const loadProfileAndWorkspace = useCallback(
    async (uid: string) => {
      const reqSeq = ++profileReqSeqRef.current;
      activeUidRef.current = uid;
      setProfileLoading(true);
      setProfileError(null);
      try {
        const existing = await getUserProfile(uid);
        if (reqSeq !== profileReqSeqRef.current || activeUidRef.current !== uid) {
          return;
        }
        setProfile(existing);
        await loadWorkspaceData(uid);
      } catch (err) {
        if (reqSeq === profileReqSeqRef.current && activeUidRef.current === uid) {
          setProfileError(err instanceof Error ? err.message : 'Failed to load user profile.');
        }
      } finally {
        if (reqSeq === profileReqSeqRef.current || !activeUidRef.current) {
          setProfileLoading(false);
        }
      }
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    let mounted = true;
    let unsub: (() => void) | null = null;

    const handleAuthSnapshot = async (nextUser: User | null) => {
      if (!mounted) return;
      setUser(nextUser);
      if (nextUser) {
        clearActiveLocalSession();
        setLocalUser(null);
        setAuthError(null);
        activeUidRef.current = nextUser.uid;
        setAuthReady(true);
        await loadProfileAndWorkspace(nextUser.uid);
      } else {
        const savedLocal = ALLOW_LOCAL_LOGIN ? getActiveLocalSession() : null;
        if (savedLocal) {
          setLocalUser(savedLocal);
          activeUidRef.current = savedLocal.uid;
          setAuthReady(true);
          await loadProfileAndWorkspace(savedLocal.uid);
        } else {
          if (!ALLOW_LOCAL_LOGIN) {
            clearActiveLocalSession();
          }
          setLocalUser(null);
          setAuthReady(true);
          clearWorkspaceState();
          onSignedOutReset?.();
        }
      }
    };

    const initReady =
      typeof auth.authStateReady === 'function'
        ? auth.authStateReady().catch(() => undefined)
        : Promise.resolve();

    void initReady.then(() => {
      if (!mounted) return;
      unsub = onAuthStateChanged(auth, (nextUser) => {
        void handleAuthSnapshot(nextUser);
      });
    });

    return () => {
      mounted = false;
      unsub?.();
    };
  }, [clearWorkspaceState, loadProfileAndWorkspace, onSignedOutReset]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await cred.user.getIdToken();
      clearActiveLocalSession();
      setLocalUser(null);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google Sign-In popup was closed before completing sign-in. Try again when ready.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        setAuthError(
          `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains (Project: gen-lang-client-0331851904)${
            ALLOW_LOCAL_LOGIN ? ', or use Local Practice Mode below.' : '.'
          }`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          `Sign-in popup was blocked by the browser. Allow popups for this site${
            ALLOW_LOCAL_LOGIN ? ' or use Local Practice Mode below.' : ' and try again.'
          }`
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error during Google Sign-In. Check your connection and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleNameSignIn = async (name: string) => {
    if (!ALLOW_LOCAL_LOGIN) {
      setAuthError('Local practice sign-in is disabled in this environment.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      const session = setActiveLocalSession(name);
      setLocalUser(session);
      activeUidRef.current = session.uid;
      await loadProfileAndWorkspace(session.uid);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Local sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    clearActiveLocalSession();
    setLocalUser(null);
    clearWorkspaceState();
    onSignedOutReset?.();
    if (auth.currentUser || user) {
      await signOut(auth);
    }
  };

  const syncLeaderboardIfOptedIn = useCallback(
    async (
      nextProfile: UserProfile,
      overrides?: {
        sessions?: InterviewSession[];
        codingSubmissions?: CodingSubmission[];
        resumeAnalyses?: ResumeAtsAnalysis[];
        roadmaps?: CareerRoadmap[];
      }
    ) => {
      if (!activeUid) return;
      try {
        if (nextProfile.preferences?.leaderboardOptIn) {
          const readiness = computePlacementReadiness({
            profile: nextProfile,
            sessions: overrides?.sessions ?? sessions,
            codingSubmissions: overrides?.codingSubmissions ?? codingSubmissions,
            resumeAnalyses: overrides?.resumeAnalyses ?? resumeAnalyses,
            roadmaps: overrides?.roadmaps ?? careerRoadmaps,
          });
          await upsertLeaderboardEntry({
            uid: activeUid,
            displayName: nextProfile.displayName,
            targetRole: nextProfile.targetRole,
            xp: nextProfile.xp ?? 0,
            level: nextProfile.level ?? 1,
            readinessScore: readiness.overallScore,
            streakDays: nextProfile.currentStreakDays ?? 0,
          });
        } else {
          await deleteLeaderboardEntry(activeUid).catch(() => undefined);
        }
        const board = await listLeaderboardEntries(activeUid);
        setLeaderboardEntries(board);
      } catch {
        // Non-critical background sync
      }
    },
    [activeUid, careerRoadmaps, codingSubmissions, resumeAnalyses, sessions]
  );

  const syncEngagementSnapshot = useCallback(
    async (overrides?: {
      sessions?: InterviewSession[];
      codingSubmissions?: CodingSubmission[];
      resumeAnalyses?: ResumeAtsAnalysis[];
      coachSessions?: CoachSession[];
      roadmaps?: CareerRoadmap[];
    }) => {
      if (!activeUid || !profile) return;
      const nextSessions = overrides?.sessions ?? sessions;
      const nextCoding = overrides?.codingSubmissions ?? codingSubmissions;
      const nextAts = overrides?.resumeAnalyses ?? resumeAnalyses;
      const nextCoach = overrides?.coachSessions ?? coachSessions;
      const nextRoads = overrides?.roadmaps ?? careerRoadmaps;

      const xpInfo = computeXpFromActivity({
        sessions: nextSessions,
        codingSubmissions: nextCoding,
        resumeAnalyses: nextAts,
        coachSessions: nextCoach,
        roadmaps: nextRoads,
        longestStreakDays: profile.longestStreakDays || 0,
      });

      const badges = evaluateUnlockedBadges({
        existingBadges: profile.badges,
        sessions: nextSessions,
        codingSubmissions: nextCoding,
        resumeAnalyses: nextAts,
        longestStreakDays: profile.longestStreakDays || 0,
      });

      try {
        const updated = await saveUserEngagement(activeUid, {
          currentStreakDays: profile.currentStreakDays || 0,
          longestStreakDays: profile.longestStreakDays || 0,
          lastPracticeDate: profile.lastPracticeDate || '',
          badges,
          xp: xpInfo.totalXp,
          level: xpInfo.level,
        });
        if (updated) {
          setProfile(updated);
          void syncLeaderboardIfOptedIn(updated, overrides);
        }
      } catch {
        // fallback update in memory
      }
    },
    [
      activeUid,
      careerRoadmaps,
      coachSessions,
      codingSubmissions,
      profile,
      resumeAnalyses,
      sessions,
      syncLeaderboardIfOptedIn,
    ]
  );

  const handleSaveProfile = async (data: {
    displayName: string;
    targetRole: string;
    experienceLevel: ExperienceLevel;
    preferredLanguage?: InterviewLanguage;
    targetScore?: number;
    education?: string;
    skills?: string[];
    avatarUrl?: string;
    weeklyGoalSessions?: number;
    preferences?: UserPreferences;
    resumeSummary?: ResumeSummary | null;
  }) => {
    if (!activeUid) return null;
    const saved = await saveUserProfile({
      uid: activeUid,
      displayName: data.displayName,
      email: activeEmail || 'local@interviewlab.app',
      targetRole: data.targetRole,
      experienceLevel: data.experienceLevel,
      isNew: !profile,
      preferredLanguage: data.preferredLanguage ?? profile?.preferredLanguage,
      targetScore: data.targetScore ?? profile?.targetScore,
      education: data.education ?? profile?.education,
      skills: data.skills ?? profile?.skills,
      avatarUrl: data.avatarUrl ?? profile?.avatarUrl,
      weeklyGoalSessions: data.weeklyGoalSessions ?? profile?.weeklyGoalSessions,
      preferences: data.preferences
        ? { ...(profile?.preferences || {}), ...data.preferences }
        : profile?.preferences,
      resumeSummary: data.resumeSummary !== undefined ? data.resumeSummary : profile?.resumeSummary,
    });
    setProfile(saved);
    void syncLeaderboardIfOptedIn(saved);
    return saved;
  };

  const handleUpdateResumeSummary = async (resumeSummary: ResumeSummary | null) => {
    if (!activeUid) return;
    const updated = await saveUserResumeSummary(activeUid, resumeSummary);
    if (updated) {
      setProfile(updated);
    } else if (profile) {
      setProfile({ ...profile, resumeSummary });
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!activeUid) return;
    await deleteInterviewSession(sessionId, activeUid);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const handleRecordSessionEngagement = async (completedSession: InterviewSession) => {
    if (!activeUid) return;
    const merged = [
      completedSession,
      ...sessions.filter((s) => s.id !== completedSession.id),
    ];
    setSessions(merged);
    const engagement = computeEngagementUpdate(profile, merged, getLocalDateYmd(), {
      codingSubmissions,
      resumeAnalyses,
      coachSessions,
      roadmaps: careerRoadmaps,
    });
    try {
      const updatedProfile = await saveUserEngagement(activeUid, engagement);
      if (updatedProfile) {
        setProfile(updatedProfile);
        void syncLeaderboardIfOptedIn(updatedProfile, { sessions: merged });
      } else if (profile) {
        setProfile({ ...profile, ...engagement });
      }
    } catch {
      if (profile) {
        setProfile({ ...profile, ...engagement });
      }
    }
  };

  const handleSaveResumeAnalysis = async (
    analysis: Omit<ResumeAtsAnalysis, 'id' | 'userId' | 'createdAt'>
  ) => {
    if (!activeUid) return null;
    const saved = await saveResumeAtsAnalysis({ ...analysis, userId: activeUid });
    const nextAts = [saved, ...resumeAnalyses];
    setResumeAnalyses(nextAts);
    await syncEngagementSnapshot({ resumeAnalyses: nextAts });
    return saved;
  };

  const handleDeleteResumeAnalysis = async (id: string) => {
    if (!activeUid) return;
    await deleteResumeAtsAnalysis(id, activeUid);
    setResumeAnalyses((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveRoadmap = async (
    roadmap: Omit<CareerRoadmap, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!activeUid) return null;
    const saved = await saveCareerRoadmap({ ...roadmap, userId: activeUid });
    const nextRoads = [saved, ...careerRoadmaps];
    setCareerRoadmaps(nextRoads);
    await syncEngagementSnapshot({ roadmaps: nextRoads });
    return saved;
  };

  const handleToggleRoadmapTask = async (
    roadmapId: string,
    weekNumber: number,
    taskText: string
  ) => {
    if (!activeUid) return;
    const target = careerRoadmaps.find((r) => r.id === roadmapId);
    if (!target) return;

    const updatedWeeks: RoadmapWeek[] = target.weeks.map((w) => {
      if (w.weekNumber !== weekNumber) return w;
      const done = new Set(w.completedTasks || []);
      if (done.has(taskText)) done.delete(taskText);
      else done.add(taskText);
      return { ...w, completedTasks: Array.from(done) };
    });

    const totalTasks = updatedWeeks.reduce((sum, w) => sum + w.tasks.length, 0);
    const doneTasks = updatedWeeks.reduce(
      (sum, w) => sum + (w.completedTasks?.length || 0),
      0
    );
    const progressPercent =
      totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    await updateCareerRoadmapProgress(roadmapId, updatedWeeks, progressPercent, activeUid);
    const nextRoads = careerRoadmaps.map((r) =>
      r.id === roadmapId ? { ...r, weeks: updatedWeeks, progressPercent } : r
    );
    setCareerRoadmaps(nextRoads);
    await syncEngagementSnapshot({ roadmaps: nextRoads });
  };

  const handleDeleteRoadmap = async (roadmapId: string) => {
    if (!activeUid) return;
    await deleteCareerRoadmap(roadmapId, activeUid);
    setCareerRoadmaps((prev) => prev.filter((r) => r.id !== roadmapId));
  };

  const handleRecordCodingSubmission = async (
    submission: Omit<CodingSubmission, 'id' | 'userId' | 'createdAt'>
  ) => {
    if (!activeUid) return null;
    const saved = await saveCodingSubmission({ ...submission, userId: activeUid });
    const nextSubs = [saved, ...codingSubmissions];
    setCodingSubmissions(nextSubs);
    await syncEngagementSnapshot({ codingSubmissions: nextSubs });
    return saved;
  };

  const handleSaveCoachSession = async (
    coach: Omit<CoachSession, 'id' | 'userId' | 'createdAt'>
  ) => {
    if (!activeUid) return null;
    const saved = await saveCoachSession({ ...coach, userId: activeUid });
    const nextCoach = [saved, ...coachSessions];
    setCoachSessions(nextCoach);
    await syncEngagementSnapshot({ coachSessions: nextCoach });
    return saved;
  };

  const handleIssueCertificate = async (params: {
    milestoneKey: string;
    programName: string;
    score: number;
  }) => {
    if (!activeUid) return null;
    const id = buildDeterministicCertificateId(activeUid, params.milestoneKey);
    const saved = await issueCertificate({
      id,
      userId: activeUid,
      studentName: profile?.displayName || activeInitialName || 'Candidate',
      programName: params.programName,
      score: Math.round(params.score),
      completionDate: getLocalDateYmd(),
      milestoneKey: params.milestoneKey,
    });
    setCertificates((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
    return saved;
  };

  return {
    authReady,
    user,
    localUser,
    isFirebaseAuthenticated,
    signingIn,
    authError,
    activeUid,
    activeEmail,
    activeInitialName,
    profile,
    setProfile,
    profileLoading,
    profileError,
    customCategories,
    customQuestions,
    sessions,
    setSessions,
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
  };
}
