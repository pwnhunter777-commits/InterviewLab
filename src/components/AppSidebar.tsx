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
  'avatar:blue': 'bg-brand-gradient text-white',
  'avatar:emerald': 'bg-brand-blue text-white',
  'avatar:violet': 'bg-brand-purple text-white',
  'avatar:amber': 'bg-brand-royal text-white',
  'avatar:rose': 'bg-brand-purple-deep text-white',
  'avatar:slate': 'bg-sidebar-surface text-white border border-sidebar',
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
  const avatarBg = AVATAR_COLOR_MAP[profile.avatarUrl || 'avatar:blue'] || 'bg-brand-gradient text-white';
  const initials = getInitials(profile.displayName);

  const renderNavList = (mobile: boolean) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {groupsToRender.flatMap((group) => group.items).map((item) => {
        const active = isNavItemActive(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-3 ${
              mobile ? 'py-2.5 min-h-[44px]' : 'py-2 min-h-[40px]'
            } text-sm font-medium rounded-lg transition-all duration-150 whitespace-nowrap cursor-pointer ${
              active
                ? 'btn-brand-primary text-white'
                : 'text-sidebar-muted hover:text-white hover:bg-sidebar-surface'
            }`}
          >
            <span className={active ? 'text-white' : 'text-brand-sky'}>{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const renderAccountFooter = (mobile: boolean) => (
    <div className="p-4 border-t border-sidebar space-y-2.5 bg-sidebar-surface/50">
      <div className="px-1.5 flex items-center gap-2.5">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 shadow-sm ${avatarBg}`}
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">
            {profile.displayName}
          </p>
        </div>
      </div>

      {!isFirebaseAuthenticated && (
        <p className="px-1.5 text-[11px] text-sidebar-muted">
          Local Practice Mode (AI locked)
        </p>
      )}

      {!isFirebaseAuthenticated && onGoogleSignIn && (
        <button
          type="button"
          onClick={onGoogleSignIn}
          disabled={signingIn}
          className={`w-full flex items-center justify-center gap-1.5 px-3 ${
            mobile ? 'min-h-[44px]' : 'min-h-[38px]'
          } text-xs font-semibold text-white btn-brand-primary rounded-lg disabled:opacity-60 cursor-pointer whitespace-nowrap`}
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
            } text-xs font-medium text-white bg-sidebar-surface border border-sidebar hover:border-brand-sky/60 hover:bg-brand-royal/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap`}
          >
            {theme === 'dark' ? (
              <>
                {mobile && <Sun className="w-3.5 h-3.5 text-brand-sky" />}
                <span>{dict.lightMode}</span>
              </>
            ) : (
              <>
                {mobile && <Moon className="w-3.5 h-3.5 text-brand-sky" />}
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
          } text-xs font-medium text-sidebar-muted hover:text-white hover:bg-sidebar-surface rounded-lg transition-colors cursor-pointer whitespace-nowrap`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{dict.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:w-[252px] lg:flex-col lg:fixed lg:inset-y-0 bg-sidebar border-r border-sidebar print:hidden shadow-lg">
        <div className="px-5 py-3.5 border-b border-sidebar flex items-center justify-between">
          <button
            type="button"
            onClick={() => firstNavId && onNavigate(firstNavId)}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white font-display whitespace-nowrap cursor-pointer hover:opacity-90 transition-opacity"
          >
            <img
              src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
              alt={`${dict.appName} logo`}
              className="w-9 h-9 rounded-lg bg-white p-0.5 object-contain shrink-0 shadow-sm"
            />
            <span>{dict.appName}</span>
          </button>
        </div>

        {renderNavList(false)}
        {renderAccountFooter(false)}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-brand-navy/65 backdrop-blur-xs flex print:hidden"
          onClick={onCloseMobileMenu}
        >
          <div
            className="w-72 max-w-[85vw] bg-sidebar h-full border-r border-sidebar flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-sidebar flex items-center justify-between">
              <button
                type="button"
                onClick={() => firstNavId && onNavigate(firstNavId)}
                className="flex items-center gap-2.5 text-base font-bold font-display text-white cursor-pointer"
              >
                <img
                  src="/assets/aistudio/InterviewLab_Logo_with_Graduate_Chat_Icon_ff5eaa71.png"
                  alt={`${dict.appName} logo`}
                  className="w-8 h-8 rounded-lg bg-white p-0.5 object-contain shrink-0"
                />
                <span>{dict.appName}</span>
              </button>
              <button
                type="button"
                aria-label="Close menu"
                onClick={onCloseMobileMenu}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-sidebar-muted hover:text-white rounded-lg hover:bg-sidebar-surface cursor-pointer"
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
