import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminFetch, uploadFileViaSignedUrl } from '../lib/adminApi';
import {
  compressImageFile,
  fromIstDatetimeLocalToIso,
  splitNewlineList,
  toIstDatetimeLocalValue,
} from '../utils/cmsHelpers';
import { ConfirmModal, StatusBadge } from './common/CmsPrimitives';
import type { QuickActionKind } from '../types/cms';

const CURRICULUM_DEFAULTS: Record<number, string> = {
  1: 'Introduction to Python',
  2: 'Python Installation & VS Code Setup',
  3: 'First Program: Hello World',
  4: 'Variables',
  5: 'Data Types',
  6: 'Type Conversion',
  7: 'Input & Output',
  8: 'Comments & Indentation',
  9: 'Arithmetic Operators',
  10: 'Comparison Operators',
  11: 'Logical Operators',
  12: 'Assignment Operators',
  13: 'Membership & Identity Operators',
  14: 'Strings',
  15: 'String Indexing & Slicing',
  16: 'String Methods',
  17: 'String Formatting & F-Strings',
};

interface NoteAssetItem {
  id: string;
  pageNumber: number;
  imageUrl: string;
  caption?: string;
}

interface CodingExampleDraft {
  title: string;
  code: string;
  output: string;
}

interface InterviewQaDraft {
  question: string;
  answer: string;
}

interface RawCatalogRow {
  day_number: number;
  title?: string;
  is_published?: boolean;
  notes?: Array<{
    subtitle?: string | null;
    description?: string | null;
    lesson_explanation?: string | null;
    study_notes?: string | null;
    learning_objectives?: string[] | null;
    coding_examples?: Array<{ title?: string; code?: string; output?: string }> | null;
    interview_qa?: Array<{ question?: string; answer?: string }> | null;
    youtube_video_url?: string | null;
    youtube_short_url?: string | null;
    instagram_reel_url?: string | null;
    instagram_post_url?: string | null;
    additional_reference_url?: string | null;
    pdf_url?: string | null;
    pdf_storage_path?: string | null;
    status?: string | null;
    scheduled_publish_at?: string | null;
    note_assets?: Array<{
      id: string;
      page_number: number;
      image_url: string;
      caption?: string | null;
    }>;
  }> | {
    subtitle?: string | null;
    description?: string | null;
    lesson_explanation?: string | null;
    study_notes?: string | null;
    learning_objectives?: string[] | null;
    coding_examples?: Array<{ title?: string; code?: string; output?: string }> | null;
    interview_qa?: Array<{ question?: string; answer?: string }> | null;
    youtube_video_url?: string | null;
    youtube_short_url?: string | null;
    instagram_reel_url?: string | null;
    instagram_post_url?: string | null;
    additional_reference_url?: string | null;
    pdf_url?: string | null;
    pdf_storage_path?: string | null;
    status?: string | null;
    scheduled_publish_at?: string | null;
    note_assets?: Array<{
      id: string;
      page_number: number;
      image_url: string;
      caption?: string | null;
    }>;
  } | null;
}

