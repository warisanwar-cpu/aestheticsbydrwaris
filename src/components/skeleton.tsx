const Bar = ({ className }: { className: string }) => <div className={`shimmer rounded-xl ${className}`} />;
const tones = ["tone-blue", "tone-orange", "tone-gold", "tone-green"];

const Tiles = () => (
  <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {tones.map((tone) => (
      <div key={tone} className={`tone-tile rounded-3xl p-4 opacity-60 sm:p-5 ${tone}`}>
        <div className="h-4 w-24 max-w-full animate-pulse rounded-full bg-white/50" />
        <div className="mt-5 h-8 w-14 animate-pulse rounded-xl bg-white/50" />
      </div>
    ))}
  </div>
);

const Rows = ({ n, tone }: { n: number; tone: string }) => (
  <div className={`card tone-card overflow-hidden ${tone}`}>
    <div className="tone-solid flex min-h-14 items-center px-4 opacity-70"><div className="h-4 w-40 animate-pulse rounded-full bg-white/50" /></div>
    <div className="space-y-4 p-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Bar className="size-10 shrink-0 rounded-full!" />
          <div className="min-w-0 flex-1 space-y-2"><Bar className="h-4 w-2/5" /><Bar className="h-3 w-3/5" /></div>
          <Bar className="h-7 w-20" />
        </div>
      ))}
    </div>
  </div>
);

const Loading = ({ children }: { children: React.ReactNode }) => (
  <div aria-busy="true">
    <span role="status" className="sr-only">Loading</span>
    <div aria-hidden>{children}</div>
  </div>
);

/** Shown at once after a click, until the page's data has arrived. */
export const PageSkeleton = () => (
  <Loading>
    <Bar className="mb-6 h-9 w-52" />
    <Tiles />
    <Rows n={7} tone="tone-orange" />
  </Loading>
);

export const RecordSkeleton = () => (
  <Loading>
    <div className="dark-panel mb-5 flex items-center gap-5 rounded-3xl p-7">
      <div className="size-20 animate-pulse rounded-full bg-white/20" />
      <div className="space-y-3"><div className="h-7 w-44 animate-pulse rounded-xl bg-white/20" /><div className="h-4 w-32 animate-pulse rounded-xl bg-white/20" /></div>
    </div>
    <Bar className="mb-5 h-13 w-full" />
    <Tiles />
    <div className="grid gap-6 lg:grid-cols-2"><Rows n={5} tone="tone-gold" /><Rows n={5} tone="tone-green" /></div>
  </Loading>
);

export const InboxSkeleton = () => (
  <Loading>
    <Bar className="mb-6 h-9 w-40" />
    <div className="grid gap-4 md:grid-cols-[19rem_1fr]">
      <Rows n={8} tone="tone-orange" />
      <div className="card chat-wallpaper hidden flex-col gap-4 p-6 md:flex"><Bar className="h-14 w-1/2" /><Bar className="h-20 w-3/5 self-end" /><Bar className="h-14 w-2/5" /><Bar className="h-16 w-1/2 self-end" /></div>
    </div>
  </Loading>
);
