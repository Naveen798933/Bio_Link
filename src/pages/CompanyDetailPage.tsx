import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, ExternalLink, Globe, Info } from 'lucide-react';
import {
  useLiveCompanyDetail,
  useLiveOpportunities,
} from '../hooks/useLiveContent';
import { getSafeExternalUrl } from '../utils/validation';
import { usePageMeta } from '../hooks/usePageMeta';
import { CompanyLogoBadge } from '../components/careers/CompanyLogoBadge';
import { JobOpportunityCard } from '../components/careers/JobOpportunityCard';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { CapsuleSkeletonList } from '../components/common/LoadingSkeleton';

export function CompanyDetailPage() {
  const { companySlug } = useParams();
  const { data: company, isLoading: companyLoading } =
    useLiveCompanyDetail(companySlug);
  const { data: allOpportunities = [], isLoading: jobsLoading } =
    useLiveOpportunities(true);

  const allCompanyJobs = company
    ? allOpportunities.filter((j) => j.companyId === company.id)
    : [];

  const jobsList = allCompanyJobs.filter((j) => j.opportunityType === 'job');
  const internshipsList = allCompanyJobs.filter(
    (j) => j.opportunityType === 'internship'
  );

  const [activeTab, setActiveTab] = useState<'job' | 'internship'>(() =>
    jobsList.length > 0 ? 'job' : 'internship'
  );

  useEffect(() => {
    setActiveTab(jobsList.length > 0 ? 'job' : 'internship');
  }, [companySlug, jobsList.length]);

  usePageMeta(
    company ? `${company.name} Careers — Python Mama` : 'Company Not Found',
    company?.shortDescription
  );

  if (companyLoading && !company) {
    return <CapsuleSkeletonList count={4} />;
  }

  if (!company) {
    return (
      <div className="py-12 text-center">
        <CylindricalCard accent="yellow" className="mx-auto max-w-lg py-10">
          <h1 className="font-display text-2xl font-bold text-white">
            Company Profile Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            The requested company profile does not exist or is currently inactive.
          </p>
          <Link
            to="/careers"
            className="mt-6 inline-flex items-center gap-2 rounded-full pm-btn-blue px-6 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Careers
          </Link>
        </CylindricalCard>
      </div>
    );
  }

  const websiteUrl = getSafeExternalUrl(company.website);
  const careersUrl = getSafeExternalUrl(company.careersUrl);
  const displayedRoles = activeTab === 'job' ? jobsList : internshipsList;
  const hasDemoOnly =
    company.isIllustrative ||
    allCompanyJobs.every((j) => j.status === 'demo_preview');

  return (
    <div className="space-y-6">
      <Link
        to="/careers"
        className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0A1128]/80 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#38BDF8]/50 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Companies
      </Link>

      {/* Company Profile Overview */}
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/80 p-5 sm:p-8 backdrop-blur-xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <CompanyLogoBadge
            name={company.name}
            logo={company.logo}
            brandColor={company.brandColor}
            size="lg"
          />

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {company.name}
              </h1>
              <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 py-0.5 text-xs font-medium text-[#38BDF8]">
                {company.industry}
              </span>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {company.fullDescription}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#38BDF8]/50 hover:text-white"
                >
                  <Globe className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Official Website
                </a>
              )}
              {careersUrl && (
                <a
                  href={careersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full pm-btn-blue px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Official Careers Page
                </a>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD43B]/30 bg-[#FFD43B]/10 px-3.5 py-2 text-xs font-semibold text-[#FFD43B]">
                <Briefcase className="h-3.5 w-3.5" />
                {allCompanyJobs.length} Listed{' '}
                {allCompanyJobs.length === 1 ? 'Profile' : 'Profiles'}
              </span>
            </div>
          </div>
        </div>

        {hasDemoOnly && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#FFD43B]/25 bg-[#FFD43B]/10 px-4 py-3 text-xs text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD43B]" />
            <p>
              Demonstration profile only. Roles shown below illustrate how{' '}
              {company.name} opportunities are organized. Always check{' '}
              {company.name}&apos;s official careers page for verified live
              openings.
            </p>
          </div>
        )}
      </section>

      {/* Jobs | Internships Tabs */}
      <section className="space-y-4">
        <div className="inline-flex rounded-full border border-white/15 bg-[#0A1128]/90 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('job')}
            className={`rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'job'
                ? 'pm-btn-blue text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Jobs ({jobsList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('internship')}
            className={`rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'internship'
                ? 'pm-btn-yellow font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Internships ({internshipsList.length})
          </button>
        </div>

        {jobsLoading && allCompanyJobs.length === 0 ? (
          <CapsuleSkeletonList count={3} />
        ) : displayedRoles.length > 0 ? (
          <div className="space-y-3.5">
            {displayedRoles.map((job) => (
              <JobOpportunityCard key={job.id} job={job} company={company} />
            ))}
          </div>
        ) : (
          <CylindricalCard accent="mixed" className="py-8 text-center">
            <h2 className="font-display text-base font-bold text-white">
              No {activeTab === 'job' ? 'Jobs' : 'Internships'} listed yet
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Check the other tab or visit {company.name}&apos;s official careers
              page for latest openings.
            </p>
          </CylindricalCard>
        )}
      </section>
    </div>
  );
}
