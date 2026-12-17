import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Filter,
  Info,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  useLiveCompanies,
  useLiveOpportunities,
} from '../hooks/useLiveContent';
import { usePageMeta } from '../hooks/usePageMeta';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { isRecentlyAdded } from '../utils/validation';
import { createScrollReveal } from '../animations/motion';
import { CompanyCard } from '../components/careers/CompanyCard';
import { JobOpportunityCard } from '../components/careers/JobOpportunityCard';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { CapsuleSkeletonList } from '../components/common/LoadingSkeleton';
import type { CareerCategoryFilter, WorkMode } from '../types/content';

const CATEGORY_PILLS: { id: CareerCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Opportunities' },
  { id: 'job', label: 'Jobs' },
  { id: 'internship', label: 'Internships' },
  { id: 'fresher', label: 'Freshers' },
  { id: 'experienced', label: 'Experienced' },
  { id: 'remote', label: 'Remote' },
  { id: 'recent', label: 'Recently Added' },
];

export function CareersPage() {
  usePageMeta(
    'Jobs & Internships — Python Mama',
    'Explore jobs, internships and career opportunities from leading companies.'
  );

  const { data: companies = [], isLoading: companiesLoading } =
    useLiveCompanies();
  const { data: activeJobs = [], isLoading: jobsLoading } =
    useLiveOpportunities(false);

  const companyById = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies]
  );

  const [viewMode, setViewMode] = useState<'companies' | 'openings'>('companies');
  const [category, setCategory] = useState<CareerCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [workModeFilter, setWorkModeFilter] = useState<'all' | WorkMode>('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [employmentFilter, setEmploymentFilter] = useState('all');
  const [recentOnly, setRecentOnly] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const availableBatches = useMemo(() => {
    const set = new Set<string>();
    activeJobs.forEach((j) => j.eligibleBatches.forEach((b) => set.add(b)));
    return Array.from(set).sort();
  }, [activeJobs]);

  const availableLocations = useMemo(() => {
    const set = new Set<string>();
    activeJobs.forEach((j) => set.add(j.location));
    return Array.from(set).sort();
  }, [activeJobs]);

  const availableEmploymentTypes = useMemo(() => {
    const set = new Set<string>();
    activeJobs.forEach((j) => set.add(j.employmentType));
    return Array.from(set).sort();
  }, [activeJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeJobs.filter((job) => {
      const company = job.company ?? companyById.get(job.companyId);

      if (category === 'job' && job.opportunityType !== 'job') return false;
      if (category === 'internship' && job.opportunityType !== 'internship')
        return false;
      if (category === 'fresher' && !job.isFresherEligible) return false;
      if (category === 'experienced' && job.isFresherEligible) return false;
      if (category === 'remote' && job.workMode !== 'Remote') return false;
      if (category === 'recent' && !isRecentlyAdded(job.postedDate)) return false;

      if (workModeFilter !== 'all' && job.workMode !== workModeFilter)
        return false;
      if (
        batchFilter !== 'all' &&
        !job.eligibleBatches.includes(batchFilter)
      )
        return false;
      if (locationFilter !== 'all' && job.location !== locationFilter)
        return false;
      if (
        employmentFilter !== 'all' &&
        job.employmentType !== employmentFilter
      )
        return false;
      if (recentOnly && !isRecentlyAdded(job.postedDate)) return false;

      if (!q) return true;
      return (
        job.role.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        (company?.name.toLowerCase().includes(q) ?? false) ||
        job.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [
    activeJobs,
    batchFilter,
    category,
    companyById,
    employmentFilter,
    locationFilter,
    recentOnly,
    searchQuery,
    workModeFilter,
  ]);

  const companiesWithMatchingJobs = useMemo(() => {
    return companies
      .map((company) => ({
        company,
        jobs: filteredJobs.filter((job) => job.companyId === company.id),
      }))
      .filter((entry) => entry.jobs.length > 0);
  }, [companies, filteredJobs]);

  const hasActiveFilters =
    category !== 'all' ||
    searchQuery.trim() !== '' ||
    workModeFilter !== 'all' ||
    batchFilter !== 'all' ||
    locationFilter !== 'all' ||
    employmentFilter !== 'all' ||
    recentOnly;

  const clearFilters = () => {
    setCategory('all');
    setSearchQuery('');
    setWorkModeFilter('all');
    setBatchFilter('all');
    setLocationFilter('all');
    setEmploymentFilter('all');
    setRecentOnly(false);
  };

  useEffect(() => {
    if (reducedMotion || !listRef.current) return;
    return createScrollReveal(
      listRef.current,
      '.pm-career-reveal',
      reducedMotion
    );
  }, [
    viewMode,
    category,
    searchQuery,
    workModeFilter,
    batchFilter,
    locationFilter,
    employmentFilter,
    recentOnly,
    reducedMotion,
  ]);

  const hasDemoItems = filteredJobs.some((j) => j.status === 'demo_preview');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-8 backdrop-blur-xl">
        <div className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[#FFD43B]/15 blur-3xl" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD43B]/35 bg-[#FFD43B]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Briefcase className="h-3.5 w-3.5" />
              Career Opportunities
            </span>
            <h1 className="mt-3 font-display text-2xl sm:text-4xl font-bold text-white">
              Find Your Next Opportunity
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-300">
              Explore jobs, internships and career opportunities from leading
              companies.
            </p>
          </div>

          {/* Toggle Companies vs Openings */}
          <div className="inline-flex self-start rounded-full border border-white/15 bg-[#050914]/80 p-1">
            <button
              type="button"
              onClick={() => setViewMode('companies')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                viewMode === 'companies'
                  ? 'pm-btn-blue text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Companies ({companiesWithMatchingJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('openings')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                viewMode === 'openings'
                  ? 'pm-btn-yellow font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              All Roles ({filteredJobs.length})
            </button>
          </div>
        </div>

        {/* Honest Illustrative Notice */}
        {hasDemoItems && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FFD43B]/25 bg-[#FFD43B]/10 px-4 py-3 text-xs text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD43B]" />
            <p>
              Entries marked <strong>Demo Preview</strong> are illustrative
              company/role samples and not active vacancies. Verify live openings
              on each company&apos;s official careers portal or configure verified
              opportunities in <code className="text-[#FFD43B]">src/data/jobs.json</code>.
            </p>
          </div>
        )}
      </section>

      {/* Search & Category Controls */}
      <section className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by company, job role, skill (Python, SQL), or location..."
              aria-label="Search career opportunities"
              className="w-full rounded-full border border-white/15 bg-[#0A1128]/90 py-3 pl-11 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-[#38BDF8]/60 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/25"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            aria-expanded={showFilters}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-3 text-xs font-semibold transition ${
              showFilters
                ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                : 'border-white/15 bg-[#0A1128]/90 text-slate-200 hover:border-white/30'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_PILLS.map((pill) => {
            const active = category === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setCategory(pill.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'pm-btn-blue text-white'
                    : 'border border-white/10 bg-[#0A1128]/70 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Advanced Filter Panel */}
        {showFilters && (
          <div className="grid gap-3 rounded-3xl border border-white/10 bg-[#0A1128]/85 p-4 sm:grid-cols-2 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Work Mode
              </label>
              <select
                value={workModeFilter}
                onChange={(e) =>
                  setWorkModeFilter(e.target.value as 'all' | WorkMode)
                }
                className="w-full rounded-xl border border-white/15 bg-[#050914] px-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="all">All Modes</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Graduation Batch
              </label>
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050914] px-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="all">All Batches</option>
                {availableBatches.map((batch) => (
                  <option key={batch} value={batch}>
                    {batch} Batch
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Location
              </label>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050914] px-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="all">All Locations</option>
                {availableLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Employment Type
              </label>
              <select
                value={employmentFilter}
                onChange={(e) => setEmploymentFilter(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050914] px-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="all">All Types</option>
                {availableEmploymentTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 md:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={recentOnly}
                  onChange={(e) => setRecentOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#050914] text-[#38BDF8]"
                />
                Recently added only (last 14 days)
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Result Count & Clear Filters Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Showing{' '}
            <strong className="text-white">
              {viewMode === 'companies'
                ? `${companiesWithMatchingJobs.length} companies`
                : `${filteredJobs.length} opportunities`}
            </strong>{' '}
            ({filteredJobs.length} total matching roles)
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
            >
              <Filter className="h-3 w-3" />
              Clear Filters
            </button>
          )}
        </div>
      </section>

      {/* Listings */}
      <section ref={listRef} className="space-y-4">
        {viewMode === 'companies' ? (
          (companiesLoading || jobsLoading) && activeJobs.length === 0 ? (
            <CapsuleSkeletonList count={4} />
          ) : companiesWithMatchingJobs.length > 0 ? (
            companiesWithMatchingJobs.map(({ company, jobs }) => (
              <div key={company.id} className="pm-career-reveal">
                <CompanyCard company={company} jobs={jobs} />
              </div>
            ))
          ) : (
            <EmptySearchState onReset={clearFilters} />
          )
        ) : jobsLoading && activeJobs.length === 0 ? (
          <CapsuleSkeletonList count={4} />
        ) : filteredJobs.length > 0 ? (
          filteredJobs.map((job) => (
            <div key={job.id} className="pm-career-reveal">
              <JobOpportunityCard
                job={job}
                company={job.company ?? companyById.get(job.companyId)}
              />
            </div>
          ))
        ) : (
          <EmptySearchState onReset={clearFilters} />
        )}
      </section>
    </div>
  );
}

function EmptySearchState({ onReset }: { onReset: () => void }) {
  return (
    <CylindricalCard accent="yellow" className="py-8 text-center">
      <Search className="mx-auto h-8 w-8 text-[#FFD43B]" />
      <h2 className="mt-3 font-display text-lg font-bold text-white">
        No matching opportunities found
      </h2>
      <p className="mt-1 text-sm text-slate-300">
        Adjust your filters or search terms to view available listings.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-4 inline-flex items-center gap-2 rounded-full pm-btn-blue px-5 py-2 text-xs font-semibold text-white"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Clear Filters
      </button>
    </CylindricalCard>
  );
}
