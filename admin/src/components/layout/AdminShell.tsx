import { useState, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  FileCheck,
  FolderOpen,
  HelpCircle,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MoreHorizontal,
  Plus,
  Settings,
  ShieldCheck,
  Sliders,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { AdminTab, QuickActionKind } from '../../types/cms';
import type { AdminSessionResponse } from '../../lib/adminAuth';

const ADMIN_NAV_ITEMS: Array<{
  id: AdminTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'core' | 'cms' | 'operations';
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard, group: 'core' },
  { id: 'notes', label: '100-Day Notes', shortLabel: 'Notes', icon: BookOpen, group: 'core' },
  { id: 'careers', label: 'Careers & Jobs', shortLabel: 'Jobs', icon: Briefcase, group: 'core' },
  { id: 'questions', label: 'Question Bank', shortLabel: 'Quizzes', icon: HelpCircle, group: 'cms' },
  { id: 'media', label: 'Media Library', shortLabel: 'Media', icon: FolderOpen, group: 'cms' },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Alerts', icon: Megaphone, group: 'cms' },
  { id: 'studio', label: 'Certificate Studio', shortLabel: 'Studio', icon: Sliders, group: 'operations' },
  { id: 'certificates', label: 'Issued Certificates', shortLabel: 'Certs', icon: Award, group: 'operations' },
  { id: 'corrections', label: 'Name Corrections', shortLabel: 'Names', icon: FileCheck, group: 'operations' },
  { id: 'students', label: 'Students & Roles', shortLabel: 'Students', icon: Users, group: 'operations' },
  { id: 'emails', label: 'Resend Emails', shortLabel: 'Emails', icon: Mail, group: 'operations' },
  { id: 'settings', label: 'Website Settings', shortLabel: 'Settings', icon: Settings, group: 'operations' },
  { id: 'audit', label: 'Audit Logs', shortLabel: 'Audit', icon: History, group: 'operations' },
];

