import React, { useMemo, useState } from 'react';
import { AlertCircle, Award, CheckCircle2, FileDown, Loader2, Search } from 'lucide-react';
import {
  CareerRoadmap,
  CertificateRecord,
  CodingSubmission,
  InterviewSession,
  ResumeAtsAnalysis,
  UserProfile,
} from '../types/interview';
import {
  CERTIFICATE_MILESTONES,
  computeCertificateChecksum,
  computePlacementReadiness,
  verifyCertificateIdInput,
} from '../utils/interviewAnalytics';
import { generateCertificatePdf } from '../utils/pdfReport';

interface CertificatesViewProps {
  profile: UserProfile;
  sessions: InterviewSession[];
  codingSubmissions: CodingSubmission[];
  resumeAnalyses: ResumeAtsAnalysis[];
  roadmaps: CareerRoadmap[];
  certificates: CertificateRecord[];
  onIssueCertificate: (params: {
    milestoneKey: string;
    programName: string;
    score: number;
  }) => Promise<CertificateRecord | null>;
  onNotify?: (msg: string) => void;
}

export const CertificatesView: React.FC<CertificatesViewProps> = ({
  profile,
  sessions,
  codingSubmissions,
  resumeAnalyses,
  roadmaps,
  certificates,
  onIssueCertificate,
  onNotify,
}) => {
  const [issuingKey, setIssuingKey] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyChecked, setVerifyChecked] = useState(false);

  const readiness = useMemo(
    () =>
      computePlacementReadiness({
        profile,
        sessions,
        codingSubmissions,
        resumeAnalyses,
        roadmaps,
      }),
    [codingSubmissions, profile, resumeAnalyses, roadmaps, sessions]
  );

  const ctx = useMemo(
    () => ({
      sessions,
      codingSubmissions,
      roadmaps,
      readinessScore: readiness.overallScore,
    }),
    [codingSubmissions, readiness.overallScore, roadmaps, sessions]
  );

  const verificationResult = useMemo(
    () => verifyCertificateIdInput(verifyInput, certificates),
    [certificates, verifyInput]
  );

  const handleIssue = async (milestoneKey: string, programName: string, score: number) => {
    setError(null);
    setIssuingKey(milestoneKey);
    try {
      const issued = await onIssueCertificate({ milestoneKey, programName, score });
      if (issued) {
        onNotify?.(`Issued practice certificate: ${issued.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to issue certificate.');
    } finally {
      setIssuingKey(null);
    }
  };

  const handleDownload = async (cert: CertificateRecord) => {
    setError(null);
    setDownloadingId(cert.id);
    try {
      await generateCertificatePdf(cert);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate certificate PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Practice Completion Certificates
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Earn downloadable PDF certificates for completing verified preparation milestones inside InterviewLab.
        </p>
      </div>

      <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
        <strong className="text-slate-800 dark:text-slate-200">Practice Credential Notice:</strong>{' '}
        InterviewLab certificates record self-paced preparation milestones with deterministic verification IDs and are not accredited academic degrees or job guarantees.
      </div>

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

      {/* Eligible Milestones */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CERTIFICATE_MILESTONES.map((m) => {
          const existing = certificates.find((c) => c.milestoneKey === m.milestoneKey);
          const eligible = m.isEligible(ctx);
          const score = m.computeScore(ctx);

          return (
            <div
              key={m.milestoneKey}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    <Award className="w-4 h-4" />
                    Milestone Program
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Score: {score}/100
                  </span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {m.programName}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Requirement: {m.requirementLabel}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                {existing ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Issued ({existing.completionDate})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownload(existing)}
                      disabled={downloadingId === existing.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                    >
                      {downloadingId === existing.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>Download PDF</span>
                    </button>
                  </>
                ) : eligible ? (
                  <>
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Eligible to claim
                    </span>
                    <button
                      type="button"
                      onClick={() => handleIssue(m.milestoneKey, m.programName, score)}
                      disabled={issuingKey === m.milestoneKey}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                    >
                      {issuingKey === m.milestoneKey ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Award className="w-3.5 h-3.5" />
                      )}
                      <span>Issue Certificate</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Complete milestone requirement to unlock
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Issued Certificates & Verification Lookup */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Your Issued Certificates ({certificates.length})
          </h2>

          {certificates.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              No certificates issued yet. Claim any unlocked milestone card above.
            </p>
          ) : (
            <div className="space-y-3">
              {certificates.map((cert) => {
                const checksum = computeCertificateChecksum(cert);
                return (
                  <div
                    key={cert.id}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {cert.programName}
                      </p>
                      <p className="text-xs font-mono text-slate-600 dark:text-slate-400 break-all">
                        ID: {cert.id} · Code: {checksum}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {cert.studentName} · Score {cert.score}/100 · {cert.completionDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownload(cert)}
                      disabled={downloadingId === cert.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer shrink-0"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 h-fit">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Verify Certificate ID
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Validate a Certificate ID (ILAB_*) or Verification Code (VRF-*) against your active workspace records.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setVerifyChecked(true);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={verifyInput}
              onChange={(e) => {
                setVerifyInput(e.target.value);
                setVerifyChecked(false);
              }}
              placeholder="ILAB_... or VRF-..."
              className="flex-1 px-3 py-2 min-h-[40px] text-xs font-mono bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Verify</span>
            </button>
          </form>

          {verifyChecked && verifyInput.trim() && (
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                verificationResult.found && verificationResult.certificate
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              {verificationResult.found && verificationResult.certificate ? (
                <div className="space-y-1">
                  <p className="font-semibold">Valid Workspace Certificate</p>
                  <p>Candidate: {verificationResult.certificate.studentName}</p>
                  <p>Program: {verificationResult.certificate.programName}</p>
                  <p className="font-mono">
                    Score: {verificationResult.certificate.score}/100 · Checksum:{' '}
                    {verificationResult.verificationCode}
                  </p>
                </div>
              ) : (
                <p>
                  No matching certificate found in this workspace for &ldquo;{verifyInput.trim()}&rdquo;.
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
