import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Eye, Mail, RefreshCw, Search, Send, X } from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import { formatIstDateTime } from '../utils/cmsHelpers';
import { StatusBadge } from './common/CmsPrimitives';
import type { AdminEmailOutboxRecord, AdminEmailTemplate } from '../types/cms';

export function EmailsManagerSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [templates, setTemplates] = useState<AdminEmailTemplate[]>([]);
  const [outbox, setOutbox] = useState<AdminEmailOutboxRecord[]>([]);
  const [diag, setDiag] = useState<{
    emailEnabled?: boolean;
    hasResendApiKey?: boolean;
    fromAddress?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Template Editor
  const [editingTpl, setEditingTpl] = useState<AdminEmailTemplate | null>(null);
  const [tplSubject, setTplSubject] = useState('');
  const [tplHtml, setTplHtml] = useState('');
  const [tplEnabled, setTplEnabled] = useState(true);
  const [savingTpl, setSavingTpl] = useState(false);

  // Test Email
  const [testEmail, setTestEmail] = useState('');
  const [testTplId, setTestTplId] = useState('certificate_issued');
  const [sendingTest, setSendingTest] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, outRes, diagRes] = await Promise.all([
        adminFetch<{ templates: AdminEmailTemplate[] }>('/api/admin/emails/templates'),
        adminFetch<{ outbox: AdminEmailOutboxRecord[] }>('/api/admin/emails/outbox'),
        adminFetch<{ emailEnabled?: boolean; hasResendApiKey?: boolean; fromAddress?: string }>(
          '/api/admin/emails/config-status'
        ).catch(() => null),
      ]);
      setTemplates(tplRes.templates);
      setOutbox(outRes.outbox);
      setDiag(diagRes);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load email center');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    setSavingTpl(true);
    try {
      await adminFetch(`/api/admin/emails/templates/${editingTpl.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          subject: tplSubject,
          htmlBody: tplHtml,
          isEnabled: tplEnabled,
        }),
      });
      setEditingTpl(null);
      onToast('Email template updated');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save template');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSendTest = async (e: FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    try {
      const res = await adminFetch<AdminEmailOutboxRecord>('/api/admin/emails/test', {
        method: 'POST',
        body: JSON.stringify({ recipientEmail: testEmail, templateId: testTplId }),
      });
      onToast(`Test email status: ${res.status}${res.lastError ? ` — ${res.lastError}` : ''}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Test send failed');
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetry = async (id: string) => {
    try {
      const updated = await adminFetch<AdminEmailOutboxRecord>(
        `/api/admin/emails/outbox/${id}/retry`,
        { method: 'POST', body: JSON.stringify({ force: true }) }
      );
      onToast(`Retry result: ${updated.status}${updated.lastError ? ` — ${updated.lastError}` : ''}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Retry failed');
    }
  };

  const handleSyncStatus = async (id: string) => {
    try {
      const res = await adminFetch<{ lastEvent: string }>(
        `/api/admin/emails/outbox/${id}/sync-status`,
        { method: 'POST' }
      );
      onToast(`Provider status synced: ${res.lastEvent}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const filteredOutbox = outbox.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    if (q.trim()) {
      const hay = `${o.recipientEmail} ${o.subject} ${o.templateId ?? ''}`.toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Diagnostics & Test Dispatch */}
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Resend Email Studio &amp; Outbox</h2>
            <p className="text-xs text-slate-400">
              Sender: {diag?.fromAddress || 'Not configured'} • Key:{' '}
              {diag?.hasResendApiKey ? 'Configured' : 'Missing'} • Delivery:{' '}
              {diag?.emailEnabled ? 'Enabled' : 'Disabled'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <form onSubmit={handleSendTest} className="grid gap-2 sm:grid-cols-3 pt-1">
          <input
            type="email"
            required
            placeholder="Send test email to..."
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          />
          <select
            value={testTplId}
            onChange={(e) => setTestTplId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={sendingTest}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3776AB] px-4 text-xs font-bold text-white"
          >
            <Send className="h-3.5 w-3.5" />
            {sendingTest ? 'Sending...' : 'Send Test Email'}
          </button>
        </form>
      </div>

      {/* Templates */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Editable Transactional Templates</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl border border-white/10 bg-[#080F20] p-3.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">{tpl.name}</p>
                  <StatusBadge status={tpl.isEnabled ? 'published' : 'draft'} />
                </div>
                <p className="mt-1 text-[11px] text-[#38BDF8] truncate">{tpl.subject}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTpl(tpl);
                  setTplSubject(tpl.subject);
                  setTplHtml(tpl.htmlBody);
                  setTplEnabled(tpl.isEnabled);
                }}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#101C30] text-xs font-semibold text-white"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit &amp; Preview Template
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Outbox */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-bold text-white">
            Email Outbox ({filteredOutbox.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search recipient or subject..."
                className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-8 pr-3 text-xs text-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            >
              <option value="">All Statuses</option>
              <option value="delivered">Delivered</option>
              <option value="sent">Accepted / Sent</option>
              <option value="queued">Queued</option>
              <option value="failed">Failed</option>
              <option value="bounced">Bounced</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredOutbox.slice(0, 40).map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl border border-white/10 bg-[#080F20] p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <span className="truncate text-xs font-bold text-white">
                    {entry.recipientEmail}
                  </span>
                </div>
                <StatusBadge status={entry.status} />
              </div>
              <p className="text-xs text-slate-300">{entry.subject}</p>
              {entry.lastError && (
                <p className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2 text-[11px] text-rose-200">
                  Provider Response: {entry.lastError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  Attempts: {entry.attempts} • {formatIstDateTime(entry.createdAt)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRetry(entry.id)}
                    className="min-h-[36px] rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 text-xs font-semibold text-[#FFD343]"
                  >
                    Retry
                  </button>
                  {entry.providerMessageId && (
                    <button
                      type="button"
                      onClick={() => void handleSyncStatus(entry.id)}
                      className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs text-slate-200"
                    >
                      Sync Resend
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Template Edit Modal */}
      {editingTpl && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveTemplate}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#101C30]"
          >
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h3 className="text-base font-bold text-white">
                Edit Template: {editingTpl.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <p className="text-[11px] text-slate-400">
                Supported placeholders: <code>{'{{name}}'}</code>, <code>{'{{tier}}'}</code>,{' '}
                <code>{'{{certificateCode}}'}</code>, <code>{'{{points}}'}</code>,{' '}
                <code>{'{{verifyUrl}}'}</code>
              </p>

              <label className="block text-xs text-slate-300">
                Email Subject
                <input
                  type="text"
                  required
                  value={tplSubject}
                  onChange={(e) => setTplSubject(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                />
              </label>

              <label className="block text-xs text-slate-300">
                HTML Body
                <textarea
                  rows={8}
                  required
                  value={tplHtml}
                  onChange={(e) => setTplHtml(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 font-mono text-xs text-sky-200"
                />
              </label>

              <label className="inline-flex min-h-[40px] items-center gap-2 text-xs text-white">
                <input
                  type="checkbox"
                  checked={tplEnabled}
                  onChange={(e) => setTplEnabled(e.target.checked)}
                  className="h-5 w-5"
                />
                Template Enabled
              </label>

              <div className="rounded-2xl border border-white/15 bg-white p-3 text-slate-900">
                <p className="mb-2 flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Eye className="h-3.5 w-3.5" /> Live HTML Preview (Sandboxed)
                </p>
                <iframe
                  sandbox=""
                  title="Email template preview"
                  srcDoc={tplHtml
                    .replace(/\{\{name\}\}/g, 'Kota Naveen Kumar')
                    .replace(/\{\{tier\}\}/g, 'GOLD')
                    .replace(/\{\{certificateCode\}\}/g, 'PM-2026-0001')
                    .replace(/\{\{points\}\}/g, '880')}
                  className="h-44 w-full rounded-lg border border-slate-200 bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 p-4 pb-safe">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTpl}
                className="min-h-[44px] rounded-xl bg-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
              >
                {savingTpl ? 'Saving...' : 'Save Template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
