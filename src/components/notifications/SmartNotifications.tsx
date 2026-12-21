import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellRing, BriefcaseBusiness, CheckCheck, Megaphone, X } from 'lucide-react';
import { useLiveAnnouncements, useLiveOpportunities, useLivePublicSettings } from '../../hooks/useLiveContent';
import { useAuthStore } from '../../stores/useAuthStore';
import { useTabVisibility } from '../../hooks/useTabVisibility';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { safeGetLocalStorage, safeGetSessionStorage, safeSetLocalStorage, safeSetSessionStorage } from '../../utils/storage';
import { trackEvent } from '../../services/analytics';
import { buildSmartNotifications, canShowPopup, choosePopup, notificationAudienceMatches, MAX_POPUPS_PER_SESSION, POPUP_COOLDOWN_MS, WELCOME, type SmartNotification } from '../../utils/smartNotifications';
import { BrandLogo } from '../common/BrandLogo';

const READ_KEY = 'pm_notification_read_v1';
const WELCOME_KEY = 'pm_notification_welcome_v1';
const PREF_KEY = 'pm_notification_popup_pref_v1';
const SESSION_KEY = 'pm_notification_session_v1';
const REFRESH_MS = 90_000;

function loadRead(): string[] {
  const data = safeGetLocalStorage<unknown>(READ_KEY, []);
  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string').slice(-300) : [];
}
function loadSession(delay: number): { count: number; nextAt: number } {
  try {
    const obj = JSON.parse(safeGetSessionStorage(SESSION_KEY) || '{}') as {count?: number; nextAt?: number};
    return {
      count: typeof obj.count === 'number' && Number.isFinite(obj.count) ? Math.max(0, obj.count) : 0,
      nextAt: typeof obj.nextAt === 'number' && Number.isFinite(obj.nextAt) && obj.nextAt > 0 ? obj.nextAt : Date.now() + delay,
    };
  } catch { return { count: 0, nextAt: Date.now() + delay }; }
}

interface NotificationContextValue {
  alerts: SmartNotification[];
  unread: number;
  read: Set<string>;
  open: boolean;
  setOpen: (open: boolean) => void;
  mark: (ids: string[]) => void;
  popupsEnabled: boolean;
  setPopupsEnabled: (enabled: boolean) => void;
  click: (item: SmartNotification, surface: 'popup' | 'center') => void;
}
const NotificationContext = createContext<NotificationContextValue | null>(null);

