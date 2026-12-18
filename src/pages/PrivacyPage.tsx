import { choice, saveChoice } from '../services/googleAnalytics';
import { ShieldCheck } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';

export function PrivacyPage() {
  usePageMeta(
    'Privacy Policy — Python Mama',
    'Privacy practices for Python Mama educational and career platform.'
  );

  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#0A1128]/80 p-6 sm:p-8 backdrop-blur-xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#38BDF8]/15 text-[#38BDF8]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Privacy Policy
        </h1>
      </div>

      <div className="space-y-4 text-sm leading-relaxed text-slate-300">
        <p>
          Python Mama respects your privacy. You do not need to create an
          account or submit personal credentials to read Python notes or browse
          career listings.
        </p>
        <h2 className="font-display text-base font-bold text-white">
          Local Browser Storage
        </h2>
        <p>
          Completed lesson progress, bookmarked days, saved job IDs, intro
          session flags, and popup dismissal preferences are stored locally in
          your browser via <code>localStorage</code> and{' '}
          <code>sessionStorage</code>. This data stays on your device.
        </p>
        <h2 className="font-display text-base font-bold text-white">
          External Links &amp; Analytics
        </h2>
        <p>
          When you click Apply Now or social media links, you navigate to
          external websites governed by their respective privacy policies. We record page views, lesson activity and button clicks for site reports. Signed-in activity may be associated with your account. Vercel also measures site traffic.
        </p>
        <p>
          Optional Google Analytics cookies help estimate visitors and measure public page views and clicks. You can stop future Google Analytics collection here. Your learning features work with either choice.
        </p>
        <button className="rounded-xl bg-sky-400 px-4 py-3 text-slate-950" onClick={() => {
          if (saveChoice(choice() === 'on' ? 'off' : 'on')) location.reload();
        }}>{choice() === 'on' ? 'Turn off Google Analytics' : 'Allow Google Analytics'}</button>
        <p>To remove existing cookies, clear this site’s cookies in your browser.
        </p>
      </div>
    </div>
  );
}
