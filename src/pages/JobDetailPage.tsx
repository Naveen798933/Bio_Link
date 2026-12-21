import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GraduationCap,
  Info,
  MapPin,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import {
  useLiveCompanies,
  useLiveOpportunities,
  useLiveOpportunityDetail,
} from '../hooks/useLiveContent';
import { isJobClosed } from '../services/contentService';
import {
  displayOrNotDisclosed,
  formatReadableDate,
  getSafeExternalUrl,
} from '../utils/validation';
import { useSavedJobs } from '../hooks/useSavedItems';
import { usePageMeta } from '../hooks/usePageMeta';
import { trackEvent } from '../services/analytics';
import { CompanyLogoBadge } from '../components/careers/CompanyLogoBadge';
import { JobOpportunityCard } from '../components/careers/JobOpportunityCard';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { CapsuleSkeletonList } from '../components/common/LoadingSkeleton';
import { MagneticButton } from '../components/common/MagneticButton';

export function JobDetailPage() {
  const { jobSlug } = useParams();
  const { data: job, isLoading } = useLiveOpportunityDetail(jobSlug);
  const { data: allCompanies = [] } = useLiveCompanies();
  const { data: allOpportunities = [] } = useLiveOpportunities(false);

  const company =
    job?.company ?? allCompanies.find((c) => c.id === job?.companyId);
  const related = job
    ? allOpportunities
        .filter(
          (j) =>
            j.id !== job.id &&
            (j.companyId === job.companyId ||
              j.opportunityType === job.opportunityType)
        )
        .slice(0, 3)
    : [];

  const { isJobSaved, toggleSaveJob } = useSavedJobs();
  const [copiedLink, setCopiedLink] = useState(false);

  usePageMeta(
    job && company
      ? `${job.role} at ${company.name} — Python Mama`
      : 'Opportunity Not Found — Python Mama',
    job?.description
  );

  useEffect(() => {
    if (!job) return;
    trackEvent('job_detail_visit', {
      jobId: job.id,
      role: job.role,
      companyId: job.companyId,
    });
  }, [job]);

  if (isLoading && !job) {
    return <CapsuleSkeletonList count={4} />;
  }

  if (!job) {
    return (
      <div className="py-12 text-center">
        <CylindricalCard accent="yellow" className="mx-auto max-w-lg py-10">
          <meta name="robots" content="noindex" />
          <h1 className="font-display text-2xl font-bold text-white">
            Opportunity Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            This job or internship listing may have been removed or the URL is
            incorrect.
          </p>
          <Link
            to="/careers"
            className="mt-6 inline-flex items-center gap-2 rounded-full pm-btn-blue px-6 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Explore All Opportunities
          </Link>
        </CylindricalCard>
      </div>
    );
  }

  const saved = isJobSaved(job.id);
  const closed = isJobClosed(job);
  const isDemo = job.status === 'demo_preview';
  const safeApplyUrl = isDemo ? null : getSafeExternalUrl(job.applyUrl);
  const safeSourceUrl = getSafeExternalUrl(job.sourceUrl || company?.careersUrl);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleShareJob = async () => {
    trackEvent('share_click', { location: 'job_detail', jobId: job.id });
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${job.role} at ${company?.name ?? job.companyId}`,
          text: `Check out this opportunity on Python Mama`,
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyLink();
  };

  const overviewItems = [
    { label: 'Location', value: displayOrNotDisclosed(job.location) },
    {
      label: job.opportunityType === 'internship' ? 'Stipend' : 'Salary / CTC',
      value:
        job.opportunityType === 'internship'
          ? displayOrNotDisclosed(job.stipend)
          : displayOrNotDisclosed(job.salary),
    },
    { label: 'Job Type', value: displayOrNotDisclosed(job.employmentType) },
    { label: 'Experience', value: displayOrNotDisclosed(job.experience) },
    {
      label: 'Eligible Batches',
      value:
        job.eligibleBatches.length > 0
          ? job.eligibleBatches.join(', ')
          : 'Not Disclosed',
    },
    {
      label: 'Qualification',
      value: displayOrNotDisclosed(job.qualification),
    },
    {
      label: 'Eligible Branches',
      value: job.branches.length > 0 ? job.branches.join(', ') : 'Not Disclosed',
    },
    { label: 'Work Mode', value: displayOrNotDisclosed(job.workMode) },
    { label: 'Posted Date', value: formatReadableDate(job.postedDate) },
    {
      label: 'Application Deadline',
      value: formatReadableDate(job.expiryDate),
    },
  ];

  const renderApplyButton = (compact = false) => {
    if (closed) {
      return (
        <button
          type="button"
          disabled
          className={`inline-flex items-center justify-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/15 text-rose-200 cursor-not-allowed ${
            compact ? 'w-full py-2.5 text-xs font-semibold' : 'px-6 py-3 text-sm font-semibold'
          }`}
        >
          Applications Closed
        </button>
      );
    }

    if (safeApplyUrl) {
      return (
        <a
          href={safeApplyUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent('apply_now_click', {
              jobId: job.id,
              companyId: job.companyId,
            })
          }
          className={`inline-flex items-center justify-center gap-2 rounded-full pm-btn-yellow font-bold transition hover:brightness-105 ${
            compact ? 'w-full py-2.5 text-xs' : 'px-7 py-3 text-sm'
          }`}
        >
          Apply Now
          <ExternalLink className="h-4 w-4" />
        </a>
      );
    }

    if (isDemo && safeSourceUrl) {
      return (
        <a
          href={safeSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent('apply_now_click', {
              jobId: job.id,
              companyId: job.companyId,
              demoFallback: true,
            })
          }
          className={`inline-flex items-center justify-center gap-2 rounded-full pm-btn-blue font-semibold text-white transition hover:brightness-110 ${
            compact ? 'w-full py-2.5 text-xs' : 'px-6 py-3 text-sm'
          }`}
        >
          Visit Official Careers Portal
          <ExternalLink className="h-4 w-4" />
        </a>
      );
    }

    return (
      <span
        className={`inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 text-slate-300 ${
          compact ? 'w-full py-2.5 text-xs' : 'px-6 py-3 text-sm'
        }`}
      >
        Application Link Not Disclosed
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-24 md:pb-0">
      {closed || isDemo || !safeApplyUrl ? <meta name="robots" content="noindex" /> : (
        <link rel="canonical" href={`https://python-mama.vercel.app/careers/job/${encodeURIComponent(job.slug)}`} />
      )}
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={company ? `/careers/company/${company.slug}` : '/careers'}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0A1128]/80 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#38BDF8]/50 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {company?.name ?? 'Careers'}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleSaveJob(job.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              saved
                ? 'border-[#FFD43B]/60 bg-[#FFD43B]/15 text-[#FFD43B]'
                : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
            {saved ? 'Saved' : 'Save Opportunity'}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Job Link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleShareJob}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
        </div>
      </div>

      {/* Main Job Header */}
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/80 p-5 sm:p-8 backdrop-blur-xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <CompanyLogoBadge
              name={company?.name ?? job.companyId}
              logo={company?.logo ?? null}
              brandColor={company?.brandColor}
              size="lg"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#38BDF8]">
                  {company?.name ?? job.companyId}
                </span>
                {isDemo && (
                  <span className="rounded-full border border-[#FFD43B]/35 bg-[#FFD43B]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#FFD43B]">
                    Demo Preview
                  </span>
                )}
                {closed && (
                  <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300">
                    Applications Closed
                  </span>
                )}
                {job.isFresherEligible && (
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-medium text-sky-200">
                    Freshers Eligible
                  </span>
                )}
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
                {job.role}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs sm:text-sm text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-[#38BDF8]" />
                  {job.location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-4 w-4 text-[#FFD43B]" />
                  {job.employmentType}{job.workMode === 'Not Disclosed' ? '' : ` (${job.workMode})`}
                </span>
              </div>
            </div>
          </div>

          <div className="hidden sm:block shrink-0">
            <MagneticButton>{renderApplyButton()}</MagneticButton>
          </div>
        </div>

        {isDemo && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#FFD43B]/25 bg-[#FFD43B]/10 px-4 py-3 text-xs text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD43B]" />
            <p>
              This listing is an illustrative demonstration profile. Compensation,
              dates, and live vacancy status are not represented as active
              openings—verify directly on the official employer portal.
            </p>
          </div>
        )}
      </section>

      {/* Job Overview Grid */}
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-white">
          Opportunity Overview
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {overviewItems.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-[#050914]/70 px-4 py-3"
            >
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {item.label}
              </span>
              <span className="mt-1 block text-xs sm:text-sm font-medium text-white">
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* About Company & About Role */}
      <section className="grid gap-5 md:grid-cols-3">
        {/* About Company */}
        {company && (
          <div className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6 md:col-span-1">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Building2 className="h-4 w-4 text-[#38BDF8]" />
              About {company.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#38BDF8]">
              {company.industry}
            </p>
            <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-300">
              {company.fullDescription}
            </p>
          </div>
        )}

        {/* About Role */}
        <div className="rounded-3xl border border-white/10 bg-[#0A1128]/75 p-5 sm:p-6 md:col-span-2 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              About the Role
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {job.description}
            </p>
          </div>

          {job.responsibilities.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                Key Responsibilities
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs sm:text-sm text-slate-300">
                {job.responsibilities.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {job.requirements.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
                Required Qualifications
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs sm:text-sm text-slate-300">
                {job.requirements.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD43B]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {job.skills.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Technical Skills
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 text-xs font-medium text-[#38BDF8]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {job.preferredSkills && job.preferredSkills.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Preferred Skills
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {job.preferredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-300"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {job.selectionProcess.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Typical Selection Process
              </h3>
              <ol className="mt-2 flex flex-wrap gap-2">
                {job.selectionProcess.map((step, i) => (
                  <li
                    key={step}
                    className="rounded-full border border-white/10 bg-[#050914] px-3.5 py-1.5 text-xs text-slate-200"
                  >
                    {i + 1}. {step}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* Application Verification & CTA Section */}
      <section className="rounded-3xl border border-[#38BDF8]/25 bg-gradient-to-br from-[#0A1128] to-[#0E1938] p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Application Details
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Platform:{' '}
              <strong className="text-white">
                {displayOrNotDisclosed(job.applicationPlatform)}
              </strong>
              . Python Mama does not collect credentials or charge application
              fees—always verify details on the official employer site.
            </p>
          </div>
          <div className="shrink-0">{renderApplyButton()}</div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldAlert className="h-3.5 w-3.5 text-[#FFD43B]" />
          External links open securely in a new tab.
        </p>
      </section>

      {/* Related Opportunities */}
      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-white">
            Related Opportunities
          </h2>
          <div className="space-y-3">
            {related.map((rel) => (
              <JobOpportunityCard
                key={rel.id}
                job={rel}
                company={
                  rel.company ??
                  allCompanies.find((c) => c.id === rel.companyId)
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Apply Bar */}
      <div className="md:hidden fixed inset-x-0 bottom-[4.85rem] z-20 border-t border-white/10 bg-[#050914]/95 px-4 py-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{job.role}</p>
            <p className="truncate text-[11px] text-slate-400">
              {company?.name ?? job.companyId}
            </p>
          </div>
          <div className="w-44 shrink-0">{renderApplyButton(true)}</div>
        </div>
      </div>
    </div>
  );
}
