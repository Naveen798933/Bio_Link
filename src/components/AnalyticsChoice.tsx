import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  return <aside aria-label="Optional analytics" className="fixed bottom-20 inset-x-3 z-50 mx-auto max-w-md rounded-2xl bg-[#101C30] p-4 text-sm text-white shadow-xl border border-white/20">
    Allow Google Analytics cookies to measure visits and lesson use? <Link className="underline text-sky-300" to="/privacy">Privacy settings</Link>
    <div className="flex gap-3 mt-3">{[false,true].map(ok =>
      <button key={String(ok)} className="flex-1 rounded-xl bg-white/10 py-2 font-bold hover:bg-white/20" onClick={() => select(ok)}>{ok ? 'Allow' : 'No thanks'}</button>
    )}</div>
  </aside>;
}
