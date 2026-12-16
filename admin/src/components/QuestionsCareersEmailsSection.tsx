import { useCallback, useEffect, useState } from 'react';
import { Mail, Megaphone, Plus, RefreshCw, Send, Upload } from 'lucide-react';
import { adminFetch, uploadFileViaSignedUrl } from '../lib/adminApi';

export function QuestionsCareersEmailsSection({
  tab,
  onToast,
}: {
  tab: 'questions' | 'careers' | 'emails' | 'media' | 'announcements' | 'settings' | 'logs';
  onToast: (msg: string) => void;
}) {
  const [questions, setQuestions] = useState<Array<Record<string, unknown>>>([]);
  const [bulkJson, setBulkJson] = useState('');
  const [companies, setCompanies] = useState<Array<Record<string, unknown>>>([]);
  const [opportunities, setOpportunities] = useState<Array<Record<string, unknown>>>([]);
  const [templates, setTemplates] = useState<Array<Record<string, unknown>>>([]);
  const [outbox, setOutbox] = useState<Array<Record<string, unknown>>>([]);
  const [deliveryLogs, setDeliveryLogs] = useState<Array<Record<string, unknown>>>([]);
  const [emailConfig, setEmailConfig] = useState<Record<string, unknown> | null>(null);
  const [emailBusyId, setEmailBusyId] = useState<string | null>(null);
  const [emailActionMsg, setEmailActionMsg] = useState<string | null>(null);
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [mediaAssets, setMediaAssets] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<Array<Record<string, unknown>>>([]);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);

  const load = useCallback(async () => {
    if (tab === 'questions') {
      const res = await adminFetch<{ questions: Array<Record<string, unknown>> }>('/api/admin/questions');
      setQuestions(res.questions);
    } else if (tab === 'careers') {
      const [c, o] = await Promise.all([
        adminFetch<{ companies: Array<Record<string, unknown>> }>('/api/admin/companies'),
        adminFetch<{ opportunities: Array<Record<string, unknown>> }>('/api/admin/opportunities'),
      ]);
      setCompanies(c.companies);
      setOpportunities(o.opportunities);
    } else if (tab === 'emails') {
      const [t, o, cfg] = await Promise.all([
        adminFetch<{ templates: Array<Record<string, unknown>> }>('/api/admin/emails/templates'),
        adminFetch<{
          outbox: Array<Record<string, unknown>>;
          deliveryLogs?: Array<Record<string, unknown>>;
        }>('/api/admin/emails/outbox'),
        adminFetch<Record<string, unknown>>('/api/admin/emails/config-status').catch(() => null),
      ]);
      setTemplates(t.templates);
      setOutbox(o.outbox);
      setDeliveryLogs(o.deliveryLogs ?? []);
      setEmailConfig(cfg);
    } else if (tab === 'media') {
      const res = await adminFetch<{ assets: Array<Record<string, unknown>> }>('/api/admin/media');
      setMediaAssets(res.assets);
    } else if (tab === 'announcements') {
      const res = await adminFetch<{ announcements: Array<Record<string, unknown>> }>('/api/admin/announcements');
      setAnnouncements(res.announcements);
    } else if (tab === 'settings') {
      setSettings(await adminFetch<Record<string, unknown>>('/api/admin/settings'));
    } else if (tab === 'logs') {
      const res = await adminFetch<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs');
      setLogs(res.logs);
    }
  }, [tab]);

  useEffect(() => {
    load().catch((e) => onToast(e.message));
  }, [load, onToast]);

  if (tab === 'questions') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-white">
            Question Bank ({questions.length} loaded)
          </h2>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
            Bulk JSON Import (Up to 200 validated questions)
          </h3>
          <textarea
            rows={4}
            value={bulkJson}
            onChange={(e) => setBulkJson(e.target.value)}
            placeholder='[{"dayNumber":1,"conceptId":"py-intro","questionType":"true_false","difficulty":"beginner","questionText":"Python is dynamically typed.","options":[{"id":"t","text":"True"},{"id":"f","text":"False"}],"correctOptionIds":["t"],"explanationEnglish":"Yes","explanationTenglish":"Avunu","publicationStatus":"published"}]'
            className="w-full rounded-xl border border-white/15 bg-[#080F20] p-3 font-mono text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                const parsed = JSON.parse(bulkJson);
                const res = await adminFetch<{ importedCount: number }>(
                  '/api/admin/questions/bulk-import',
                  {
                    method: 'POST',
                    body: JSON.stringify({ questions: parsed }),
                  }
                );
                setBulkJson('');
                await load();
                onToast(`Imported ${res.importedCount} question(s).`);
              } catch (e) {
                onToast(e instanceof Error ? e.message : 'Invalid JSON');
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]"
          >
            <Plus className="h-4 w-4" /> Import JSON Batch
          </button>
        </div>

        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {questions.slice(0, 60).map((q) => (
            <div
              key={String(q.id)}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#101C30]/70 px-4 py-3 text-xs"
            >
              <div>
                <span className="font-mono text-[#38BDF8]">
                  Day {String(q.dayNumber).padStart(2, '0')}
                </span>{' '}
                • <span className="uppercase text-[#FFD343]">{String(q.questionType)}</span>{' '}
                • <span className="text-slate-400">{String(q.difficulty)}</span>
                <p className="mt-1 text-white">{String(q.questionText)}</p>
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px]">
                {String(q.publicationStatus)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'careers') {
    return (
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-white">
          Companies ({companies.length}) & Opportunities ({opportunities.length})
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
              Partner Companies
            </h3>
            {companies.map((c) => (
              <div
                key={String(c.id || c.slug)}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080F20] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-white">{String(c.name)}</span>
                <span className="text-slate-400">{String(c.industry || '')}</span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
              Active & Listed Opportunities
            </h3>
            {opportunities.slice(0, 20).map((o) => (
              <div
                key={String(o.id || o.slug)}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080F20] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-white">{String(o.role)}</span>
                <span className="text-slate-400">{String(o.opportunity_type || o.opportunityType || '')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'emails') {
    const formatStatusLabel = (status: string) => {
      switch (status) {
        case 'delivered':
          return { text: 'Confirmed Delivered', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' };
        case 'sent':
          return { text: 'Accepted by Resend (Not Yet Confirmed Delivered)', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/30' };
        case 'bounced':
          return { text: 'Bounced', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/30' };
        case 'failed':
          return { text: 'Failed', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/30' };
        case 'disabled':
          return { text: 'Disabled', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/30' };
        default:
          return { text: status || 'queued', cls: 'bg-white/10 text-slate-300 border-white/15' };
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-white">
            Email Management (Resend Templates, Outbox &amp; Delivery Logs)
          </h2>
          <button
            type="button"
            onClick={() => load().catch((e) => onToast(e.message))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Outbox
          </button>
        </div>

        {emailConfig && (
          <div
            className={`rounded-2xl border p-4 text-xs space-y-2 ${
              emailConfig.senderDomainVerified && emailConfig.emailEnabled
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm text-white">
                Resend Sender &amp; Configuration Diagnostics
              </strong>
              <span className="rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-[11px]">
                EMAIL_ENABLED: {String(Boolean(emailConfig.emailEnabled))} • API Key:{' '}
                {emailConfig.resendApiKeyConfigured ? `Set (${String(emailConfig.keyScope || 'unknown')})` : 'Missing'}
              </span>
            </div>
            <p className="text-slate-200">
              <strong>From:</strong> {String(emailConfig.emailFrom)} •{' '}
              <strong>Reply-To:</strong> {String(emailConfig.emailReplyTo)} •{' '}
              <strong>Webhook Secret:</strong>{' '}
              {emailConfig.webhookSecretConfigured ? 'Configured' : 'Not Configured'}
            </p>
            <p className="font-medium text-amber-200">
              {String(emailConfig.diagnosis || '')}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
          <Mail className="h-4 w-4 text-[#FFD343]" />
          <input
            type="email"
            value={testEmailAddr}
            onChange={(e) => setTestEmailAddr(e.target.value)}
            placeholder="recipient@example.com for test email"
            className="flex-1 min-w-[220px] min-h-[42px] rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              setEmailActionMsg(null);
              try {
                const res = await adminFetch<{
                  status: string;
                  lastError?: string | null;
                  providerMessageId?: string | null;
                }>('/api/admin/emails/test', {
                  method: 'POST',
                  body: JSON.stringify({
                    recipientEmail: testEmailAddr,
                    templateId: 'welcome',
                  }),
                });
                await load();
                const summary = res.lastError
                  ? `Test email ${res.status}: ${res.lastError}`
                  : `Test email status: ${res.status}${res.providerMessageId ? ` (ID: ${res.providerMessageId})` : ''}`;
                setEmailActionMsg(summary);
                onToast(summary);
              } catch (e) {
                const msg = e instanceof Error ? e.message : 'Test send failed';
                setEmailActionMsg(msg);
                onToast(msg);
              }
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]"
          >
            <Send className="h-3.5 w-3.5" /> Send Test Email
          </button>
        </div>

        {emailActionMsg && (
          <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-xs text-sky-100">
            {emailActionMsg}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
              Email Templates ({templates.length})
            </h3>
            {templates.map((t) => (
              <div
                key={String(t.id)}
                className="rounded-xl border border-white/10 bg-[#080F20] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{String(t.name)}</span>
                  <span className="text-[#FFD343]">{String(t.id)}</span>
                </div>
                <p className="text-slate-400">Subject: {String(t.subject)}</p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
              Outbox &amp; Real Provider Responses ({outbox.length})
            </h3>
            {outbox.length === 0 ? (
              <p className="text-xs text-slate-400">No emails queued yet.</p>
            ) : (
              outbox.map((e) => {
                const badge = formatStatusLabel(String(e.status));
                const id = String(e.id);
                const payloadObj = (e.payload ?? {}) as Record<string, unknown>;
                const certCode = payloadObj.certificateCode
                  ? String(payloadObj.certificateCode)
                  : null;
                const provResp = e.providerResponse as Record<string, unknown> | undefined;
                return (
                  <div
                    key={id}
                    className="rounded-xl border border-white/10 bg-[#080F20] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white break-all">
                          {String(e.recipientEmail)}
                        </p>
                        <p className="text-slate-300 mt-0.5">{String(e.subject)}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Template: {String(e.templateId || 'custom')} • Attempts:{' '}
                          {String(e.attempts ?? 0)}
                          {certCode ? ` • Cert: ${certCode}` : ''}
                          {e.providerMessageId
                            ? ` • Resend ID: ${String(e.providerMessageId)}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                      >
                        {badge.text}
                      </span>
                    </div>

                    {Boolean(e.lastError) && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-2 text-[11px] text-rose-200">
                        <strong>Provider Error:</strong> {String(e.lastError)}
                      </div>
                    )}

                    {provResp && Object.keys(provResp).length > 0 && (
                      <pre className="overflow-x-auto rounded-lg bg-black/30 p-2 font-mono text-[10px] text-slate-300">
                        {JSON.stringify(provResp, null, 2)}
                      </pre>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {(e.status === 'failed' ||
                        e.status === 'disabled' ||
                        e.status === 'bounced' ||
                        e.status === 'queued') && (
                        <button
                          type="button"
                          disabled={emailBusyId === id}
                          onClick={async () => {
                            setEmailBusyId(id);
                            setEmailActionMsg(null);
                            try {
                              const updated = await adminFetch<{
                                status: string;
                                lastError?: string | null;
                              }>(`/api/admin/emails/outbox/${id}/retry`, {
                                method: 'POST',
                                body: JSON.stringify({ force: false }),
                              });
                              await load();
                              const msg = updated.lastError
                                ? `Retry status (${updated.status}): ${updated.lastError}`
                                : `Retry status: ${updated.status}`;
                              setEmailActionMsg(msg);
                              onToast(msg);
                            } catch (err) {
                              const msg = err instanceof Error ? err.message : 'Retry failed';
                              setEmailActionMsg(msg);
                              onToast(msg);
                            } finally {
                              setEmailBusyId(null);
                            }
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#FFD343]/40 bg-[#FFD343]/15 px-3 py-1 font-semibold text-[#FFD343] disabled:opacity-60"
                        >
                          <RefreshCw className="h-3 w-3" />
                          {certCode ? 'Resend Certificate Email' : 'Retry'}
                        </button>
                      )}

                      {Boolean(e.providerMessageId) && (
                        <button
                          type="button"
                          disabled={emailBusyId === id}
                          onClick={async () => {
                            setEmailBusyId(id);
                            try {
                              const res = await adminFetch<{
                                lastEvent: string;
                                outbox: { status: string; lastError?: string | null };
                              }>(`/api/admin/emails/outbox/${id}/sync-status`, {
                                method: 'POST',
                              });
                              await load();
                              const msg = `Resend event: ${res.lastEvent} (status: ${res.outbox.status})`;
                              setEmailActionMsg(msg);
                              onToast(msg);
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Status sync failed');
                            } finally {
                              setEmailBusyId(null);
                            }
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-1 font-semibold text-sky-300 disabled:opacity-60"
                        >
                          Sync Provider Status
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Email Delivery Event Logs ({deliveryLogs.length})
          </h3>
          {deliveryLogs.length === 0 ? (
            <p className="text-xs text-slate-400">
              No delivery event logs recorded yet. Send, retry, or sync an email to inspect live provider telemetry.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {deliveryLogs.slice(0, 30).map((log) => (
                <div
                  key={String(log.id)}
                  className="rounded-lg border border-white/10 bg-[#080F20] px-3 py-2 text-[11px] flex flex-wrap justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-[#38BDF8]">
                      {String(log.eventType)}
                    </span>{' '}
                    <span className="text-slate-400">
                      • Outbox: {String(log.outboxId || 'n/a')}
                    </span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(String(log.createdAt)).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'media') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">
            Media Library ({mediaAssets.length})
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]">
            <Upload className="h-4 w-4" /> Upload Asset
            <input
              type="file"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  await uploadFileViaSignedUrl({
                    bucket: 'notes-assets',
                    storagePath: `library/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`,
                    file,
                    folder: 'library',
                  });
                  await load();
                  onToast('Asset uploaded to Supabase Storage.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Upload failed');
                }
              }}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mediaAssets.map((m) => (
            <div
              key={String(m.id)}
              className="rounded-xl border border-white/10 bg-[#101C30]/80 p-3 text-xs space-y-2"
            >
              <p className="truncate font-semibold text-white">{String(m.fileName)}</p>
              <p className="text-slate-400">
                {String(m.bucket)}/{String(m.folder)}
              </p>
              <input
                readOnly
                value={String(m.publicUrl)}
                onClick={(e) => e.currentTarget.select()}
                className="w-full rounded bg-[#080F20] px-2 py-1 font-mono text-[11px] text-[#38BDF8]"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'announcements') {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white">Announcements</h2>
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
          <input
            value={newAnnTitle}
            onChange={(e) => setNewAnnTitle(e.target.value)}
            placeholder="Announcement title"
            className="w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <textarea
            rows={2}
            value={newAnnBody}
            onChange={(e) => setNewAnnBody(e.target.value)}
            placeholder="Announcement body"
            className="w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              await adminFetch('/api/admin/announcements', {
                method: 'POST',
                body: JSON.stringify({
                  title: newAnnTitle,
                  body: newAnnBody,
                  placement: 'homepage',
                  isActive: true,
                }),
              });
              setNewAnnTitle('');
              setNewAnnBody('');
              await load();
              onToast('Announcement published.');
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]"
          >
            <Megaphone className="h-4 w-4" /> Publish Homepage Banner
          </button>
        </div>
        <div className="space-y-2">
          {announcements.map((a) => (
            <div
              key={String(a.id)}
              className="rounded-xl border border-white/10 bg-[#101C30]/70 p-3 text-xs"
            >
              <div className="font-bold text-white">{String(a.title)}</div>
              <p className="text-slate-300 mt-0.5">{String(a.body)}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'settings') {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white">Global Platform Settings</h2>
        <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 font-mono text-xs text-sky-200">
          {JSON.stringify(settings, null, 2)}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-white">Immutable Super Admin Audit Logs</h2>
      <div className="space-y-2 max-h-[540px] overflow-y-auto">
        {logs.map((l) => (
          <div
            key={String(l.id)}
            className="rounded-xl border border-white/10 bg-[#101C30]/70 px-4 py-2.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#FFD343]">{String(l.action)}</span>
              <span className="text-slate-400">
                {new Date(String(l.createdAt)).toLocaleString()}
              </span>
            </div>
            <p className="mt-0.5 text-slate-300">
              {String(l.targetTable)} → {String(l.targetId)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
