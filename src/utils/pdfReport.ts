import type {
  CertificateRecord,
  EvaluationResult,
  InterviewQuestion,
  InterviewSession,
  ResumeAtsAnalysis,
  SessionResponse,
  UserProfile,
} from '../types/interview';
import { formatFirestoreDate } from '../services/firestoreService';
import { computeCertificateChecksum } from './interviewAnalytics';

const PDF_BG: [number, number, number] = [247, 245, 239];
const PDF_CARD: [number, number, number] = [255, 255, 255];
const PDF_TEXT_MAIN: [number, number, number] = [28, 36, 32];
const PDF_TEXT_SECONDARY: [number, number, number] = [85, 96, 90];
const PDF_ACCENT: [number, number, number] = [31, 111, 74];
const PDF_BORDER: [number, number, number] = [227, 224, 213];

export async function generateInterviewPdfReport(params: {
  session: InterviewSession;
  responses: SessionResponse[];
  profile?: UserProfile | null;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { session, responses, profile } = params;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxTextWidth = pageWidth - margin * 2;
  let y = 50;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addWrappedText = (
    text: string,
    fontSize: number,
    color: [number, number, number] = PDF_TEXT_SECONDARY,
    fontStyle: 'normal' | 'bold' = 'normal',
    indent = 0
  ) => {
    if (!text.trim()) return;
    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxTextWidth - indent) as string[];
    const lineHeight = fontSize * 1.38;
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      doc.text(line, margin + indent, y);
      y += lineHeight;
    }
  };

  // Title Header Banner
  doc.setFillColor(...PDF_TEXT_MAIN);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...PDF_CARD);
  doc.text('InterviewLab Performance Report', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_BG);
  const modeLabel =
    session.mode === 'pro'
      ? 'Pro Mode'
      : session.mode === 'timed_mock'
      ? 'Timed Full Mock'
      : 'Demo Mode';
  const candidateMeta = profile
    ? `${profile.displayName} (${profile.targetRole}) · `
    : '';
  doc.text(
    `${candidateMeta}${modeLabel} · ${session.categoryName} · ${formatFirestoreDate(session.createdAt)}`,
    margin,
    58
  );
  y = 108;

  // Overall Score & Sub-metrics Box
  doc.setDrawColor(...PDF_BORDER);
  doc.setFillColor(...PDF_BG);
  doc.roundedRect(margin, y, maxTextWidth, 68, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...PDF_ACCENT);
  doc.text(`${session.overallScore}/100`, margin + 16, y + 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_TEXT_SECONDARY);
  doc.text('OVERALL SCORE', margin + 16, y + 52);

  const metrics: Array<[string, string]> = [
    ['Relevance', `${session.relevanceScore}%`],
    ['Keywords', `${session.keywordCoverageScore}%`],
    ['Communication', `${session.clarityScore}%`],
    ['Avg Pace', `${session.avgWpm} WPM`],
    [
      'Fillers',
      session.totalFillerCount !== undefined
        ? `${session.totalFillerCount} (${session.avgFillerRatePer100 ?? 0}/100w)`
        : '—',
    ],
  ];

  const colStart = margin + 135;
  const colWidth = (maxTextWidth - 145) / metrics.length;
  metrics.forEach(([label, val], idx) => {
    const cx = colStart + idx * colWidth;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_TEXT_SECONDARY);
    doc.text(label, cx, y + 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...PDF_TEXT_MAIN);
    doc.text(val, cx, y + 46);
  });

  y += 90;

  if (responses.length > 0) {
    const chartHeight = Math.min(220, 34 + responses.length * 22);
    ensureSpace(chartHeight + 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...PDF_TEXT_MAIN);
    doc.text('Per-Question Score Overview', margin, y);
    y += 16;

    const barMaxW = maxTextWidth - 110;
    responses.forEach((resp, idx) => {
      ensureSpace(22);
      const label = resp.isFollowUp ? `Q${idx + 1} (Follow-up)` : `Question ${idx + 1}`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...PDF_TEXT_SECONDARY);
      doc.text(label, margin, y + 10);

      const barX = margin + 84;
      doc.setFillColor(...PDF_BORDER);
      doc.rect(barX, y + 2, barMaxW, 10, 'F');

      const score = Math.max(0, Math.min(100, resp.overallQuestionScore));
      if (score >= 75) doc.setFillColor(...PDF_ACCENT);
      else if (score >= 55) doc.setFillColor(...PDF_TEXT_MAIN);
      else doc.setFillColor(...PDF_TEXT_SECONDARY);

      const fillW = Math.max(4, (score / 100) * barMaxW);
      doc.rect(barX, y + 2, fillW, 10, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...PDF_TEXT_MAIN);
      doc.text(`${score}`, pageWidth - margin, y + 10, { align: 'right' });
      y += 20;
    });
    y += 10;
  }

  ensureSpace(60);
  addWrappedText('Executive AI Assessment', 12, PDF_TEXT_MAIN, 'bold');
  y += 2;
  addWrappedText(session.summaryFeedback || 'Session evaluation completed.', 10, PDF_TEXT_SECONDARY);
  y += 8;

  if (session.topStrengths.length > 0) {
    addWrappedText('Key Strengths', 11, PDF_ACCENT, 'bold');
    session.topStrengths.forEach((s) => addWrappedText(`• ${s}`, 9.5, PDF_TEXT_SECONDARY, 'normal', 8));
    y += 6;
  }

  if (session.topImprovements.length > 0) {
    addWrappedText('Actionable Improvements', 11, PDF_TEXT_MAIN, 'bold');
    session.topImprovements.slice(0, 5).forEach((s) => addWrappedText(`• ${s}`, 9.5, PDF_TEXT_SECONDARY, 'normal', 8));
    y += 10;
  }

  ensureSpace(40);
  addWrappedText('Detailed Question & Telemetry Audit', 13, PDF_TEXT_MAIN, 'bold');
  y += 6;

  responses.forEach((resp, idx) => {
    ensureSpace(85);
    doc.setDrawColor(...PDF_BORDER);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;

    const tag = resp.isFollowUp ? 'Follow-up' : `Question ${idx + 1}`;
    addWrappedText(
      `${tag} — Score: ${resp.overallQuestionScore}/100 (Rel ${resp.relevanceScore}% · Kw ${resp.keywordScore}% · Comm ${resp.communicationScore}%)`,
      10.5,
      PDF_ACCENT,
      'bold'
    );
    addWrappedText(resp.questionPrompt, 10, PDF_TEXT_MAIN, 'bold');
    y += 2;

    const fillerNote =
      resp.fillerCount !== undefined
        ? ` · Fillers: ${resp.fillerCount} (${resp.fillerRatePer100 ?? 0}/100w)`
        : '';
    addWrappedText(
      `Measured Telemetry: ${resp.speakingDurationSec}s · ${resp.wordCount} words · ${resp.wpm} WPM · ${resp.pauseCount} pauses · Voice: ${resp.voiceClarityLabel}${fillerNote}`,
      8.5,
      PDF_TEXT_SECONDARY
    );
    y += 2;

    addWrappedText(`Transcript: ${resp.transcript || 'No transcript recorded.'}`, 9.5, PDF_TEXT_SECONDARY);
    y += 2;

    if (resp.star) {
      addWrappedText(
        `STAR Check — S:${resp.star.situation.met ? 'Yes' : 'No'} | T:${resp.star.task.met ? 'Yes' : 'No'} | A:${resp.star.action.met ? 'Yes' : 'No'} | R:${resp.star.result.met ? 'Yes' : 'No'}`,
        9,
        PDF_TEXT_MAIN,
        'bold'
      );
    }

    addWrappedText(
      `Matched Keywords: ${resp.matchedKeywords.length > 0 ? resp.matchedKeywords.join(', ') : 'None'}`,
      8.5,
      PDF_ACCENT
    );
    addWrappedText(
      `Missed Keywords: ${resp.missingKeywords.length > 0 ? resp.missingKeywords.join(', ') : 'None'}`,
      8.5,
      PDF_TEXT_SECONDARY
    );
    y += 2;

    addWrappedText(`AI Feedback: ${resp.aiFeedback}`, 9.5, PDF_TEXT_SECONDARY);

    if (resp.technicalFeedback) {
      addWrappedText(`Technical Review: ${resp.technicalFeedback}`, 9, PDF_TEXT_SECONDARY);
    }
    if (resp.communicationFeedback) {
      addWrappedText(`Communication Review: ${resp.communicationFeedback}`, 9, PDF_TEXT_SECONDARY);
    }
    if (resp.codeReviewNote) {
      addWrappedText(`Code Analysis: ${resp.codeReviewNote}`, 9, PDF_TEXT_SECONDARY);
    }
    if (resp.mistakesExplanation) {
      addWrappedText(`Mistakes & Gaps: ${resp.mistakesExplanation}`, 9, PDF_TEXT_MAIN);
    }
    if (resp.betterSolution) {
      addWrappedText(`Better Solution Strategy: ${resp.betterSolution}`, 9, PDF_ACCENT);
    }
    if (resp.modelAnswer) {
      y += 2;
      addWrappedText(`Model Answer: ${resp.modelAnswer}`, 9, PDF_TEXT_SECONDARY);
    }
    if (resp.improvedAnswer) {
      y += 2;
      addWrappedText(`Rewritten Version: ${resp.improvedAnswer}`, 9, PDF_TEXT_SECONDARY);
    }
    if (resp.measurementNotes) {
      y += 2;
      addWrappedText(`Transparency Note: ${resp.measurementNotes}`, 8, PDF_TEXT_SECONDARY);
    }
    y += 8;
  });

  doc.save(`interviewlab-report-${session.id}.pdf`);
}

