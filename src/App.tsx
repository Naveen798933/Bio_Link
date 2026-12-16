import { Suspense, lazy, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { siteConfig } from './data/siteConfig';
import {
  safeGetSessionStorage,
  safeSetSessionStorage,
} from './utils/storage';
import { useReducedMotion } from './hooks/useReducedMotion';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { CinematicIntro } from './components/intro/CinematicIntro';
import { CapsuleSkeletonList } from './components/common/LoadingSkeleton';
import { PageTransition } from './components/common/PageTransition';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const NoteDetailPage = lazy(() =>
  import('./pages/NoteDetailPage').then((m) => ({ default: m.NoteDetailPage }))
);
const CareersPage = lazy(() =>
  import('./pages/CareersPage').then((m) => ({ default: m.CareersPage }))
);
const CompanyDetailPage = lazy(() =>
  import('./pages/CompanyDetailPage').then((m) => ({
    default: m.CompanyDetailPage,
  }))
);
const JobDetailPage = lazy(() =>
  import('./pages/JobDetailPage').then((m) => ({ default: m.JobDetailPage }))
);
const SavedPage = lazy(() =>
  import('./pages/SavedPage').then((m) => ({ default: m.SavedPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const DisclaimerPage = lazy(() =>
  import('./pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppRouter() {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (!siteConfig.intro.enabled || reducedMotion) return false;
    // Never interrupt deep-linked inner pages or returning sessions
    if (pathname !== '/') return false;
    return !safeGetSessionStorage(siteConfig.intro.sessionStorageKey);
  });

  const handleIntroComplete = () => {
    safeSetSessionStorage(siteConfig.intro.sessionStorageKey, '1');
    setShowIntro(false);
  };

  return (
    <>
      <ScrollToTop />
      {showIntro && <CinematicIntro onComplete={handleIntroComplete} />}
      <AppLayout>
        <Suspense fallback={<CapsuleSkeletonList count={4} />}>
          <PageTransition routeKey={pathname}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/notes" element={<NotesPage />} />
              <Route path="/notes/day/:dayNumber" element={<NoteDetailPage />} />
              <Route path="/careers" element={<CareersPage />} />
              <Route
                path="/careers/company/:companySlug"
                element={<CompanyDetailPage />}
              />
              <Route path="/careers/job/:jobSlug" element={<JobDetailPage />} />
              <Route path="/saved" element={<SavedPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/disclaimer" element={<DisclaimerPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </AppLayout>
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppRouter />
        {siteConfig.analytics.provider === 'vercel' && <Analytics />}
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
