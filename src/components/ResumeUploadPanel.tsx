import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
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
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    if (isFirebaseAuthenticated) {
      setAuthRequired(false);
      setError((prev) =>
        prev && /sign in with google|authentication required/i.test(prev) ? null : prev
      );
    }
  }, [isFirebaseAuthenticated]);

  const processFile = async (file: File) => {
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading || deleting) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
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

  const hasSkillsSection =
    Boolean(resumeSummary?.skills.length) ||
    Boolean(resumeSummary?.missingSkills && resumeSummary.missingSkills.length > 0);
  const hasStrengthsOrGaps =
    !compact &&
    Boolean(resumeSummary?.strengths?.length || resumeSummary?.weaknesses?.length);

  return (
    <div className="rounded-xl border border-line bg-canvas/70 overflow-hidden">
      {/* Header Band */}
      <div className="bg-brand-soft border-b border-line px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-gradient text-white flex items-center justify-center shrink-0">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink truncate">
              Resume Analyzer &amp; Context
            </h3>
            <p className="text-xs text-muted">
              PDF <span aria-hidden="true">·</span> Max 5 MB
            </p>
          </div>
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
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold btn-brand-secondary rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5 text-accent" />
                <span>{resumeSummary ? 'Replace PDF' : 'Upload PDF'}</span>
              </>
            )}
          </button>

          {resumeSummary && (
            <button
              type="button"
              disabled={uploading || deleting}
              onClick={handleDelete}
              aria-label="Delete resume summary"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-muted hover:text-ink hover:bg-surface border border-transparent hover:border-line rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3.5">
        {!isFirebaseAuthenticated && !error && (
          <div className="p-3.5 rounded-lg bg-brand-soft border border-accent/30 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
            <span>Google Sign-In is required to analyze resume PDFs.</span>
            {onGoogleSignIn && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold btn-brand-primary rounded-lg disabled:opacity-60 cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-surface border border-line text-xs text-ink flex flex-wrap items-center justify-between gap-3">
            <span className="leading-relaxed">{error}</span>
            {(authRequired || !isFirebaseAuthenticated) && onGoogleSignIn && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold btn-brand-primary rounded-lg disabled:opacity-60 cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        )}

        {!resumeSummary ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload resume PDF by clicking or dropping a file"
            onClick={() => {
              if (!uploading && !deleting) inputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !uploading && !deleting) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading && !deleting) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed px-4 py-5 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-brand-purple bg-brand-soft'
                : 'border-line bg-surface/60 hover:border-accent hover:bg-surface'
            }`}
          >
            {uploading ? (
              <div className="flex flex-col items-center gap-2.5">
                <Loader2 className="w-6 h-6 animate-spin text-accent" />
                <p className="text-sm font-semibold text-ink">Analyzing your resume...</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center text-accent">
                  <Upload className="w-4 h-4" />
                </div>
                <p className="text-sm font-semibold text-ink">
                  Drop your resume PDF here, or browse
                </p>
                <p className="text-xs text-muted">
                  Supports standard PDF files up to 5 MB
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {/* Resume Identity & Role Match */}
            <div className="pb-3.5 space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-ink truncate">
                    {resumeSummary.fileName || 'Analyzed Resume'}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    {resumeSummary.skills.length} skills
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {resumeSummary.projects.length} projects
                    {resumeSummary.targetRoleEvaluated && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {resumeSummary.targetRoleEvaluated}
                      </>
                    )}
                  </p>
                </div>

                {compatScore !== null && (
                  <div className="text-right shrink-0">
                    <p className="text-xs text-muted">Role Match</p>
                    <p className="font-mono tabular-nums text-xl font-bold leading-none mt-0.5">
                      <span className="text-brand-gradient">{compatScore}</span>
                      <span className="text-xs font-medium text-muted"> / 100</span>
                    </p>
                  </div>
                )}
              </div>

              {compatScore !== null && (
                <div className="space-y-2.5">
                  <div className="w-full h-2 bg-line/80 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-bar transition-all duration-300"
                      style={{ width: `${compatScore}%` }}
                    />
                  </div>
                  {compatibility?.summary && (
                    <p className="text-xs text-muted leading-relaxed">
                      {compatibility.summary}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Skills Comparison */}
            {hasSkillsSection && (
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {resumeSummary.skills.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">Detected Skills</p>
                      <span className="text-xs font-mono tabular-nums text-muted">
                        {resumeSummary.skills.length}
                      </span>
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      {resumeSummary.skills.slice(0, compact ? 10 : 20).join(', ')}
                    </p>
                  </div>
                )}

                {resumeSummary.missingSkills && resumeSummary.missingSkills.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">Missing / Gap Skills</p>
                      <span className="text-xs font-mono tabular-nums text-muted">
                        {resumeSummary.missingSkills.length}
                      </span>
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      {resumeSummary.missingSkills.slice(0, compact ? 6 : 12).join(', ')}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Projects */}
            {!compact && resumeSummary.projects.length > 0 && (
              <div className="py-3.5 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-ink">Projects</p>
                  <span className="text-xs font-mono tabular-nums text-muted">
                    {resumeSummary.projects.length}
                  </span>
                </div>
                <ul className="divide-y divide-line/60">
                  {resumeSummary.projects.map((p, i) => (
                    <li key={i} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                      <p className="text-xs text-ink leading-snug">
                        <span className="font-semibold">{p.name}</span>
                        {p.techStack.length > 0 && (
                          <span className="text-muted">
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            {p.techStack.slice(0, 4).join(', ')}
                          </span>
                        )}
                      </p>
                      {p.summary && (
                        <p className="text-xs text-muted leading-relaxed">{p.summary}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Strengths & Gaps */}
            {hasStrengthsOrGaps && (
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {resumeSummary.strengths && resumeSummary.strengths.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Resume Strengths</span>
                    </p>
                    <ul className="space-y-1 text-xs text-muted leading-relaxed">
                      {resumeSummary.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {resumeSummary.weaknesses && resumeSummary.weaknesses.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-accent-purple" />
                      <span>Gaps to Address</span>
                    </p>
                    <ul className="space-y-1 text-xs text-muted leading-relaxed">
                      {resumeSummary.weaknesses.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {onPracticeResumeDeepDive && (
              <div className="pt-3.5">
                <button
                  type="button"
                  onClick={onPracticeResumeDeepDive}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-lg cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Practice Resume Deep-Dive Questions</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
