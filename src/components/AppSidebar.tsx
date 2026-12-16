import React from 'react';
import { LogIn, LogOut, Moon, Sun, X } from 'lucide-react';
import { ThemeMode, UserProfile } from '../types/interview';
import { getUiDict } from '../data/i18n';

export interface NavItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
}

export interface NavGroup<T extends string> {
  title: string;
  items: NavItem<T>[];
}

interface AppSidebarProps<T extends string> {
  navItems: NavItem<T>[];
  navGroups?: NavGroup<T>[];
  isNavItemActive: (id: T) => boolean;
  onNavigate: (id: T) => void;
  onSignOut: () => void;
  onGoogleSignIn?: () => Promise<void>;
  isFirebaseAuthenticated?: boolean;
  signingIn?: boolean;
  profile: UserProfile;
  mobileMenuOpen: boolean;
  onCloseMobileMenu: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

const AVATAR_COLOR_MAP: Record<string, string> = {
  'avatar:blue': 'bg-blue-600 text-white',
  'avatar:emerald': 'bg-emerald-600 text-white',
  'avatar:violet': 'bg-violet-600 text-white',
  'avatar:amber': 'bg-amber-600 text-white',
  'avatar:rose': 'bg-rose-600 text-white',
  'avatar:slate': 'bg-slate-700 text-white',
};

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function AppSidebar<T extends string>({
  navItems,
  navGroups,
  isNavItemActive,
  onNavigate,
  onSignOut,
  onGoogleSignIn,
  isFirebaseAuthenticated = true,
  signingIn = false,
  profile,
  mobileMenuOpen,
  onCloseMobileMenu,
  theme = 'dark',
  onToggleTheme,
}: AppSidebarProps<T>) {
  const dict = getUiDict(profile.preferredLanguage || 'en');
  const groupsToRender: NavGroup<T>[] =
    navGroups && navGroups.length > 0
      ? navGroups
      : [{ title: 'Navigation', items: navItems }];

  const firstNavId = groupsToRender[0]?.items[0]?.id ?? navItems[0]?.id;
  const avatarBg = AVATAR_COLOR_MAP[profile.avatarUrl || 'avatar:blue'] || 'bg-blue-600 text-white';
  const initials = getInitials(profile.displayName);

  const renderNavList = (mobile: boolean) => (
    <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
      {groupsToRender.map((group) => (
        <div key={group.title} className="space-y-1">
          {navGroups && navGroups.length > 0 && (
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
              {group.title}
            </p>
          )}
          {group.items.map((item) => {
            const active = isNavItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 ${
                  mobile ? 'py-2.5 min-h-[44px]' : 'py-2 min-h-[40px]'
                } text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const renderAccountFooter = (mobile: boolean) => (
    <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="px-1.5 flex items-center gap-2.5">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${avatarBg}`}
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {profile.displayName}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
            L{profile.level || 1} · {profile.xp || 0} XP · {profile.targetRole}
          </p>
        </div>
      </div>

      {!isFirebaseAuthenticated && (
        <p className="px-1.5 text-[11px] text-amber-600 dark:text-amber-400">
          Local Practice Mode (AI locked)
        </p>
      )}

      {!isFirebaseAuthenticated && onGoogleSignIn && (
        <button
          type="button"
          onClick={onGoogleSignIn}
          disabled={signingIn}
          className={`w-full flex items-center justify-center gap-2 px-3 ${
            mobile ? 'min-h-[44px]' : 'min-h-[38px]'
          } text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
        </button>
      )}

      <div className="flex items-center gap-2">
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 ${
              mobile ? 'min-h-[44px]' : 'min-h-[38px]'
            } text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap`}
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>{dict.lightMode}</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-600" />
                <span>{dict.darkMode}</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className={`${
            onToggleTheme ? 'flex-1 justify-center' : 'w-full'
          } flex items-center gap-1.5 px-3 ${
            mobile ? 'min-h-[44px]' : 'min-h-[38px]'
          } text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{dict.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:w-[252px] lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 print:hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => firstNavId && onNavigate(firstNavId)}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            {dict.appName}
          </button>
        </div>

        {renderNavList(false)}
        {renderAccountFooter(false)}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/70 flex print:hidden"
          onClick={onCloseMobileMenu}
        >
          <div
            className="w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => firstNavId && onNavigate(firstNavId)}
                className="text-base font-bold font-display text-slate-900 dark:text-white cursor-pointer"
              >
                {dict.appName}
              </button>
              <button
                type="button"
                aria-label="Close menu"
                onClick={onCloseMobileMenu}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderNavList(true)}
            {renderAccountFooter(true)}
          </div>
        </div>
      )}
    </>
  );
}
