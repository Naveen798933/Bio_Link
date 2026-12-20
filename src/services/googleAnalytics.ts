const id = 'G-7WTLB8CX5L';
const key = 'pm_google_analytics';
let started = false;
let previous = '';
const host = () => location.hostname === 'python-mama.vercel.app';
export function choice() {
  try { return localStorage.getItem(key); } catch { return 'off'; }
}
export function publicPath(path: string) {
  return host() && /^\/(?:notes(?:\/day\/\d{1,3})?|quizzes(?:\/(?:day\/\d{1,3}|mixed|daily|mock|grand-test))?|careers(?:\/(?:job|company)\/[\w-]+)?|about)?$/.test(path);
}
function tag(...args: unknown[]): void;
function tag() {
  const w = window as Window & {dataLayer?: unknown[]};
  // eslint-disable-next-line prefer-rest-params -- Google tag expects an Arguments object.
  (w.dataLayer ??= []).push(arguments);
}
export function saveChoice(value: 'on' | 'off') {
  try { localStorage.setItem(key, value); } catch { return false; }
  if (value === 'off' && started) {
    Object.assign(window, {['ga-disable-' + id]: true});
    location.reload();
  }
  return true;
}
function context(path: string) {
  return {page_location: location.origin + path, page_referrer: '', page_title: 'Python Mama ' + path};
}
export function page(path: string) {
  if (!publicPath(path) || choice() !== 'on') { previous = ''; return; }
  if (previous === path) return;
  if (!started) {
    started = true;
    tag('js', new Date());
    tag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    tag('config', id, {...context(path), send_page_view:false, allow_google_signals:false, allow_ad_personalization_signals:false});
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(script);
  }
  previous = path;
  tag('event','page_view',context(path));
}
export function googleEvent(name: string, day?: unknown) {
  if (!publicPath(location.pathname) || choice() !== 'on') return;
  page(location.pathname);
  tag('event',name,{...context(location.pathname), ...(typeof day === 'number' ? {lesson_day:day} : {})});
}
