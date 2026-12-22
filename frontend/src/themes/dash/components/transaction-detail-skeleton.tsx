import { SkeletonBar } from "./skeleton";

export function TransactionDetailSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading transaction"
      className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8 sm:pt-16"
    >
      <output className="sr-only">Loading transaction…</output>
      <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-3">
        <SkeletonBar className="h-8 w-40 sm:h-9" />
        <SkeletonBar className="h-10 sm:h-6 lg:flex-1" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-8">
        {[
          [
            "type",
            "block",
            "confirmations",
            "chainlock",
            "instantsend",
            "fee",
            "size",
          ],
          ["spent", "unspent", "pending"],
        ].map((fields) => (
          <div key={fields[0]} className="rounded-3xl bg-card p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <SkeletonBar className="h-7 w-28" />
              <SkeletonBar className="h-4 w-20" />
            </div>
            <div className="divide-y divide-border">
              {fields.map((field) => (
                <div
                  key={field}
                  className="flex h-10 items-center justify-between gap-3"
                >
                  <SkeletonBar className="h-4 w-1/4" />
                  <SkeletonBar className="h-4 w-1/3" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
        {["inputs", "outputs"].map((panel) => (
          <div
            key={panel}
            className="min-w-0 space-y-3 rounded-3xl bg-card p-4 sm:p-6"
          >
            <SkeletonBar className="w-32" />
            <SkeletonBar className="h-56 w-full" />
          </div>
        ))}
      </div>
    </main>
  );
}
