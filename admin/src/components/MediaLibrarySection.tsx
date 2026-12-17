import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  FolderOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  adminFetch,
  uploadFileViaSignedUrl,
  type AdminMediaBucket,
} from '../lib/adminApi';
import { compressImageFile, formatBytes, formatIstDateTime } from '../utils/cmsHelpers';
import { ConfirmModal } from './common/CmsPrimitives';
import type { AdminMediaAsset, QuickActionKind } from '../types/cms';

export function MediaLibrarySection({
  pendingQuickAction,
  onClearQuickAction,
  onToast,
}: {
  pendingQuickAction?: QuickActionKind | null;
  onClearQuickAction?: () => void;
  onToast: (msg: string) => void;
}) {
  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [bucketFilter, setBucketFilter] = useState<string>('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const [uploadBucket, setUploadBucket] = useState<AdminMediaBucket>('website-assets');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingAsset, setEditingAsset] = useState<AdminMediaAsset | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAltText, setEditAltText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminMediaAsset | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (bucketFilter) qs.set('bucket', bucketFilter);
      if (q.trim()) qs.set('q', q.trim());
      const res = await adminFetch<{ assets: AdminMediaAsset[]; totalBytes: number }>(
        `/api/admin/media?${qs.toString()}`
      );
      setAssets(res.assets);
      setTotalBytes(res.totalBytes ?? 0);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load media assets');
    } finally {
      setLoading(false);
    }
  }, [bucketFilter, q, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (pendingQuickAction === 'upload-media') {
      onClearQuickAction?.();
    }
  }, [pendingQuickAction, onClearQuickAction]);

  const handleMultiUpload = async (files: FileList) => {
    setUploading(true);
    let uploadedCount = 0;
    try {
      for (let i = 0; i < files.length; i += 1) {
        const raw = files[i];
        const compressed = await compressImageFile(raw, { maxWidth: 1600, quality: 0.85 });
        const safeName = compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        await uploadFileViaSignedUrl({
          bucket: uploadBucket,
          storagePath: `${uploadBucket}/${Date.now()}-${safeName}`,
          file: compressed,
          folder: uploadBucket,
          title: raw.name.replace(/\.[^.]+$/, ''),
          onProgress: (pct) => {
            setUploadProgress(Math.round(((i + pct / 100) / files.length) * 100));
          },
        });
        uploadedCount += 1;
      }
      onToast(`Uploaded ${uploadedCount} file(s) cleanly`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleSaveMeta = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    try {
      await adminFetch(`/api/admin/media/${editingAsset.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim() || null,
          altText: editAltText.trim() || null,
        }),
      });
      setEditingAsset(null);
      onToast('Media metadata updated');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update metadata');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminFetch(`/api/admin/media/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      onToast('Media asset removed');
      void load();
    } catch (err) {
      setDeleteTarget(null);
      onToast(err instanceof Error ? err.message : 'Delete blocked');
    }
  };

  const handleCopy = async (asset: AdminMediaAsset) => {
    try {
      await navigator.clipboard.writeText(asset.publicUrl);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId(null), 1500);
      onToast('Public URL copied to clipboard');
    } catch {
      onToast('Clipboard permission unavailable');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Multi Upload */}
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Media &amp; Asset Library</h2>
            <p className="text-xs text-slate-400">
              {assets.length} files tracked • {formatBytes(totalBytes)} total storage
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={uploadBucket}
              onChange={(e) => setUploadBucket(e.target.value as AdminMediaBucket)}
              className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            >
              <option value="website-assets">website-assets</option>
              <option value="notes-assets">notes-assets</option>
              <option value="company-logos">company-logos</option>
              <option value="certificate-assets">certificate-assets</option>
            </select>

            <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 text-xs font-bold text-[#080F20]">
              <Upload className="h-4 w-4" />
              {uploading ? `Uploading ${uploadProgress}%` : 'Upload Files'}
              <input
                type="file"
                multiple
                accept="image/*,application/pdf"
                disabled={uploading}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleMultiUpload(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search filename or title..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Buckets</option>
            <option value="notes-assets">notes-assets</option>
            <option value="company-logos">company-logos</option>
            <option value="website-assets">website-assets</option>
            <option value="certificate-assets">certificate-assets</option>
          </select>
        </div>
      </div>

      {loading && assets.length === 0 ? (
        <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
      ) : assets.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
          <FolderOpen className="mx-auto h-8 w-8 text-[#FFD343]" />
          <p className="mt-2 text-sm font-bold text-white">No media assets found</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const isImg = asset.mimeType.startsWith('image/');
            return (
              <div
                key={asset.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#101C30]/85 p-3 space-y-2.5"
              >
                <div className="flex items-start gap-3">
                  {isImg ? (
                    <img
                      src={asset.publicUrl}
                      alt={asset.altText || asset.fileName}
                      className="h-16 w-16 shrink-0 rounded-xl border border-white/10 object-cover bg-[#080F20]"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#080F20] text-[10px] font-bold uppercase text-[#FFD343]">
                      PDF
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">
                      {asset.title || asset.fileName}
                    </p>
                    <p className="text-[11px] text-[#38BDF8] truncate">{asset.bucket}</p>
                    <p className="text-[10px] text-slate-400">
                      {formatBytes(asset.sizeBytes)} • {formatIstDateTime(asset.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(asset)}
                    className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-2 text-xs text-slate-200"
                  >
                    {copiedId === asset.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy URL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAsset(asset);
                      setEditTitle(asset.title || asset.fileName);
                      setEditAltText(asset.altText || '');
                    }}
                    aria-label="Edit asset metadata"
                    className="min-h-[38px] flex items-center justify-center rounded-xl border border-white/15 bg-[#080F20] px-2.5 text-xs text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={asset.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Download asset"
                    className="min-h-[38px] flex items-center justify-center rounded-xl border border-white/15 bg-[#080F20] px-2.5 text-xs text-[#38BDF8]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(asset)}
                    aria-label={`Delete ${asset.fileName}`}
                    className="min-h-[38px] flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSaveMeta}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#101C30] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Edit Asset Details</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="block text-xs text-slate-300">
              Title
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Alt Text
              <input
                type="text"
                value={editAltText}
                onChange={(e) => setEditAltText(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Media Asset"
        message={`Delete "${deleteTarget?.fileName}"? Assets actively linked by published notes or companies are automatically protected from deletion.`}
        danger
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
