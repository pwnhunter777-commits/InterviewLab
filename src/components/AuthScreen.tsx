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
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="w-full border-b border-sidebar bg-sidebar text-white">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
              alt="InterviewLab logo"
              className="w-7 h-7 rounded-md bg-white p-0.5 object-contain shrink-0"
            />
            <span className="text-base font-bold tracking-tight text-white whitespace-nowrap font-display">
              InterviewLab
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>
      <OfflineIndicator />

      <main className="flex-1 flex items-center justify-center p-3 sm:p-4">
        <div className="max-w-sm w-full bg-surface border border-line rounded-xl p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
              alt="InterviewLab logo"
              className="w-12 h-12 rounded-xl bg-white p-1 border border-line object-contain shadow-sm shrink-0"
            />
            <h1 className="text-lg font-bold tracking-tight text-ink leading-snug">
              AI Career &amp; Mock Interview Studio
            </h1>
          </div>

          {(authError || nameError) && (
            <div className="p-2.5 rounded-lg bg-canvas border border-ink/40 text-xs text-ink">
              {nameError || authError}
            </div>
          )}

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {allowLocalLogin && (
            <>
              <div className="border-t border-line" />

              <form onSubmit={handleNameSubmit} className="space-y-2.5">
                <div>
                  <label htmlFor="candidate-name" className="block text-xs font-medium text-ink mb-1">
                    Local Practice Mode (Built-in Catalog, Browser Storage)
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2" />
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
                      className="w-full pl-9 pr-3 py-2 min-h-[40px] text-xs text-ink bg-canvas border border-line rounded-lg placeholder:text-muted focus:border-brand-purple focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold btn-brand-secondary rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  <span>Continue in Local Practice Mode</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
