import { useEffect, useState } from 'react';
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
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [mediaAssets, setMediaAssets] = useState<Array<Record<string, unknown>>>([]);
  const [announcements, setAnnouncements] = useState<Array<Record<string, unknown>>>([]);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);

  const load = async () => {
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
      const [t, o] = await Promise.all([
        adminFetch<{ templates: Array<Record<string, unknown>> }>('/api/admin/emails/templates'),
        adminFetch<{ outbox: Array<Record<string, unknown>> }>('/api/admin/emails/outbox'),
      ]);
      setTemplates(t.templates);
      setOutbox(o.outbox);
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
  };

  useEffect(() => {
    load().catch((e) => onToast(e.message));
  }, [tab]);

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
    return (
      <div className="space-y-5">
        <h2 className="text-xl font-bold text-white">
          Email Management (Resend Templates & Outbox)
        </h2>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
          <Mail className="h-4 w-4 text-[#FFD343]" />
          <input
            type="email"
            value={testEmailAddr}
            onChange={(e) => setTestEmailAddr(e.target.value)}
            placeholder="recipient@example.com for test email"
            className="flex-1 min-w-[220px] rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await adminFetch<{ status: string }>(
                  '/api/admin/emails/test',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      recipientEmail: testEmailAddr,
                      templateId: 'welcome',
                    }),
                  }
                );
                await load();
                onToast(`Test email status: ${res.status}`);
              } catch (e) {
                onToast(e instanceof Error ? e.message : 'Test send failed');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 py-2 text-xs font-bold text-[#080F20]"
          >
            <Send className="h-3.5 w-3.5" /> Send Test Email
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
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

          <div className="space-y-2 rounded-2xl border border-white/10 bg-[#101C30]/80 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
              Outbox & Delivery Queue ({outbox.length})
            </h3>
            {outbox.length === 0 ? (
              <p className="text-xs text-slate-400">No emails queued yet.</p>
            ) : (
              outbox.map((e) => (
                <div
                  key={String(e.id)}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080F20] p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {String(e.recipientEmail)} — {String(e.status)}
                    </p>
                    <p className="truncate text-slate-400">{String(e.subject)}</p>
                  </div>
                  {(e.status === 'failed' || e.status === 'disabled') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch(`/api/admin/emails/outbox/${e.id}/retry`, {
                          method: 'POST',
                        });
                        await load();
                        onToast('Retry attempted.');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-sky-300"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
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
