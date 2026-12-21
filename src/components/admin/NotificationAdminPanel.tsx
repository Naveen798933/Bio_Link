import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/apiClient';
import { DEFAULT_PUBLIC_SETTINGS } from '../../hooks/useLiveContent';
import type { PublicAnnouncement, PublicSiteSettings } from '../../types/content';
import { safeNotificationHref } from '../../utils/smartNotifications';

type NotificationSettings = Pick<PublicSiteSettings, 'smartNotificationsEnabled' | 'welcomePopupEnabled' | 'jobAlertsEnabled' | 'announcementAlertsEnabled' | 'notificationAudience' | 'notificationPopupDelaySeconds'>;

function pickSettings(raw: Record<string, unknown>): NotificationSettings {
  const value = raw.website_cms && typeof raw.website_cms === 'object' ? raw.website_cms as Partial<NotificationSettings> : {};
  return {
    smartNotificationsEnabled: value.smartNotificationsEnabled !== false,
    welcomePopupEnabled: value.welcomePopupEnabled !== false,
    jobAlertsEnabled: value.jobAlertsEnabled !== false,
    announcementAlertsEnabled: value.announcementAlertsEnabled !== false,
    notificationAudience: value.notificationAudience === 'guests' || value.notificationAudience === 'members' ? value.notificationAudience : 'all',
    notificationPopupDelaySeconds: Math.max(15, Math.min(60, Number(value.notificationPopupDelaySeconds) || DEFAULT_PUBLIC_SETTINGS.notificationPopupDelaySeconds)),
  };
}

const field = 'mt-1 w-full min-h-11 rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white';
const primary = 'min-h-11 rounded-xl bg-[#FFD343] px-4 py-2 text-sm font-bold text-[#080F20] disabled:opacity-50';
const secondary = 'min-h-10 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50';
const defaultForm = { title: '', body: '', ctaLabel: '', ctaUrl: '', startsAt: '', endsAt: '', placement: 'global' as PublicAnnouncement['placement'], priority: 10 };
function dateToInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() + 19_800_000).toISOString().slice(0,16) : '';
}
function toIso(value: string) {
  return value ? new Date(value + ':00+05:30').toISOString() : null;
}

export function NotificationAdminPanel() {
  const [expanded, setExpanded] = useState(false);
  return <section className="rounded-2xl border border-sky-400/25 bg-[#101C30] p-4">
    <button className="flex w-full min-h-11 items-center justify-between gap-3 text-left" type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
      <div><h2 className="text-lg font-bold text-white">Smart notifications</h2><p className="text-xs text-slate-400">Manage registration suggestions, job alerts and custom notices.</p></div>
      <span className="shrink-0 text-sm font-semibold text-sky-300">{expanded ? 'Hide −' : 'Manage +'}</span>
    </button>
    {expanded && <NotificationAdminEditor />}
  </section>;
}

