import { AlertCircle } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';

export function DisclaimerPage() {
  usePageMeta(
    'Disclaimer — Python Mama',
    'Important disclaimer regarding educational content and third-party job listings.'
  );

  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#0A1128]/80 p-6 sm:p-8 backdrop-blur-xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFD43B]/15 text-[#FFD43B]">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Disclaimer
        </h1>
      </div>

      <div className="space-y-4 text-sm leading-relaxed text-slate-300">
        <p>
          Python Mama shares free educational coding materials and informational
          links to third-party career opportunities. Unless explicitly stated,
          Python Mama is not affiliated with, endorsed by, or acting as an
          official recruitment partner for the listed companies.
        </p>
        <p>
          Company names, logos, and trademarks belong to their respective
          owners. Entries marked as <strong>Demo Preview</strong> or{' '}
          <strong>Illustrative</strong> are layout examples only and do not
          represent active hiring vacancies.
        </p>
        <p>
          Always verify job eligibility, compensation, deadlines, and
          application authenticity directly on the official employer career
          website before applying. Never pay fees for job applications.
        </p>
      </div>
    </div>
  );
}
