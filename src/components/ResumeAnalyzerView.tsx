import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileDown,
  FileSearch,
  Loader2,
  LogIn,
  Trash2,
  Upload,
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
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            AI Resume ATS Analyzer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Scan PDF, DOCX, or pasted resumes for ATS keyword match, formatting risks, and role fit.
          </p>
        </div>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            Sign in with Google to run Gemini ATS scans on PDF, DOCX, or pasted resumes. You can still browse previously saved reports below.
          </span>
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Scan Resume
          </h2>

          <div>
            <label
              htmlFor="ats-target-role"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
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
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <p className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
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
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-blue-500" />
                <span>{selectedFile ? 'Change File' : 'Choose PDF / DOCX'}</span>
              </button>
              {selectedFile && (
                <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                  {selectedFile.name}
                </span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="ats-resume-text"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Or Paste Resume Plain Text
            </label>
            <textarea
              id="ats-resume-text"
              rows={5}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste resume content if you don't want to upload a file..."
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ats-jd"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Target Job Description (Optional)
            </label>
            <textarea
              id="ats-jd"
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste key requirements from a job posting for precise keyword gap matching..."
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing || !isFirebaseAuthenticated}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing Resume...</span>
              </>
            ) : (
              <>
                <FileSearch className="w-4 h-4" />
                <span>Run ATS Analysis</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Raw PDF/DOCX binaries are processed in memory and discarded immediately after evaluation.
          </p>
        </form>

        {/* Right: Report & History */}
        <div className="lg:col-span-7 space-y-6">
          {!activeAnalysis ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <FileSearch className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No Resume Scans Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload your resume or paste its text on the left to compute your ATS score and missing keywords.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeAnalysis.fileName} · {activeAnalysis.targetRole} ·{' '}
                    {formatFirestoreDate(activeAnalysis.createdAt)}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    ATS Compatibility Report
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onUpdateProfileResume && (
                    <button
                      type="button"
                      onClick={() => handleSyncToProfile(activeAnalysis)}
                      disabled={syncingProfile}
                      className="px-3 py-1.5 min-h-[36px] text-xs font-medium bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      {syncingProfile ? 'Syncing...' : 'Use in Mock Interviews'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(activeAnalysis)}
                    disabled={exportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{exportingPdf ? 'Exporting...' : 'PDF Report'}</span>
                  </button>
                </div>
              </div>

              {/* Dual Score Gauges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      ATS Parse &amp; Structure
                    </span>
                    <span className="font-mono tabular-nums font-bold text-base text-blue-600 dark:text-blue-400">
                      {activeAnalysis.atsScore}/100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        activeAnalysis.atsScore >= 75
                          ? 'bg-emerald-500'
                          : activeAnalysis.atsScore >= 55
                          ? 'bg-blue-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${activeAnalysis.atsScore}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Role &amp; JD Alignment
                    </span>
                    <span className="font-mono tabular-nums font-bold text-base text-emerald-600 dark:text-emerald-400">
                      {activeAnalysis.roleMatchScore}/100
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${activeAnalysis.roleMatchScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Keywords Match & Gaps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Matched Keywords ({activeAnalysis.matchedKeywords.length})
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeAnalysis.matchedKeywords.join(', ') || 'None detected'}
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                    Missing High-Impact Keywords ({activeAnalysis.missingKeywords.length})
                  </p>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeAnalysis.missingKeywords.join(', ') || 'No major gaps flagged'}
                  </p>
                </div>
              </div>

              {/* Formatting Issues */}
              {activeAnalysis.formattingIssues.length > 0 && (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs space-y-1.5">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    ATS Formatting &amp; Section Findings
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeAnalysis.formattingIssues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Resume Strengths
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeAnalysis.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                    Gaps to Address
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeAnalysis.weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Improved Summary */}
              {activeAnalysis.improvedSummary && (
                <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-blue-900 dark:text-blue-300">
                      ATS-Ready Professional Summary Rewrite
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(activeAnalysis.improvedSummary)}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                    {activeAnalysis.improvedSummary}
                  </p>
                </div>
              )}

              {/* Suggestions */}
              {activeAnalysis.suggestions.length > 0 && (
                <div className="text-xs space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Actionable Suggestions
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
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
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Saved ATS Scans ({analyses.length})
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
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
                            ? 'font-semibold text-blue-600 dark:text-blue-400'
                            : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <p className="truncate">
                          {item.fileName} — {item.targetRole}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          ATS {item.atsScore}/100 · Match {item.roleMatchScore}/100 ·{' '}
                          {formatFirestoreDate(item.createdAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete scan ${item.fileName}`}
                        onClick={() => handleDeleteScan(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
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
