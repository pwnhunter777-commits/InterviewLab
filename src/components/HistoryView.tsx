import React, { useEffect, useMemo, useState } from 'react';
import { FileText, GitCompareArrows, Loader2, Search, Trash2, X } from 'lucide-react';
import { InterviewMode, InterviewSession, SessionResponse } from '../types/interview';
import {
  formatFirestoreDate,
  getMillis,
  listSessionResponses,
} from '../services/firestoreService';

interface HistoryViewProps {
  userId?: string;
  sessions: InterviewSession[];
  loading: boolean;
  onOpenReport: (session: InterviewSession) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onStartNew: () => void;
}

function formatDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function formatModeLabel(mode: InterviewMode): string {
  if (mode === 'pro') return 'Pro';
  if (mode === 'timed_mock') return 'Timed Mock';
  return 'Demo';
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  userId,
  sessions,
  loading,
  onOpenReport,
  onDeleteSession,
  onStartNew,
}) => {
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | InterviewMode>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareResponsesA, setCompareResponsesA] = useState<SessionResponse[]>([]);
  const [compareResponsesB, setCompareResponsesB] = useState<SessionResponse[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const uniqueCategories = useMemo(() => {
    const map = new Map<string, string>();
    sessions.forEach((s) => {
      if (!map.has(s.categoryId)) {
        map.set(s.categoryId, s.categoryName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [sessions]);

  const filtered = sessions.filter((s) => {
    if (modeFilter !== 'all' && s.mode !== modeFilter) return false;
    if (categoryFilter !== 'all' && s.categoryId !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (
        !s.categoryName.toLowerCase().includes(q) &&
        !s.summaryFeedback.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const chronologicalCompleted = useMemo(() => {
    return filtered
      .filter((s) => s.status === 'completed')
      .slice(0, 12)
      .reverse();
  }, [filtered]);

  const selectedCompareSessions = useMemo(() => {
    return compareIds
      .map((id) => sessions.find((s) => s.id === id))
      .filter((s): s is InterviewSession => Boolean(s));
  }, [compareIds, sessions]);

  useEffect(() => {
    let cancelled = false;
    if (selectedCompareSessions.length !== 2 || !userId) {
      setCompareResponsesA([]);
      setCompareResponsesB([]);
      setCompareLoading(false);
      return;
    }

    const [sessA, sessB] = selectedCompareSessions;
    setCompareLoading(true);
    Promise.all([
      listSessionResponses(sessA.id, userId),
      listSessionResponses(sessB.id, userId),
    ])
      .then(([resA, resB]) => {
        if (!cancelled) {
          setCompareResponsesA(resA);
          setCompareResponsesB(resB);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCompareResponsesA([]);
          setCompareResponsesB([]);
        }
      })
      .finally(() => {
        if (!cancelled) setCompareLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCompareSessions, userId]);

  const toggleCompare = (sessionId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(sessionId)) {
        return prev.filter((id) => id !== sessionId);
      }
      if (prev.length >= 2) {
        return [prev[1], sessionId];
      }
      return [...prev, sessionId];
    });
  };

  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        'Delete this interview session and all saved responses? This action cannot be undone.'
      )
    ) {
      return;
    }
    setDeletingId(id);
    setDeleteError(null);
    try {
      await onDeleteSession(id);
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setDeletingId(null);
    }
  };

  const maxCompareQuestions = Math.max(compareResponsesA.length, compareResponsesB.length);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Interview History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Track skill trends, compare up to 2 sessions side-by-side, and reopen performance reports.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNew}
          className="px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          New Interview
        </button>
      </div>

      {deleteError && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-4">
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Multi-Skill Trend Chart */}
      {chronologicalCompleted.length >= 2 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Skill Trends Over Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chronological view of your last {chronologicalCompleted.length} completed sessions
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                Overall
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Relevance
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Keywords
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                Communication
              </span>
            </div>
          </div>
          <div className="h-52">
            <SkillTrendsSvg sessions={chronologicalCompleted} />
          </div>
        </section>
      )}

      {/* Side-by-Side Comparison Panel */}
      {selectedCompareSessions.length === 2 && (
        <section className="bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700/70 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Side-by-Side Session Comparison
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenReport(selectedCompareSessions[0])}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                View Report A
              </button>
              <button
                type="button"
                onClick={() => onOpenReport(selectedCompareSessions[1])}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                View Report B
              </button>
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear Comparison
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Metric</th>
                  <th className="py-2 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    A · {selectedCompareSessions[0].categoryName} (
                    {formatFirestoreDate(selectedCompareSessions[0].createdAt)})
                  </th>
                  <th className="py-2 px-4 font-semibold text-slate-900 dark:text-slate-100">
                    B · {selectedCompareSessions[1].categoryName} (
                    {formatFirestoreDate(selectedCompareSessions[1].createdAt)})
                  </th>
                  <th className="py-2 pl-4 text-right font-medium">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(
                  [
                    [
                      'Overall Score',
                      selectedCompareSessions[0].overallScore,
                      selectedCompareSessions[1].overallScore,
                      '/100',
                    ],
                    [
                      'Relevance',
                      selectedCompareSessions[0].relevanceScore,
                      selectedCompareSessions[1].relevanceScore,
                      '%',
                    ],
                    [
                      'Keyword Match',
                      selectedCompareSessions[0].keywordCoverageScore,
                      selectedCompareSessions[1].keywordCoverageScore,
                      '%',
                    ],
                    [
                      'Communication',
                      selectedCompareSessions[0].clarityScore,
                      selectedCompareSessions[1].clarityScore,
                      '%',
                    ],
                    [
                      'Speaking Pace',
                      selectedCompareSessions[0].avgWpm,
                      selectedCompareSessions[1].avgWpm,
                      ' WPM',
                    ],
                    [
                      'Duration',
                      selectedCompareSessions[0].totalDurationSec,
                      selectedCompareSessions[1].totalDurationSec,
                      's',
                    ],
                  ] as const
                ).map(([label, a, b, suffix]) => {
                  const delta = b - a;
                  return (
                    <tr key={label}>
                      <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                        {label}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {a}
                        {suffix}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {b}
                        {suffix}
                      </td>
                      <td
                        className={`py-2.5 pl-4 text-right font-mono tabular-nums font-semibold ${
                          label === 'Duration' || label === 'Speaking Pace'
                            ? 'text-slate-500 dark:text-slate-400'
                            : delta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : delta < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                        {suffix}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {userId && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Question-by-Question Transcript &amp; Score Comparison
                </h3>
                {compareLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading answers...
                  </span>
                )}
              </div>

              {!compareLoading && maxCompareQuestions === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No individual question responses were recorded for these sessions.
                </p>
              ) : (
                <div className="space-y-3">
                  {Array.from({ length: maxCompareQuestions }).map((_, idx) => {
                    const rA = compareResponsesA[idx];
                    const rB = compareResponsesB[idx];
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-blue-600 dark:text-blue-400">
                              Session A · Q{idx + 1}
                            </span>
                            {rA && (
                              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                                {rA.overallQuestionScore}/100 · {rA.wpm} WPM
                              </span>
                            )}
                          </div>
                          {rA ? (
                            <>
                              <p className="font-medium text-slate-800 dark:text-slate-200">
                                {rA.questionPrompt}
                              </p>
                              <p className="text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                                {rA.transcript || 'No transcript recorded.'}
                              </p>
                            </>
                          ) : (
                            <p className="text-slate-400 dark:text-slate-500 italic">
                              No Q{idx + 1} in Session A
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 md:border-l md:border-slate-200 md:dark:border-slate-700 md:pl-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Session B · Q{idx + 1}
                            </span>
                            {rB && (
                              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                                {rB.overallQuestionScore}/100 · {rB.wpm} WPM
                              </span>
                            )}
                          </div>
                          {rB ? (
                            <>
                              <p className="font-medium text-slate-800 dark:text-slate-200">
                                {rB.questionPrompt}
                              </p>
                              <p className="text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                                {rB.transcript || 'No transcript recorded.'}
                              </p>
                            </>
                          ) : (
                            <p className="text-slate-400 dark:text-slate-500 italic">
                              No Q{idx + 1} in Session B
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Filter interview sessions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by category or summary..."
            className="w-full pl-9 pr-3 min-h-[40px] text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-[#162033] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 min-h-[40px] text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-[#162033] text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="all">All Categories</option>
          {uniqueCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#162033] border border-slate-200 dark:border-slate-700 rounded-lg shrink-0">
          {(['all', 'demo', 'pro', 'timed_mock'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                modeFilter === m
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {m === 'all'
                ? 'All Modes'
                : m === 'demo'
                ? 'Demo'
                : m === 'pro'
                ? 'Pro'
                : 'Timed Mock'}
            </button>
          ))}
        </div>
      </div>

      {compareIds.length === 1 && (
        <p className="text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 rounded-lg px-4 py-2.5">
          Select 1 more completed session below to view a side-by-side comparison.
        </p>
      )}

      {/* History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 bg-slate-100 dark:bg-[#162033] rounded animate-pulse" />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No interview sessions yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Start a Demo or Pro session to build your evaluation history.
            </p>
            <button
              type="button"
              onClick={onStartNew}
              className="px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
            >
              Start Mock Interview
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No interview sessions match your filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Try clearing your search text or switching back to All Modes.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setModeFilter('all');
                setCategoryFilter('all');
              }}
              className="px-4 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1424] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-2">Compare</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Questions</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filtered.map((s) => {
                  const isSelected = compareIds.includes(s.id);
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#162033]/70 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          disabled={s.status !== 'completed'}
                          checked={isSelected}
                          onChange={() => toggleCompare(s.id)}
                          aria-label={`Select ${s.categoryName} session for comparison`}
                          className="rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-[#162033] text-blue-600 dark:text-blue-500 focus:ring-blue-500 disabled:opacity-40 cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {s.categoryName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {formatModeLabel(s.mode)}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={
                            s.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {s.status === 'completed' ? 'Completed' : 'Incomplete'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {formatFirestoreDate(s.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {s.questionCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDuration(s.totalDurationSec)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                        <span
                          className={
                            s.overallScore >= 75
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : s.overallScore >= 55
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {s.status === 'completed' ? `${s.overallScore}/100` : '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-3">
                          {s.status === 'completed' ? (
                            <button
                              type="button"
                              onClick={() => onOpenReport(s)}
                              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 cursor-pointer"
                            >
                              View Report
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              No report
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === s.id}
                            onClick={() => handleDelete(s.id)}
                            title="Delete session"
                            aria-label={`Delete ${s.categoryName} session`}
                            className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const SkillTrendsSvg: React.FC<{ sessions: InterviewSession[] }> = ({ sessions }) => {
  const width = 640;
  const height = 190;
  const padX = 36;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const getCoord = (idx: number, score: number) => {
    const x =
      sessions.length === 1 ? padX + plotW / 2 : padX + (idx / (sessions.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;
    return `${x},${y}`;
  };

  const overallPts = sessions.map((s, i) => getCoord(i, s.overallScore)).join(' ');
  const relPts = sessions.map((s, i) => getCoord(i, s.relevanceScore)).join(' ');
  const kwPts = sessions.map((s, i) => getCoord(i, s.keywordCoverageScore)).join(' ');
  const commPts = sessions.map((s, i) => getCoord(i, s.clarityScore)).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      role="img"
      aria-label="Multi-skill score trend chart"
    >
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padY + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1"
            />
            <text
              x={padX - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick}
            </text>
          </g>
        );
      })}
      <polyline fill="none" stroke="#10b981" strokeWidth="1.75" points={relPts} />
      <polyline fill="none" stroke="#f59e0b" strokeWidth="1.75" points={kwPts} />
      <polyline fill="none" stroke="#0ea5e9" strokeWidth="1.75" strokeDasharray="4 2" points={commPts} />
      <polyline fill="none" stroke="#3b82f6" strokeWidth="2.5" points={overallPts} />
      {sessions.map((s, idx) => {
        const ms = getMillis(s.createdAt);
        const label = ms
          ? new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          : `#${idx + 1}`;
        const x =
          sessions.length === 1 ? padX + plotW / 2 : padX + (idx / (sessions.length - 1)) * plotW;
        return (
          <text
            key={s.id}
            x={x}
            y={height - 2}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
};
