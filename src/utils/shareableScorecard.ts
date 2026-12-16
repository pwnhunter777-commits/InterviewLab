import { InterviewSession, UserProfile } from '../types/interview';
import { formatFirestoreDate } from '../services/firestoreService';

export async function downloadShareableScorecard(params: {
  session: InterviewSession;
  profile?: UserProfile | null;
}): Promise<void> {
  const { session, profile } = params;
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative card border
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  roundRect(ctx, 48, 48, width - 96, height - 96, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand header
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('INTERVIEWLAB · VERIFIED PERFORMANCE SCORECARD', 88, 108);

  // Candidate name and role
  const candidateName = profile?.displayName || 'Candidate';
  const targetRole = profile?.targetRole || 'Interview Candidate';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncate(candidateName, 32), 88, 168);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncate(`${targetRole} · ${profile?.experienceLevel || ''}`, 54), 88, 206);

  // Mode, Track & Date
  const modeLabel =
    session.mode === 'pro'
      ? 'Pro Mode'
      : session.mode === 'timed_mock'
      ? 'Timed Full Mock'
      : 'Demo Mode';
  const dateLabel = formatFirestoreDate(session.createdAt);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRect(ctx, 88, 236, 700, 64, 14);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncate(`${session.categoryName} · ${modeLabel} · ${dateLabel}`, 58), 112, 275);

  // Overall Score Highlight Box (right side)
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 828, 108, 284, 192, 20);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('OVERALL SCORE', 892, 152);

  ctx.fillStyle =
    session.overallScore >= 75 ? '#047857' : session.overallScore >= 55 ? '#1d4ed8' : '#b45309';
  ctx.font = 'bold 78px ui-monospace, SFMono-Regular, monospace';
  const scoreStr = String(session.overallScore);
  ctx.fillText(scoreStr, scoreStr.length === 3 ? 878 : 908, 238);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('/ 100', 936, 274);

  // 3 Sub-score cards (strictly summary metrics only; zero transcript/Q&A text)
  const subCards = [
    { label: 'Relevance', val: `${session.relevanceScore}%` },
    { label: 'Keyword Match', val: `${session.keywordCoverageScore}%` },
    { label: 'Communication', val: `${session.clarityScore}%` },
  ];

  subCards.forEach((card, idx) => {
    const x = 88 + idx * 352;
    const y = 340;
    const w = 320;
    const h = 136;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.label, x + 28, y + 48);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(card.val, x + 28, y + 104);
  });

  // Footer with Streak + Privacy assurance
  const streak = profile?.currentStreakDays || 0;
  const badgeCount = profile?.badges?.length || 0;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${session.questionCount} Questions Evaluated${streak > 0 ? ` · ${streak}-Day Practice Streak` : ''}${
      badgeCount > 0 ? ` · ${badgeCount} Badges Earned` : ''
    }`,
    88,
    538
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('Summary metrics only — transcripts and answers excluded for privacy', 88, 566);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Could not generate scorecard PNG image.');
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `interviewlab-scorecard-${session.id}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1)}…`;
}
