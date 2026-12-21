import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Archive,
  Briefcase,
  Building2,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  adminFetch,
  uploadFileViaSignedUrl,
} from '../lib/adminApi';
import {
  compressImageFile,
  fromIstDatetimeLocalToIso,
  slugifyPreview,
  splitCommaList,
  splitNewlineList,
  toIstDatetimeLocalValue,
} from '../utils/cmsHelpers';
import { ConfirmModal, PaginationBar, StatusBadge } from './common/CmsPrimitives';
import type { AdminCompany, AdminOpportunity, QuickActionKind } from '../types/cms';

type CareersViewTab =
  | 'all'
  | 'job'
  | 'internship'
  | 'companies'
  | 'draft'
  | 'active'
  | 'closed'
  | 'archived';

interface OpportunityFormState {
  id?: string;
  companyId: string;
  role: string;
  slug: string;
  opportunityType: 'job' | 'internship';
  department: string;
  location: string;
  locationsText: string;
  workMode: 'Remote' | 'Hybrid' | 'On-site' | 'Not Disclosed';
  experience: string;
  isFresherEligible: boolean;
  employmentType: string;
  salary: string;
  stipend: string;
  qualification: string;
  eligibleDegreesText: string;
  eligibleBatchesText: string;
  branchesText: string;
  skillsText: string;
  preferredSkillsText: string;
  description: string;
  responsibilitiesText: string;
  requirementsText: string;
  selectionProcessText: string;
  additionalRequirements: string;
  applyUrl: string;
  applicationPlatform: string;
  sourceUrl: string;
  postedDate: string;
  expiryDate: string;
  lastVerifiedAt: string;
  scheduledPublishLocal: string;
  status: 'draft' | 'scheduled' | 'active' | 'closed' | 'demo_preview' | 'archived';
  featured: boolean;
}

interface CompanyFormState {
  id?: string;
  name: string;
  slug: string;
  industry: string;
  brandColor: string;
  logo: string;
  shortDescription: string;
  fullDescription: string;
  businessActivities: string;
  website: string;
  careersUrl: string;
  status: 'draft' | 'published' | 'archived';
  isIllustrative: boolean;
}

const EMPTY_COMPANY: CompanyFormState = {
  name: '',
  slug: '',
  industry: 'Technology',
  brandColor: '#3776AB',
  logo: '',
  shortDescription: '',
  fullDescription: '',
  businessActivities: '',
  website: '',
  careersUrl: '',
  status: 'published',
  isIllustrative: false,
};

function createEmptyOpportunity(
  type: 'job' | 'internship',
  companyId = ''
): OpportunityFormState {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return {
    companyId,
    role: '',
    slug: '',
    opportunityType: type,
    department: '',
    location: 'Bengaluru / Remote',
    locationsText: 'Bengaluru, Remote',
    workMode: 'Not Disclosed',
    experience: type === 'internship' ? '0 years (Students / Freshers)' : '0–2 years',
    isFresherEligible: true,
    employmentType: type === 'internship' ? 'Internship' : 'Full-Time',
    salary: '',
    stipend: '',
    qualification: 'B.E / B.Tech / BCA / MCA / B.Sc',
    eligibleDegreesText: 'B.Tech, BCA, MCA, B.Sc',
    eligibleBatchesText: '2025, 2026',
    branchesText: 'CSE, IT, ECE, Any Graduate',
    skillsText: 'Python, SQL, Problem Solving',
    preferredSkillsText: 'Git, FastAPI, Django',
    description: '',
    responsibilitiesText: '',
    requirementsText: '',
    selectionProcessText: 'Resume Shortlist\nOnline Assessment\nTechnical Interview\nHR Discussion',
    additionalRequirements: '',
    applyUrl: '',
    applicationPlatform: 'Official Company Careers',
    sourceUrl: '',
    postedDate: today,
    expiryDate: '',
    lastVerifiedAt: today,
    scheduledPublishLocal: '',
    status: 'draft',
    featured: false,
  };
}