export function SmartNotificationsProvider({ children, suppressPopups = false }: { children: ReactNode; suppressPopups?: boolean }) {
  const { pathname } = useLocation();
  const member = useAuthStore(s => Boolean(s.user));
  const initialized = useAuthStore(s => s.initialized);
  const visible = useTabVisibility();
  const reduced = useReducedMotion();
  const settings = useLivePublicSettings({ refreshMs: REFRESH_MS });
  const config = settings.data;
  const enabled = config?.smartNotificationsEnabled !== false && !settings.isPlaceholderData && settings.isSuccess;
  const jobEnabled = enabled && config?.jobAlertsEnabled !== false && config?.showCareersSection !== false;
  const annEnabled = enabled && config?.announcementAlertsEnabled !== false;
  const audienceMatches = notificationAudienceMatches(config?.notificationAudience, member);
  const jobs = useLiveOpportunities(true, { enabled: jobEnabled && audienceMatches, refreshMs: REFRESH_MS });
  const announcements = useLiveAnnouncements({ enabled: annEnabled && audienceMatches, refreshMs: REFRESH_MS });
  const [now, setNow] = useState(Date.now);
  const [readIds, setReadIds] = useState(loadRead);
  const [popupPreference, setPopupPreference] = useState(() => safeGetLocalStorage<boolean>(PREF_KEY, true) !== false);
  const [welcomeShown, setWelcomeShown] = useState(() => Number(safeGetLocalStorage(WELCOME_KEY, 0)) || 0);
  const [session, setSession] = useState<{count: number; nextAt: number} | null>(null);
  const [popupId, setPopupId] = useState<string | null>(null);
  const [centerOpen, setCenterOpen] = useState(false);
  const shownThisMount = useRef(new Set<string>());
  const read = useMemo(() => new Set(readIds), [readIds]);
  const delaySeconds = Math.min(60, Math.max(15, Number(config?.notificationPopupDelaySeconds) || 18));

  useEffect(() => {
    if (!enabled || !initialized) return;
    setSession(current => current ?? loadSession(delaySeconds * 1000));
  }, [enabled, initialized, delaySeconds]);

  useEffect(() => {
    if (!visible) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [visible]);

  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === READ_KEY) setReadIds(loadRead());
      if (e.key === WELCOME_KEY) setWelcomeShown(Number(safeGetLocalStorage(WELCOME_KEY, 0)) || 0);
      if (e.key === PREF_KEY) setPopupPreference(safeGetLocalStorage<boolean>(PREF_KEY, true) !== false);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    setCenterOpen(false);
    setPopupId(null);
  }, [pathname]);

  const alerts = useMemo(() => !enabled || !audienceMatches ? [] : buildSmartNotifications(
    jobs.isPlaceholderData ? [] : jobs.data ?? [],
    announcements.isPlaceholderData ? [] : announcements.data ?? [],
    now, jobEnabled, annEnabled
  ), [enabled, audienceMatches, jobs.data, jobs.isPlaceholderData, announcements.data, announcements.isPlaceholderData, now, jobEnabled, annEnabled]);

  const candidate = useMemo(() => choosePopup(alerts, read, pathname, member, config?.welcomePopupEnabled !== false, welcomeShown, now), [alerts, read, pathname, member, config?.welcomePopupEnabled, welcomeShown, now]);
  const allowed = enabled && initialized && visible && !suppressPopups && popupPreference && !centerOpen && canShowPopup(pathname);
  const popup = allowed && popupId ? (
    popupId === WELCOME.id ? !member && config?.welcomePopupEnabled !== false ? WELCOME : undefined : alerts.find(a => a.id === popupId)
  ) : undefined;

  function mark(ids: string[]) {
    // Merge any notifications read by another browser tab before updating.
    const next = Array.from(new Set([...loadRead(), ...readIds, ...ids])).slice(-300);
    safeSetLocalStorage(READ_KEY, next);
    setReadIds(next);
  }

  useEffect(() => {
    if (popupId && !popup) setPopupId(null);
  }, [popupId, popup]);

  useEffect(() => {
    if (!allowed || popupId || !candidate || !session || session.count >= MAX_POPUPS_PER_SESSION) return;
    const item = candidate;
    const timer = window.setTimeout(() => {
      if (document.hidden || shownThisMount.current.has(item.id)) return;
      // Re-read persisted caps to avoid repeat impressions after reload.
      const current = loadSession(delaySeconds * 1000);
      if (Math.max(current.count, session.count) >= MAX_POPUPS_PER_SESSION) return;
      if (item.kind === 'welcome' && Date.now() - (Number(safeGetLocalStorage(WELCOME_KEY, 0)) || 0) < 7 * 86_400_000) return;
      if (item.kind !== 'welcome' && loadRead().includes(item.id)) return;
      shownThisMount.current.add(item.id);
      const updated = { count: Math.max(current.count, session.count) + 1, nextAt: Date.now() + POPUP_COOLDOWN_MS };
      // Record a popup impression as read so it is never repeatedly shown.
      if (item.kind === 'welcome') {
        const shownAt = Date.now();
        safeSetLocalStorage(WELCOME_KEY, shownAt);
        setWelcomeShown(shownAt);
      } else {
        const next = Array.from(new Set([...loadRead(), ...readIds, item.id])).slice(-300);
        safeSetLocalStorage(READ_KEY, next);
        setReadIds(next);
      }
      safeSetSessionStorage(SESSION_KEY, JSON.stringify(updated));
      setSession(updated);
      setPopupId(item.id);
      trackEvent('notification_view', { kind: item.kind, notificationId: item.id });
    }, Math.max(0, session.nextAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [allowed, candidate, session, popupId, readIds, delaySeconds]);

  function click(item: SmartNotification, surface: 'popup' | 'center') {
    if (item.kind !== 'welcome') mark([item.id]);
    trackEvent('notification_click', { kind: item.kind, notificationId: item.id, surface });
    setPopupId(null);
    setCenterOpen(false);
  }
  function dismiss(item: SmartNotification) {
    trackEvent('notification_dismiss', { kind: item.kind, notificationId: item.id });
    setPopupId(null);
  }
  function setPopupsEnabled(value: boolean) {
    safeSetLocalStorage(PREF_KEY, value);
    setPopupPreference(value);
    if (!value) setPopupId(null);
  }
  const context = enabled && initialized ? {
    alerts, unread: alerts.filter(a => !read.has(a.id)).length,
    read, open: centerOpen, setOpen: setCenterOpen, mark, popupsEnabled: popupPreference, setPopupsEnabled, click,
  } : null;

  return <NotificationContext.Provider value={context}>
    {children}
    <AnimatePresence>
      {popup && <motion.aside
        key={popup.id} initial={reduced ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
        transition={{ duration: reduced ? 0 : 0.22 }}
        aria-label={popup.kind === 'welcome' ? 'Welcome suggestion' : 'New notification'}
        className="fixed inset-x-3 top-[4.5rem] z-40 mx-auto max-w-sm overflow-hidden rounded-3xl border border-sky-300/30 bg-[#101C30]/95 p-4 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:top-20 sm:w-[23rem]"
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#38BDF8] to-[#FFD343]" />
        <button type="button" onClick={() => dismiss(popup)} aria-label="Dismiss notification" className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-300"><X size={20}/></button>
        <div className="flex gap-3 pr-8">
          {popup.kind === 'welcome' ? <BrandLogo size="sm" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-300">{popup.kind === 'job' ? <BriefcaseBusiness size={20}/> : <Megaphone size={20}/>}</span>}
          <div role="status" aria-live="polite" className="min-w-0">
            <p className="text-[11px] font-semibold text-[#FFD343]">{popup.kind === 'job' ? 'New career opportunity' : popup.kind === 'announcement' ? 'Python Mama update' : 'Start learning for free'}</p>
            <h3 className="mt-1 break-words font-display text-lg font-bold text-white">{popup.title}</h3>
            <p className="mt-1 break-words text-sm leading-relaxed text-slate-200 line-clamp-4">{popup.body}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {popup.href && <NotificationAction item={popup} onClick={() => click(popup, 'popup')} className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#FFD343] px-3 text-sm font-bold text-[#081020] hover:bg-yellow-200"/>}
          <button type="button" onClick={() => dismiss(popup)} className="min-h-11 rounded-xl border border-white/15 px-3 text-sm font-semibold text-slate-200 hover:bg-white/10">{popup.kind === 'welcome' ? 'Maybe later' : 'Dismiss'}</button>
        </div>
        {popup.kind === 'welcome' && <Link to="/login" onClick={() => click(popup, 'popup')} className="mt-3 block text-center text-xs font-semibold text-sky-300 underline decoration-sky-300/40">Already have an account? Sign in</Link>}
      </motion.aside>}
    </AnimatePresence>
  </NotificationContext.Provider>;
}

function NotificationAction({ item, onClick, className }: { item: SmartNotification; onClick: () => void; className: string }) {
  if (!item.href) return null;
  return item.href.startsWith('/') ? <Link to={item.href} onClick={onClick} className={className}>{item.cta}</Link> :
    <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>{item.cta}</a>;
}

export function NotificationBell() {
  const context = useContext(NotificationContext);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = context?.open ?? false;
  const setOpen = context?.setOpen;
  useEffect(() => {
    if (!open || !setOpen) return;
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen?.(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen?.(false); button.current?.focus(); }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open, setOpen]);
  if (!context) return null;
  const { alerts, unread, read, mark, popupsEnabled, setPopupsEnabled, click } = context;
  return <div ref={container} className="relative shrink-0">
    <button ref={button} type="button" onClick={() => setOpen?.(!open)} aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'} aria-expanded={open} aria-controls="pm-notification-center" className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#101C30] text-slate-100 hover:border-sky-300/50 focus-visible:ring-2 focus-visible:ring-sky-300">
      {unread ? <BellRing size={19}/> : <Bell size={19}/>}
      {!!unread && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#FFD343] px-1 text-center text-[10px] font-bold leading-4 text-[#080F20]">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <section id="pm-notification-center" aria-label="Notification center" className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/15 bg-[#101C30] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <h2 className="font-display font-bold text-white">Notifications</h2>
        <button type="button" disabled={!unread} onClick={() => mark(alerts.map(a => a.id))} className="flex min-h-9 items-center gap-1 text-xs font-semibold text-sky-300 disabled:opacity-40"><CheckCheck size={16}/> Mark all read</button>
      </div>
      <div className="max-h-[min(55vh,24rem)] space-y-1 overflow-y-auto p-2">
        {!alerts.length && <div className="p-5 text-center text-sm text-slate-400">You're all caught up. New opportunities and announcements will appear here.</div>}
        {alerts.map(item => <article key={item.id} className={'rounded-xl px-3 py-3 ' + (read.has(item.id) ? 'bg-white/[0.03]' : 'border border-sky-300/20 bg-sky-400/10')}>
          <div className="flex items-center gap-2"><span className="text-sky-300">{item.kind === 'job' ? <BriefcaseBusiness size={15}/> : <Megaphone size={15}/>}</span><h3 className="min-w-0 break-words text-sm font-semibold text-white">{item.title}</h3>{!read.has(item.id) && <span aria-label="Unread" className="ml-auto h-2 w-2 shrink-0 rounded-full bg-[#FFD343]"/>}</div>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-300">{item.body}</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {item.time > 0 && <time dateTime={new Date(item.time).toISOString()} className="text-[10px] text-slate-400">{new Date(item.time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</time>}
            {item.href && <NotificationAction item={item} onClick={() => click(item, 'center')} className="text-xs font-semibold text-[#FFD343] hover:underline" />}
            {!read.has(item.id) && <button type="button" onClick={() => mark([item.id])} className="text-xs text-sky-300 hover:underline">Mark read</button>}
          </div>
        </article>)}
      </div>
      <label className="flex min-h-12 cursor-pointer items-center gap-2 border-t border-white/10 px-4 text-xs font-medium text-slate-200">
        <input type="checkbox" checked={popupsEnabled} onChange={e => setPopupsEnabled(e.target.checked)} className="h-4 w-4 accent-[#FFD343]" />
        Show pop-up suggestions on this device
      </label>
    </section>}
  </div>;
}