export async function generateCodingPdfReport(params: {
  question: InterviewQuestion;
  codeLanguage: string;
  submittedCode: string;
  transcript: string;
  evaluation: EvaluationResult;
  candidateName?: string;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { question, codeLanguage, submittedCode, transcript, evaluation, candidateName } = params;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxTextWidth = pageWidth - margin * 2;
  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addBlock = (
    text: string,
    fontSize: number,
    color: [number, number, number] = PDF_TEXT_SECONDARY,
    font: 'helvetica' | 'courier' = 'helvetica',
    fontStyle: 'normal' | 'bold' = 'normal'
  ) => {
    if (!text.trim()) return;
    doc.setFont(font, fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxTextWidth) as string[];
    const lineHeight = fontSize * 1.38;
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  doc.setFillColor(...PDF_TEXT_MAIN);
  doc.rect(0, 0, pageWidth, 80, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_CARD);
  doc.text('InterviewLab Coding Assessment Report', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_BG);
  doc.text(
    `${candidateName ? `${candidateName} · ` : ''}Language: ${codeLanguage.toUpperCase()} · Difficulty: ${question.difficulty} · Score: ${evaluation.overallQuestionScore}/100`,
    margin,
    56
  );
  y = 104;

  addBlock('Problem Prompt', 11.5, PDF_TEXT_MAIN, 'helvetica', 'bold');
  addBlock(question.prompt, 10, PDF_TEXT_SECONDARY);
  y += 10;

  addBlock(
    `Complexity & Scores — Time: ${evaluation.timeComplexity || 'N/A'} | Space: ${evaluation.spaceComplexity || 'N/A'} | Relevance: ${evaluation.relevanceScore}% | Communication: ${evaluation.communicationScore}%`,
    9.5,
    PDF_ACCENT,
    'helvetica',
    'bold'
  );
  y += 6;

  addBlock('Submitted Code', 11, PDF_TEXT_MAIN, 'helvetica', 'bold');
  addBlock(submittedCode || '// No code submitted', 8.5, PDF_TEXT_MAIN, 'courier', 'normal');
  y += 10;

  if (transcript.trim()) {
    addBlock('Candidate Walkthrough Explanation', 11, PDF_TEXT_MAIN, 'helvetica', 'bold');
    addBlock(transcript.trim(), 9.5, PDF_TEXT_SECONDARY);
    y += 8;
  }

  addBlock('AI Review Summary', 11, PDF_TEXT_MAIN, 'helvetica', 'bold');
  addBlock(evaluation.aiFeedback, 9.5, PDF_TEXT_SECONDARY);
  if (evaluation.correctness) addBlock(`Correctness: ${evaluation.correctness}`, 9, PDF_TEXT_SECONDARY);
  if (evaluation.edgeCases) addBlock(`Edge Cases: ${evaluation.edgeCases}`, 9, PDF_TEXT_SECONDARY);
  if (evaluation.styleFeedback) addBlock(`Style Feedback: ${evaluation.styleFeedback}`, 9, PDF_TEXT_SECONDARY);
  y += 8;

  if (evaluation.mistakesExplanation) {
    addBlock('Mistakes & Edge-Case Gaps', 11, PDF_TEXT_MAIN, 'helvetica', 'bold');
    addBlock(evaluation.mistakesExplanation, 9.5, PDF_TEXT_SECONDARY);
    y += 6;
  }

  if (evaluation.betterSolution) {
    addBlock('Optimal Approach & Better Solution', 11, PDF_ACCENT, 'helvetica', 'bold');
    addBlock(evaluation.betterSolution, 9.5, PDF_TEXT_SECONDARY);
    y += 6;
  }

  if (evaluation.betterSolutionCode) {
    addBlock('Optimal Reference Code', 11, PDF_TEXT_MAIN, 'helvetica', 'bold');
    addBlock(evaluation.betterSolutionCode, 8.5, PDF_TEXT_MAIN, 'courier', 'normal');
  }

  doc.save(`interviewlab-coding-${question.id}-${Date.now()}.pdf`);
}

export async function generateAtsPdfReport(params: {
  analysis: ResumeAtsAnalysis;
  candidateName?: string;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { analysis, candidateName } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addText = (
    text: string,
    size: number,
    color: [number, number, number] = PDF_TEXT_SECONDARY,
    style: 'normal' | 'bold' = 'normal'
  ) => {
    if (!text.trim()) return;
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    const lh = size * 1.38;
    for (const line of lines) {
      ensureSpace(lh + 4);
      doc.text(line, margin, y);
      y += lh;
    }
  };

  doc.setFillColor(...PDF_TEXT_MAIN);
  doc.rect(0, 0, pageWidth, 80, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_CARD);
  doc.text('InterviewLab Resume ATS Report', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_BG);
  doc.text(
    `${candidateName ? `${candidateName} · ` : ''}${analysis.fileName} · Target Role: ${analysis.targetRole}`,
    margin,
    56
  );
  y = 104;

  addText(
    `ATS Compatibility Score: ${analysis.atsScore}/100  |  Role Alignment Score: ${analysis.roleMatchScore}/100`,
    12,
    PDF_ACCENT,
    'bold'
  );
  y += 10;

  addText('Detected Skills', 11, PDF_TEXT_MAIN, 'bold');
  addText(analysis.skills.join(', ') || 'None extracted', 9.5);
  y += 8;

  addText('Matched Keywords', 11, PDF_ACCENT, 'bold');
  addText(analysis.matchedKeywords.join(', ') || 'None detected', 9.5);
  y += 8;

  addText('Missing High-Impact Keywords', 11, PDF_TEXT_MAIN, 'bold');
  addText(analysis.missingKeywords.join(', ') || 'No major gaps identified', 9.5);
  y += 8;

  if (analysis.formattingIssues.length > 0) {
    addText('ATS Formatting & Structure Findings', 11, PDF_TEXT_MAIN, 'bold');
    analysis.formattingIssues.forEach((f) => addText(`• ${f}`, 9.5));
    y += 8;
  }

  addText('Strengths', 11, PDF_ACCENT, 'bold');
  analysis.strengths.forEach((s) => addText(`• ${s}`, 9.5));
  y += 8;

  addText('Areas to Strengthen', 11, PDF_TEXT_MAIN, 'bold');
  analysis.weaknesses.forEach((w) => addText(`• ${w}`, 9.5));
  y += 8;

  if (analysis.improvedSummary) {
    addText('ATS-Ready Professional Summary Rewrite', 11, PDF_TEXT_MAIN, 'bold');
    addText(analysis.improvedSummary, 9.5);
    y += 8;
  }

  addText('Actionable Recommendations', 11, PDF_TEXT_MAIN, 'bold');
  analysis.suggestions.forEach((s) => addText(`• ${s}`, 9.5));

  doc.save(`interviewlab-ats-${Date.now()}.pdf`);
}

export async function generateCertificatePdf(cert: CertificateRecord): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const verificationCode = computeCertificateChecksum(cert);

  doc.setFillColor(...PDF_BG);
  doc.rect(0, 0, w, h, 'F');

  doc.setDrawColor(...PDF_ACCENT);
  doc.setLineWidth(3);
  doc.rect(28, 28, w - 56, h - 56);
  doc.setDrawColor(...PDF_BORDER);
  doc.setLineWidth(1);
  doc.rect(38, 38, w - 76, h - 76);

  doc.setFillColor(...PDF_TEXT_MAIN);
  doc.rect(38, 38, w - 76, 82, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_BG);
  doc.text('INTERVIEWLAB CAREER PREPARATION STUDIO', w / 2, 72, { align: 'center' });
  doc.setFontSize(22);
  doc.setTextColor(...PDF_CARD);
  doc.text('Certificate of Practice Completion', w / 2, 102, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_TEXT_SECONDARY);
  doc.text('This certifies that', w / 2, 178, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  doc.setTextColor(...PDF_TEXT_MAIN);
  doc.text(cert.studentName, w / 2, 224, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_TEXT_SECONDARY);
  doc.text('has completed the InterviewLab milestone program', w / 2, 266, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...PDF_ACCENT);
  doc.text(cert.programName, w / 2, 304, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...PDF_TEXT_MAIN);
  doc.text(
    `Practice Score Achieved: ${cert.score}/100   ·   Completion Date: ${cert.completionDate}`,
    w / 2,
    346,
    { align: 'center' }
  );

  doc.setDrawColor(...PDF_BORDER);
  doc.line(90, 410, w - 90, 410);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PDF_TEXT_MAIN);
  doc.text(`Certificate ID: ${cert.id}`, 90, 440);
  doc.text(`Verification Code: ${verificationCode}`, w - 90, 440, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_TEXT_SECONDARY);
  doc.text(
    'Disclaimer: This practice-completion certificate documents self-paced preparation milestones inside InterviewLab and is not an accredited academic degree or hiring guarantee.',
    w / 2,
    492,
    { align: 'center', maxWidth: w - 160 }
  );

  doc.save(`interviewlab-certificate-${cert.id}.pdf`);
}

