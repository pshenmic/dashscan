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
            <div className="flex items-center justify-between gap-1">
              <SkeletonBar className="h-10 w-24 rounded-xl pointer-coarse:h-11" />
              <div className="flex gap-1.5">
                <SkeletonBar className="h-10 w-20" />
                <SkeletonBar className="h-10 w-20" />
              </div>
            </div>
            <div className="dash-block-metrics">
              {[
                "version",
                "confirmations",
                "size",
                "nonce",
                "difficulty",
                "chainlock",
              ].map((field) => (
                <SkeletonBar key={field} className="h-7 w-full rounded-full" />
              ))}
            </div>
            <div className="grid gap-y-1 border-t border-border pt-2">
              {["hash", "merkle"].map((field) => (
                <div
                  key={field}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-2"
                >
                  <SkeletonBar className="w-16" />
                  <SkeletonBar className="h-6 w-full" />
                </div>
              ))}
            </div>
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
