import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import { CylindricalCard } from '../components/cards/CylindricalCard';

export function NotFoundPage() {
  usePageMeta('404 Page Not Found — Python Mama');

  return (
    <div className="py-16 text-center">
      <meta name="robots" content="noindex" />
      <CylindricalCard accent="mixed" className="mx-auto max-w-lg py-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
          <Compass className="h-7 w-7" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-[0.25em] text-[#FFD43B]">
          Error 404
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full pm-btn-blue px-6 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Go Home
          </Link>
          <Link
            to="/notes"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-semibold text-slate-200 hover:text-white"
          >
            Python Notes
          </Link>
        </div>
      </CylindricalCard>
    </div>
  );
}
