import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  FolderOpen,
  HelpCircle,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Upload,
  Users,
} from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import { formatBytes, formatIstDateTime } from '../utils/cmsHelpers';
import type { AdminOverviewPayload, QuickActionKind } from '../types/cms';

export function OverviewDashboardSection({
  onQuickAction,
  onToast,
}: {
  onQuickAction: (action: QuickActionKind) => void;
  onToast: (msg: string) => void;
}) {
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<AdminOverviewPayload>(
        `/api/admin/overview?days=${days}`
      );
      setOverview(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  }, [days, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const series = overview?.activitySeries ?? [];
  const maxDayValue = Math.max(
    1,
    ...series.map((d) => Math.max(d.quizAttempts, d.emailsSent, d.certificatesIssued))
  );

  const kpis = overview
    ? [
        { label: 'Total Students', value: overview.studentsCount, sub: `${overview.activeStudentsCount} active • ${overview.suspendedStudentsCount} suspended`, icon: Users, accent: 'text-[#38BDF8]' },
        { label: '100-Day Notes', value: `${overview.notesPublishedCount}/${overview.notesTotalCount}`, sub: 'Published lessons', icon: BookOpen, accent: 'text-[#FFD343]' },
        { label: 'Question Bank', value: `${overview.questionsPublishedCount}/${overview.questionsTotalCount}`, sub: 'Published questions', icon: HelpCircle, accent: 'text-violet-300' },
        { label: 'Careers Live', value: `${overview.activeJobsCount} Jobs • ${overview.activeInternshipsCount} Intern`, sub: `${overview.companiesCount} companies • ${overview.draftOpportunitiesCount} drafts`, icon: Briefcase, accent: 'text-emerald-300' },
        { label: 'Certificates', value: overview.activeCertificatesCount, sub: `${overview.certificatesIssuedCount} total • ${overview.revokedCertificatesCount} revoked`, icon: Award, accent: 'text-[#FFD343]' },
        { label: 'Pending Corrections', value: overview.pendingCorrectionsCount, sub: `${overview.grandPassedCount}/${overview.grandAttemptsCount} grand passes`, icon: Activity, accent: 'text-pink-300' },
        { label: 'Resend Emails', value: overview.emailsSentCount, sub: `${overview.emailsQueuedCount} queued • ${overview.emailsFailedCount} failed`, icon: Mail, accent: 'text-sky-300' },
        { label: 'Media Storage', value: overview.mediaCount, sub: formatBytes(overview.mediaTotalBytes), icon: FolderOpen, accent: 'text-amber-300' },
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* Header + Time Range */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/10 bg-[#101C30]/85 p-4">
        <div>
          <h2 className="text-lg font-bold text-white">Platform Analytics &amp; Control</h2>
          <p className="text-xs text-slate-400">
            Live metrics directly from Supabase PostgreSQL &amp; Storage
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-bold transition ${
                days === d
                  ? 'bg-[#3776AB] text-white'
                  : 'border border-white/10 bg-[#080F20] text-slate-300'
              }`}
            >
              {d}d
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Refresh dashboard"
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs font-semibold text-slate-200 hover:border-[#38BDF8]/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      {loading && !overview ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl border border-white/10 bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {card.label}
                  </span>
                  <Icon className={`h-4 w-4 ${card.accent}`} />
                </div>
                <p className="mt-1.5 text-2xl font-bold text-white">{card.value}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{card.sub}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Actions */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Quick CMS Actions</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {(
            [
              { id: 'add-job', label: '+ Add Job', icon: Briefcase },
              { id: 'add-internship', label: '+ Internship', icon: Briefcase },
              { id: 'add-company', label: '+ Company', icon: Building2 },
              { id: 'add-notes', label: '+ Edit Notes', icon: BookOpen },
              { id: 'add-question', label: '+ Question', icon: Plus },
              { id: 'upload-media', label: 'Upload Media', icon: Upload },
              { id: 'create-announcement', label: '+ Alert', icon: Megaphone },
            ] as const
          ).map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onQuickAction(btn.id)}
                className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#080F20]/80 px-2 py-2 text-[11px] font-semibold text-slate-200 hover:border-[#FFD343]/50 hover:text-white transition"
              >
                <Icon className="h-4 w-4 text-[#FFD343]" />
                <span className="truncate max-w-full">{btn.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Activity Chart + Recent Audit Actions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Activity Trend (Last {days} Days)
            </h3>
            <div className="flex items-center gap-3 text-[10px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" /> Quizzes
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#FFD343]" /> Certs
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Emails
              </span>
            </div>
          </div>

          <div className="flex h-40 items-end gap-1.5 overflow-x-auto pt-3 pb-1">
            {series.map((pt) => {
              const qH = Math.round((pt.quizAttempts / maxDayValue) * 100);
              const cH = Math.round((pt.certificatesIssued / maxDayValue) * 100);
              const eH = Math.round((pt.emailsSent / maxDayValue) * 100);
              return (
                <div
                  key={pt.date}
                  title={`${pt.date}: ${pt.quizAttempts} quizzes, ${pt.certificatesIssued} certs, ${pt.emailsSent} emails`}
                  className="flex min-w-[20px] flex-1 flex-col items-center gap-1"
                >
                  <div className="flex h-28 w-full items-end justify-center gap-0.5 rounded-lg bg-[#080F20]/60 px-0.5">
                    <div
                      className="w-1.5 rounded-t bg-[#38BDF8]"
                      style={{ height: `${Math.max(pt.quizAttempts > 0 ? 8 : 2, qH)}%` }}
                    />
                    <div
                      className="w-1.5 rounded-t bg-[#FFD343]"
                      style={{ height: `${Math.max(pt.certificatesIssued > 0 ? 8 : 2, cH)}%` }}
                    />
                    <div
                      className="w-1.5 rounded-t bg-emerald-400"
                      style={{ height: `${Math.max(pt.emailsSent > 0 ? 8 : 2, eH)}%` }}
                    />
                  </div>
                  <span className="text-[9px] text-slate-500">
                    {pt.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">Recent Super Admin Actions</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {(overview?.recentAdminActions ?? []).map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-[#080F20]/80 p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#38BDF8] truncate">
                    {log.action.replace(/_/g, ' ')}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {log.targetTable}: {log.targetId}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {formatIstDateTime(log.createdAt)}
                </span>
              </div>
            ))}
            {(overview?.recentAdminActions ?? []).length === 0 && (
              <p className="text-xs text-slate-400">No admin audit logs recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
