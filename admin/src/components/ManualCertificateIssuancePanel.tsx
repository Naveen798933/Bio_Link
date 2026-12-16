import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Mail,
  MailWarning,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  adminFetch,
  adminFetchBlob,
  downloadBlobSafely,
} from '../lib/adminApi';

export interface LookupStudentRecord {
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

interface EmailDeliveryStatus {
  status: 'sent' | 'failed' | 'disabled' | 'skipped';
  recipientEmail: string | null;
  error: string | null;
}

interface ManualIssueResponse {
  issuance: {
    certificateCode: string;
    certificateNameSnapshot: string;
    badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
    totalCoursePoints: number;
  };
  emailDelivery?: EmailDeliveryStatus;
  storageWarning?: string | null;
}

export function ManualCertificateIssuancePanel({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchRan, setSearchRan] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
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
  const [awardedPointsInput, setAwardedPointsInput] = useState('850');
  const [assessmentApplicable, setAssessmentApplicable] = useState(false);
  const [manualMarksInput, setManualMarksInput] = useState('32');
  const [manualMaxInput, setManualMaxInput] = useState('40');
  const [internalReason, setInternalReason] = useState('');
  const [sendEmail, setSendEmail] = useState(true);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    null | 'preview' | 'issue' | 'revoke' | 'download' | 'resend_email'
  >(null);

  // Mobile-visible inline banners (replacing top-only toast + blocking window.confirm/prompt)
  const [actionError, setActionError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    message: string;
    certificateCode: string;
  } | null>(null);
  const [emailWarning, setEmailWarning] = useState<string | null>(null);

  // In-app accessible confirmation modals (safe on iOS Safari, Android Chrome & webviews)
  const [confirmModal, setConfirmModal] = useState<{
    mode: 'issue' | 'reissue';
    clientRequestId: string;
  } | null>(null);
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const submitLockRef = useRef(false);

  const parsedPoints = Math.min(
    1000,
    Math.max(0, Math.round(Number(awardedPointsInput) || 0))
  );
  const parsedMax = Math.min(
    100,
    Math.max(1, Math.round(Number(manualMaxInput) || 40))
  );
  const parsedMarks = Math.min(
    parsedMax,
    Math.max(0, Math.round(Number(manualMarksInput) || 0))
  );
  const computedPct =
    parsedMax > 0 ? Number(((parsedMarks / parsedMax) * 100).toFixed(1)) : 0;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const selectStudent = (student: LookupStudentRecord) => {
    setSelected(student);
    setActionError(null);
    setEmailWarning(null);
    setCertNameOverride(student.certificateName || student.displayName || '');
    if (student.activeCertificate) {
      setBadgeTier(student.activeCertificate.badgeTier);
      setAwardedPointsInput(String(student.activeCertificate.totalCoursePoints));
    }
  };

  const runSearch = async (queryOverride?: string) => {
    setSearching(true);
    setSearchError(null);
    try {
      const q = queryOverride ?? searchQuery;
      const res = await adminFetch<{ students: LookupStudentRecord[] }>(
        `/api/admin/students/lookup?q=${encodeURIComponent(q)}`
      );
      setSearchRan(true);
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
      const msg = e instanceof Error ? e.message : 'Student lookup failed';
      setSearchError(msg);
      onToast(msg);
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const validateIssuanceInputs = (): string | null => {
    if (!selected) return 'Search and select a student first.';
    const finalName =
      certNameOverride.trim() ||
      selected.certificateName ||
      selected.displayName;
    if (finalName.trim().length < 2) {
      return 'Recipient name on certificate must be at least 2 characters.';
    }
    if (awardTitle.trim().length < 3) {
      return 'Achievement classification title must be at least 3 characters.';
    }
    const rawPts = Number(awardedPointsInput);
    if (
      awardedPointsInput.trim() === '' ||
      Number.isNaN(rawPts) ||
      rawPts < 0 ||
      rawPts > 1000
    ) {
      return 'Awarded custom points must be a whole number between 0 and 1000.';
    }
    if (assessmentApplicable) {
      const rawMarks = Number(manualMarksInput);
      const rawMax = Number(manualMaxInput);
      if (Number.isNaN(rawMax) || rawMax < 1 || rawMax > 100) {
        return 'Maximum assessment marks must be between 1 and 100.';
      }
      if (Number.isNaN(rawMarks) || rawMarks < 0 || rawMarks > rawMax) {
        return `Assessment marks must be between 0 and ${rawMax}.`;
      }
    }
    if (internalReason.trim().length < 5) {
      return 'Enter a private administrative reason (minimum 5 characters) before issuing.';
    }
    return null;
  };

  const handlePreview = async () => {
    if (!selected) {
      const msg = 'Search and select a student first.';
      setActionError(msg);
      onToast(msg);
      return;
    }
    setActionError(null);
    setBusyAction('preview');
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
          awardedPoints: parsedPoints,
          assessmentApplicable,
          manualAssessmentPercentage: computedPct,
          awardTitle: awardTitle.trim(),
        }),
      });
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      onToast('Certificate preview updated.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Preview failed';
      setActionError(msg);
      onToast(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const openIssueConfirmation = (mode: 'issue' | 'reissue') => {
    if (busyAction || submitLockRef.current) return;
    setSuccessInfo(null);
    setEmailWarning(null);
    const validationError = validateIssuanceInputs();
    if (validationError) {
      setActionError(validationError);
      onToast(validationError);
      return;
    }
    setActionError(null);
    const clientRequestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setConfirmModal({ mode, clientRequestId });
  };

  const executeConfirmIssue = async () => {
    if (!selected || !confirmModal || submitLockRef.current) return;
    submitLockRef.current = true;
    setBusyAction('issue');
    setActionError(null);

    try {
      const res = await adminFetch<ManualIssueResponse>(
        '/api/admin/certificates/manual-issue',
        {
          method: 'POST',
          body: JSON.stringify({
            userId: selected.id,
            courseId,
            certificateName: certNameOverride.trim() || undefined,
            awardTitle: awardTitle.trim(),
            badgeTier,
            awardedPoints: parsedPoints,
            assessmentApplicable,
            manualAssessmentMarks: assessmentApplicable ? parsedMarks : undefined,
            manualAssessmentMax: parsedMax,
            manualAssessmentPercentage: assessmentApplicable
              ? computedPct
              : undefined,
            internalAdminReason: internalReason.trim(),
            mode: confirmModal.mode,
            sendEmail,
            recipientEmail: selected.email || undefined,
            clientRequestId: confirmModal.clientRequestId,
          }),
        }
      );

      setConfirmModal(null);
      setInternalReason('');
      setSuccessInfo({
        certificateCode: res.issuance.certificateCode,
        message: `Certificate ${res.issuance.certificateCode} (${res.issuance.badgeTier.toUpperCase()}) issued & unlocked in ${selected.displayName}'s Wallet!`,
      });

      if (res.emailDelivery && res.emailDelivery.status !== 'sent' && sendEmail) {
        const emailMsg =
          res.emailDelivery.error ||
          `Email status: ${res.emailDelivery.status}. The certificate is safely issued and downloadable, but email delivery did not complete.`;
        setEmailWarning(emailMsg);
      } else if (res.emailDelivery?.status === 'sent' && sendEmail) {
        setEmailWarning(
          `Resend API accepted email for ${res.emailDelivery.recipientEmail || 'student'}. Final delivery confirmation can be checked in the Resend Emails tab.`
        );
      } else if (res.storageWarning) {
        setEmailWarning(res.storageWarning);
      }

      try {
        await runSearch(selected.id);
      } catch {
        // Preserve success message even if post-issue refresh fails
      }

      onToast(
        `Special Award issued (${res.issuance.certificateCode}).`
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Issuance failed';
      setConfirmModal(null);
      setActionError(msg);
      onToast(msg);
    } finally {
      submitLockRef.current = false;
      setBusyAction(null);
    }
  };

  const openRevokeModal = () => {
    if (!selected?.activeCertificate || busyAction) return;
    setRevokeReason('');
    setRevokeError(null);
    setRevokeModalOpen(true);
  };

  const executeRevoke = async () => {
    if (!selected?.activeCertificate || submitLockRef.current) return;
    if (revokeReason.trim().length < 3) {
      setRevokeError('Enter a revocation reason (minimum 3 characters).');
      return;
    }
    submitLockRef.current = true;
    setBusyAction('revoke');
    setRevokeError(null);
    setActionError(null);

    try {
      const code = selected.activeCertificate.certificateCode;
      await adminFetch(`/api/admin/certificates/${code}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason.trim() }),
      });
      setRevokeModalOpen(false);
      setSuccessInfo(null);
      await runSearch(selected.id);
      onToast(`Certificate ${code} revoked and locked cleanly.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Revoke failed';
      setRevokeError(msg);
      setActionError(msg);
      onToast(msg);
    } finally {
      submitLockRef.current = false;
      setBusyAction(null);
    }
  };

  const handleResendCertificateEmail = async (force = false) => {
    if (!selected?.activeCertificate || busyAction) return;
    const code = selected.activeCertificate.certificateCode;
    setBusyAction('resend_email');
    setActionError(null);
    setEmailWarning(null);
    try {
      const res = await adminFetch<{
        certificateCode: string;
        duplicatePrevented: boolean;
        message: string;
        outbox: { status: string; lastError: string | null; providerMessageId: string | null };
      }>(`/api/admin/certificates/${encodeURIComponent(code)}/resend-email`, {
        method: 'POST',
        body: JSON.stringify({
          recipientEmail: selected.email || undefined,
          force,
        }),
      });
      if (res.outbox.status === 'failed' || res.outbox.status === 'disabled' || res.outbox.status === 'bounced') {
        setEmailWarning(res.outbox.lastError || res.message);
      } else {
        setEmailWarning(res.message);
      }
      onToast(res.message);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Resend certificate email failed';
      setActionError(msg);
      onToast(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCertificate = async (format: 'png' | 'pdf') => {
    if (!selected?.activeCertificate || busyAction) return;
    const code = selected.activeCertificate.certificateCode;
    setBusyAction('download');
    setActionError(null);
    try {
      const blob = await adminFetchBlob(
        `/api/v3/certificates/${encodeURIComponent(code)}/${format}`
      );
      downloadBlobSafely(blob, `${code}.${format}`);
      onToast(`Downloaded ${code}.${format}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Download failed';
      setActionError(msg);
      onToast(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const busy = busyAction !== null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#FFD343]/30 bg-[#101C30]/85 p-4 sm:p-5 space-y-4">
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

        <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search UUID, email, full name, or certificate name..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-9 pr-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] touch-manipulation rounded-xl bg-[#3776AB] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
          >
            {searching ? 'Searching...' : 'Search Student'}
          </button>
        </form>

        {searchError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{searchError}</span>
          </div>
        )}

        {searchRan && !searching && !searchError && matches.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-[#080F20]/70 p-3 text-xs text-slate-400">
            No matching student found. Try searching by full email, exact UUID, or leave blank and tap Search Student to list recent students.
          </div>
        )}

        {matches.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectStudent(m)}
                className={`min-h-[56px] touch-manipulation rounded-xl border p-3 text-left text-xs transition ${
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
          <div className="xl:col-span-5 space-y-4 rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 sm:p-5 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080F20] p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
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
              <p className="font-mono text-[10px] break-all text-slate-400">
                UUID: {selected.id}
              </p>
              <p className="text-slate-300 break-words">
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

              {selected.activeCertificate && (
                <div className="mt-2 flex flex-wrap gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDownloadCertificate('png')}
                    className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3 py-1.5 text-[11px] font-semibold text-[#38BDF8] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {busyAction === 'download' ? 'Preparing...' : 'Download PNG'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDownloadCertificate('pdf')}
                    className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-lg border border-[#FFD343]/40 bg-[#FFD343]/10 px-3 py-1.5 text-[11px] font-semibold text-[#FFD343] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResendCertificateEmail(false)}
                    className="inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 disabled:opacity-60"
                  >
                    {busyAction === 'resend_email' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    {busyAction === 'resend_email'
                      ? 'Sending Email...'
                      : 'Resend Certificate Email'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-slate-300">
                Course Selection
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#080F20] px-2.5 py-2 text-white"
                >
                  <option value="100-days-of-python">100 Days of Python</option>
                </select>
              </label>

              <div className="text-slate-300">
                <span className="block">Badge Tier</span>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {(['bronze', 'silver', 'gold', 'platinum'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setBadgeTier(tier)}
                      className={`min-h-[38px] touch-manipulation rounded-lg border px-2 py-1 text-[11px] font-bold uppercase transition ${
                        badgeTier === tier
                          ? 'border-[#FFD343] bg-[#FFD343]/20 text-[#FFD343]'
                          : 'border-white/15 bg-[#080F20] text-slate-300'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="block text-slate-300">
              Recipient Name on Certificate
              <input
                value={certNameOverride}
                onChange={(e) => setCertNameOverride(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-2 text-white"
              />
            </label>

            <label className="block text-slate-300">
              Distinct Achievement Classification Title
              <input
                value={awardTitle}
                onChange={(e) => setAwardTitle(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-2 text-white"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-slate-300">
                Award Custom Points (0 – 1000)
                <input
                  type="text"
                  inputMode="numeric"
                  value={awardedPointsInput}
                  onChange={(e) =>
                    setAwardedPointsInput(e.target.value.replace(/[^0-9]/g, ''))
                  }
                  onBlur={() => setAwardedPointsInput(String(parsedPoints))}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#080F20] px-3 py-2 text-white"
                />
              </label>
              <div className="text-slate-300">
                Issue Date (Auto)
                <div className="mt-1 min-h-[44px] flex items-center rounded-lg border border-white/10 bg-[#080F20] px-3 py-2 text-slate-400">
                  {new Date().toLocaleDateString('en-IN')} (Automatic)
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#080F20] p-3 space-y-2">
              <label className="flex min-h-[36px] touch-manipulation items-center gap-2 font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessmentApplicable}
                  onChange={(e) => setAssessmentApplicable(e.target.checked)}
                  className="h-4 w-4 accent-[#FFD343]"
                />
                Include Verified Manual Assessment Score (Uncheck if N/A)
              </label>
              {assessmentApplicable && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-slate-300">
                    Marks
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualMarksInput}
                      onChange={(e) =>
                        setManualMarksInput(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      onBlur={() => setManualMarksInput(String(parsedMarks))}
                      className="mt-1 min-h-[40px] w-full rounded border border-white/15 bg-[#101C30] px-2 py-1 text-white"
                    />
                  </label>
                  <label className="text-slate-300">
                    Max Marks
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualMaxInput}
                      onChange={(e) =>
                        setManualMaxInput(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      onBlur={() => setManualMaxInput(String(parsedMax))}
                      className="mt-1 min-h-[40px] w-full rounded border border-white/15 bg-[#101C30] px-2 py-1 text-white"
                    />
                  </label>
                  <div className="text-slate-300">
                    Percentage
                    <div className="mt-1 min-h-[40px] flex items-center rounded bg-[#101C30] px-2 py-1 font-bold text-[#FFD343]">
                      {computedPct}%
                    </div>
                  </div>
                </div>
              )}
            </div>

            <label className="block text-slate-300">
              <span>
                Private Administrative Reason{' '}
                <span className="text-[#FFD343]">(Required, min 5 chars)</span>
              </span>
              <textarea
                rows={2}
                value={internalReason}
                onChange={(e) => {
                  setInternalReason(e.target.value);
                  if (actionError) setActionError(null);
                }}
                placeholder="Reason for manual special achievement issuance..."
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#080F20] p-2.5 text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>

            <label className="flex min-h-[36px] touch-manipulation items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="h-4 w-4 accent-[#38BDF8]"
              />
              Queue Certificate &amp; Official Record PDF via Resend Email
              {sendEmail && !selected.email && (
                <span className="text-[10px] text-amber-300">(No email on file)</span>
              )}
            </label>

            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-100"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{actionError}</span>
              </div>
            )}

            {successInfo && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3 text-xs text-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                <div>
                  <p className="font-bold">Certificate Issued Successfully</p>
                  <p className="mt-0.5">{successInfo.message}</p>
                </div>
              </div>
            )}

            {emailWarning && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-xs text-amber-100"
              >
                <MailWarning className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <div>
                  <p className="font-bold">Email / Storage Notice (Certificate Preserved)</p>
                  <p className="mt-0.5">{emailWarning}</p>
                </div>
              </div>
            )}

            <div className="relative z-10 flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-4 py-2 font-semibold text-[#38BDF8] disabled:opacity-60"
              >
                {busyAction === 'preview' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                {busyAction === 'preview' ? 'Rendering...' : 'Preview Certificate'}
              </button>

              {!selected.activeCertificate ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openIssueConfirmation('issue')}
                  className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 font-bold text-[#080F20] disabled:opacity-60"
                >
                  {busyAction === 'issue' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Award className="h-4 w-4" />
                  )}
                  {busyAction === 'issue'
                    ? 'Issuing...'
                    : 'Confirm & Issue Certificate'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openIssueConfirmation('reissue')}
                    className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 font-bold text-[#080F20] disabled:opacity-60"
                  >
                    {busyAction === 'issue' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    {busyAction === 'issue'
                      ? 'Reissuing...'
                      : 'Reissue / Correct'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openRevokeModal}
                    className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2 font-semibold text-rose-200 disabled:opacity-60"
                  >
                    <Ban className="h-4 w-4" /> Revoke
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
              <div className="py-16 sm:py-24 text-center text-xs text-slate-400">
                Configure awarded points, badge tier, and classification on the left, then tap{' '}
                <strong className="text-white">Preview Certificate</strong> to verify layout before issuing.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Accessible In-App Confirmation Modal (Replaces browser-blocked mobile window.confirm) */}
      {confirmModal && selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-cert-confirm-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto backdrop-blur-sm"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#FFD343]/40 bg-[#0E1930] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4
                id="manual-cert-confirm-title"
                className="text-base font-bold text-white flex items-center gap-2"
              >
                <Award className="h-5 w-5 text-[#FFD343]" />
                {confirmModal.mode === 'reissue'
                  ? 'Confirm Certificate Reissue'
                  : 'Confirm Certificate Issuance'}
              </h4>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmModal(null)}
                aria-label="Close confirmation dialog"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#080F20] p-3 text-xs space-y-1 text-slate-300">
              <p>
                Student:{' '}
                <strong className="text-white">
                  {certNameOverride.trim() || selected.displayName}
                </strong>
              </p>
              <p>
                Badge &amp; Points:{' '}
                <strong className="text-[#FFD343]">
                  {badgeTier.toUpperCase()} • {parsedPoints}/1000 pts
                </strong>
              </p>
              <p>
                Assessment:{' '}
                <strong>
                  {assessmentApplicable
                    ? `${parsedMarks}/${parsedMax} (${computedPct}%)`
                    : 'N/A (Special Achievement Award)'}
                </strong>
              </p>
              {confirmModal.mode === 'reissue' && selected.activeCertificate && (
                <p className="text-amber-300 pt-1">
                  This will supersede existing active certificate{' '}
                  {selected.activeCertificate.certificateCode}.
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmModal(null)}
                className="min-h-[44px] touch-manipulation rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={executeConfirmIssue}
                className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-5 py-2 text-xs font-bold text-[#080F20] disabled:opacity-60"
              >
                {busyAction === 'issue' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {busyAction === 'issue' ? 'Issuing Certificate...' : 'Confirm & Issue Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accessible In-App Revoke Modal (Replaces mobile-unfriendly window.prompt) */}
      {revokeModalOpen && selected?.activeCertificate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-cert-revoke-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto backdrop-blur-sm"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-rose-500/40 bg-[#0E1930] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4
                id="manual-cert-revoke-title"
                className="text-base font-bold text-rose-200 flex items-center gap-2"
              >
                <Ban className="h-5 w-5 text-rose-400" />
                Revoke {selected.activeCertificate.certificateCode}
              </h4>
              <button
                type="button"
                disabled={busy}
                onClick={() => setRevokeModalOpen(false)}
                aria-label="Close revoke dialog"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white/10 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-xs text-slate-300">
              Confidential Revocation Reason (Audit Log)
              <textarea
                rows={3}
                value={revokeReason}
                onChange={(e) => {
                  setRevokeReason(e.target.value);
                  if (revokeError) setRevokeError(null);
                }}
                placeholder="Enter reason for revoking this certificate (min 3 characters)..."
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-xs text-white focus:border-rose-400 focus:outline-none"
              />
            </label>

            {revokeError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-2.5 text-xs text-rose-100"
              >
                {revokeError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setRevokeModalOpen(false)}
                className="min-h-[44px] touch-manipulation rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={executeRevoke}
                className="inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {busyAction === 'revoke' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                {busyAction === 'revoke' ? 'Revoking...' : 'Confirm Revocation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