const QUICK_ACTIONS: Array<{
  id: QuickActionKind;
  label: string;
  subtitle: string;
  icon: typeof Briefcase;
  accent: string;
}> = [
  { id: 'add-job', label: 'Add Job', subtitle: 'Post a full-time or part-time opening', icon: Briefcase, accent: 'text-[#38BDF8] bg-[#38BDF8]/15 border-[#38BDF8]/30' },
  { id: 'add-internship', label: 'Add Internship', subtitle: 'Create an internship listing with stipend', icon: Briefcase, accent: 'text-[#FFD343] bg-[#FFD343]/15 border-[#FFD343]/30' },
  { id: 'add-company', label: 'Add Company', subtitle: 'Create a company profile & logo', icon: Building2, accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30' },
  { id: 'add-notes', label: 'Add Notes', subtitle: 'Edit Day 01–100 notes & handwritten pages', icon: BookOpen, accent: 'text-sky-300 bg-sky-500/15 border-sky-400/30' },
  { id: 'add-question', label: 'Add Question', subtitle: 'Visual quiz or coding question builder', icon: HelpCircle, accent: 'text-violet-300 bg-violet-500/15 border-violet-400/30' },
  { id: 'upload-media', label: 'Upload Media', subtitle: 'Upload compressed images or logos', icon: Upload, accent: 'text-amber-300 bg-amber-500/15 border-amber-400/30' },
  { id: 'create-announcement', label: 'Create Announcement', subtitle: 'Banner or dashboard alert for students', icon: Megaphone, accent: 'text-pink-300 bg-pink-500/15 border-pink-400/30' },
  { id: 'issue-certificate', label: 'Issue Certificate', subtitle: 'Manual special award or reissue', icon: Award, accent: 'text-[#FFD343] bg-[#FFD343]/15 border-[#FFD343]/30' },
];

export function AdminShell({
  activeTab,
  onSelectTab,
  onQuickAction,
  authorizedUser,
  onLogout,
  isDirty,
  toast,
  onDismissToast,
  children,
}: {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  onQuickAction: (action: QuickActionKind) => void;
  authorizedUser: AdminSessionResponse['user'];
  onLogout: () => void;
  isDirty: boolean;
  toast: string | null;
  onDismissToast: () => void;
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const currentNav = ADMIN_NAV_ITEMS.find((n) => n.id === activeTab) ?? ADMIN_NAV_ITEMS[0];

  const handleNavPick = (tab: AdminTab) => {
    setDrawerOpen(false);
    setQuickSheetOpen(false);
    onSelectTab(tab);
  };

  const handleActionPick = (action: QuickActionKind) => {
    setQuickSheetOpen(false);
    setDrawerOpen(false);
    onQuickAction(action);
  };

  return (
    <div className="min-h-screen bg-[#080F20] text-slate-100">
      {/* Sticky Top Header (Mobile + Desktop) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A1328]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src="/python-mama-logo.jpg"
              alt="Python Mama"
              className="h-9 w-9 shrink-0 rounded-full border border-[#FFD343]/50 object-cover"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-bold text-white">
                  {currentNav.label}
                </p>
                {isDirty && (
                  <span className="shrink-0 rounded-full bg-[#FFD343]/20 px-2 py-0.5 text-[10px] font-bold text-[#FFD343]">
                    Unsaved
                  </span>
                )}
              </div>
              <p className="hidden sm:block text-[11px] text-[#38BDF8]">
                Python Mama CMS • Super Admin
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickSheetOpen(true)}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-3.5 text-xs font-bold text-[#080F20] shadow-md hover:brightness-105"
            >
              <Plus className="h-4 w-4" /> Quick Create
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-slate-200 hover:border-[#38BDF8]/40"
              >
                <ShieldCheck className="h-4 w-4 text-[#FFD343]" />
                <span className="hidden sm:inline max-w-[140px] truncate font-medium">
                  {authorizedUser.email || authorizedUser.displayName}
                </span>
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/15 bg-[#101C30] p-3 shadow-2xl z-40">
                  <p className="text-xs font-bold text-white truncate">
                    {authorizedUser.displayName}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {authorizedUser.email}
                  </p>
                  <span className="mt-2 inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    {authorizedUser.roles.join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <LogOut className="h-4 w-4" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Desktop + Mobile Layout */}
      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row gap-6 px-3 sm:px-6 pt-4 pb-28 lg:pb-10">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="sticky top-20 space-y-5 rounded-3xl border border-white/10 bg-[#101C30]/80 p-3.5">
            {(['core', 'cms', 'operations'] as const).map((group) => (
              <div key={group} className="space-y-1">
                <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group === 'core'
                    ? 'Core Workspace'
                    : group === 'cms'
                      ? 'Content & Publishing'
                      : 'Students, Certs & System'}
                </p>
                {ADMIN_NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavPick(item.id)}
                      className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold transition ${
                        active
                          ? 'bg-gradient-to-r from-[#3776AB] to-[#26547C] text-white shadow-md'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#FFD343]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>

        {/* Main Panel Content */}
        <main className="min-w-0 flex-1 space-y-4">
          {toast && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFD343]/40 bg-[#FFD343]/10 px-4 py-3 text-xs sm:text-sm font-medium text-[#FFD343]"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={onDismissToast}
                aria-label="Dismiss message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar: Home | Notes | + | Jobs | More */}
      <nav
        aria-label="Mobile admin navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0A1328]/95 px-2 pt-1.5 pb-safe backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
          <button
            type="button"
            onClick={() => handleNavPick('overview')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
              activeTab === 'overview' ? 'text-[#FFD343]' : 'text-slate-400'
            }`}
          >
            <Home className="h-5 w-5" />
            Home
          </button>

          <button
            type="button"
            onClick={() => handleNavPick('notes')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
              activeTab === 'notes' ? 'text-[#FFD343]' : 'text-slate-400'
            }`}
          >
            <BookOpen className="h-5 w-5" />
            Notes
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickSheetOpen(true)}
              aria-label="Quick create content"
              className="flex h-12 w-12 -mt-4 items-center justify-center rounded-full bg-gradient-to-tr from-[#3776AB] to-[#FFD343] text-[#080F20] shadow-[0_6px_24px_rgba(255,211,67,0.35)] active:scale-95 transition"
            >
              <Plus className="h-6 w-6 stroke-[2.5]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleNavPick('careers')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
              activeTab === 'careers' ? 'text-[#FFD343]' : 'text-slate-400'
            }`}
          >
            <Briefcase className="h-5 w-5" />
            Jobs
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold ${
              !['overview', 'notes', 'careers'].includes(activeTab)
                ? 'text-[#38BDF8]'
                : 'text-slate-400'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            More
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-white/15 bg-[#0D162C] p-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/python-mama-logo.jpg"
                  alt="Python Mama"
                  className="h-9 w-9 rounded-full border border-[#FFD343]/60 object-cover"
                />
                <div>
                  <p className="text-sm font-bold text-white">Python Mama CMS</p>
                  <p className="text-[10px] text-[#38BDF8]">All Admin Modules</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-1.5">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavPick(item.id)}
                    className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 text-left text-sm font-semibold ${
                      active
                        ? 'bg-[#3776AB] text-white'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-[#FFD343]' : 'text-slate-400'}`}
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 text-xs font-bold text-rose-200"
              >
                <LogOut className="h-4 w-4" /> Sign Out ({authorizedUser.displayName})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Action Bottom Sheet */}
      {quickSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs"
          onClick={() => setQuickSheetOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#101C30] p-5 pb-safe max-h-[85vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-base font-bold text-white">Quick Create &amp; Manage</h3>
                <p className="text-[11px] text-slate-400">
                  Launch any CMS creation workflow in one tap
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickSheetOpen(false)}
                aria-label="Close quick actions"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleActionPick(action.id)}
                    className="flex min-h-[58px] items-center gap-3 rounded-2xl border border-white/10 bg-[#080F20]/80 p-3 text-left transition hover:border-[#38BDF8]/40 active:scale-[0.99]"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${action.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">{action.label}</p>
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {action.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
