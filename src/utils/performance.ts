// Opt-in diagnostics stay on this device. No analytics request or user identifiers.
export function monitor() {
  if (!('PerformanceObserver' in window)) return;
  const box = document.createElement('output');
  box.style.cssText =
    'position:fixed;bottom:90px;left:6px;z-index:9999;background:#021326;color:white;padding:6px;font:12px monospace;pointer-events:none';
  document.body.append(box);
  const stats: Record<string, number> = {};
  const draw = () => {
    box.textContent = Object.entries(stats)
      .map(([k, v]) => k + ' ' + Math.round(v) + 'ms')
      .join(' · ');
  };
  for (const type of [
    'navigation',
    'paint',
    'largest-contentful-paint',
    'longtask',
  ]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (type === 'navigation')
          stats.TTFB = (e as PerformanceNavigationTiming).responseStart;
        if (e.name === 'first-contentful-paint') stats.FCP = e.startTime;
        if (type === 'largest-contentful-paint') stats.LCP = e.startTime;
        if (type === 'longtask')
          stats.Longest = Math.max(stats.Longest || 0, e.duration);
      }
      draw();
    }).observe({ type, buffered: true });
  }
}
