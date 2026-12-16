import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Download,
  Mail,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { adminFetch, adminFetchBlob, downloadBlobSafely } from '../lib/adminApi';

interface StudentRow {
  id: string;
  displayName: string;
  certificateName?: string | null;
  roles: string[];
  totalXp: number;
  currentLevel: number;
  currentStreak: number;
  completedNoteDays: number[];
  accountStatus: string;
}

interface CertRow {
  id: string;
  certificateCode: string;
  certificateNameSnapshot: string;
  badgeTier: string;
  totalCoursePoints: number;
  maxCoursePoints: number;
  grandTestScore: number;
  grandTestMax: number;
  grandTestPercentage: number;
  status: string;
  issuedAt: string;
}

interface CorrectionRow {
  id: string;
  userId: string;
  issuanceId: string | null;
  currentName: string;
  requestedName: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export function StudentsAndCertsSection({
  mode,
  onToast,
}: {
  mode: 'students' | 'certificates' | 'corrections';
  onToast: (msg: string) => void;
}) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [query, setQuery] = useState('');
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRow[]>([]);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const loadAll = useCallback(
    async (searchOverride?: string) => {
      const q = (searchOverride ?? query).trim();
      if (mode === 'students') {
        const res = await adminFetch<{ students: StudentRow[] }>(
          `/api/admin/students${q ? `?q=${encodeURIComponent(q)}` : ''}`
        );
        setStudents(res.students);
      } else if (mode === 'certificates') {
        const res = await adminFetch<{ certificates: CertRow[] }>(
          '/api/admin/certificates'
        );
        setCerts(res.certificates);
      } else {
        const res = await adminFetch<{ requests: CorrectionRow[] }>(
          '/api/admin/correction-requests'
        );
        setCorrections(res.requests);
      }
    },
    [mode, query]
  );

  useEffect(() => {
    if (mode === 'students') {
      adminFetch<{ students: StudentRow[] }>('/api/admin/students')
        .then((res) => setStudents(res.students))
        .catch((e) => onToast(e.message));
    } else if (mode === 'certificates') {
      adminFetch<{ certificates: CertRow[] }>('/api/admin/certificates')
        .then((res) => setCerts(res.certificates))
        .catch((e) => onToast(e.message));
    } else {
      adminFetch<{ requests: CorrectionRow[] }>('/api/admin/correction-requests')
        .then((res) => setCorrections(res.requests))
        .catch((e) => onToast(e.message));
    }
  }, [mode, onToast]);

