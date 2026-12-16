import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileDown,
  Loader2,
  LogIn,
  Trash2,
} from 'lucide-react';
import {
  ResumeAtsAnalysis,
  ResumeSummary,
  UserProfile,
} from '../types/interview';
import { analyzeResumeAts, isAuthRequiredError } from '../services/interviewApi';
import { formatFirestoreDate } from '../services/firestoreService';
import { generateAtsPdfReport } from '../utils/pdfReport';

interface ResumeAnalyzerViewProps {
  profile: UserProfile;
  analyses: ResumeAtsAnalysis[];
  isFirebaseAuthenticated: boolean;
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  onSaveAnalysis: (
    analysis: Omit<ResumeAtsAnalysis, 'id' | 'userId' | 'createdAt'>
  ) => Promise<ResumeAtsAnalysis | null>;
  onDeleteAnalysis: (id: string) => Promise<void>;
  onUpdateProfileResume?: (summary: ResumeSummary | null) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const ResumeAnalyzerView: React.FC<ResumeAnalyzerViewProps> = ({
  profile,
  analyses,
  isFirebaseAuthenticated,
  onGoogleSignIn,
  signingIn,
  onSaveAnalysis,
  onDeleteAnalysis,
  onUpdateProfileResume,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [targetRole, setTargetRole] = useState(profile.targetRole || 'Software Engineer');
  const [jobDescription, setJobDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(analyses[0]?.id || null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);

  const activeAnalysis = useMemo(() => {
    if (analyses.length === 0) return null;
    return analyses.find((a) => a.id === activeId) || analyses[0];
  }, [activeId, analyses]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume file must be 5 MB or smaller.');
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setError('Supported file types are .pdf and .docx, or paste plain text below.');
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && resumeText.trim().length < 40) {
      setError('Upload a .pdf / .docx resume or paste at least 40 characters of resume text.');
      return;
    }
    setError(null);
    setAnalyzing(true);
    try {
      const result = await analyzeResumeAts({
        file: selectedFile,
        resumeText: resumeText.trim() || undefined,
        targetRole: targetRole.trim() || profile.targetRole,
        experienceLevel: profile.experienceLevel,
        jobDescription: jobDescription.trim() || undefined,
        language: profile.preferredLanguage || 'en',
      });
      const saved = await onSaveAnalysis(result);
      if (saved) {
        setActiveId(saved.id);
      }
      setSelectedFile(null);
      onNotify?.('Resume ATS analysis saved to your workspace.');
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setError('Google Sign-In is required to analyze resumes with Gemini AI.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to analyze resume.');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSyncToProfile = async (item: ResumeAtsAnalysis) => {
    if (!onUpdateProfileResume) return;
    setSyncingProfile(true);
    try {
      await onUpdateProfileResume({
        fileName: item.fileName,
        parsedAt: new Date().toISOString(),
        targetRoleEvaluated: item.targetRole,
        skills: item.skills,
        missingSkills: item.missingKeywords,
        projects: item.projects,
        education: item.education,
        experience: item.experience,
        strengths: item.strengths,
        weaknesses: item.weaknesses,
        roleCompatibility: {
          score: item.roleMatchScore,
          summary: item.improvedSummary || item.suggestions[0] || 'Synced from ATS Analyzer',
        },
        suggestedFocusAreas: item.missingKeywords.slice(0, 6),
        improvementSuggestions: item.suggestions,
      });
      onNotify?.('Resume context synced to your candidate profile for future mock interviews.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync resume to profile.');
    } finally {
      setSyncingProfile(false);
    }
  };

  const handleCopySummary = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard optional
    }
  };

  const handleDownloadPdf = async (item: ResumeAtsAnalysis) => {
    setError(null);
    setExportingPdf(true);
    try {
      await generateAtsPdfReport({ analysis: item, candidateName: profile.displayName });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate ATS PDF report.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDeleteScan = async (id: string) => {
    setError(null);
    try {
      await onDeleteAnalysis(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete ATS scan.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">
            AI Resume ATS Analyzer
          </h1>
        </div>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-accent/10 border border-accent/40 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
          <span>
            Sign in with Google to run Gemini ATS scans on PDF, DOCX, or pasted resumes. You can still browse previously saved reports below.
          </span>
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-canvas border border-line text-xs text-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-accent" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-semibold text-accent hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold text-ink">
            Scan Resume
          </h2>

          <div>
            <label
              htmlFor="ats-target-role"
              className="block text-xs font-medium text-ink mb-1.5"
            >
              Target Job Role
            </label>
            <input
              id="ats-target-role"
              type="text"
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Full-Stack Engineer"
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <p className="block text-xs font-medium text-ink mb-1.5">
              Upload Resume (.pdf or .docx, max 5 MB)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFilePick}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-canvas border border-line rounded-lg text-ink hover:bg-surface cursor-pointer"
              >
                <span>{selectedFile ? 'Change File' : 'Choose PDF / DOCX'}</span>
              </button>
              {selectedFile && (
                <span className="text-xs text-muted truncate max-w-[200px]">
                  {selectedFile.name}
                </span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="ats-resume-text"
              className="block text-xs font-medium text-ink mb-1.5"
            >
              Or Paste Resume Plain Text
            </label>
            <textarea
              id="ats-resume-text"
              rows={5}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste resume content if you don't want to upload a file..."
              className="w-full px-3.5 py-2.5 text-xs bg-canvas border border-line rounded-lg text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ats-jd"
              className="block text-xs font-medium text-ink mb-1.5"
            >
              Target Job Description (Optional)
            </label>
            <textarea
              id="ats-jd"
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste key requirements from a job posting for precise keyword gap matching..."
              className="w-full px-3.5 py-2.5 text-xs bg-canvas border border-line rounded-lg text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing || !isFirebaseAuthenticated}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing Resume...</span>
              </>
            ) : (
              <span>Run ATS Analysis</span>
            )}
          </button>
        </form>

        {/* Right: Report & History */}
        <div className="lg:col-span-7 space-y-6">
          {!activeAnalysis ? (
            <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                No Resume Scans Yet
              </p>
            </div>
          ) : (
            <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    {activeAnalysis.fileName}, {activeAnalysis.targetRole},{' '}
                    {formatFirestoreDate(activeAnalysis.createdAt)}
                  </p>
                  <h2 className="text-lg font-bold text-ink mt-0.5">
                    ATS Compatibility Report
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onUpdateProfileResume && (
                    <button
                      type="button"
                      onClick={() => handleSyncToProfile(activeAnalysis)}
                      disabled={syncingProfile}
                      className="px-3 py-1.5 min-h-[36px] text-xs font-medium bg-canvas border border-line text-ink rounded-lg hover:bg-surface disabled:opacity-50 cursor-pointer"
                    >
                      {syncingProfile ? 'Syncing...' : 'Use in Mock Interviews'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(activeAnalysis)}
                    disabled={exportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{exportingPdf ? 'Exporting...' : 'PDF Report'}</span>
                  </button>
                </div>
              </div>

              {/* Dual Score Gauges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-canvas border border-line space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">
                      ATS Parse &amp; Structure
                    </span>
                    <span className="font-mono tabular-nums font-bold text-base text-accent">
                      {activeAnalysis.atsScore}/100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-line rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        activeAnalysis.atsScore >= 75
                          ? 'bg-accent'
                          : activeAnalysis.atsScore >= 55
                          ? 'bg-accent/75'
                          : 'bg-muted'
                      }`}
                      style={{ width: `${activeAnalysis.atsScore}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-canvas border border-line space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">
                      Role &amp; JD Alignment
                    </span>
                    <span className="font-mono tabular-nums font-bold text-base text-accent">
                      {activeAnalysis.roleMatchScore}/100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-line rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${activeAnalysis.roleMatchScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Keywords Match & Gaps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg bg-canvas border border-line space-y-1.5">
                  <p className="font-semibold text-accent">
                    Matched Keywords ({activeAnalysis.matchedKeywords.length})
                  </p>
                  <p className="text-muted leading-relaxed">
                    {activeAnalysis.matchedKeywords.join(', ') || 'None detected'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-canvas border border-line space-y-1.5">
                  <p className="font-semibold text-ink">
                    Missing High-Impact Keywords ({activeAnalysis.missingKeywords.length})
                  </p>
                  <p className="text-muted leading-relaxed">
                    {activeAnalysis.missingKeywords.join(', ') || 'No major gaps flagged'}
                  </p>
                </div>
              </div>

              {/* Formatting Issues */}
              {activeAnalysis.formattingIssues.length > 0 && (
                <div className="p-4 rounded-lg bg-canvas border border-line text-xs space-y-1.5">
                  <p className="font-semibold text-ink">
                    ATS Formatting &amp; Section Findings
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeAnalysis.formattingIssues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-ink mb-1.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-accent" />
                    Resume Strengths
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeAnalysis.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-ink mb-1.5 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-muted" />
                    Gaps to Address
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeAnalysis.weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Improved Summary */}
              {activeAnalysis.improvedSummary && (
                <div className="p-4 rounded-lg bg-accent/10 border border-accent/40 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-accent">
                      ATS-Ready Professional Summary Rewrite
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(activeAnalysis.improvedSummary)}
                      className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-ink leading-relaxed">
                    {activeAnalysis.improvedSummary}
                  </p>
                </div>
              )}

              {/* Suggestions */}
              {activeAnalysis.suggestions.length > 0 && (
                <div className="text-xs space-y-1.5 pt-1 border-t border-line">
                  <p className="font-semibold text-ink">
                    Actionable Suggestions
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeAnalysis.suggestions.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Saved Scans List */}
          {analyses.length > 0 && (
            <div className="bg-surface border border-line rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">
                Saved ATS Scans ({analyses.length})
              </h3>
              <div className="divide-y divide-line">
                {analyses.map((item) => {
                  const selected = activeAnalysis?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveId(item.id)}
                        className={`text-left min-w-0 flex-1 cursor-pointer ${
                          selected
                            ? 'font-semibold text-accent'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        <p className="truncate">
                          {item.fileName} — {item.targetRole}
                        </p>
                        <p className="text-[11px] text-muted font-mono tabular-nums">
                          ATS {item.atsScore}/100, Match {item.roleMatchScore}/100,{' '}
                          {formatFirestoreDate(item.createdAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete scan ${item.fileName}`}
                        onClick={() => handleDeleteScan(item.id)}
                        className="p-1.5 text-muted hover:text-ink cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
