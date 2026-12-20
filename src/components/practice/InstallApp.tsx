import { useEffect, useState } from 'react';
interface Prompt extends Event {
  prompt(): Promise<void>;
}
let offer: Prompt | null = null;
const eventName = 'pm-install-change';
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as Prompt;
    window.dispatchEvent(new Event(eventName));
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    window.dispatchEvent(new Event(eventName));
  });
}
export function InstallApp() {
  const [install, set] = useState(offer);
  const [help, show] = useState(false);
  useEffect(() => {
    const sync = () => set(offer);
    sync();
    window.addEventListener(eventName, sync);
    return () => window.removeEventListener(eventName, sync);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-200">
      {!window.matchMedia?.('(display-mode: standalone)').matches && (
        <button
          className="rounded-full border border-sky-300/40 px-4 py-2 font-bold text-sky-200"
          onClick={async () => {
            if (!install) {
              show(!help);
              return;
            }
            offer = null;
            set(null);
            try {
              await install.prompt();
            } catch {
              show(true);
            }
          }}
        >
          Install Python Mama
        </button>
      )}
      <a className="font-bold text-teal-200" href="/offline.html">
        Offline reader →
      </a>
      {help && (
        <p className="w-full">
          Android Chrome: Menu → Add to Home screen. iPhone Safari: Share → Add
          to Home Screen. Offline reading needs one successful online visit in a
          supported browser.
        </p>
      )}
    </div>
  );
}
