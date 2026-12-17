import React, { useMemo, useState } from 'react';
import { AlertCircle, Award, CheckCircle2, FileDown, Loader2, Lock, Search } from 'lucide-react';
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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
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

  const handleClaim = async (
    milestone: (typeof CERTIFICATE_MILESTONES)[number],
    score: number
  ) => {
    setError(null);
    setClaimingKey(milestone.milestoneKey);
    try {
      const issued = await onIssueCertificate({
        milestoneKey: milestone.milestoneKey,
        programName: milestone.programName,
        score,
      });
      if (issued) {
        onNotify?.(`Certificate issued for ${milestone.programName}.`);
      } else {
        setError('Sign in to claim and save certificates.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim certificate.');
    } finally {
      setClaimingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">
          Practice Completion Certificates
        </h1>
      </div>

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

      {/* Eligible Milestones */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CERTIFICATE_MILESTONES.map((m) => {
          const score = m.computeScore(ctx);
          const eligible = m.isEligible(ctx);
          const issuedCert = certificates.find((c) => c.milestoneKey === m.milestoneKey);
          const isClaiming = claimingKey === m.milestoneKey;

          return (
            <div
              key={m.milestoneKey}
              className="bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                    <Award className="w-4 h-4" />
                    Milestone Program
                  </span>
                  <span className="text-xs font-mono tabular-nums text-muted">
                    Score: {score}/100
                  </span>
                </div>
                <h2 className="text-sm font-bold text-ink">
                  {m.programName}
                </h2>
                <p className="text-xs text-muted">
                  Requirement: {m.requirementLabel}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-line">
                {issuedCert ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Issued</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownload(issuedCert)}
                      disabled={downloadingId === issuedCert.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      <FileDown className="w-3.5 h-3.5 text-accent" />
                      <span>{downloadingId === issuedCert.id ? 'Generating...' : 'Download PDF'}</span>
                    </button>
                  </>
                ) : eligible ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Eligible</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleClaim(m, score)}
                      disabled={isClaiming}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {isClaiming && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isClaiming ? 'Claiming...' : 'Claim Certificate'}</span>
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Complete requirement above to unlock</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Issued Certificates & Verification Lookup */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-ink">
            Your Issued Certificates ({certificates.length})
          </h2>

          {certificates.length === 0 ? (
            <p className="text-xs text-muted py-4">
              No certificates issued yet. Claim any unlocked milestone card above.
            </p>
          ) : (
            <div className="space-y-3">
              {certificates.map((cert) => {
                const checksum = computeCertificateChecksum(cert);
                return (
                  <div
                    key={cert.id}
                    className="p-4 rounded-lg bg-canvas border border-line flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {cert.programName}
                      </p>
                      <p className="text-xs font-mono text-muted break-all">
                        ID: {cert.id}, Code: {checksum}
                      </p>
                      <p className="text-xs text-muted">
                        {cert.studentName}, Score {cert.score}/100, {cert.completionDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownload(cert)}
                      disabled={downloadingId === cert.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer shrink-0"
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

        <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4 h-fit">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Verify Certificate ID
            </h2>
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
              className="flex-1 px-3 py-2 min-h-[40px] text-xs font-mono bg-canvas border border-line rounded-lg text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Verify</span>
            </button>
          </form>

          {verifyChecked && verifyInput.trim() && (
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                verificationResult.found && verificationResult.certificate
                  ? 'bg-accent/10 border-accent/40 text-ink'
                  : 'bg-canvas border-line text-ink'
              }`}
            >
              {verificationResult.found && verificationResult.certificate ? (
                <div className="space-y-1">
                  <p className="font-semibold text-accent">Valid Workspace Certificate</p>
                  <p>Candidate: {verificationResult.certificate.studentName}</p>
                  <p>Program: {verificationResult.certificate.programName}</p>
                  <p className="font-mono">
                    Score: {verificationResult.certificate.score}/100, Checksum:{' '}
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
