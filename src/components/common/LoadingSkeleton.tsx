export function CapsuleSkeletonList({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-label="Loading content">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="pm-skeleton flex items-center gap-4 rounded-full border border-white/10 px-5 py-4"
        >
          <div className="h-12 w-12 shrink-0 rounded-full bg-slate-800/80" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 rounded-full bg-slate-800/90" />
            <div className="h-3 w-3/4 rounded-full bg-slate-800/70" />
          </div>
          <div className="h-9 w-9 shrink-0 rounded-full bg-slate-800/80" />
        </div>
      ))}
    </div>
  );
}
