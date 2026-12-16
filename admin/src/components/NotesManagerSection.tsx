import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImagePlus,
  Save,
  Trash2,
} from 'lucide-react';
import { adminFetch, uploadFileViaSignedUrl } from '../lib/adminApi';

interface NoteAssetItem {
  id: string;
  page_number: number;
  image_url: string;
  caption?: string | null;
}

interface NoteTopicRow {
  id: string;
  day_number: number;
  title: string;
  is_published: boolean;
  notes?: Array<{
    subtitle?: string;
    description?: string;
    lesson_explanation?: string;
    learning_objectives?: string[];
    instagram_reel_url?: string;
    instagram_post_url?: string;
    youtube_short_url?: string;
    youtube_video_url?: string;
    additional_reference_url?: string;
    pdf_url?: string;
    status?: string;
    scheduled_publish_at?: string;
    note_assets?: NoteAssetItem[];
  }>;
}

export function NotesManagerSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [topics, setTopics] = useState<NoteTopicRow[]>([]);
  const [selectedDay, setSelectedDay] = useState(1);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [lessonExplanation, setLessonExplanation] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [instagramReelUrl, setInstagramReelUrl] = useState('');
  const [instagramPostUrl, setInstagramPostUrl] = useState('');
  const [youtubeShortUrl, setYoutubeShortUrl] = useState('');
  const [youtubeVideoUrl, setYoutubeVideoUrl] = useState('');
  const [additionalReferenceUrl, setAdditionalReferenceUrl] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [status, setStatus] = useState<'published' | 'coming_soon' | 'draft'>('published');
  const [scheduledPublishAt, setScheduledPublishAt] = useState('');
  const [assets, setAssets] = useState<NoteAssetItem[]>([]);
  const [saving, setSaving] = useState(false);

  const loadRoadmap = useCallback(async () => {
    const res = await adminFetch<{ notes: NoteTopicRow[] }>('/api/admin/roadmap');
    setTopics(res.notes);
  }, []);

  useEffect(() => {
    loadRoadmap().catch((e) => onToast(e.message));
  }, [loadRoadmap, onToast]);

  useEffect(() => {
    const found = topics.find((t) => Number(t.day_number) === selectedDay);
    const note = found?.notes?.[0];
    setTitle(found?.title ?? `Day ${String(selectedDay).padStart(2, '0')} Topic`);
    setSubtitle(note?.subtitle ?? '');
    setDescription(note?.description ?? '');
    setLessonExplanation(note?.lesson_explanation ?? '');
    setObjectivesText(
      Array.isArray(note?.learning_objectives)
        ? note!.learning_objectives!.join('\n')
        : ''
    );
    setInstagramReelUrl(note?.instagram_reel_url ?? '');
    setInstagramPostUrl(note?.instagram_post_url ?? '');
    setYoutubeShortUrl(note?.youtube_short_url ?? '');
    setYoutubeVideoUrl(note?.youtube_video_url ?? '');
    setAdditionalReferenceUrl(note?.additional_reference_url ?? '');
    setPdfUrl(note?.pdf_url ?? '');
    setStatus(
      (note?.status as 'published' | 'coming_soon' | 'draft') ||
        (found?.is_published ? 'published' : 'coming_soon')
    );
    setScheduledPublishAt(
      note?.scheduled_publish_at ? note.scheduled_publish_at.slice(0, 16) : ''
    );
    setAssets(
      [...(note?.note_assets ?? [])].sort(
        (a, b) => a.page_number - b.page_number
      )
    );
  }, [selectedDay, topics]);

  const handleSaveTopic = async () => {
    setSaving(true);
    try {
      await adminFetch(`/api/admin/notes/${selectedDay}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          subtitle,
          description,
          lessonExplanation,
          learningObjectives: objectivesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          instagramReelUrl: instagramReelUrl || null,
          instagramPostUrl: instagramPostUrl || null,
          youtubeShortUrl: youtubeShortUrl || null,
          youtubeVideoUrl: youtubeVideoUrl || null,
          additionalReferenceUrl: additionalReferenceUrl || null,
          pdfUrl: pdfUrl || null,
          status,
          scheduledPublishAt: scheduledPublishAt
            ? new Date(scheduledPublishAt).toISOString()
            : null,
        }),
      });
      await loadRoadmap();
      onToast(`Day ${String(selectedDay).padStart(2, '0')} saved successfully.`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadPages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSaving(true);
    try {
      let nextPage = assets.length + 1;
      const dayFolder = `day-${String(selectedDay).padStart(2, '0')}`;
      for (const file of Array.from(files)) {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const publicUrl = await uploadFileViaSignedUrl({
          bucket: 'notes-assets',
          storagePath: `${dayFolder}/page-${String(nextPage).padStart(2, '0')}-${Date.now()}-${cleanName}`,
          file,
          folder: dayFolder,
        });
        await adminFetch(`/api/admin/notes/${selectedDay}/assets`, {
          method: 'POST',
          body: JSON.stringify({
            pageNumber: nextPage,
            imageUrl: publicUrl,
          }),
        });
        nextPage++;
      }
      await loadRoadmap();
      onToast(`Uploaded ${files.length} handwritten page(s).`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveAsset = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= assets.length) return;
    const copy = [...assets];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setAssets(copy);
    try {
      await adminFetch(`/api/admin/notes/${selectedDay}/assets/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ orderedAssetIds: copy.map((a) => a.id) }),
      });
      await loadRoadmap();
      onToast('Page order updated.');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Reorder failed');
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!window.confirm('Delete this handwritten note page?')) return;
    try {
      await adminFetch(`/api/admin/notes/assets/${assetId}`, {
        method: 'DELETE',
      });
      await loadRoadmap();
      onToast('Page removed.');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            100-Day Course & Handwritten Notes CMS
          </h2>
          <p className="text-xs text-slate-400">
            Configure Day 01–100 topics, handwritten pages, Reel/YouTube links, and publication status.
          </p>
        </div>
        <select
          value={selectedDay}
          onChange={(e) => setSelectedDay(Number(e.target.value))}
          className="rounded-xl border border-white/15 bg-[#101C30] px-4 py-2 text-sm font-semibold text-white"
        >
          {Array.from({ length: 100 }, (_, i) => i + 1).map((day) => {
            const t = topics.find((row) => Number(row.day_number) === day);
            return (
              <option key={day} value={day}>
                Day {String(day).padStart(2, '0')} — {t?.title ?? 'Unconfigured'} ({t?.is_published ? 'Live' : 'Draft/Hidden'})
              </option>
            );
          })}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#101C30]/80 p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#FFD343]">
            Lesson Details & Video Links
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-300">
              Topic Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              Publication Status
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'published' | 'coming_soon' | 'draft')
                }
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white"
              >
                <option value="published">Published (Live)</option>
                <option value="coming_soon">Coming Soon</option>
                <option value="draft">Draft / Hidden</option>
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-300">
            Short Description
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Learning Objectives (one per line)
            <textarea
              rows={3}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Lesson Explanation (optional prose)
            <textarea
              rows={3}
              value={lessonExplanation}
              onChange={(e) => setLessonExplanation(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-sm text-white"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-300">
              Instagram Reel URL
              <input
                value={instagramReelUrl}
                onChange={(e) => setInstagramReelUrl(e.target.value)}
                placeholder="https://instagram.com/reel/..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              Instagram Post URL
              <input
                value={instagramPostUrl}
                onChange={(e) => setInstagramPostUrl(e.target.value)}
                placeholder="https://instagram.com/p/..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              YouTube Short URL
              <input
                value={youtubeShortUrl}
                onChange={(e) => setYoutubeShortUrl(e.target.value)}
                placeholder="https://youtube.com/shorts/..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              YouTube Video URL
              <input
                value={youtubeVideoUrl}
                onChange={(e) => setYoutubeVideoUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-300">
              PDF Attachment URL
              <input
                value={pdfUrl}
                onChange={(e) => setPdfUrl(e.target.value)}
                placeholder="Optional PDF URL"
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300">
              Scheduled Publish (optional)
              <input
                type="datetime-local"
                value={scheduledPublishAt}
                onChange={(e) => setScheduledPublishAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveTopic}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-5 py-2.5 text-sm font-bold text-[#080F20] disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> Save Day {String(selectedDay).padStart(2, '0')} Lesson
          </button>
        </div>

        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#101C30]/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#38BDF8]">
                Handwritten Notes Pages ({assets.length})
              </h3>
              <p className="text-xs text-slate-400">
                Upload high-res pages directly to Supabase Storage & reorder sequence.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20">
              <ImagePlus className="h-4 w-4" />
              Upload Pages
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleUploadPages(e.target.files)}
              />
            </label>
          </div>

          {assets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
              No handwritten pages uploaded for Day {String(selectedDay).padStart(2, '0')} yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {assets.map((asset, idx) => (
                <div
                  key={asset.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080F20] p-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={asset.image_url}
                      alt={`Page ${asset.page_number}`}
                      className="h-14 w-11 rounded-lg object-cover border border-white/10"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        Page {asset.page_number}
                      </p>
                      <p className="truncate text-[11px] text-slate-400 max-w-[210px]">
                        {asset.image_url}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveAsset(idx, -1)}
                      disabled={idx === 0}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveAsset(idx, 1)}
                      disabled={idx === assets.length - 1}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAsset(asset.id)}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-[11px] text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Original handwritten assets are preserved without destructive cropping.
          </div>
        </div>
      </div>
    </div>
  );
}
