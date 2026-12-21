import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RotateCcw, Save, Upload } from 'lucide-react';
import { adminFetch, uploadFileViaSignedUrl } from '../lib/adminApi';
import { compressImageFile } from '../utils/cmsHelpers';
import type { WebsiteCmsSettings } from '../types/cms';

const FALLBACK_CMS: WebsiteCmsSettings = {
  brandName: 'Python Mama',
  tagline: 'Learn. Practice. Get Hired.',
  description:
    'Interactive Python learning, handwritten notes, randomized quizzes, live coding practice, and tech career opportunities by Python Mama.',
  logoUrl: '/logo/python-mama-logo.jpg',
  contactEmail: 'naveenkota68@gmail.com',
  websiteUrl: 'https://pythonmama.in',
  instagramHandle: '@_python_mama',
  instagramUrl: 'https://www.instagram.com/_python_mama/',
  instagramLatestPostUrl: 'https://www.instagram.com/_python_mama/',
  youtubeHandle: '@python_mamaa',
  youtubeUrl: 'https://youtube.com/@python_mamaa',
  youtubeLatestVideoUrl: 'https://youtube.com/@python_mamaa',
  showNotesSection: true,
  showQuizzesSection: true,
  showCareersSection: true,
  showFeaturedOpportunities: true,
  showAnnouncementsBanner: true,
  smartNotificationsEnabled: true,
  welcomePopupEnabled: true,
  jobAlertsEnabled: true,
  announcementAlertsEnabled: true,
  notificationAudience: 'all',
  notificationPopupDelaySeconds: 18,
  maintenanceMode: false,
  maintenanceMessage:
    'We are upgrading Python Mama. Please check back in a few minutes.',
  heroBadgeNotes: 'Day 01–100',
  heroBadgeQuizzes: 'Quiz & Code',
  heroBadgeCareers: 'Tech Careers',
  certificateCourseTitle: '100 Days of Python',
  certificatePassPercent: 60,
};

