import { FileCheck } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';

export function TermsPage() {
  usePageMeta('Terms of Service — Python Mama');

  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#101C30]/80 p-6 sm:p-8 backdrop-blur-xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#38BDF8]/15 text-[#38BDF8]">
          <FileCheck className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Terms of Use
        </h1>
      </div>

      <div className="space-y-4 text-sm leading-relaxed text-slate-300">
        <p>
          Python Mama provides educational study notes, interactive coding
          quizzes, gamified learning progress, and informational career links.
        </p>
        <p>
          Certificates issued by Python Mama represent completion of Python
          Mama platform learning and assessment criteria only; they do not
          constitute government recognition, academic credit, or job placement
          guarantees.
        </p>
        <p>
          Automated XP farming, script abuse against code execution endpoints,
          or sharing/scraping protected assessment content is prohibited.
        </p>
      </div>
    </div>
  );
}