function mapOppToForm(o: AdminOpportunity): OpportunityFormState {
  return {
    id: o.id,
    companyId: o.companyId,
    role: o.role,
    slug: o.slug,
    opportunityType: o.opportunityType,
    department: o.department ?? '',
    location: o.location,
    locationsText: (o.locations?.length ? o.locations : [o.location]).join(', '),
    workMode: o.workMode,
    experience: o.experience,
    isFresherEligible: o.isFresherEligible,
    employmentType: o.employmentType,
    salary: o.salary ?? '',
    stipend: o.stipend ?? '',
    qualification: o.qualification ?? '',
    eligibleDegreesText: (o.eligibleDegrees ?? []).join(', '),
    eligibleBatchesText: (o.eligibleBatches ?? []).join(', '),
    branchesText: (o.branches ?? []).join(', '),
    skillsText: (o.skills ?? []).join(', '),
    preferredSkillsText: (o.preferredSkills ?? []).join(', '),
    description: o.description,
    responsibilitiesText: (o.responsibilities ?? []).join('\n'),
    requirementsText: (o.requirements ?? []).join('\n'),
    selectionProcessText: (o.selectionProcess ?? []).join('\n'),
    additionalRequirements: o.additionalRequirements ?? '',
    applyUrl: o.applyUrl ?? '',
    applicationPlatform: o.applicationPlatform ?? '',
    sourceUrl: o.sourceUrl ?? '',
    postedDate: o.postedDate ? String(o.postedDate).slice(0, 10) : '',
    expiryDate: o.expiryDate ? String(o.expiryDate).slice(0, 10) : '',
    lastVerifiedAt: o.lastVerifiedAt ? String(o.lastVerifiedAt).slice(0, 10) : '',
    scheduledPublishLocal: toIstDatetimeLocalValue(o.scheduledPublishAt),
    status: (o.rawStatus || o.status || 'draft') as OpportunityFormState['status'],
    featured: Boolean(o.featured),
  };
}