  const downloadCsv = async (path: string, filename: string) => {
    try {
      const blob = await adminFetchBlob(path);
      downloadBlobSafely(blob, filename);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Export failed');
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    if (!window.confirm(`Assign role "${role}" to user ${userId}?`)) return;
    try {
      await adminFetch(`/api/admin/students/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadAll();
      onToast('Role updated cleanly.');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const handleResendEmail = async (code: string) => {
    if (busyCode) return;
    setBusyCode(code);
    setSectionError(null);
    try {
      const res = await adminFetch<{ message: string; outbox?: { lastError?: string | null } }>(
        `/api/admin/certificates/${encodeURIComponent(code)}/resend-email`,
        {
          method: 'POST',
          body: JSON.stringify({ force: false }),
        }
      );
      onToast(res.outbox?.lastError ? `${res.outbox.lastError}` : res.message);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Resend email failed';
      setSectionError(msg);
      onToast(msg);
    } finally {
      setBusyCode(null);
    }
  };

  const handleRevoke = async (code: string) => {
    if (busyCode) return;
    const reason = window.prompt(`Reason to revoke ${code}:`);
    if (!reason) return;
    setBusyCode(code);
    setSectionError(null);
    try {
      await adminFetch(`/api/admin/certificates/${code}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      await loadAll();
      onToast(`Certificate ${code} revoked.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Revoke failed';
      setSectionError(msg);
      onToast(msg);
    } finally {
      setBusyCode(null);
    }
  };

  const handleReissue = async (code: string) => {
    if (busyCode) return;
    if (!window.confirm(`Reissue certificate ${code} with latest verified data & supersede old version?`)) return;
    setBusyCode(code);
    setSectionError(null);
    try {
      const res = await adminFetch<CertRow>(`/api/admin/certificates/${code}/reissue`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadAll();
      onToast(`Reissued new certificate ${res.certificateCode}.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Reissue failed';
      setSectionError(msg);
      onToast(msg);
    } finally {
      setBusyCode(null);
    }
  };

  const handleReviewCorrection = async (
    id: string,
    decision: 'approved' | 'rejected'
  ) => {
    const adminNotes =
      window.prompt(`Admin notes for ${decision.toUpperCase()} decision:`) ?? '';
    try {
      await adminFetch(`/api/admin/correction-requests/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, adminNotes }),
      });
      await loadAll();
      onToast(`Request marked ${decision}.`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Review failed');
    }
  };

  if (mode === 'students') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-white">Students & Roles</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                placeholder="Search student name..."
                className="rounded-xl border border-white/15 bg-[#101C30] pl-9 pr-3 py-1.5 text-sm text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => downloadCsv('/api/admin/export/students.csv', 'python-mama-students.csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101C30]/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400 uppercase">
              <tr>
                <th className="p-3">Display / Certificate Name</th>
                <th className="p-3">Roles</th>
                <th className="p-3">XP / Level</th>
                <th className="p-3">Streak</th>
                <th className="p-3">Assign Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-white/5">
                  <td className="p-3">
                    <div className="font-semibold text-white">{s.displayName}</div>
                    <div className="text-[11px] text-[#FFD343]">
                      Cert: {s.certificateName || 'Not Confirmed'}
                    </div>
                  </td>
                  <td className="p-3 text-slate-300">{s.roles.join(', ')}</td>
                  <td className="p-3 text-slate-200">
                    {s.totalXp} XP (Lvl {s.currentLevel})
                  </td>
                  <td className="p-3 text-slate-300">{s.currentStreak}d</td>
                  <td className="p-3">
                    <select
                      value={s.roles[0] ?? 'student'}
                      onChange={(e) => handleRoleChange(s.id, e.target.value)}
                      className="rounded-lg border border-white/15 bg-[#080F20] px-2 py-1 text-xs text-white"
                    >
                      <option value="student">student</option>
                      <option value="content_editor">content_editor</option>
                      <option value="admin">admin</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'certificates') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-white">Issued Certificates & Transcripts</h2>
          <button
            type="button"
            onClick={() => downloadCsv('/api/admin/export/certificates.csv', 'python-mama-certificates.csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" /> Export Certificates CSV
          </button>
        </div>

        {sectionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-100"
          >
            {sectionError}
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101C30]/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400 uppercase">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Recipient</th>
                <th className="p-3">Tier</th>
                <th className="p-3">Points / Grand</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {certs.map((c) => (
                <tr key={c.id} className="hover:bg-white/5">
                  <td className="p-3 font-mono text-[#38BDF8]">{c.certificateCode}</td>
                  <td className="p-3 font-semibold text-white">
                    {c.certificateNameSnapshot}
                  </td>
                  <td className="p-3 uppercase font-bold text-[#FFD343]">{c.badgeTier}</td>
                  <td className="p-3 text-slate-300">
                    {c.totalCoursePoints}/1000 • {c.grandTestPercentage}%
                  </td>
                  <td className="p-3">
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] uppercase">
                      {c.status}
                    </span>
                  </td>
                  <td className="p-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyCode !== null}
                      onClick={() => handleResendEmail(c.certificateCode)}
                      className="inline-flex min-h-[36px] touch-manipulation items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 disabled:opacity-60"
                    >
                      <Mail className="h-3 w-3" /> Resend Email
                    </button>
                    <button
                      type="button"
                      disabled={busyCode !== null}
                      onClick={() => handleReissue(c.certificateCode)}
                      className="inline-flex min-h-[36px] touch-manipulation items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-sky-300 disabled:opacity-60"
                    >
                      <RefreshCw className="h-3 w-3" />{' '}
                      {busyCode === c.certificateCode ? 'Working...' : 'Reissue'}
                    </button>
                    {c.status === 'active' && (
                      <button
                        type="button"
                        disabled={busyCode !== null}
                        onClick={() => handleRevoke(c.certificateCode)}
                        className="inline-flex min-h-[36px] touch-manipulation items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-rose-300 disabled:opacity-60"
                      >
                        <Ban className="h-3 w-3" /> Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-white">Certificate Name Correction Requests</h2>
      <div className="space-y-3">
        {corrections.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-6 text-sm text-slate-400">
            No correction requests submitted yet.
          </div>
        ) : (
          corrections.map((req) => (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 text-xs"
            >
              <div>
                <div className="font-semibold text-white">
                  {req.currentName} <span className="text-slate-400">→</span>{' '}
                  <span className="text-[#FFD343]">{req.requestedName}</span>
                </div>
                <p className="mt-1 text-slate-400">Reason: {req.reason}</p>
                <p className="mt-1 text-[11px] uppercase text-slate-500">
                  Status: {req.status}
                </p>
              </div>
              {req.status === 'pending' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewCorrection(req.id, 'approved')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-300"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve & Reissue
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewCorrection(req.id, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
