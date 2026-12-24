import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Cookie } from 'lucide-react';
import { choice, saveChoice, publicPath, page } from '../services/googleAnalytics';
import { trackEvent } from '../services/analytics';

export function AnalyticsChoice() {
  const {pathname} = useLocation();
  const [setting, change] = useState(choice);
  useEffect(() => {
    page(pathname);
    if (publicPath(pathname)) trackEvent('public_page_view');
  }, [pathname]);
  if (!publicPath(pathname) || setting) return null;
  function select(enabled: boolean) {
    const value = enabled ? 'on' : 'off';
    if (saveChoice(value) && enabled) page(pathname);
    change(value);
  }
  return <aside
    aria-label="Optional analytics"
    role="region"
    className="animate-pm-rise fixed inset-x-3 bottom-[calc(5.25rem+var(--safe-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-white/12 bg-[#0B1426]/95 p-3.5 text-[13px] leading-5 text-slate-200 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl md:inset-x-auto md:bottom-5 md:left-5 md:mx-0 md:max-w-sm"
  >
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFD343]/12 text-[#FFD343]"><Cookie className="h-4 w-4" /></span>
      <p>
        Allow Google Analytics cookies to measure visits and lesson use?{' '}
        <Link className="font-semibold text-sky-300 underline-offset-2 hover:underline" to="/privacy">Privacy settings</Link>
      </p>
    </div>
    <div className="mt-3 flex gap-2">
      <button type="button" className="flex-1 rounded-xl border border-white/12 bg-white/[0.04] py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10" onClick={() => select(false)}>No thanks</button>
      <button type="button" className="pm-btn-yellow flex-1 rounded-xl py-2 text-xs font-bold" onClick={() => select(true)}>Allow</button>
    </div>
  </aside>;
}