export function CareersManagerSection({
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
  const [viewTab, setViewTab] = useState<CareersViewTab>('all');
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [opportunities, setOpportunities] = useState<AdminOpportunity[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'deadline'>('newest');
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Editors
  const [oppModalOpen, setOppModalOpen] = useState(false);
  const [oppForm, setOppForm] = useState<OpportunityFormState>(() =>
    createEmptyOpportunity('job')
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [duplicateConflict, setDuplicateConflict] = useState<string | null>(null);
  const [savingOpp, setSavingOpp] = useState(false);
  const [previewOpp, setPreviewOpp] = useState<OpportunityFormState | null>(null);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [inlineCompanyOpen, setInlineCompanyOpen] = useState(false);
  const [companyForm, setCompanyForm] = useState<CompanyFormState>(EMPTY_COMPANY);
  const [savingCompany, setSavingCompany] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'opportunity' | 'company' | 'bulk';
    id?: string;
    label: string;
    bulkAction?: 'publish' | 'unpublish' | 'close' | 'archive';
  } | null>(null);

  useEffect(() => {
    onDirtyChange(oppModalOpen || companyModalOpen);
  }, [oppModalOpen, companyModalOpen, onDirtyChange]);

  const loadCompanies = useCallback(async () => {
    const res = await adminFetch<{ companies: AdminCompany[] }>(
      '/api/admin/companies?includeInactive=true'
    );
    setCompanies(res.companies);
    return res.companies;
  }, []);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', String(pageSize));
      qs.set('sort', sort);
      if (search.trim()) qs.set('q', search.trim());
      if (companyFilter) qs.set('companyId', companyFilter);
      if (viewTab === 'job' || viewTab === 'internship') qs.set('type', viewTab);
      if (['draft', 'active', 'closed', 'archived'].includes(viewTab)) {
        qs.set('status', viewTab);
      }

      const [oppRes] = await Promise.all([
        adminFetch<{ opportunities: AdminOpportunity[]; total: number }>(
          `/api/admin/opportunities?${qs.toString()}`
        ),
        loadCompanies(),
      ]);
      setOpportunities(oppRes.opportunities);
      setTotal(oppRes.total);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load careers data');
    } finally {
      setLoading(false);
    }
  }, [page, sort, search, companyFilter, viewTab, loadCompanies, onToast]);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  // Trigger quick action from bottom sheet
  useEffect(() => {
    if (!pendingQuickAction) return;
    if (pendingQuickAction === 'add-job' || pendingQuickAction === 'add-internship') {
      setOppForm(
        createEmptyOpportunity(
          pendingQuickAction === 'add-internship' ? 'internship' : 'job',
          companies[0]?.id ?? ''
        )
      );
      setSlugTouched(false);
      setDuplicateConflict(null);
      setOppModalOpen(true);
      onClearQuickAction?.();
    } else if (pendingQuickAction === 'add-company') {
      setViewTab('companies');
      setCompanyForm(EMPTY_COMPANY);
      setCompanyModalOpen(true);
      onClearQuickAction?.();
    }
  }, [pendingQuickAction, companies, onClearQuickAction]);

  const handleOpenNewOpp = (type: 'job' | 'internship') => {
    setOppForm(createEmptyOpportunity(type, companies[0]?.id ?? ''));
    setSlugTouched(false);
    setDuplicateConflict(null);
    setInlineCompanyOpen(false);
    setOppModalOpen(true);
  };

  const handleUploadCompanyLogo = async (file: File) => {
    setUploadingLogo(true);
    try {
      const compressed = await compressImageFile(file, { maxWidth: 640, quality: 0.88 });
      const slug = slugifyPreview(companyForm.slug || companyForm.name || 'company');
      const path = `${slug}/${Date.now()}-${compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const url = await uploadFileViaSignedUrl({
        bucket: 'company-logos',
        storagePath: path,
        file: compressed,
        folder: 'company-logos',
        title: `${companyForm.name || slug} Logo`,
      });
      setCompanyForm((prev) => ({ ...prev, logo: url }));
      onToast('Company logo uploaded');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveCompany = async (e: FormEvent, inlineMode = false) => {
    e.preventDefault();
    setSavingCompany(true);
    try {
      const payload = {
        ...companyForm,
        slug: slugifyPreview(companyForm.slug || companyForm.name),
        logo: companyForm.logo.trim() || null,
        website: companyForm.website.trim() || null,
        careersUrl: companyForm.careersUrl.trim() || null,
      };
      const saved = await adminFetch<AdminCompany>(
        companyForm.id
          ? `/api/admin/companies/${companyForm.id}`
          : '/api/admin/companies',
        {
          method: companyForm.id ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      await loadCompanies();
      if (inlineMode) {
        setOppForm((prev) => ({ ...prev, companyId: saved.id }));
        setInlineCompanyOpen(false);
      } else {
        setCompanyModalOpen(false);
      }
      onToast(`Company "${saved.name}" saved`);
      void loadOpportunities();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save company');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleSaveOpportunity = async (
    targetStatus?: OpportunityFormState['status'],
    allowDuplicate = false
  ) => {
    if (!oppForm.companyId) {
      onToast('Select or create a company first.');
      return;
    }
    if (!oppForm.role.trim() || !oppForm.description.trim()) {
      onToast('Job role title and description are required.');
      return;
    }
    const finalStatus = targetStatus ?? oppForm.status;
    if (finalStatus === 'scheduled' && !oppForm.scheduledPublishLocal) {
      onToast('Select a scheduled publish date/time (IST).');
      return;
    }

    setSavingOpp(true);
    setDuplicateConflict(null);
    try {
      const locations = splitCommaList(oppForm.locationsText);
      const bodyPayload = {
        id: oppForm.id,
        companyId: oppForm.companyId,
        role: oppForm.role.trim(),
        slug: slugifyPreview(oppForm.slug || oppForm.role),
        opportunityType: oppForm.opportunityType,
        department: oppForm.department.trim() || null,
        location: oppForm.location.trim() || locations[0] || 'Remote',
        locations,
        workMode: oppForm.workMode,
        experience: oppForm.experience.trim() || '0-2 years',
        isFresherEligible: oppForm.isFresherEligible,
        employmentType: oppForm.employmentType.trim() || 'Full-Time',
        salary: oppForm.salary.trim() || null,
        stipend: oppForm.stipend.trim() || null,
        qualification: oppForm.qualification.trim() || null,
        eligibleDegrees: splitCommaList(oppForm.eligibleDegreesText),
        eligibleBatches: splitCommaList(oppForm.eligibleBatchesText),
        branches: splitCommaList(oppForm.branchesText),
        skills: splitCommaList(oppForm.skillsText),
        preferredSkills: splitCommaList(oppForm.preferredSkillsText),
        description: oppForm.description.trim(),
        responsibilities: splitNewlineList(oppForm.responsibilitiesText),
        requirements: splitNewlineList(oppForm.requirementsText),
        selectionProcess: splitNewlineList(oppForm.selectionProcessText),
        additionalRequirements: oppForm.additionalRequirements.trim() || null,
        applyUrl: oppForm.applyUrl.trim() || null,
        applicationPlatform: oppForm.applicationPlatform.trim() || null,
        sourceUrl: oppForm.sourceUrl.trim() || null,
        postedDate: oppForm.postedDate || null,
        expiryDate: oppForm.expiryDate || null,
        lastVerifiedAt: oppForm.lastVerifiedAt || null,
        scheduledPublishAt: oppForm.scheduledPublishLocal
          ? fromIstDatetimeLocalToIso(oppForm.scheduledPublishLocal)
          : null,
        status: finalStatus,
        featured: oppForm.featured,
        allowDuplicateRole: allowDuplicate,
      };

      const saved = await adminFetch<AdminOpportunity>(
        oppForm.id
          ? `/api/admin/opportunities/${oppForm.id}`
          : '/api/admin/opportunities',
        {
          method: oppForm.id ? 'PUT' : 'POST',
          body: JSON.stringify(bodyPayload),
        }
      );

      setOppModalOpen(false);
      onToast(
        `${saved.role} (${finalStatus === 'active' ? 'Published live' : finalStatus}) saved`
      );
      void loadOpportunities();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save opportunity';
      if (msg.toLowerCase().includes('already exists')) {
        setDuplicateConflict(msg);
      } else {
        onToast(msg);
      }
    } finally {
      setSavingOpp(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: string) => {
    try {
      await adminFetch(`/api/admin/opportunities/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast(`Opportunity updated to ${nextStatus}`);
      void loadOpportunities();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      const copy = await adminFetch<AdminOpportunity>(
        `/api/admin/opportunities/${id}/duplicate`,
        { method: 'POST' }
      );
      onToast(`Duplicated "${copy.role}" as draft`);
      void loadOpportunities();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Duplicate failed');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.kind === 'opportunity' && confirmDelete.id) {
        await adminFetch(`/api/admin/opportunities/${confirmDelete.id}`, {
          method: 'DELETE',
        });
        onToast('Opportunity permanently deleted');
      } else if (confirmDelete.kind === 'company' && confirmDelete.id) {
        await adminFetch(`/api/admin/companies/${confirmDelete.id}`, {
          method: 'DELETE',
        });
        onToast('Company deleted');
      } else if (confirmDelete.kind === 'bulk' && confirmDelete.bulkAction) {
        await adminFetch('/api/admin/opportunities/bulk', {
          method: 'POST',
          body: JSON.stringify({
            ids: selectedIds,
            action: confirmDelete.bulkAction,
          }),
        });
        setSelectedIds([]);
        onToast(`Bulk ${confirmDelete.bulkAction} completed`);
      }
      setConfirmDelete(null);
      void loadOpportunities();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Action Buttons */}
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Careers &amp; Companies CMS</h2>
            <p className="text-xs text-slate-400">
              Create, schedule, publish, feature, close or archive live jobs &amp; companies directly
            </p>
          </div>
          <div className="grid grid-cols-3 sm:flex gap-2">
            <button
              type="button"
              onClick={() => handleOpenNewOpp('job')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3776AB] px-3 text-xs font-bold text-white hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> Add Job
            </button>
            <button
              type="button"
              onClick={() => handleOpenNewOpp('internship')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFD343] px-3 text-xs font-bold text-[#080F20] hover:brightness-105"
            >
              <Plus className="h-4 w-4" /> Internship
            </button>
            <button
              type="button"
              onClick={() => {
                setCompanyForm(EMPTY_COMPANY);
                setCompanyModalOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Building2 className="h-4 w-4" /> Company
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'job', label: 'Jobs' },
              { id: 'internship', label: 'Internships' },
              { id: 'companies', label: `Companies (${companies.length})` },
              { id: 'draft', label: 'Drafts' },
              { id: 'active', label: 'Published' },
              { id: 'closed', label: 'Expired / Closed' },
              { id: 'archived', label: 'Archived' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setViewTab(t.id);
                setPage(1);
                setSelectedIds([]);
              }}
              className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition ${
                viewTab === t.id
                  ? 'bg-[#38BDF8] text-[#080F20]'
                  : 'border border-white/10 bg-[#080F20] text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search & Filters */}
        {viewTab !== 'companies' && (
          <div className="grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search role, company, location, skills..."
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
            <select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            >
              <option value="">All Companies</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="deadline">Earliest Deadline</option>
            </select>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && viewTab !== 'companies' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FFD343]/40 bg-[#FFD343]/10 px-4 py-2.5">
          <span className="text-xs font-bold text-[#FFD343]">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setConfirmDelete({
                  kind: 'bulk',
                  bulkAction: 'publish',
                  label: `Publish ${selectedIds.length} opportunities live?`,
                })
              }
              className="min-h-[38px] rounded-lg bg-emerald-500 px-3 text-xs font-bold text-white"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() =>
                setConfirmDelete({
                  kind: 'bulk',
                  bulkAction: 'unpublish',
                  label: `Move ${selectedIds.length} opportunities to Draft?`,
                })
              }
              className="min-h-[38px] rounded-lg bg-amber-500 px-3 text-xs font-bold text-[#080F20]"
            >
              Unpublish
            </button>
            <button
              type="button"
              onClick={() =>
                setConfirmDelete({
                  kind: 'bulk',
                  bulkAction: 'archive',
                  label: `Archive ${selectedIds.length} opportunities?`,
                })
              }
              className="min-h-[38px] rounded-lg border border-white/20 px-3 text-xs font-semibold text-white"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[38px] px-2 text-xs text-slate-300"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Companies View */}
      {viewTab === 'companies' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                {c.logo ? (
                  <img
                    src={c.logo}
                    alt={c.name}
                    className="h-12 w-12 shrink-0 rounded-full border border-white/15 bg-white object-cover"
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: c.brandColor || '#3776AB' }}
                  >
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-bold text-white">{c.name}</h3>
                    <StatusBadge status={c.status || (c.isActive ? 'published' : 'archived')} />
                  </div>
                  <p className="text-[11px] text-[#38BDF8]">{c.industry}</p>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                    {c.shortDescription}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setCompanyForm({
                      id: c.id,
                      name: c.name,
                      slug: c.slug,
                      industry: c.industry,
                      brandColor: c.brandColor || '#3776AB',
                      logo: c.logo || '',
                      shortDescription: c.shortDescription || '',
                      fullDescription: c.fullDescription || '',
                      businessActivities: c.businessActivities || '',
                      website: c.website || '',
                      careersUrl: c.careersUrl || '',
                      status: (c.status as CompanyFormState['status']) || 'published',
                      isIllustrative: Boolean(c.isIllustrative),
                    });
                    setCompanyModalOpen(true);
                  }}
                  className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenNewOpp('job')
                  }
                  className="min-h-[40px] rounded-xl bg-[#3776AB]/30 px-3 text-xs font-semibold text-[#38BDF8]"
                >
                  + Job
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDelete({
                      kind: 'company',
                      id: c.id,
                      label: `Delete company "${c.name}"? Only companies with zero linked opportunities can be deleted.`,
                    })
                  }
                  aria-label={`Delete ${c.name}`}
                  className="min-h-[40px] flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Opportunities List (Mobile Cards + Desktop Table) */
        <div className="space-y-3">
          {loading && opportunities.length === 0 ? (
            <div className="space-y-2 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-2xl border border-white/10 bg-white/5" />
              ))}
            </div>
          ) : opportunities.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
              <Briefcase className="mx-auto h-8 w-8 text-[#FFD343]" />
              <p className="mt-2 text-sm font-bold text-white">No opportunities match this filter</p>
              <p className="mt-1 text-xs text-slate-400">
                Create a job or internship to publish directly to the student website.
              </p>
            </div>
          ) : (
            opportunities.map((opp) => {
              const checked = selectedIds.includes(opp.id);
              const isPublished = opp.rawStatus === 'active' || opp.status === 'active';
              return (
                <div
                  key={opp.id}
                  className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          checked ? prev.filter((id) => id !== opp.id) : [...prev, opp.id]
                        )
                      }
                      aria-label={`Select ${opp.role}`}
                      className="mt-1 h-5 w-5 rounded border-white/25 bg-[#080F20]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#38BDF8]">
                          {opp.company?.name ?? opp.companyId}
                        </span>
                        <StatusBadge status={opp.status} />
                        <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                          {opp.opportunityType}
                        </span>
                        {opp.featured && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD343]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFD343]">
                            <Star className="h-3 w-3 fill-current" /> Featured
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-base font-bold text-white">{opp.role}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {opp.location} • {opp.workMode} • {opp.experience}
                        {opp.salary ? ` • ${opp.salary}` : opp.stipend ? ` • ${opp.stipend}` : ''}
                      </p>
                      {opp.expiryDate && (
                        <p className="text-[11px] text-slate-500">
                          Deadline: {String(opp.expiryDate).slice(0, 10)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setOppForm(mapOppToForm(opp));
                        setSlugTouched(true);
                        setDuplicateConflict(null);
                        setOppModalOpen(true);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewOpp(mapOppToForm(opp))}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-slate-200"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Preview
                    </button>

                    {isPublished ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(opp.id, 'draft')}
                        className="min-h-[40px] rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 text-xs font-semibold text-[#FFD343]"
                      >
                        Unpublish
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(opp.id, 'active')}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 text-xs font-bold text-emerald-300"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDuplicate(opp.id)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-slate-300"
                    >
                      <Copy className="h-3.5 w-3.5" /> Duplicate
                    </button>

                    {opp.rawStatus !== 'archived' ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(opp.id, 'archived')}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs text-slate-400"
                      >
                        <Archive className="h-3.5 w-3.5" /> Archive
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(opp.id, 'draft')}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3 text-xs text-[#38BDF8]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          kind: 'opportunity',
                          id: opp.id,
                          label: `Permanently delete "${opp.role}"? Consider Archive if you want to preserve history.`,
                        })
                      }
                      aria-label={`Delete ${opp.role}`}
                      className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Full-Screen / Modal Opportunity Editor */}
      {oppModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <div className="flex h-full sm:h-auto sm:max-h-[92vh] w-full max-w-3xl flex-col sm:rounded-3xl border border-white/15 bg-[#0D162C] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div>
                <h3 className="text-base font-bold text-white">
                  {oppForm.id
                    ? `Edit ${oppForm.opportunityType === 'internship' ? 'Internship' : 'Job'}`
                    : `Create New ${oppForm.opportunityType === 'internship' ? 'Internship' : 'Job'}`}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Slug preview: <code className="text-[#38BDF8]">{slugifyPreview(oppForm.slug || oppForm.role || 'role')}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOppModalOpen(false)}
                aria-label="Close opportunity editor"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {duplicateConflict && (
                <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 p-3.5 text-xs text-amber-100 space-y-2">
                  <p>{duplicateConflict}</p>
                  <button
                    type="button"
                    onClick={() => void handleSaveOpportunity(undefined, true)}
                    className="min-h-[38px] rounded-xl bg-[#FFD343] px-3.5 text-xs font-bold text-[#080F20]"
                  >
                    Create Duplicate Role Anyway
                  </button>
                </div>
              )}

              {/* Section 1: Company Selection + Inline Create */}
              <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                    1. Company Information
                  </h4>
                  <button
                    type="button"
                    onClick={() => setInlineCompanyOpen((v) => !v)}
                    className="text-xs font-semibold text-[#FFD343] hover:underline"
                  >
                    {inlineCompanyOpen ? 'Cancel Inline Company' : '+ Create Company Inline'}
                  </button>
                </div>

                {!inlineCompanyOpen ? (
                  <select
                    value={oppForm.companyId}
                    onChange={(e) =>
                      setOppForm((p) => ({ ...p, companyId: e.target.value }))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                  >
                    <option value="">Select company...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.industry})
                      </option>
                    ))}
                  </select>
                ) : (
                  <form
                    onSubmit={(e) => void handleSaveCompany(e, true)}
                    className="space-y-3 rounded-xl border border-emerald-400/25 bg-[#080F20] p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        placeholder="Company Name (e.g. Zoho)"
                        value={companyForm.name}
                        onChange={(e) =>
                          setCompanyForm((p) => ({ ...p, name: e.target.value }))
                        }
                        className="min-h-[44px] rounded-xl border border-white/15 bg-[#101C30] px-3 text-xs text-white"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Industry (e.g. Enterprise SaaS)"
                        value={companyForm.industry}
                        onChange={(e) =>
                          setCompanyForm((p) => ({ ...p, industry: e.target.value }))
                        }
                        className="min-h-[44px] rounded-xl border border-white/15 bg-[#101C30] px-3 text-xs text-white"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Short company summary"
                      value={companyForm.shortDescription}
                      onChange={(e) =>
                        setCompanyForm((p) => ({
                          ...p,
                          shortDescription: e.target.value,
                          fullDescription: p.fullDescription || e.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#101C30] px-3 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={savingCompany}
                      className="min-h-[42px] rounded-xl bg-emerald-500 px-4 text-xs font-bold text-white"
                    >
                      {savingCompany ? 'Saving...' : 'Save & Select Company'}
                    </button>
                  </form>
                )}
              </div>

              {/* Section 2: Opportunity Core */}
              <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                  2. Role &amp; Eligibility Details
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-300">
                    Role Title *
                    <input
                      type="text"
                      value={oppForm.role}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOppForm((p) => ({
                          ...p,
                          role: val,
                          slug: slugTouched ? p.slug : slugifyPreview(val),
                        }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    URL Slug
                    <input
                      type="text"
                      value={oppForm.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setOppForm((p) => ({ ...p, slug: e.target.value }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    Opportunity Type
                    <select
                      value={oppForm.opportunityType}
                      onChange={(e) =>
                        setOppForm((p) => ({
                          ...p,
                          opportunityType: e.target.value as 'job' | 'internship',
                          employmentType:
                            e.target.value === 'internship' ? 'Internship' : 'Full-Time',
                        }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    >
                      <option value="job">Job</option>
                      <option value="internship">Internship</option>
                    </select>
                  </label>

                  <label className="block text-xs text-slate-300">
                    Employment Type
                    <input
                      type="text"
                      value={oppForm.employmentType}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, employmentType: e.target.value }))
                      }
                      placeholder="Full-Time / Internship / Contract"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    Primary Location
                    <input
                      type="text"
                      value={oppForm.location}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, location: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    Work Mode
                    <select
                      value={oppForm.workMode}
                      onChange={(e) =>
                        setOppForm((p) => ({
                          ...p,
                          workMode: e.target.value as OpportunityFormState['workMode'],
                        }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    >
                      <option value="Remote">Remote</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="On-site">On-site</option>
                      <option value="Not Disclosed">Not Disclosed</option>
                    </select>
                  </label>

                  <label className="block text-xs text-slate-300">
                    Experience Required
                    <input
                      type="text"
                      value={oppForm.experience}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, experience: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>

                  <label className="block text-xs text-slate-300">
                    {oppForm.opportunityType === 'internship'
                      ? 'Stipend (optional)'
                      : 'Salary / CTC (optional)'}
                    <input
                      type="text"
                      value={oppForm.opportunityType === 'internship' ? oppForm.stipend : oppForm.salary}
                      onChange={(e) =>
                        setOppForm((p) =>
                          p.opportunityType === 'internship'
                            ? { ...p, stipend: e.target.value }
                            : { ...p, salary: e.target.value }
                        )
                      }
                      placeholder={oppForm.opportunityType === 'internship' ? '₹35,000 / month' : '₹8–14 LPA'}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                    />
                  </label>
                </div>

                <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={oppForm.isFresherEligible}
                    onChange={(e) =>
                      setOppForm((p) => ({ ...p, isFresherEligible: e.target.checked }))
                    }
                    className="h-5 w-5 rounded border-white/25 bg-[#080F20]"
                  />
                  Freshers Eligible
                </label>

                <label className="block text-xs text-slate-300">
                  Role Description *
                  <textarea
                    rows={3}
                    value={oppForm.description}
                    onChange={(e) =>
                      setOppForm((p) => ({ ...p, description: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-sm text-white"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-300">
                    Qualification
                    <input
                      type="text"
                      value={oppForm.qualification}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, qualification: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Eligible Batches (comma-separated)
                    <input
                      type="text"
                      value={oppForm.eligibleBatchesText}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, eligibleBatchesText: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Required Skills (comma-separated)
                    <input
                      type="text"
                      value={oppForm.skillsText}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, skillsText: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Preferred Skills (comma-separated)
                    <input
                      type="text"
                      value={oppForm.preferredSkillsText}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, preferredSkillsText: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-300">
                    Key Responsibilities (one per line)
                    <textarea
                      rows={3}
                      value={oppForm.responsibilitiesText}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, responsibilitiesText: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Requirements / Selection Process (one per line)
                    <textarea
                      rows={3}
                      value={oppForm.requirementsText}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, requirementsText: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-xs text-white"
                    />
                  </label>
                </div>
              </div>

              {/* Section 3: Application URL & Dates */}
              <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                  3. Application Links &amp; Dates
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-300">
                    Official Apply URL (https://)
                    <input
                      type="url"
                      value={oppForm.applyUrl}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, applyUrl: e.target.value }))
                      }
                      placeholder="https://careers.company.com/..."
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Application Platform
                    <input
                      type="text"
                      value={oppForm.applicationPlatform}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, applicationPlatform: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Posted Date
                    <input
                      type="date"
                      value={oppForm.postedDate}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, postedDate: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300">
                    Application Deadline
                    <input
                      type="date"
                      value={oppForm.expiryDate}
                      onChange={(e) =>
                        setOppForm((p) => ({ ...p, expiryDate: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                </div>
              </div>

              {/* Section 4: Publishing & Schedule */}
              <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#FFD343]">
                  4. Visibility &amp; Scheduling (IST)
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-300">
                    Status
                    <select
                      value={oppForm.status}
                      onChange={(e) =>
                        setOppForm((p) => ({
                          ...p,
                          status: e.target.value as OpportunityFormState['status'],
                        }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    >
                      <option value="draft">Draft (Hidden)</option>
                      <option value="scheduled">Scheduled (IST)</option>
                      <option value="active">Published / Active</option>
                      <option value="closed">Closed</option>
                      <option value="archived">Archived</option>
                    </select>
                  </label>

                  <label className="block text-xs text-slate-300">
                    Schedule Publish At (IST)
                    <input
                      type="datetime-local"
                      value={oppForm.scheduledPublishLocal}
                      onChange={(e) =>
                        setOppForm((p) => ({
                          ...p,
                          scheduledPublishLocal: e.target.value,
                        }))
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                    />
                  </label>
                </div>

                <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[#FFD343] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={oppForm.featured}
                    onChange={(e) =>
                      setOppForm((p) => ({ ...p, featured: e.target.checked }))
                    }
                    className="h-5 w-5 rounded border-white/25 bg-[#080F20]"
                  />
                  Feature this opportunity on the Homepage
                </label>
              </div>
            </div>

            {/* Sticky Bottom Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0A1328] px-4 py-3 pb-safe">
              <button
                type="button"
                onClick={() => setPreviewOpp(oppForm)}
                className="min-h-[44px] rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-200"
              >
                Preview
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingOpp}
                  onClick={() => void handleSaveOpportunity('draft')}
                  className="min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 text-xs font-bold text-[#FFD343] disabled:opacity-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={savingOpp}
                  onClick={() =>
                    void handleSaveOpportunity(
                      oppForm.status === 'scheduled' ? 'scheduled' : 'active'
                    )
                  }
                  className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-5 text-xs font-bold text-[#080F20] disabled:opacity-50"
                >
                  {savingOpp
                    ? 'Saving...'
                    : oppForm.status === 'scheduled'
                      ? 'Schedule'
                      : 'Publish Live'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Company Create / Edit Modal */}
      {companyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveCompany(e, false)}
            className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#101C30]"
          >
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h3 className="text-base font-bold text-white">
                {companyForm.id ? `Edit ${companyForm.name}` : 'Create Company'}
              </h3>
              <button
                type="button"
                onClick={() => setCompanyModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <label className="block text-xs text-slate-300">
                Company Name *
                <input
                  type="text"
                  required
                  value={companyForm.name}
                  onChange={(e) =>
                    setCompanyForm((p) => ({
                      ...p,
                      name: e.target.value,
                      slug: p.id ? p.slug : slugifyPreview(e.target.value),
                    }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-sm text-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-slate-300">
                  Industry *
                  <input
                    type="text"
                    required
                    value={companyForm.industry}
                    onChange={(e) =>
                      setCompanyForm((p) => ({ ...p, industry: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Status
                  <select
                    value={companyForm.status}
                    onChange={(e) =>
                      setCompanyForm((p) => ({
                        ...p,
                        status: e.target.value as CompanyFormState['status'],
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-slate-300">
                  Company Logo URL or Upload
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {companyForm.logo && (
                    <img
                      src={companyForm.logo}
                      alt="Logo preview"
                      className="h-10 w-10 rounded-full border border-white/20 bg-white object-cover"
                    />
                  )}
                  <input
                    type="url"
                    value={companyForm.logo}
                    onChange={(e) =>
                      setCompanyForm((p) => ({ ...p, logo: e.target.value }))
                    }
                    placeholder="https://..."
                    className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                  <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#3776AB] px-3 text-xs font-semibold text-white">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingLogo ? '...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadCompanyLogo(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="block text-xs text-slate-300">
                Short Description *
                <input
                  type="text"
                  required
                  value={companyForm.shortDescription}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, shortDescription: e.target.value }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                />
              </label>

              <label className="block text-xs text-slate-300">
                Full Overview *
                <textarea
                  rows={3}
                  required
                  value={companyForm.fullDescription}
                  onChange={(e) =>
                    setCompanyForm((p) => ({ ...p, fullDescription: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-xs text-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-slate-300">
                  Official Website
                  <input
                    type="url"
                    value={companyForm.website}
                    onChange={(e) =>
                      setCompanyForm((p) => ({ ...p, website: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Careers Portal URL
                  <input
                    type="url"
                    value={companyForm.careersUrl}
                    onChange={(e) =>
                      setCompanyForm((p) => ({ ...p, careersUrl: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 p-4 pb-safe">
              <button
                type="button"
                onClick={() => setCompanyModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCompany}
                className="min-h-[44px] rounded-xl bg-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
              >
                {savingCompany ? 'Saving...' : 'Save Company'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student Preview Modal */}
      {previewOpp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewOpp(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#38BDF8]/30 bg-[#0A1128] p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-[#38BDF8]">
                Student View Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewOpp(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <h3 className="text-xl font-bold text-white">{previewOpp.role}</h3>
            <p className="text-xs text-slate-300">
              {companies.find((c) => c.id === previewOpp.companyId)?.name} •{' '}
              {previewOpp.location} • {previewOpp.workMode}
            </p>
            <p className="text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
              {previewOpp.description}
            </p>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Confirm Careers Action"
        message={confirmDelete?.label || ''}
        danger={confirmDelete?.kind !== 'bulk' || confirmDelete.bulkAction === 'archive'}
        onConfirm={() => void executeConfirmedDelete()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
