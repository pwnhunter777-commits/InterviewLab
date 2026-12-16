import React, { useState } from 'react';
import { ArrowRight, User } from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onNameSignIn: (name: string) => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onGoogleSignIn,
  onNameSignIn,
  signingIn,
  authError,
}) => {
  const allowLocalLogin = import.meta.env.VITE_ALLOW_LOCAL_LOGIN !== 'false';
  const [candidateName, setCandidateName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const handleNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = candidateName.trim();
    if (trimmed.length < 2) {
      setNameError('Please enter your name (at least 2 characters).');
      return;
    }
    setNameError(null);
    await onNameSignIn(trimmed);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-6">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 font-display">
            InterviewLab
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>
      <OfflineIndicator />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Career &amp; Mock Interview Studio
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
              Sign in with Google for AI question generation, Gemini transcription, resume ATS
              analysis, career roadmaps, and cloud sync.
            </p>
          </div>

          {(authError || nameError) && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-sm text-red-700 dark:text-red-200">
              {nameError || authError}
            </div>
          )}

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 min-h-[46px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {allowLocalLogin && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500">
                  or practice offline
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <form onSubmit={handleNameSubmit} className="space-y-3">
                <div>
                  <label htmlFor="candidate-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Local Practice Mode (Built-in Catalog, Browser Storage)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="candidate-name"
                      type="text"
                      required
                      maxLength={100}
                      value={candidateName}
                      onChange={(e) => {
                        setCandidateName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      placeholder="Enter your name"
                      className="w-full pl-10 pr-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 min-h-[42px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-600 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>Continue in Local Practice Mode</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Local mode saves sessions in this browser without cloud sync. AI endpoints require Google Sign-In.
                </p>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
