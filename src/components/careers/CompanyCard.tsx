import { ChevronRight } from 'lucide-react';
import type { CompanyItem, JobItem } from '../../types/content';
import { CylindricalCard } from '../cards/CylindricalCard';
import { CompanyLogoBadge } from './CompanyLogoBadge';
import { trackEvent } from '../../services/analytics';

interface CompanyCardProps {
  company: CompanyItem;
  jobs: JobItem[];
}

export function CompanyCard({ company, jobs }: CompanyCardProps) {
  const jobsCount = jobs.filter((j) => j.opportunityType === 'job').length;
  const internshipsCount = jobs.filter(
    (j) => j.opportunityType === 'internship'
  ).length;
  const latestRole = jobs[0]?.role;
  const hasDemoOnly =
    company.isIllustrative || jobs.every((j) => j.status === 'demo_preview');

  return (
    <CylindricalCard
      to={`/careers/company/${company.slug}`}
      onClick={() =>
        trackEvent('company_card_click', {
          companyId: company.id,
          companyName: company.name,
        })
      }
      accent="blue"
      compact
      ariaLabel={`View opportunities at ${company.name}`}
    >
      <div className="flex items-center gap-3.5 sm:gap-5">
        <CompanyLogoBadge
          name={company.name}
          logo={company.logo}
          brandColor={company.brandColor}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base sm:text-lg font-bold text-white group-hover:text-[#38BDF8] transition-colors">
              {company.name}
            </h3>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
              {company.industry}
            </span>
            {hasDemoOnly && (
              <span className="rounded-full border border-[#FFD43B]/35 bg-[#FFD43B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FFD43B]">
                Preview Profile
              </span>
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-xs sm:text-sm text-slate-300/90">
            {company.shortDescription}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2.5 py-0.5 font-medium text-[#38BDF8]">
              {jobsCount} {jobsCount === 1 ? 'Job' : 'Jobs'}
            </span>
            <span className="rounded-full border border-[#FFD43B]/25 bg-[#FFD43B]/10 px-2.5 py-0.5 font-medium text-[#FFD43B]">
              {internshipsCount}{' '}
              {internshipsCount === 1 ? 'Internship' : 'Internships'}
            </span>
            {latestRole && (
              <span className="hidden sm:inline text-slate-400 truncate max-w-[260px]">
                • Latest: {latestRole}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden md:inline text-xs font-semibold text-slate-300 group-hover:text-white transition-colors">
            View Opportunities
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition-all group-hover:translate-x-1 group-hover:border-[#38BDF8]/50 group-hover:bg-[#38BDF8]/15 group-hover:text-white">
            <ChevronRight className="h-4 w-4" />
          </div>
        </div>
      </div>
    </CylindricalCard>
  );
}
