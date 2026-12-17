import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  adminFetch,
  adminFetchBlob,
  downloadBlobSafely,
} from '../lib/adminApi';
import { formatIstDateTime } from '../utils/cmsHelpers';
import { ConfirmModal, PaginationBar, StatusBadge } from './common/CmsPrimitives';
import type { AdminStudent, AdminStudentDetail } from '../types/cms';

export function StudentsRolesSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState<'newest' | 'xp' | 'streak'>('newest');
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<AdminStudentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [suspendConfirm, setSuspendConfirm] = useState<{
    student: AdminStudent;
    nextStatus: 'active' | 'suspended';
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', String(pageSize));
      qs.set('sort', sort);
      if (q.trim()) qs.set('q', q.trim());
      if (roleFilter) qs.set('role', roleFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await adminFetch<{ students: AdminStudent[]; total: number }>(
        `/api/admin/students?${qs.toString()}`
      );
      setStudents(res.students);
      setTotal(res.total);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [page, sort, q, roleFilter, statusFilter, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpenDetail = async (userId: string) => {
    setLoadingDetail(true);
    try {
      const data = await adminFetch<AdminStudentDetail>(`/api/admin/students/${userId}`);
      setDetail(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load student details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await adminFetch(`/api/admin/students/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      onToast(`Role updated to ${role}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Role change rejected');
    }
  };

  const handleConfirmSuspend = async () => {
    if (!suspendConfirm) return;
    try {
      await adminFetch(`/api/admin/students/${suspendConfirm.student.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: suspendConfirm.nextStatus }),
      });
      onToast(
        `${suspendConfirm.student.displayName} is now ${suspendConfirm.nextStatus}`
      );
      setSuspendConfirm(null);
      void load();
    } catch (err) {
      setSuspendConfirm(null);
      onToast(err instanceof Error ? err.message : 'Status change rejected');
    }
  };

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (roleFilter) qs.set('role', roleFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const blob = await adminFetchBlob(`/api/admin/export/students.csv?${qs.toString()}`);
      downloadBlobSafely(blob, 'python-mama-students.csv');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'CSV export failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Students &amp; Access Roles</h2>
            <p className="text-xs text-slate-400">
              {total} registered profiles • Server-paginated search, Student 360° drawer &amp; RBAC protection
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
          >
            <Download className="h-4 w-4 text-[#FFD343]" /> Export All CSV
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or cert name..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Roles</option>
            <option value="student">Student</option>
            <option value="content_editor">Content Editor</option>
            <option value="admin">Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="newest">Newest</option>
            <option value="xp">Highest XP</option>
            <option value="streak">Highest Streak</option>
          </select>
        </div>
      </div>

      {/* Student Cards (Mobile + Desktop Unified) */}
      <div className="space-y-2.5">
        {loading && students.length === 0 ? (
          <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ) : students.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-[#38BDF8]" />
            <p className="mt-2 text-sm font-bold text-white">No students found</p>
          </div>
        ) : (
          students.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-white">{s.displayName}</h3>
                  <StatusBadge status={s.accountStatus || 'active'} />
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                    {s.roles.join(', ')}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Cert Name: <strong className="text-slate-200">{s.certificateName || '—'}</strong> •{' '}
                  {s.totalXp} XP (Lv {s.currentLevel}) • {s.currentStreak}d streak •{' '}
                  {s.completedNoteDays.length} days completed
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleOpenDetail(s.id)}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
                >
                  <Eye className="h-3.5 w-3.5 text-[#38BDF8]" /> Details
                </button>

                <select
                  aria-label={`Role for ${s.displayName}`}
                  value={s.roles[0] || 'student'}
                  onChange={(e) => void handleRoleChange(s.id, e.target.value)}
                  className="min-h-[40px] rounded-xl border border-white/15 bg-[#080F20] px-2.5 text-xs text-white"
                >
                  <option value="student">student</option>
                  <option value="content_editor">content_editor</option>
                  <option value="admin">admin</option>
                  <option value="super_admin">super_admin</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setSuspendConfirm({
                      student: s,
                      nextStatus:
                        s.accountStatus === 'suspended' ? 'active' : 'suspended',
                    })
                  }
                  className={`min-h-[40px] inline-flex items-center gap-1 rounded-xl px-3 text-xs font-semibold ${
                    s.accountStatus === 'suspended'
                      ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                      : 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {s.accountStatus === 'suspended' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Reactivate
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" /> Suspend
                    </>
                  )}
                </button>
              </div>
            </div>
          ))
        )}

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
        />
      </div>

      {/* Student 360 Detail Drawer */}
      {(detail || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
          onClick={() => setDetail(null)}
        >
          <div
            className="h-full w-full max-w-lg border-l border-white/15 bg-[#0D162C] p-5 overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white">Student 360° Activity</h3>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail || !detail ? (
              <div className="h-40 animate-pulse rounded-2xl bg-white/5" />
            ) : (
              <>
                <div className="rounded-2xl border border-white/10 bg-[#101C30] p-4 space-y-1">
                  <p className="text-base font-bold text-white">
                    {detail.profile.displayName}
                  </p>
                  <p className="text-xs text-[#38BDF8]">
                    Cert Name: {detail.profile.certificateName || 'Not set'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    XP: {detail.profile.totalXp} • Streak: {detail.profile.currentStreak}d (Best {detail.profile.longestStreak}d) • Saved Jobs: {detail.savedJobsCount}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">
                    Official Daily Completions ({detail.officialCompletions.length})
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {detail.officialCompletions.slice(0, 12).map((oc) => (
                      <div
                        key={oc.dayNumber}
                        className="rounded-xl border border-white/10 bg-[#080F20] p-2.5 text-xs"
                      >
                        <span className="font-bold text-[#FFD343]">Day {oc.dayNumber}</span>
                        <span className="block text-slate-300">
                          {oc.officialScore}/{oc.officialMaxMarks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">
                    Recent Quiz Attempts ({detail.recentAttempts.length})
                  </h4>
                  <div className="space-y-2">
                    {detail.recentAttempts.slice(0, 8).map((att) => (
                      <div
                        key={att.id}
                        className="rounded-xl border border-white/10 bg-[#080F20] p-3 text-xs flex items-center justify-between"
                      >
                        <div>
                          <p className="font-semibold text-white">{att.quizTitle}</p>
                          <p className="text-[11px] text-slate-400">
                            {att.category} • {formatIstDateTime(att.submittedAt)}
                          </p>
                        </div>
                        <span className="font-bold text-[#38BDF8]">
                          {att.marksObtained}/{att.maxMarks} ({att.accuracy}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">
                    Certificates ({detail.certificates.length})
                  </h4>
                  {detail.certificates.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-white/10 bg-[#080F20] p-3 text-xs flex items-center justify-between mb-2"
                    >
                      <div>
                        <p className="font-bold text-white">{c.certificateCode}</p>
                        <p className="text-[11px] text-slate-400">
                          {c.badgeTier.toUpperCase()} • {c.totalCoursePoints} pts
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(suspendConfirm)}
        title={
          suspendConfirm?.nextStatus === 'suspended'
            ? 'Suspend Student Account'
            : 'Reactivate Student Account'
        }
        message={`${
          suspendConfirm?.nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'
        } "${suspendConfirm?.student.displayName}"? Suspended accounts are blocked from authenticated submissions and admin access.`}
        danger={suspendConfirm?.nextStatus === 'suspended'}
        onConfirm={() => void handleConfirmSuspend()}
        onCancel={() => setSuspendConfirm(null)}
      />
    </div>
  );
}
