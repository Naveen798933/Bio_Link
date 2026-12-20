import {limitedNetwork} from '../utils/navigation';
import { useEffect, useState } from 'react';

export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2'))
    );
  } catch {
    return false;
  }
}

export function useLowPerformanceMode(): {
  isLowPerf: boolean;
  canUseWebGL: boolean;
} {
  const [state, setState] = useState(() => {
    if (typeof window === 'undefined') {
      return { isLowPerf: false, canUseWebGL: false };
    }
    const cores = navigator.hardwareConcurrency ?? 4;
    const memory = (navigator as Navigator & { deviceMemory?: number })
      .deviceMemory;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    const isSmallMobile = window.innerWidth < 480;
    const webgl = window.innerWidth >= 480 && !limitedNetwork() && isWebGLAvailable();

    const isLowPerf =
      Boolean(saveData) ||
      cores <= 2 ||
      (typeof memory === 'number' && memory <= 2) ||
      !webgl;

    return {
      isLowPerf: isLowPerf || isSmallMobile,
      canUseWebGL: webgl && !isLowPerf,
    };
  });

  useEffect(() => {
    const handleResize = () => {
      const cores = navigator.hardwareConcurrency ?? 4;
      const webgl = window.innerWidth >= 480 && !limitedNetwork() && isWebGLAvailable();
      setState((prev) => ({
        ...prev,
        canUseWebGL: webgl && cores > 2 && window.innerWidth >= 480,
      }));
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return state;
}
