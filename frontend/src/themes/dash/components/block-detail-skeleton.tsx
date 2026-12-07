import { SkeletonBar } from "./skeleton";

export function BlockDetailSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading block"
      className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8"
    >
      <output className="sr-only">Loading block…</output>
      <div className="dash-list-overview dash-block-layout gap-x-6 gap-y-3 lg:gap-x-10">
        <div className="flex min-w-0 flex-col gap-2">
          <SkeletonBar className="h-12 w-64" />
          <div className="flex flex-1 flex-col justify-between gap-3 px-4 py-3 lg:py-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <SkeletonBar className="w-16" />
                <div className="flex gap-1.5">
                  <SkeletonBar className="h-10 w-20" />
                  <SkeletonBar className="h-10 w-20" />
                </div>
              </div>
              <SkeletonBar className="h-6 w-56 max-w-full" />
            </div>
            {["hash", "merkle"].map((field) => (
              <div key={field} className="space-y-1">
                <SkeletonBar className="w-20" />
                <SkeletonBar className="h-6 w-full" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-3 sm:p-4">
            {["nonce", "difficulty", "version"].map((field) => (
              <SkeletonBar key={field} className="h-10 w-full" />
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-1 flex-col px-4 py-3 lg:py-2">
            <div className="grid grid-cols-1 items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <SkeletonBar className="h-5 w-24" />
                <SkeletonBar className="mt-1 h-8 w-48 sm:h-9" />
              </div>
              <SkeletonBar className="h-16 w-40 max-w-full -translate-y-1 justify-self-end rounded-3xl sm:-translate-y-2" />
            </div>
            <SkeletonBar className="mt-3 min-h-28 w-full flex-1 rounded-2xl" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-3 sm:p-4">
            {["confirmations", "chainlock", "size"].map((field) => (
              <SkeletonBar key={field} className="h-10 w-full" />
            ))}
          </div>
        </div>
      </div>
      <section
        aria-label="Transactions"
        className="space-y-4 rounded-3xl bg-card p-4 sm:p-6"
      >
        <h2 className="text-xl font-extrabold">Transactions</h2>
        <SkeletonBar className="h-11 w-full" />
        {["first", "second", "third", "fourth", "fifth"].map((row) => (
          <SkeletonBar key={row} className="h-11 w-full" />
        ))}
      </section>
    </main>
  );
}
