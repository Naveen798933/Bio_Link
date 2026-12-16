import { useState } from 'react';
import {
  Award,
  Ban,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { adminFetch, adminFetchBlob } from '../lib/adminApi';

interface LookupStudentRecord {
  id: string;
  email: string | null;
  displayName: string;
  certificateName: string | null;
  certificateNameConfirmedAt: string | null;
  roles: string[];
  totalXp: number;
  currentLevel: number;
  genuineCompletedDays: number;
  genuineOfficialPoints: number;
  genuineGrandTestPassed: boolean;
  genuineLatestGrandScore: {
    marksObtained: number;
    maximumMarks: number;
    percentage: number;
  } | null;
  activeCertificate: {
    id: string;
    certificateCode: string;
    certificateNameSnapshot: string;
    issuanceType?: string;
    awardTitle?: string;
    badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
    totalCoursePoints: number;
    grandTestPercentage: number;
    status: string;
    issuedAt: string;
  } | null;
  overrideAudits: Array<{
    id: string;
    actionType: string;
    awardTitle: string;
    badgeTier: string | null;
    awardedPoints: number;
    internalAdminReason: string;
    createdAt: string;
  }>;
}

export function ManualCertificateIssuancePanel({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<LookupStudentRecord[]>([]);
  const [selected, setSelected] = useState<LookupStudentRecord | null>(null);

  const [courseId, setCourseId] = useState('100-days-of-python');
  const [certNameOverride, setCertNameOverride] = useState('');
  const [awardTitle, setAwardTitle] = useState(
    'Python Mama Special Achievement Award'
  );
  const [badgeTier, setBadgeTier] = useState<
    'bronze' | 'silver' | 'gold' | 'platinum'
  >('gold');
  const [awardedPoints, setAwardedPoints] = useState(850);
  const [assessmentApplicable, setAssessmentApplicable] = useState(false);
  const [manualMarks, setManualMarks] = useState(32);
  const [manualMax, setManualMax] = useState(40);
  const [internalReason, setInternalReason] = useState('');
  const [sendEmail, setSendEmail] = useState(true);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const computedPct =
    manualMax > 0 ? Number(((manualMarks / manualMax) * 100).toFixed(1)) : 0;

  const runSearch = async (queryOverride?: string) => {
    setSearching(true);
    try {
      const q = queryOverride ?? searchQuery;
      const res = await adminFetch<{ students: LookupStudentRecord[] }>(
        `/api/admin/students/lookup?q=${encodeURIComponent(q)}`
      );
      setMatches(res.students);
      if (selected) {
        const refreshed = res.students.find((s) => s.id === selected.id) ?? null;
        if (refreshed) {
          setSelected(refreshed);
        }
      } else if (res.students.length === 1) {
        selectStudent(res.students[0]);
      }
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Student lookup failed');
    } finally {
      setSearching(false);
    }
  };

  const selectStudent = (student: LookupStudentRecord) => {
    setSelected(student);
    setCertNameOverride(student.certificateName || student.displayName || '');
    if (student.activeCertificate) {
      setBadgeTier(student.activeCertificate.badgeTier);
      setAwardedPoints(student.activeCertificate.totalCoursePoints);
    }
  };

  const handlePreview = async () => {
    if (!selected) {
      onToast('Search and select a student first.');
      return;
    }
    setBusy(true);
    try {
      const blob = await adminFetchBlob('/api/admin/certificates/manual-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificateName:
            certNameOverride.trim() ||
            selected.certificateName ||
            selected.displayName,
          badgeTier,
          awardedPoints,
          assessmentApplicable,
          manualAssessmentPercentage: computedPct,
          awardTitle,
        }),
      });
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmIssue = async (mode: 'issue' | 'reissue') => {
    if (!selected) {
      onToast('Select a student first.');
      return;
    }
    if (internalReason.trim().length < 5) {
      onToast('Enter a private administrative reason (>= 5 characters).');
      return;
    }
    const label =
      mode === 'reissue'
        ? `Reissue/correct special award for ${selected.displayName} and supersede ${selected.activeCertificate?.certificateCode}?`
        : `Issue ${badgeTier.toUpperCase()} Special Achievement Award to ${selected.displayName}?`;
    if (!window.confirm(label)) return;

    setBusy(true);
    try {
      const res = await adminFetch<{
        issuance: { certificateCode: string };
      }>('/api/admin/certificates/manual-issue', {
        method: 'POST',
        body: JSON.stringify({
          userId: selected.id,
          courseId,
          certificateName: certNameOverride.trim() || undefined,
          awardTitle,
          badgeTier,
          awardedPoints,
          assessmentApplicable,
          manualAssessmentMarks: assessmentApplicable ? manualMarks : undefined,
          manualAssessmentMax: manualMax,
          manualAssessmentPercentage: assessmentApplicable
            ? computedPct
            : undefined,
          internalAdminReason: internalReason.trim(),
          mode,
          sendEmail,
          recipientEmail: selected.email || undefined,
        }),
      });
      setInternalReason('');
      await runSearch(selected.id);
      onToast(
        `Special Award issued cleanly (${res.issuance.certificateCode}). Student Wallet unlocked!`
      );
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Issuance failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!selected?.activeCertificate) return;
    const reason = window.prompt(
      `Enter confidential revocation reason for ${selected.activeCertificate.certificateCode}:`
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      await adminFetch(
        `/api/admin/certificates/${selected.activeCertificate.certificateCode}/revoke`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }
      );
      await runSearch(selected.id);
      onToast('Certificate revoked and locked cleanly.');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Revoke failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#FFD343]/30 bg-[#101C30]/85 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-[#FFD343]" />
              Manual Certificate Issuance (Super Admin Override)
            </h3>
            <p className="text-xs text-slate-400">
              Search any student by UUID, registered email, full name, or certificate name to issue or manage a special award without altering genuine quiz scores or leaderboards.
            </p>
          </div>
          <span className="rounded-full bg-rose-500/15 px-3 py-1 text-[10px] font-bold uppercase text-rose-200">
            Confidential Super Admin Only
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              placeholder="Search UUID, email, full name, or certificate name..."
              className="w-full rounded-xl border border-white/15 bg-[#080F20] pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="button"
            disabled={searching}
            onClick={() => runSearch()}
            className="rounded-xl bg-[#3776AB] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
          >
            {searching ? 'Searching...' : 'Search Student'}
          </button>
        </div>

        {matches.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectStudent(m)}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  selected?.id === m.id
                    ? 'border-[#FFD343] bg-[#FFD343]/15'
                    : 'border-white/10 bg-[#080F20]/80 hover:border-white/25'
                }`}
              >
                <p className="font-bold text-white truncate">{m.displayName}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {m.email || m.id}
                </p>
                <p className="mt-1 text-[10px] text-[#38BDF8]">
                  Genuine: {m.genuineCompletedDays}/100 days •{' '}
                  {m.genuineOfficialPoints}/1000 pts
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="xl:col-span-5 space-y-4 rounded-2xl border border-white/10 bg-[#101C30]/85 p-5 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080F20] p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <strong className="text-sm text-white">
                  {selected.displayName}
                </strong>
                {selected.activeCertificate ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Active:{' '}
                    {selected.activeCertificate.certificateCode}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    Locked (No Active Certificate)
                  </span>
                )}
              </div>
              <p className="font-mono text-[10px] text-slate-400">
                UUID: {selected.id}
              </p>
              <p className="text-slate-300">
                Registered Email: {selected.email || 'Not listed'}
              </p>
              <p className="text-slate-300">
                Genuine Progress (Preserved Separately):{' '}
                <strong>{selected.genuineCompletedDays}/100 Days</strong> •{' '}
                <strong>{selected.genuineOfficialPoints}/1000 Pts</strong> • Grand Test:{' '}
                <strong>
                  {selected.genuineLatestGrandScore
                    ? `${selected.genuineLatestGrandScore.marksObtained}/${selected.genuineLatestGrandScore.maximumMarks} (${selected.genuineLatestGrandScore.percentage}%)`
                    : 'Not Attempted'}
                </strong>
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-slate-300">
                Course Selection
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2.5 py-1.5 text-white"
                >
                  <option value="100-days-of-python">100 Days of Python</option>
                </select>
              </label>

              <label className="text-slate-300">
                Badge Tier
                <select
                  value={badgeTier}
                  onChange={(e) =>
                    setBadgeTier(e.target.value as typeof badgeTier)
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-2.5 py-1.5 text-white"
                >
                  <option value="bronze">Bronze</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="platinum">Platinum</option>
                </select>
              </label>
            </div>

            <label className="block text-slate-300">
              Recipient Name on Certificate
              <input
                value={certNameOverride}
                onChange={(e) => setCertNameOverride(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-1.5 text-white"
              />
            </label>

            <label className="block text-slate-300">
              Distinct Achievement Classification Title
              <input
                value={awardTitle}
                onChange={(e) => setAwardTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-1.5 text-white"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-slate-300">
                Award Custom Points (0 – 1000)
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={awardedPoints}
                  onChange={(e) =>
                    setAwardedPoints(
                      Math.min(1000, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-1.5 text-white"
                />
              </label>
              <div className="text-slate-300">
                Issue Date (Auto)
                <div className="mt-1 rounded-lg border border-white/10 bg-[#080F20] px-3 py-1.5 text-slate-400">
                  {new Date().toLocaleDateString('en-IN')} (Automatic)
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#080F20] p-3 space-y-2">
              <label className="flex items-center gap-2 font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={assessmentApplicable}
                  onChange={(e) => setAssessmentApplicable(e.target.checked)}
                />
                Include Verified Manual Assessment Score (Uncheck if N/A)
              </label>
              {assessmentApplicable && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-slate-300">
                    Marks
                    <input
                      type="number"
                      min={0}
                      max={manualMax}
                      value={manualMarks}
                      onChange={(e) => setManualMarks(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/15 bg-[#101C30] px-2 py-1 text-white"
                    />
                  </label>
                  <label className="text-slate-300">
                    Max Marks
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={manualMax}
                      onChange={(e) =>
                        setManualMax(Math.max(1, Number(e.target.value) || 40))
                      }
                      className="mt-1 w-full rounded border border-white/15 bg-[#101C30] px-2 py-1 text-white"
                    />
                  </label>
                  <div className="text-slate-300">
                    Percentage
                    <div className="mt-1 rounded bg-[#101C30] px-2 py-1 font-bold text-[#FFD343]">
                      {computedPct}%
                    </div>
                  </div>
                </div>
              )}
            </div>

            <label className="block text-slate-300">
              Private Administrative Reason (Confidential — Audit Log Only)
              <textarea
                rows={2}
                value={internalReason}
                onChange={(e) => setInternalReason(e.target.value)}
                placeholder="Reason for manual special achievement issuance..."
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] p-2.5 text-white"
              />
            </label>

            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
              />
              Queue Certificate &amp; Official Record PDF via Resend Email
            </label>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-2 font-semibold text-[#38BDF8]"
              >
                <Eye className="h-3.5 w-3.5" /> Preview Certificate
              </button>

              {!selected.activeCertificate ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleConfirmIssue('issue')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 font-bold text-[#080F20] disabled:opacity-60"
                >
                  <Award className="h-3.5 w-3.5" /> Confirm &amp; Issue Certificate
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmIssue('reissue')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 font-bold text-[#080F20] disabled:opacity-60"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reissue / Correct
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRevoke}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 font-semibold text-rose-200"
                  >
                    <Ban className="h-3.5 w-3.5" /> Revoke
                  </button>
                </>
              )}
            </div>

            {selected.overrideAudits.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <p className="font-bold text-slate-300 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#FFD343]" />
                  Confidential Override Audit History
                </p>
                {selected.overrideAudits.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-white/10 bg-[#080F20] p-2 text-[11px]"
                  >
                    <div className="flex justify-between font-semibold text-[#FFD343]">
                      <span className="uppercase">{a.actionType}</span>
                      <span>{new Date(a.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-white">
                      {a.awardTitle} ({a.badgeTier?.toUpperCase()} • {a.awardedPoints} pts)
                    </p>
                    <p className="text-slate-400">Reason: {a.internalAdminReason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-7 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 flex items-center justify-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Manual Certificate Live Preview"
                className="w-full rounded-xl border border-white/10 shadow-2xl"
              />
            ) : (
              <div className="py-24 text-center text-xs text-slate-400">
                Configure awarded points, badge tier, and classification on the left, then click{' '}
                <strong className="text-white">Preview Certificate</strong> to verify layout before issuing.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
