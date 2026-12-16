import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let registered = false;

export function ensureGsapPlugins(): void {
  if (registered || typeof window === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger);
  registered = true;
}

export function createScrollReveal(
  scope: HTMLElement,
  selector: string,
  reducedMotion: boolean
) {
  if (reducedMotion) return () => {};
  ensureGsapPlugins();

  const ctx = gsap.context(() => {
    const elements = gsap.utils.toArray<HTMLElement>(selector);
    elements.forEach((el) => {
      gsap.fromTo(
        el,
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.45,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 95%',
            once: true,
          },
        }
      );
    });
    ScrollTrigger.refresh();
  }, scope);

  return () => ctx.revert();
}
