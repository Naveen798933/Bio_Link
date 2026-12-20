export function limitedNetwork() {
  const info = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  return (
    !navigator.onLine ||
    info?.saveData ||
    ['slow-2g', '2g', '3g'].includes(info?.effectiveType ?? '')
  );
}
const routes: Record<string, () => Promise<unknown>> = {
  '/notes': () => import('../pages/NotesPage'),
  '/quizzes': () => import('../pages/QuizzesPage'),
  '/careers': () => import('../pages/CareersPage'),
  '/': () => import('../pages/HomePage'),
};
export function warmRoute(path: string) {
  if (path === location.pathname || limitedNetwork()) return;
  void routes[path]?.().catch(() => {});
}
