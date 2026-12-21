import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Archive, Edit3, Megaphone, Plus, Trash2, X } from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import {
  formatIstDateTime,
  fromIstDatetimeLocalToIso,
  toIstDatetimeLocalValue,
} from '../utils/cmsHelpers';
import { ConfirmModal, StatusBadge } from './common/CmsPrimitives';
import type { AdminAnnouncement, QuickActionKind } from '../types/cms';

export function AnnouncementsManagerSection({
  pendingQuickAction,
  onClearQuickAction,
  onToast,
}: {
  pendingQuickAction?: QuickActionKind | null;
  onClearQuickAction?: () => void;
  onToast: (msg: string) => void;
}) {
  const [items, setItems] = useState<AdminAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);

  const [editId, setEditId] = useState<string | undefined>();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [placement, setPlacement] = useState<'homepage' | 'notes' | 'quizzes' | 'careers' | 'global'>('homepage');
  const [priority, setPriority] = useState(0);
  const [status, setStatus] = useState<'draft' | 'published' | 'archived'>('published');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminAnnouncement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ announcements: AdminAnnouncement[] }>(
        '/api/admin/announcements'
      );
      setItems(res.announcements);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditId(undefined);
    setTitle('');
    setBody('');
    setPlacement('homepage');
    setPriority(10);
    setStatus('published');
    setCtaLabel('');
    setCtaUrl('');
    setStartsAtLocal('');
    setEndsAtLocal('');
    setEditorOpen(true);
  };

  useEffect(() => {
    if (pendingQuickAction === 'create-announcement') {
      openCreate();
      onClearQuickAction?.();
    }
  }, [pendingQuickAction, onClearQuickAction]);

  const openEdit = (ann: AdminAnnouncement) => {
    setEditId(ann.id);
    setTitle(ann.title);
    setBody(ann.body);
    setPlacement(ann.placement);
    setPriority(ann.priority ?? 0);
    setStatus(ann.status ?? (ann.isActive ? 'published' : 'draft'));
    setCtaLabel(ann.ctaLabel ?? '');
    setCtaUrl(ann.ctaUrl ?? '');
    setStartsAtLocal(toIstDatetimeLocalValue(ann.startsAt));
    setEndsAtLocal(toIstDatetimeLocalValue(ann.endsAt));
    setEditorOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch(
        editId ? `/api/admin/announcements/${editId}` : '/api/admin/announcements',
        {
          method: editId ? 'PUT' : 'POST',
          body: JSON.stringify({
            id: editId,
            title,
            body,
            placement,
            priority,
            status,
            isActive: status === 'published',
            ctaLabel: ctaLabel.trim() || null,
            ctaUrl: ctaUrl.trim() || null,
            startsAt: startsAtLocal ? fromIstDatetimeLocalToIso(startsAtLocal) : null,
            endsAt: endsAtLocal ? fromIstDatetimeLocalToIso(endsAtLocal) : null,
          }),
        }
      );
      setEditorOpen(false);
      onToast(editId ? 'Announcement updated' : 'Announcement created');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (
    ann: AdminAnnouncement,
    nextStatus: 'published' | 'draft' | 'archived'
  ) => {
    try {
      await adminFetch(`/api/admin/announcements/${ann.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          id: ann.id,
          title: ann.title,
          body: ann.body,
          placement: ann.placement,
          priority: ann.priority ?? 0,
          status: nextStatus,
          isActive: nextStatus === 'published',
          ctaLabel: ann.ctaLabel || null,
          ctaUrl: ann.ctaUrl || null,
          startsAt: ann.startsAt || null,
          endsAt: ann.endsAt || null,
        }),
      });
      onToast(`Announcement marked ${nextStatus}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminFetch(`/api/admin/announcements/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      onToast('Announcement deleted');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-white/10 bg-[#101C30]/85 p-4">
        <div>
          <h2 className="text-lg font-bold text-white">Announcements &amp; Site Banners</h2>
          <p className="text-xs text-slate-400">
            Schedule live banners &amp; homepage alerts without redeploying
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 text-xs font-bold text-[#080F20]"
        >
          <Plus className="h-4 w-4" /> New Announcement
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div className="h-32 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-[#FFD343]" />
          <p className="mt-2 text-sm font-bold text-white">No announcements yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((ann) => (
            <div
              key={ann.id}
              className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={ann.status || (ann.isActive ? 'published' : 'draft')} />
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                    {ann.placement}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Priority: {ann.priority ?? 0}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {formatIstDateTime(ann.createdAt)}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-white">{ann.title}</h3>
                <p className="mt-1 text-xs text-slate-300">{ann.body}</p>
                {ann.ctaLabel && (
                  <p className="mt-1 text-[11px] text-[#38BDF8]">
                    CTA: {ann.ctaLabel} ({ann.ctaUrl || 'no URL'})
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(ann)}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                {ann.isActive ? (
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(ann, 'draft')}
                    className="min-h-[40px] rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 text-xs font-semibold text-[#FFD343]"
                  >
                    Unpublish
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleQuickStatus(ann, 'published')}
                    className="min-h-[40px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300"
                  >
                    Publish
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleQuickStatus(ann, 'archived')}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs text-slate-400"
                >
                  <Archive className="h-3.5 w-3.5" /> Archive
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(ann)}
                  aria-label={`Delete ${ann.title}`}
                  className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#101C30]"
          >
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h3 className="text-base font-bold text-white">
                {editId ? 'Edit Announcement' : 'Create Announcement'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {/* Live Preview */}
              <div className="rounded-2xl border border-[#FFD343]/35 bg-[#080F20] p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Live Student Banner Preview
                </p>
                <p className="mt-1 text-sm font-bold text-[#FFD343]">
                  {title || 'Announcement Headline'}
                </p>
                <p className="text-xs text-slate-300">
                  {body || 'Your announcement message appears cleanly on student screens.'}
                </p>
              </div>

              <label className="block text-xs text-slate-300">
                Headline *
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                />
              </label>

              <label className="block text-xs text-slate-300">
                Message *
                <textarea
                  rows={3}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-sm text-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs text-slate-300">
                  Banner / pop-up placement
                  <select
                    value={placement}
                    onChange={(e) =>
                      setPlacement(e.target.value as AdminAnnouncement['placement'])
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="homepage">Homepage Banner</option>
                    <option value="global">Global (Site-Wide)</option>
                    <option value="notes">Notes Page</option>
                    <option value="quizzes">Quizzes Page</option>
                    <option value="careers">Careers Page</option>
                  </select>
                </label>

                <label className="block text-xs text-slate-300">
                  Status
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as AdminAnnouncement['status'])
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>

                <label className="block text-xs text-slate-300">
                  Priority
                  <input
                    type="number"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-slate-300">
                  CTA Button Label
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="e.g. Explore Notes"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  CTA Route or HTTPS URL
                  <input
                    type="text"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="/notes or https://..."
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Starts At (IST)
                  <input
                    type="datetime-local"
                    value={startsAtLocal}
                    onChange={(e) => setStartsAtLocal(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Ends At (IST)
                  <input
                    type="datetime-local"
                    value={endsAtLocal}
                    onChange={(e) => setEndsAtLocal(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 p-4 pb-safe">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-xl bg-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
              >
                {saving ? 'Saving...' : 'Save Announcement'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Announcement"
        message={`Permanently delete "${deleteTarget?.title}"?`}
        danger
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
