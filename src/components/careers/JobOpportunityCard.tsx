import { ArrowRight, Briefcase, Calendar, MapPin } from 'lucide-react';
import type { CompanyItem, JobItem } from '../../types/content';
import { CylindricalCard } from '../cards/CylindricalCard';
import { CompanyLogoBadge } from './CompanyLogoBadge';
import { isJobClosed } from '../../services/contentService';
import { formatReadableDate, isRecentlyAdded } from '../../utils/validation';

interface JobOpportunityCardProps {
  job: JobItem;
  company?: CompanyItem;
}

export function JobOpportunityCard({ job, company }: JobOpportunityCardProps) {
  const closed = isJobClosed(job);
  const isDemo = job.status === 'demo_preview';
  const isNew = !isDemo && isRecentlyAdded(job.postedDate);
  const compensation = job.salary || job.stipend;

  return (
    <CylindricalCard
      to={`/careers/job/${job.slug}`}
      accent={job.opportunityType === 'internship' ? 'yellow' : 'blue'}
      compact
      ariaLabel={`View details for ${job.role} at ${company?.name ?? job.companyId}`}
    >
      <div className="flex items-center gap-3.5 sm:gap-5">
        <CompanyLogoBadge
          name={company?.name ?? job.companyId}
          logo={company?.logo ?? null}
          brandColor={company?.brandColor}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-xs font-semibold text-[#38BDF8]">
              {company?.name ?? job.companyId}
            </span>

            {isDemo && (
              <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-[#FFD43B]">
                Demo Preview
              </span>
            )}
            {closed && (
              <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                Applications Closed
              </span>
            )}
            {isNew && !closed && (
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                New
              </span>
            )}
            {job.isFresherEligible && (
              <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                Freshers Eligible
              </span>
            )}
            {job.workMode === 'Remote' && (
              <span className="rounded-full border border-teal-400/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium text-teal-200">
                Remote
              </span>
            )}
          </div>

          <h3 className="mt-0.5 font-display text-sm sm:text-base font-bold text-white group-hover:text-[#FFD43B] transition-colors truncate">
            {job.role}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-slate-400" />
              {job.location}
            </span>
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3 w-3 text-slate-400" />
              {job.employmentType} • {job.experience}
            </span>
            {compensation && (
              <span className="font-medium text-emerald-300">
                {compensation}
              </span>
            )}
            {job.postedDate && (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Calendar className="h-3 w-3" />
                Posted {formatReadableDate(job.postedDate)}
              </span>
            )}
            {job.expiryDate && (
              <span className="text-slate-400">
                Deadline: {formatReadableDate(job.expiryDate)}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden sm:inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition group-hover:border-[#38BDF8]/50 group-hover:bg-[#38BDF8]/15">
            View Details
          </span>
          <div className="flex sm:hidden h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white">
            <ArrowRight className="h-4 w-4" />
          </div>
        </div>
      </div>
    </CylindricalCard>
  );
}
