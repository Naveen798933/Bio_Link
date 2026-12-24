import {limitedNetwork} from './utils/navigation';
import { AnalyticsChoice } from './components/AnalyticsChoice';
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Analytics } from '@vercel/analytics/react';
import { siteConfig, resolveLogoSrc } from './data/siteConfig';
import {
  safeGetSessionStorage,
  safeSetSessionStorage,
} from './utils/storage';
import { useReducedMotion } from './hooks/useReducedMotion';
import {
  useLiveCmsRealtimeSync,
  useLivePublicSettings,
} from './hooks/useLiveContent';
import { useAuthStore } from './stores/useAuthStore';
import { useTurnstileStore } from './stores/useTurnstileStore';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { CinematicIntro } from './components/intro/CinematicIntro';
import { CapsuleSkeletonList } from './components/common/LoadingSkeleton';
import { PageTransition } from './components/common/PageTransition';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const NoteDetailPage = lazy(() =>
  import('./pages/NoteDetailPage').then((m) => ({ default: m.NoteDetailPage }))
);
const QuizzesPage = lazy(() =>
  import('./pages/QuizzesPage').then((m) => ({ default: m.QuizzesPage }))
);
const QuizAttemptPage = lazy(() =>
  import('./pages/QuizAttemptPage').then((m) => ({ default: m.QuizAttemptPage }))
);
const QuizResultPage = lazy(() =>
  import('./pages/QuizResultPage').then((m) => ({ default: m.QuizResultPage }))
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
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const ChallengePage = lazy(() =>
  import('./pages/ChallengePage').then((m) => ({ default: m.ChallengePage }))
);
const CertificateVerifyPage = lazy(() =>
  import('./pages/CertificateVerifyPage').then((m) => ({
    default: m.CertificateVerifyPage,
  }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const GrandTestPage = lazy(() =>
  import('./pages/GrandTestPage').then((m) => ({ default: m.GrandTestPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  }))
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
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const DisclaimerPage = lazy(() =>
  import('./pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const TurnstileChallengeModal = lazy(() =>
  import('./components/security/TurnstileChallengeModal').then((m) => ({
    default: m.TurnstileChallengeModal,
  }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppRouter() {
  useLiveCmsRealtimeSync();
  const { data: liveSettings } = useLivePublicSettings();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const initAuth = useAuthStore((s) => s.init);
  const passwordRecoveryActive = useAuthStore((s) => s.passwordRecoveryActive);
  const turnstileOpen = useTurnstileStore((s) => s.isOpen);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (passwordRecoveryActive && pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [passwordRecoveryActive, pathname, navigate]);

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (!siteConfig.intro.enabled || reducedMotion || limitedNetwork()) return false;
    if (pathname !== '/') return false;
    return !safeGetSessionStorage(siteConfig.intro.sessionStorageKey);
  });

  const handleIntroComplete = useCallback(() => {
    safeSetSessionStorage(siteConfig.intro.sessionStorageKey, '1');
    setShowIntro(false);
  }, []);

  if (
    liveSettings?.maintenanceMode &&
    !pathname.startsWith('/certificate/verify') &&
    pathname !== '/privacy' &&
    pathname !== '/terms'
  ) {
    return (
      <div className="min-h-screen bg-[#080F20] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-[#FFD43B]/35 bg-[#101C30]/95 p-7 text-center shadow-2xl">
          <img
            src={resolveLogoSrc(liveSettings.logoUrl)}
            alt={liveSettings.brandName}
            className="mx-auto h-16 w-16 rounded-full border border-[#FFD43B]/60 object-cover"
          />
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            {liveSettings.brandName}
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-[#FFD43B]">
            Scheduled Upgrade in Progress
          </p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            {liveSettings.maintenanceMessage ||
              'We are upgrading Python Mama. Please check back in a few minutes.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <ScrollToTop />
      {showIntro && <CinematicIntro onComplete={handleIntroComplete} />}
      {['/notes', '/careers', '/quizzes', '/about'].includes(pathname) && (
        <link rel="canonical" href={'https://python-mama.vercel.app' + pathname} />
      )}
      {/^\/(?:admin|login|register|reset-password|dashboard|saved|profile|challenge|quiz|certificate)(?:\/|$)/.test(pathname) && (
        <meta name="robots" content="noindex" />
      )}
      <AppLayout suppressNotifications={showIntro || turnstileOpen || passwordRecoveryActive}>
        <Suspense fallback={<CapsuleSkeletonList count={4} />}>
          <PageTransition routeKey={pathname}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/notes" element={<NotesPage />} />
              <Route path="/notes/day/:dayNumber" element={<NoteDetailPage />} />

              <Route path="/quizzes" element={<QuizzesPage />} />
              <Route path="/quizzes/day/:dayNumber" element={<QuizzesPage />} />
              <Route path="/quizzes/daily" element={<QuizzesPage />} />
              <Route path="/quizzes/mixed" element={<QuizzesPage />} />
              <Route path="/quizzes/mock" element={<QuizzesPage />} />
              <Route path="/quizzes/grand-test" element={<GrandTestPage />} />
              <Route path="/quiz/attempt/:attemptId" element={<QuizAttemptPage />} />
              <Route path="/quiz/result/:attemptId" element={<QuizResultPage />} />

              <Route path="/careers" element={<CareersPage />} />
              <Route
                path="/careers/company/:companySlug"
                element={<CompanyDetailPage />}
              />
              <Route path="/careers/job/:jobSlug" element={<JobDetailPage />} />

              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/challenge/:token" element={<ChallengePage />} />
              <Route
                path="/certificate/verify/:certificateId"
                element={<CertificateVerifyPage />}
              />

              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route path="/dashboard/*" element={<DashboardPage />} />
              <Route path="/profile" element={<DashboardPage />} />

              <Route path="/saved" element={<SavedPage />} />
              <Route path="/admin/analytics" element={<AnalyticsPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/disclaimer" element={<DisclaimerPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </AppLayout>
      {turnstileOpen && (
        <Suspense fallback={null}>
          <TurnstileChallengeModal />
        </Suspense>
      )}
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRouter />
          <AnalyticsChoice />
          {siteConfig.analytics.provider === 'vercel' && <Analytics />}
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
