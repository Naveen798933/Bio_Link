import {watchPractice} from "../../utils/practice";
import {useAuthStore} from "../../stores/useAuthStore";
import {useEffect} from "react";
import type { ReactNode } from 'react';
import { AnimatedBackground } from '../three/AnimatedBackground';
import { ScrollProgressBar } from '../common/ScrollProgressBar';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { FloatingSocialDock } from './FloatingSocialDock';
import { SmartNotificationsProvider } from '../notifications/SmartNotifications';

export function AppLayout({ children, suppressNotifications = false }: { children: ReactNode; suppressNotifications?: boolean }) {
  const user=useAuthStore(s=>s.user?.id);
  useEffect(()=>user ? watchPractice(user) : undefined,[user]);
  return (
    <SmartNotificationsProvider suppressPopups={suppressNotifications}>
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <AnimatedBackground />
      <ScrollProgressBar />
      <Navbar />
      {/* min-h keeps the footer below the fold while lazy pages load (prevents layout shift) */}
      <main className="mx-auto min-h-dvh w-full max-w-5xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8">
        {children}
      </main>
      <Footer />
      <FloatingSocialDock />
    </div>
    </SmartNotificationsProvider>
  );
}