export function WebsiteSettingsSection({
  onDirtyChange,
  onToast,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}) {
  const [cms, setCms] = useState<WebsiteCmsSettings>(FALLBACK_CMS);
  const [initialJson, setInitialJson] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await adminFetch<Record<string, unknown>>('/api/admin/settings');
      const existingCms =
        typeof raw.website_cms === 'object' && raw.website_cms !== null
          ? (raw.website_cms as Partial<WebsiteCmsSettings>)
          : {};
      const merged: WebsiteCmsSettings = {
        ...FALLBACK_CMS,
        ...existingCms,
        tagline:
          (typeof raw.tagline === 'string' ? raw.tagline : null) ||
          existingCms.tagline ||
          FALLBACK_CMS.tagline,
      };
      setCms(merged);
      setInitialJson(JSON.stringify(merged));
      onDirtyChange(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, [onDirtyChange, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!initialJson) return;
    onDirtyChange(JSON.stringify(cms) !== initialJson);
  }, [cms, initialJson, onDirtyChange]);

  const handleLogoUpload = async (file: File) => {
    setUploadingLogo(true);
    try {
      const compressed = await compressImageFile(file, { maxWidth: 800, quality: 0.9 });
      const path = `brand/logo-${Date.now()}.webp`;
      const publicUrl = await uploadFileViaSignedUrl({
        bucket: 'website-assets',
        storagePath: path,
        file: compressed,
        folder: 'website-assets',
        title: 'Python Mama Website Logo',
      });
      setCms((p) => ({ ...p, logoUrl: publicUrl }));
      onToast('Brand logo uploaded. Click Save Settings to apply.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          tagline: cms.tagline,
          website_cms: cms,
        }),
      });
      setInitialJson(JSON.stringify(cms));
      onDirtyChange(false);
      onToast('Website settings saved & live across student website');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/5" />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Website CMS Settings</h2>
          <p className="text-xs text-slate-400">
            Configure branding, social handles, section visibility, certificates &amp; maintenance mode
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-xs font-semibold text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 text-xs font-bold text-[#080F20]"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Brand Identity */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
          Brand &amp; Homepage Identity
        </h3>
        <div className="flex flex-wrap items-center gap-4">
          <img
            src={cms.logoUrl}
            alt={cms.brandName}
            className="h-16 w-16 rounded-full border-2 border-[#FFD343]/60 object-cover bg-[#080F20]"
          />
          <div className="flex-1 min-w-[200px] space-y-2">
            <label className="block text-xs text-slate-300">
              Brand Logo URL
              <input
                type="text"
                value={cms.logoUrl}
                onChange={(e) => setCms((p) => ({ ...p, logoUrl: e.target.value }))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
              />
            </label>
          </div>
          <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#3776AB] px-4 text-xs font-bold text-white">
            <Upload className="h-4 w-4" />
            {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleLogoUpload(file);
              }}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-300">
            Brand Name
            <input
              type="text"
              value={cms.brandName}
              onChange={(e) => setCms((p) => ({ ...p, brandName: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Primary Tagline
            <input
              type="text"
              value={cms.tagline}
              onChange={(e) => setCms((p) => ({ ...p, tagline: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-slate-300 sm:col-span-2">
            SEO Description
            <textarea
              rows={2}
              value={cms.description}
              onChange={(e) => setCms((p) => ({ ...p, description: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Website URL
            <input
              type="url"
              value={cms.websiteUrl}
              onChange={(e) => setCms((p) => ({ ...p, websiteUrl: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Support / Contact Email
            <input
              type="email"
              value={cms.contactEmail}
              onChange={(e) => setCms((p) => ({ ...p, contactEmail: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs text-slate-300">
            Notes Card Badge
            <input
              type="text"
              value={cms.heroBadgeNotes}
              onChange={(e) => setCms((p) => ({ ...p, heroBadgeNotes: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Quiz Card Badge
            <input
              type="text"
              value={cms.heroBadgeQuizzes}
              onChange={(e) => setCms((p) => ({ ...p, heroBadgeQuizzes: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Careers Card Badge
            <input
              type="text"
              value={cms.heroBadgeCareers}
              onChange={(e) => setCms((p) => ({ ...p, heroBadgeCareers: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
        </div>
      </section>

      {/* Social Links */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
          Social Media Profiles
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs text-slate-300">
            Instagram Handle
            <input
              type="text"
              value={cms.instagramHandle}
              onChange={(e) => setCms((p) => ({ ...p, instagramHandle: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Instagram URL
            <input
              type="url"
              value={cms.instagramUrl}
              onChange={(e) => setCms((p) => ({ ...p, instagramUrl: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Latest Reel / Post URL
            <input
              type="url"
              value={cms.instagramLatestPostUrl}
              onChange={(e) => setCms((p) => ({ ...p, instagramLatestPostUrl: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>

          <label className="block text-xs text-slate-300">
            YouTube Handle
            <input
              type="text"
              value={cms.youtubeHandle}
              onChange={(e) => setCms((p) => ({ ...p, youtubeHandle: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            YouTube URL
            <input
              type="url"
              value={cms.youtubeUrl}
              onChange={(e) => setCms((p) => ({ ...p, youtubeUrl: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Latest Video URL
            <input
              type="url"
              value={cms.youtubeLatestVideoUrl}
              onChange={(e) => setCms((p) => ({ ...p, youtubeLatestVideoUrl: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-sky-400/25 bg-[#101C30]/85 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-sky-300">Smart notifications</h3>
          <p className="mt-1 text-xs text-slate-400">New published jobs appear automatically for up to seven days. Use Announcements to schedule custom messages with a CTA and end date.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            { key: 'smartNotificationsEnabled', label: 'Enable notification center & pop-ups' },
            { key: 'welcomePopupEnabled', label: 'Welcome / registration suggestion (guests)' },
            { key: 'jobAlertsEnabled', label: 'Automatic new job & internship alerts' },
            { key: 'announcementAlertsEnabled', label: 'Custom announcement notifications' },
          ] as const).map(toggle => (
            <label key={toggle.key} className="flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs font-semibold text-white">
              <input type="checkbox" checked={cms[toggle.key]} onChange={e => setCms(p => ({ ...p, [toggle.key]: e.target.checked }))} className="h-5 w-5 accent-sky-400" />
              {toggle.label}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-300">Job and announcement audience
            <select value={cms.notificationAudience} onChange={e => setCms(p => ({ ...p, notificationAudience: e.target.value as WebsiteCmsSettings['notificationAudience'] }))} className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white">
              <option value="all">All visitors</option><option value="guests">Guests only</option><option value="members">Signed-in members only</option>
            </select>
          </label>
          <label className="block text-xs text-slate-300">Initial pop-up delay (seconds)
            <input type="number" min={15} max={60} required value={cms.notificationPopupDelaySeconds} onChange={e => setCms(p => ({ ...p, notificationPopupDelaySeconds: Number(e.target.value) }))} className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"/>
          </label>
        </div>
        <p className="text-xs text-slate-400">Welcome suggestions are snoozed for seven days. Maximum two unsolicited pop-ups per tab session, spaced at least 90 seconds apart. Visitors can opt out on their device. See Site Analytics for views, clicks and dismissals.</p>
      </section>

      {/* Feature Toggles & Maintenance Mode */}
      <section className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
          Section Visibility &amp; Certificate Defaults
        </h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              { key: 'showNotesSection', label: 'Show Notes Section' },
              { key: 'showQuizzesSection', label: 'Show Quizzes Section' },
              { key: 'showCareersSection', label: 'Show Careers Section' },
              { key: 'showFeaturedOpportunities', label: 'Show Featured Jobs on Home' },
              { key: 'showAnnouncementsBanner', label: 'Show Live Announcements Banner' },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs font-semibold text-white"
            >
              <input
                type="checkbox"
                checked={Boolean(cms[toggle.key])}
                onChange={(e) =>
                  setCms((p) => ({ ...p, [toggle.key]: e.target.checked }))
                }
                className="h-5 w-5 rounded border-white/25"
              />
              {toggle.label}
            </label>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 pt-2">
          <label className="block text-xs text-slate-300">
            Certificate Course Title
            <input
              type="text"
              value={cms.certificateCourseTitle}
              onChange={(e) =>
                setCms((p) => ({ ...p, certificateCourseTitle: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
          <label className="block text-xs text-slate-300">
            Grand Test Pass Threshold (%)
            <input
              type="number"
              min={40}
              max={90}
              value={cms.certificatePassPercent}
              onChange={(e) =>
                setCms((p) => ({
                  ...p,
                  certificatePassPercent: Number(e.target.value || 60),
                }))
              }
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            />
          </label>
        </div>

        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-bold text-rose-200">
            <input
              type="checkbox"
              checked={cms.maintenanceMode}
              onChange={(e) =>
                setCms((p) => ({ ...p, maintenanceMode: e.target.checked }))
              }
              className="h-5 w-5 rounded border-rose-400"
            />
            Enable Student Website Maintenance Mode (Hides public pages temporarily)
          </label>
          {cms.maintenanceMode && (
            <input
              type="text"
              value={cms.maintenanceMessage}
              onChange={(e) =>
                setCms((p) => ({ ...p, maintenanceMessage: e.target.value }))
              }
              className="min-h-[44px] w-full rounded-xl border border-rose-400/30 bg-[#080F20] px-3 text-xs text-white"
            />
          )}
        </div>
      </section>
    </form>
  );
}