// This editor is mounted only after the existing super-admin analytics API succeeds.
// All reads and writes use the existing server-side super_admin role guard.
function NotificationAdminEditor() {
  const client = useQueryClient();
  const [draft, setDraft] = useState<NotificationSettings | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const query = useQuery({
    queryKey: ['admin', 'notification-controls'], retry: false, gcTime: 0,
    queryFn: async () => {
      const [raw, announcementResponse] = await Promise.all([
        apiRequest<Record<string, unknown>>('/api/admin/settings', {cache:'no-store'}),
        apiRequest<{ announcements: PublicAnnouncement[] }>('/api/admin/announcements', {cache:'no-store'}),
      ]);
      return { settings: pickSettings(raw), announcements: announcementResponse.announcements ?? [] };
    },
  });
  const settings = draft ?? query.data?.settings;
  const toggleFields = [
    ['smartNotificationsEnabled','Notification center & pop-ups'],
    ['welcomePopupEnabled','Welcome / registration suggestion'],
    ['jobAlertsEnabled','Automatic new job alerts'],
    ['announcementAlertsEnabled','Custom announcement alerts'],
  ] as const;
  async function perform(action: () => Promise<void>, success: string) {
    setWorking(true); setError(''); setMessage('');
    try {
      await action(); setMessage(success);
      await client.invalidateQueries({queryKey:['admin','notification-controls']});
      await client.invalidateQueries({queryKey:['cms','settings']});
      await client.invalidateQueries({queryKey:['cms','announcements']});
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save. Please retry.'); }
    finally { setWorking(false); }
  }
  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    await perform(async () => {
      // Read latest CMS before merging these six keys so other branding/settings survive.
      const raw = await apiRequest<Record<string, unknown>>('/api/admin/settings',{cache:'no-store'});
      const previous = raw.website_cms && typeof raw.website_cms === 'object' ? raw.website_cms : {};
      await apiRequest('/api/admin/settings',{method:'PATCH',body:JSON.stringify({website_cms:{...previous,...settings}})});
      setDraft(null);
    }, 'Notification settings saved.');
  }
  async function saveAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (form.ctaUrl && !safeNotificationHref(form.ctaUrl)) { setError('Choose a safe internal path or HTTPS URL.'); return; }
    await perform(async () => {
      const startsAt = toIso(form.startsAt);
      const endsAt = toIso(form.endsAt);
      if (startsAt && endsAt && endsAt <= startsAt) throw new Error('End date must be after start date.');
      await apiRequest(editing ? '/api/admin/announcements/'+encodeURIComponent(editing) : '/api/admin/announcements',{
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({...form,ctaLabel:form.ctaLabel.trim()||null,ctaUrl:form.ctaUrl.trim()||null,startsAt,endsAt,status:'published',isActive:true}),
      });
      setEditing(null);setForm(defaultForm);
    }, editing ? 'Announcement updated.' : 'Announcement published (or scheduled for its start time).');
  }
  function edit(ann: PublicAnnouncement) {
    setEditing(ann.id);
    setForm({title:ann.title,body:ann.body,ctaLabel:ann.ctaLabel||'',ctaUrl:ann.ctaUrl||'',startsAt:dateToInput(ann.startsAt),endsAt:dateToInput(ann.endsAt),placement:ann.placement,priority:ann.priority??10});
  }
  function disable(ann: PublicAnnouncement) {
    void perform(async () => {
      await apiRequest('/api/admin/announcements/'+encodeURIComponent(ann.id),{
        method:'PUT',body:JSON.stringify({title:ann.title,body:ann.body,ctaLabel:ann.ctaLabel,ctaUrl:ann.ctaUrl,placement:ann.placement,priority:ann.priority??0,startsAt:ann.startsAt,endsAt:ann.endsAt,status:'draft',isActive:false}),
      });
    },'Announcement disabled; it was not deleted.');
  }
  if (query.isLoading) return <p className="mt-3 text-sm text-slate-400">Loading notification controls…</p>;
  if (query.isError || !settings) return <p role="alert" className="mt-3 text-sm text-rose-300">Notification controls are unavailable. Super-admin access is required. <button type="button" className="underline" onClick={()=>void query.refetch()}>Retry</button></p>;
  return <div className="mt-4 space-y-5">
    {error && <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">{message}</p>}
    <form onSubmit={saveSettings} className="space-y-3 rounded-xl border border-white/10 p-3">
      <h3 className="font-bold text-white">Display preferences</h3>
      <div className="grid gap-2 sm:grid-cols-2">{toggleFields.map(([key,label]) => <label key={key} className="flex min-h-12 items-center gap-2 rounded-xl bg-white/5 px-3 text-sm">
        <input type="checkbox" checked={settings[key]} onChange={e=>setDraft({...settings,[key]:e.target.checked})} className="h-5 w-5 accent-sky-400"/>{label}
      </label>)}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-300">Jobs / announcements audience<select className={field} value={settings.notificationAudience} onChange={e=>setDraft({...settings,notificationAudience:e.target.value as NotificationSettings['notificationAudience']})}><option value="all">All visitors</option><option value="guests">Guests only</option><option value="members">Signed-in members only</option></select></label>
        <label className="text-xs text-slate-300">Pop-up delay (seconds)<input className={field} type="number" min={15} max={60} required value={settings.notificationPopupDelaySeconds} onChange={e=>setDraft({...settings,notificationPopupDelaySeconds:Number(e.target.value)})}/></label>
      </div>
      <button className={primary} type="submit" disabled={working || !draft}>Save settings</button>
    </form>
    <form onSubmit={saveAnnouncement} className="space-y-3 rounded-xl border border-white/10 p-3">
      <h3 className="font-bold text-white">{editing ? 'Edit announcement' : 'Create custom notification'}</h3>
      <label className="block text-xs text-slate-300">Title<input className={field} minLength={2} maxLength={160} required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label className="block text-xs text-slate-300">Message<textarea rows={3} className={field} minLength={2} maxLength={2000} required value={form.body} onChange={e=>setForm({...form,body:e.target.value})}/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-300">CTA label (optional)<input className={field} maxLength={60} value={form.ctaLabel} onChange={e=>setForm({...form,ctaLabel:e.target.value})}/></label>
        <label className="text-xs text-slate-300">Internal path or HTTPS URL<input className={field} placeholder="/careers" value={form.ctaUrl} onChange={e=>setForm({...form,ctaUrl:e.target.value})}/></label>
        <label className="text-xs text-slate-300">Starts at (IST)<input className={field} type="datetime-local" value={form.startsAt} onChange={e=>setForm({...form,startsAt:e.target.value})}/></label>
        <label className="text-xs text-slate-300">Expires at (IST)<input className={field} type="datetime-local" value={form.endsAt} onChange={e=>setForm({...form,endsAt:e.target.value})}/></label>
        <label className="text-xs text-slate-300">Placement<select className={field} value={form.placement} onChange={e=>setForm({...form,placement:e.target.value as PublicAnnouncement['placement']})}><option value="global">Site-wide</option><option value="homepage">Home</option><option value="notes">Notes</option><option value="quizzes">Quiz list</option><option value="careers">Careers</option></select></label>
        <label className="text-xs text-slate-300">Priority (0–100)<input className={field} type="number" min={0} max={100} required value={form.priority} onChange={e=>setForm({...form,priority:Number(e.target.value)})}/></label>
      </div>
      <div className="flex flex-wrap gap-2"><button className={primary} type="submit" disabled={working}>{editing?'Save announcement':'Publish / schedule'}</button>{editing&&<button className={secondary} type="button" onClick={()=>{setEditing(null);setForm(defaultForm);}}>Cancel edit</button>}</div>
    </form>
    <section className="space-y-2">
      <h3 className="font-bold text-white">Existing announcements</h3>
      {!query.data?.announcements.length && <p className="text-sm text-slate-400">No announcements yet.</p>}
      {query.data?.announcements.filter(a=>a.status!=='archived').map(ann=><article key={ann.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-white/5 p-3">
        <div className="min-w-0"><h4 className="break-words font-semibold text-white">{ann.title}</h4><p className="text-xs text-slate-400">{ann.isActive?'Enabled':'Disabled'} · {ann.placement}</p></div>
        <div className="flex gap-2"><button className={secondary} type="button" disabled={working} onClick={()=>edit(ann)}>Edit</button>{ann.isActive&&<button className={secondary} type="button" disabled={working} onClick={()=>disable(ann)}>Disable</button>}</div>
      </article>)}
    </section>
  </div>;
}
