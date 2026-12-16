import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lightbulb,
  Loader2,
  LogIn,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import { ExperienceLevel, ResumeSummary } from '../types/interview';
import { isAuthRequiredError, parseResumePdf } from '../services/interviewApi';

interface ResumeUploadPanelProps {
  resumeSummary?: ResumeSummary | null;
  onChange: (next: ResumeSummary | null) => Promise<void> | void;
  compact?: boolean;
  targetRole?: string;
  experienceLevel?: ExperienceLevel;
  onPracticeResumeDeepDive?: () => void;
  isFirebaseAuthenticated?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  signingIn?: boolean;
}

export const ResumeUploadPanel: React.FC<ResumeUploadPanelProps> = ({
  resumeSummary,
  onChange,
  compact = false,
  targetRole,
  experienceLevel,
  onPracticeResumeDeepDive,
  isFirebaseAuthenticated = true,
  onGoogleSignIn,
  signingIn = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    if (isFirebaseAuthenticated) {
      setAuthRequired(false);
      setError((prev) => (prev && /sign in with google|authentication required/i.test(prev) ? null : prev));
    }
  }, [isFirebaseAuthenticated]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setAuthRequired(false);
    setUploading(true);
    try {
      const parsed = await parseResumePdf(file, { targetRole, experienceLevel });
      await onChange(parsed);
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthRequired(true);
      }
      setError(err instanceof Error ? err.message : 'Failed to parse resume PDF.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setAuthRequired(false);
    setDeleting(true);
    try {
      await onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resume summary.');
    } finally {
      setDeleting(false);
    }
  };

  const compatibility = resumeSummary?.roleCompatibility;
  const compatScore =
    typeof compatibility?.score === 'number'
      ? Math.max(0, Math.min(100, Math.round(compatibility.score)))
      : null;

  return (
    <div className="border border-line rounded-xl p-4 bg-canvas space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-accent shrink-0" />
          <span className="text-xs font-semibold text-ink">
            Resume Analyzer &amp; Context (PDF, max 5 MB)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || deleting}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas disabled:opacity-50 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                <span>Analyzing PDF...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5 text-accent" />
                <span>{resumeSummary ? 'Replace PDF' : 'Upload Resume PDF'}</span>
              </>
            )}
          </button>

          {resumeSummary && (
            <button
              type="button"
              disabled={uploading || deleting}
              onClick={handleDelete}
              className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {!compact && (
        <p className="text-[11px] text-muted leading-relaxed">
          Evaluates skills, project depth, missing competencies, and compatibility for{' '}
          <span className="text-ink font-medium">{targetRole || 'your target role'}</span>. Raw PDF files are discarded right after analysis.
        </p>
      )}

      {!isFirebaseAuthenticated && !error && (
        <div className="p-2.5 rounded-lg bg-accent/10 border border-accent/40 text-xs text-ink flex flex-wrap items-center justify-between gap-2.5">
          <span>Google Sign-In is required to analyze resume PDFs with Gemini AI.</span>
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

      {error && (
        <div className="p-2.5 rounded-lg bg-surface border border-line text-xs text-ink flex flex-wrap items-center justify-between gap-2.5">
          <span>{error}</span>
          {(authRequired || !isFirebaseAuthenticated) && onGoogleSignIn && (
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

      {resumeSummary && (
        <div className="bg-surface border border-line rounded-lg p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
            <span className="font-medium text-ink truncate">
              {resumeSummary.fileName || 'Analyzed Resume'}
            </span>
            <span className="tabular-nums font-mono text-[11px]">
              {resumeSummary.skills.length} skills, {resumeSummary.projects.length} projects
            </span>
          </div>

          {compatScore !== null && (
            <div className="p-3 rounded-lg bg-canvas border border-line space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  Role Match
                  {resumeSummary.targetRoleEvaluated ? ` (${resumeSummary.targetRoleEvaluated})` : ''}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    compatScore >= 75
                      ? 'text-accent'
                      : compatScore >= 50
                      ? 'text-ink'
                      : 'text-muted'
                  }`}
                >
                  {compatScore} / 100
                </span>
              </div>
              <div className="w-full h-1.5 bg-surface border border-line rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    compatScore >= 75
                      ? 'bg-accent'
                      : compatScore >= 50
                      ? 'bg-accent/70'
                      : 'bg-muted'
                  }`}
                  style={{ width: `${compatScore}%` }}
                />
              </div>
              {compatibility?.summary && (
                <p className="text-[11px] text-muted leading-relaxed pt-0.5">
                  {compatibility.summary}
                </p>
              )}
            </div>
          )}

          {resumeSummary.skills.length > 0 && (
            <p className="text-muted leading-relaxed">
              <span className="font-semibold text-ink">Detected Skills: </span>
              {resumeSummary.skills.slice(0, compact ? 10 : 20).join(', ')}
            </p>
          )}

          {resumeSummary.missingSkills && resumeSummary.missingSkills.length > 0 && (
            <p className="text-muted leading-relaxed">
              <span className="font-semibold text-ink">Missing / Gap Skills: </span>
              {resumeSummary.missingSkills.slice(0, compact ? 6 : 12).join(', ')}
            </p>
          )}

          {!compact && resumeSummary.projects.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold text-ink">Projects:</p>
              <ul className="space-y-1 text-muted">
                {resumeSummary.projects.map((p, i) => (
                  <li key={i}>
                    <span className="font-medium text-ink">{p.name}</span>
                    {p.techStack.length > 0 ? ` (${p.techStack.slice(0, 4).join(', ')})` : ''}
                    {p.summary ? ` — ${p.summary}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!compact && (resumeSummary.strengths?.length || resumeSummary.weaknesses?.length) ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {resumeSummary.strengths && resumeSummary.strengths.length > 0 && (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 font-semibold text-accent">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Resume Strengths
                  </p>
                  <ul className="space-y-1 text-[11px] text-muted">
                    {resumeSummary.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resumeSummary.weaknesses && resumeSummary.weaknesses.length > 0 && (
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-accent" />
                    Gaps to Address
                  </p>
                  <ul className="space-y-1 text-[11px] text-muted">
                    {resumeSummary.weaknesses.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}

          {resumeSummary.suggestedFocusAreas.length > 0 && (
            <p className="text-muted">
              <span className="font-semibold text-ink">Suggested Focus: </span>
              {resumeSummary.suggestedFocusAreas.slice(0, 5).join(', ')}
            </p>
          )}

          {!compact && resumeSummary.improvementSuggestions && resumeSummary.improvementSuggestions.length > 0 && (
            <div className="p-2.5 rounded-lg bg-canvas border border-line space-y-1">
              <p className="flex items-center gap-1.5 font-semibold text-accent">
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                Improvement Recommendations
              </p>
              <ul className="space-y-1 text-[11px] text-muted">
                {resumeSummary.improvementSuggestions.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {onPracticeResumeDeepDive && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onPracticeResumeDeepDive}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Practice Resume Deep-Dive Questions
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
