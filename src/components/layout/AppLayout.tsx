import {watchPractice} from "../../utils/practice";
import {useAuthStore} from "../../stores/useAuthStore";
import {useEffect} from "react";
import type { ReactNode } from 'react';
import { AnimatedBackground } from '../three/AnimatedBackground';
import { ScrollProgressBar } from '../common/ScrollProgressBar';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { FloatingSocialDock } from './FloatingSocialDock';
import { SocialEngagementManager } from '../popups/SocialEngagementManager';

export function AppLayout({ children }: { children: ReactNode }) {
  const user=useAuthStore(s=>s.user?.id);
  useEffect(()=>user ? watchPractice(user) : undefined,[user]);
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <AnimatedBackground />
      <ScrollProgressBar />
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8">
        {children}
      </main>
      <Footer />
      <FloatingSocialDock />
      <SocialEngagementManager />
    </div>
  );
}