export function NotesManagerSection({
  pendingQuickAction,
  onClearQuickAction,
  onDirtyChange,
  onToast,
}: {
  pendingQuickAction?: QuickActionKind | null;
  onClearQuickAction?: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}) {
  const [selectedDay, setSelectedDay] = useState(1);
  const [publishedDays, setPublishedDays] = useState<number[]>([]);
  const [catalogMap, setCatalogMap] = useState<Record<number, RawCatalogRow>>({});
  const [loading, setLoading] = useState(true);

  // Editable form state
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [lessonExplanation, setLessonExplanation] = useState('');
  const [studyNotes, setStudyNotes] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [codingExamples, setCodingExamples] = useState<CodingExampleDraft[]>([]);
  const [interviewQa, setInterviewQa] = useState<InterviewQaDraft[]>([]);
  const [youtubeVideoUrl, setYoutubeVideoUrl] = useState('');
  const [youtubeShortUrl, setYoutubeShortUrl] = useState('');
  const [instagramReelUrl, setInstagramReelUrl] = useState('');
  const [instagramPostUrl, setInstagramPostUrl] = useState('');
  const [additionalReferenceUrl, setAdditionalReferenceUrl] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfStoragePath, setPdfStoragePath] = useState('');
  const [status, setStatus] = useState<'draft' | 'coming_soon' | 'scheduled' | 'published' | 'archived'>('coming_soon');
  const [scheduledLocal, setScheduledLocal] = useState('');
  const [assets, setAssets] = useState<NoteAssetItem[]>([]);

  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteAssetTarget, setDeleteAssetTarget] = useState<NoteAssetItem | null>(null);

  const dirtyRef = useRef(false);
  const markDirty = (flag: boolean) => {
    dirtyRef.current = flag;
    onDirtyChange(flag);
  };

  const hydrateDayForm = useCallback(
    (day: number, row?: RawCatalogRow, onlyAssets = false) => {
      const noteObj = Array.isArray(row?.notes) ? row?.notes[0] : row?.notes;
      const sortedAssets = [...(noteObj?.note_assets ?? [])]
        .sort((a, b) => a.page_number - b.page_number)
        .map((a) => ({
          id: a.id,
          pageNumber: a.page_number,
          imageUrl: a.image_url,
          caption: a.caption ?? undefined,
        }));
      setAssets(sortedAssets);

      if (onlyAssets) return;

      const fallbackTitle = CURRICULUM_DEFAULTS[day] || `Day ${String(day).padStart(2, '0')} Topic`;
      setTitle(row?.title || fallbackTitle);
      setSubtitle(noteObj?.subtitle || '');
      setDescription(noteObj?.description || '');
      setLessonExplanation(noteObj?.lesson_explanation || '');
      setStudyNotes(noteObj?.study_notes || '');
      setObjectivesText((noteObj?.learning_objectives ?? []).join('\n'));
      setCodingExamples(
        (noteObj?.coding_examples ?? []).map((c) => ({
          title: c.title || 'Example',
          code: c.code || '',
          output: c.output || '',
        }))
      );
      setInterviewQa(
        (noteObj?.interview_qa ?? []).map((qa) => ({
          question: qa.question || '',
          answer: qa.answer || '',
        }))
      );
      setYoutubeVideoUrl(noteObj?.youtube_video_url || '');
      setYoutubeShortUrl(noteObj?.youtube_short_url || '');
      setInstagramReelUrl(noteObj?.instagram_reel_url || '');
      setInstagramPostUrl(noteObj?.instagram_post_url || '');
      setAdditionalReferenceUrl(noteObj?.additional_reference_url || '');
      setPdfUrl(noteObj?.pdf_url || '');
      setPdfStoragePath(noteObj?.pdf_storage_path || '');
      setStatus(
        ((noteObj?.status || (row?.is_published ? 'published' : 'coming_soon')) as typeof status)
      );
      setScheduledLocal(toIstDatetimeLocalValue(noteObj?.scheduled_publish_at));
      markDirty(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const loadCatalog = useCallback(
    async (preserveUnsaved = false) => {
      setLoading(true);
      try {
        const res = await adminFetch<{ notes: RawCatalogRow[] }>(
          '/api/admin/notes/catalog'
        );
        const map: Record<number, RawCatalogRow> = {};
        const pub: number[] = [];
        for (const r of res.notes) {
          map[r.day_number] = r;
          const noteObj = Array.isArray(r.notes) ? r.notes[0] : r.notes;
          if (r.is_published || noteObj?.status === 'published') {
            pub.push(r.day_number);
          }
        }
        setCatalogMap(map);
        setPublishedDays(pub.sort((a, b) => a - b));
        hydrateDayForm(selectedDay, map[selectedDay], preserveUnsaved && dirtyRef.current);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to load 100-Day catalog');
      } finally {
        setLoading(false);
      }
    },
    [selectedDay, hydrateDayForm, onToast]
  );

  useEffect(() => {
    void loadCatalog(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingQuickAction === 'add-notes') {
      onClearQuickAction?.();
    }
  }, [pendingQuickAction, onClearQuickAction]);

  const handleSelectDay = (day: number) => {
    setSelectedDay(day);
    hydrateDayForm(day, catalogMap[day], false);
  };

  const handleSaveNote = async (
    e?: FormEvent,
    overrideStatus?: typeof status
  ) => {
    e?.preventDefault();
    const targetStatus = overrideStatus ?? status;
    if (targetStatus === 'scheduled' && !scheduledLocal) {
      onToast('Select scheduled date/time in Asia/Kolkata first.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim() || CURRICULUM_DEFAULTS[selectedDay] || `Day ${selectedDay}`,
        subtitle: subtitle.trim() || undefined,
        description: description.trim() || undefined,
        lessonExplanation: lessonExplanation.trim() || undefined,
        studyNotes: studyNotes.trim() || null,
        learningObjectives: splitNewlineList(objectivesText),
        codingExamples: codingExamples.filter((c) => c.code.trim() !== ''),
        interviewQa: interviewQa.filter((q) => q.question.trim() !== '' && q.answer.trim() !== ''),
        youtubeVideoUrl: youtubeVideoUrl.trim() || null,
        youtubeShortUrl: youtubeShortUrl.trim() || null,
        instagramReelUrl: instagramReelUrl.trim() || null,
        instagramPostUrl: instagramPostUrl.trim() || null,
        additionalReferenceUrl: additionalReferenceUrl.trim() || null,
        pdfUrl: pdfUrl.trim() || null,
        pdfStoragePath: pdfStoragePath.trim() || null,
        status: targetStatus,
        scheduledPublishAt: scheduledLocal
          ? fromIstDatetimeLocalToIso(scheduledLocal)
          : null,
      };

      await adminFetch(`/api/admin/notes/${selectedDay}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (targetStatus === 'published') {
        await adminFetch(`/api/admin/notes/${selectedDay}/publish`, {
          method: 'PATCH',
          body: JSON.stringify({ publish: true }),
        });
      } else if (targetStatus === 'coming_soon' || targetStatus === 'draft' || targetStatus === 'archived') {
        await adminFetch(`/api/admin/notes/${selectedDay}/publish`, {
          method: 'PATCH',
          body: JSON.stringify({ publish: false }),
        });
      }

      setStatus(targetStatus);
      markDirty(false);
      onToast(`Day ${String(selectedDay).padStart(2, '0')} saved (${targetStatus})`);
      await loadCatalog(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save note topic');
    } finally {
      setSaving(false);
    }
  };

  const handleMultiImageUpload = async (files: FileList) => {
    setUploadingImages(true);
    let nextPage =
      assets.length > 0 ? Math.max(...assets.map((a) => a.pageNumber)) + 1 : 1;

    try {
      for (let i = 0; i < files.length; i += 1) {
        const raw = files[i];
        const compressed = await compressImageFile(raw, { maxWidth: 1800, quality: 0.85 });
        const dayStr = String(selectedDay).padStart(2, '0');
        const safeName = compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const publicUrl = await uploadFileViaSignedUrl({
          bucket: 'notes-assets',
          storagePath: `day-${dayStr}/${Date.now()}-${safeName}`,
          file: compressed,
          folder: `notes-day-${dayStr}`,
          title: `Day ${dayStr} Page ${nextPage}`,
          onProgress: (pct) => {
            setUploadPct(Math.round(((i + pct / 100) / files.length) * 100));
          },
        });
        await adminFetch(`/api/admin/notes/${selectedDay}/assets`, {
          method: 'POST',
          body: JSON.stringify({
            pageNumber: nextPage,
            imageUrl: publicUrl,
          }),
        });
        nextPage += 1;
      }
      onToast(`Uploaded ${files.length} handwritten page(s)`);
      // CRITICAL: Preserve unsaved form text! Only refresh assets cleanly
      await loadCatalog(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImages(false);
      setUploadPct(0);
    }
  };

  const handleUploadPdf = async (file: File) => {
    setUploadingPdf(true);
    try {
      const dayStr = String(selectedDay).padStart(2, '0');
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `day-${dayStr}/pdf-${Date.now()}-${safeName}`;
      const publicUrl = await uploadFileViaSignedUrl({
        bucket: 'notes-assets',
        storagePath: path,
        file,
        folder: `notes-day-${dayStr}`,
        title: `Day ${dayStr} PDF Handout`,
      });
      setPdfUrl(publicUrl);
      setPdfStoragePath(path);
      markDirty(true);
      onToast('PDF uploaded. Click Save/Publish to attach to student page.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF upload failed');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleReorder = async (nextList: NoteAssetItem[]) => {
    setAssets(nextList.map((a, idx) => ({ ...a, pageNumber: idx + 1 })));
    try {
      await adminFetch(`/api/admin/notes/${selectedDay}/assets/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ orderedAssetIds: nextList.map((a) => a.id) }),
      });
      onToast('Page order saved atomically');
      await loadCatalog(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reorder failed');
    }
  };

  const handleMoveAsset = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= assets.length) return;
    const copy = [...assets];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    void handleReorder(copy);
  };

  const handleReplaceAsset = async (assetId: string, file: File) => {
    try {
      const compressed = await compressImageFile(file, { maxWidth: 1800, quality: 0.85 });
      const dayStr = String(selectedDay).padStart(2, '0');
      const safeName = compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const publicUrl = await uploadFileViaSignedUrl({
        bucket: 'notes-assets',
        storagePath: `day-${dayStr}/replace-${Date.now()}-${safeName}`,
        file: compressed,
        folder: `notes-day-${dayStr}`,
      });
      await adminFetch(`/api/admin/notes/assets/${assetId}/replace`, {
        method: 'PUT',
        body: JSON.stringify({ imageUrl: publicUrl }),
      });
      onToast('Handwritten page replaced cleanly');
      await loadCatalog(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Replace failed');
    }
  };

  const handleConfirmDeleteAsset = async () => {
    if (!deleteAssetTarget) return;
    try {
      await adminFetch(`/api/admin/notes/assets/${deleteAssetTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteAssetTarget(null);
      onToast('Handwritten page removed');
      await loadCatalog(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const isLockedCurriculumTitle = selectedDay >= 1 && selectedDay <= 17;

  return (
    <div className="space-y-5">
      {/* Top Day 01–100 Selector Strip */}
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">100-Day Notes &amp; Assets CMS</h2>
            <p className="text-xs text-slate-400">
              {publishedDays.length} day(s) live • Manage Day 01–100 handwritten images, PDFs, code &amp; Q&amp;A
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Jump to day 1 through 100"
              value={selectedDay}
              onChange={(e) => handleSelectDay(Number(e.target.value))}
              className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
            >
              {Array.from({ length: 100 }, (_, i) => i + 1).map((d) => {
                const isPub = publishedDays.includes(d);
                const t =
                  catalogMap[d]?.title ||
                  CURRICULUM_DEFAULTS[d] ||
                  `Custom Day ${String(d).padStart(2, '0')}`;
                return (
                  <option key={d} value={d}>
                    Day {String(d).padStart(2, '0')} — {t} {isPub ? '✓ Live' : ''}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => void loadCatalog(true)}
              aria-label="Refresh notes catalog"
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#080F20] px-3 text-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Horizontal Day Quick Pills (Day 1..20 + Published) */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {Array.from({ length: 20 }, (_, i) => i + 1).map((d) => {
            const active = selectedDay === d;
            const pub = publishedDays.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => handleSelectDay(d)}
                className={`min-h-[38px] shrink-0 rounded-full px-3 text-xs font-bold transition ${
                  active
                    ? 'bg-[#FFD343] text-[#080F20]'
                    : pub
                      ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border border-white/10 bg-[#080F20] text-slate-400'
                }`}
              >
                D{String(d).padStart(2, '0')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Editor Form */}
      <form onSubmit={(e) => void handleSaveNote(e)} className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#3776AB]/25 px-3 py-1 text-xs font-bold text-[#38BDF8]">
                Day {String(selectedDay).padStart(2, '0')}
              </span>
              <StatusBadge status={status} />
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
            >
              <Eye className="h-3.5 w-3.5 text-[#38BDF8]" /> Preview Student View
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-slate-300">
              Topic Title {isLockedCurriculumTitle && <span className="text-[#FFD343]">(Fixed Curriculum Day)</span>}
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Subtitle (optional)
              <input
                type="text"
                value={subtitle}
                onChange={(e) => {
                  setSubtitle(e.target.value);
                  markDirty(true);
                }}
                placeholder="e.g. Memory model, syntax rules & practice"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
              />
            </label>
          </div>

          <label className="block text-xs text-slate-300">
            Short Card Description
            <input
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                markDirty(true);
              }}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Topic Overview &amp; Concept Explanation
            <textarea
              rows={3}
              value={lessonExplanation}
              onChange={(e) => {
                setLessonExplanation(e.target.value);
                markDirty(true);
              }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-xs text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Detailed Study Notes
            <textarea
              rows={4}
              value={studyNotes}
              onChange={(e) => {
                setStudyNotes(e.target.value);
                markDirty(true);
              }}
              placeholder="Write detailed concept breakdowns, formulas, tips..."
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-xs text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Learning Objectives / Key Takeaways (one per line)
            <textarea
              rows={3}
              value={objectivesText}
              onChange={(e) => {
                setObjectivesText(e.target.value);
                markDirty(true);
              }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-xs text-white"
            />
          </label>

          {/* Coding Examples Builder */}
          <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#38BDF8]">
                Coding Examples ({codingExamples.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setCodingExamples((p) => [
                    ...p,
                    { title: `Example ${p.length + 1}`, code: '', output: '' },
                  ]);
                  markDirty(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFD343]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Example
              </button>
            </div>
            {codingExamples.map((ex, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-white/10 bg-[#101C30] p-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ex.title}
                    onChange={(e) => {
                      const next = [...codingExamples];
                      next[idx] = { ...ex, title: e.target.value };
                      setCodingExamples(next);
                      markDirty(true);
                    }}
                    placeholder="Example title"
                    className="min-h-[40px] flex-1 rounded-lg border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCodingExamples((p) => p.filter((_, i) => i !== idx));
                      markDirty(true);
                    }}
                    className="min-h-[40px] px-2.5 text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={ex.code}
                  onChange={(e) => {
                    const next = [...codingExamples];
                    next[idx] = { ...ex, code: e.target.value };
                    setCodingExamples(next);
                    markDirty(true);
                  }}
                  placeholder="# Python code"
                  className="w-full rounded-lg border border-white/15 bg-[#080F20] p-2.5 font-mono text-xs text-sky-200"
                />
                <input
                  type="text"
                  value={ex.output}
                  onChange={(e) => {
                    const next = [...codingExamples];
                    next[idx] = { ...ex, output: e.target.value };
                    setCodingExamples(next);
                    markDirty(true);
                  }}
                  placeholder="Expected output (optional)"
                  className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#080F20] px-3 font-mono text-xs text-emerald-200"
                />
              </div>
            ))}
          </div>

          {/* Interview Q&A Builder */}
          <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#FFD343]">
                Interview Q&amp;A ({interviewQa.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setInterviewQa((p) => [...p, { question: '', answer: '' }]);
                  markDirty(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Q&amp;A
              </button>
            </div>
            {interviewQa.map((qa, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-white/10 bg-[#101C30] p-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={qa.question}
                    onChange={(e) => {
                      const next = [...interviewQa];
                      next[idx] = { ...qa, question: e.target.value };
                      setInterviewQa(next);
                      markDirty(true);
                    }}
                    placeholder="Interview question"
                    className="min-h-[40px] flex-1 rounded-lg border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setInterviewQa((p) => p.filter((_, i) => i !== idx));
                      markDirty(true);
                    }}
                    className="min-h-[40px] px-2.5 text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={qa.answer}
                  onChange={(e) => {
                    const next = [...interviewQa];
                    next[idx] = { ...qa, answer: e.target.value };
                    setInterviewQa(next);
                    markDirty(true);
                  }}
                  placeholder="Concise answer"
                  className="w-full rounded-lg border border-white/15 bg-[#080F20] p-2.5 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>

          {/* Video, Social & PDF Attachment */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-slate-300">
              YouTube Video URL
              <input
                type="url"
                value={youtubeVideoUrl}
                onChange={(e) => {
                  setYoutubeVideoUrl(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-slate-300">
              YouTube Short URL
              <input
                type="url"
                value={youtubeShortUrl}
                onChange={(e) => {
                  setYoutubeShortUrl(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Instagram Reel URL
              <input
                type="url"
                value={instagramReelUrl}
                onChange={(e) => {
                  setInstagramReelUrl(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Instagram Post URL
              <input
                type="url"
                value={instagramPostUrl}
                onChange={(e) => {
                  setInstagramPostUrl(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-slate-300 sm:col-span-2">
              Additional Reference URL
              <input
                type="url"
                value={additionalReferenceUrl}
                onChange={(e) => {
                  setAdditionalReferenceUrl(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
          </div>

          {/* PDF Upload */}
          <div className="rounded-2xl border border-white/10 bg-[#080F20]/80 p-3.5 space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#38BDF8]">
              <FileText className="h-4 w-4" /> PDF Notes Attachment
            </span>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                placeholder="Paste PDF URL or upload below..."
                value={pdfUrl}
                onChange={(e) => {
                  setPdfUrl(e.target.value);
                  markDirty(true);
                }}
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#101C30] px-3 text-xs text-white"
              />
              <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#3776AB] px-4 text-xs font-bold text-white">
                <Upload className="h-4 w-4" />
                {uploadingPdf ? 'Uploading PDF...' : 'Upload PDF'}
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={uploadingPdf}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadPdf(file);
                  }}
                />
              </label>
            </div>
          </div>

          {/* Publish Status & IST Schedule */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-slate-300">
              Publication Status
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as typeof status);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              >
                <option value="coming_soon">Coming Soon (Visible Placeholder)</option>
                <option value="draft">Draft (Hidden from Public)</option>
                <option value="scheduled">Scheduled (IST)</option>
                <option value="published">Published (Live)</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              Schedule Publish At (Asia/Kolkata IST)
              <input
                type="datetime-local"
                value={scheduledLocal}
                onChange={(e) => {
                  setScheduledLocal(e.target.value);
                  markDirty(true);
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
          </div>

          {/* Sticky / Prominent Save Controls */}
          <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveNote(undefined, 'draft')}
              className="min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 text-xs font-bold text-[#FFD343]"
            >
              Save Draft
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#080F20] px-4 text-xs font-bold text-white"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveNote(undefined, 'published')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
            >
              <CheckCircle2 className="h-4 w-4" /> Save &amp; Publish Day {selectedDay}
            </button>
          </div>
        </div>
      </form>

      {/* Handwritten Pages Gallery & Safe Atomic Reorder */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              <ImageIcon className="h-4 w-4 text-[#FFD343]" />
              Handwritten Notes Pages ({assets.length})
            </h3>
            <p className="text-xs text-slate-400">
              Compressed automatically to WebP • Drag &amp; drop on desktop or tap ↑/↓ arrows on mobile
            </p>
          </div>

          <label className="min-h-[44px] cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl bg-[#3776AB] px-4 text-xs font-bold text-white">
            <Upload className="h-4 w-4" />
            {uploadingImages ? `Uploading ${uploadPct}%...` : 'Upload Handwritten Pages'}
            <input
              type="file"
              multiple
              accept="image/*"
              disabled={uploadingImages}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleMultiImageUpload(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </label>
        </div>

        {assets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
            No handwritten note images uploaded for Day {String(selectedDay).padStart(2, '0')} yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {assets.map((asset, index) => (
              <div
                key={asset.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex === null || dragIndex === index) return;
                  const copy = [...assets];
                  const [moved] = copy.splice(dragIndex, 1);
                  copy.splice(index, 0, moved);
                  setDragIndex(null);
                  void handleReorder(copy);
                }}
                className="rounded-2xl border border-white/10 bg-[#080F20] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#3776AB]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#38BDF8]">
                    Page {asset.pageNumber}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveAsset(index, -1)}
                      aria-label={`Move page ${asset.pageNumber} up`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === assets.length - 1}
                      onClick={() => handleMoveAsset(index, 1)}
                      aria-label={`Move page ${asset.pageNumber} down`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <img
                  src={asset.imageUrl}
                  alt={`Day ${selectedDay} Page ${asset.pageNumber}`}
                  className="h-44 w-full rounded-xl object-cover border border-white/10"
                />

                <div className="flex gap-2">
                  <label className="min-h-[38px] flex-1 cursor-pointer inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#101C30] text-xs font-semibold text-white">
                    Replace
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleReplaceAsset(asset.id, f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDeleteAssetTarget(asset)}
                    aria-label={`Delete page ${asset.pageNumber}`}
                    className="min-h-[38px] inline-flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#38BDF8]/30 bg-[#0A1128] p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#38BDF8]">
                Student View Preview • Day {String(selectedDay).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="text-xl font-bold text-white">{title}</h3>
            {subtitle && <p className="text-xs font-semibold text-[#FFD343]">{subtitle}</p>}
            <p className="text-xs text-slate-300">{lessonExplanation || description}</p>
            {studyNotes && (
              <div className="rounded-xl border border-white/10 bg-[#050914] p-3 text-xs text-slate-200 whitespace-pre-wrap">
                {studyNotes}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteAssetTarget)}
        title="Delete Handwritten Page"
        message={`Delete Page ${deleteAssetTarget?.pageNumber}? Subsequent page uploads will automatically allocate the next safe page number without overwriting existing pages.`}
        danger
        onConfirm={() => void handleConfirmDeleteAsset()}
        onCancel={() => setDeleteAssetTarget(null)}
      />
    </div>
  );
}
