import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { useId } from "react";
import {
  marketCapHistoricalQueryOptions,
  marketCapQueryOptions,
} from "@/lib/api/marketcap";
import { formatCompactUsdShort, formatNumber } from "@/lib/format";
import { homeChainQueryOptions } from "@/lib/home";
import { appStore } from "@/lib/store";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { HeroBackground } from "./dash-background";
import { HomeIcon } from "./home-icon";
import SearchBar from "./search-bar";
import { SkeletonBar } from "./skeleton";

export function HomeHero() {
  const titleId = useId();
  const searchDescriptionId = useId();
  const network = useStore(appStore, (state) => state.network);
  const chain = useQuery(homeChainQueryOptions(network));
  const { data: marketCap, isPending: marketPending } = useQuery(
    marketCapQueryOptions({ network, currency: "usd" }),
  );
  const { data: history } = useQuery(
    marketCapHistoricalQueryOptions({ network, currency: "usd" }),
  );
  const first = history?.[0]?.value;
  const last = history?.at(-1)?.value;
  const change =
    first && first > 0 && last !== undefined && history && history.length > 1
      ? ((last - first) / first) * 100
      : undefined;
  const dataAvailable = !!chain.data && !chain.isError;
  const status = chain.isError
    ? "Data unavailable"
    : dataAvailable
      ? "Data available"
      : "Loading data";

  return (
    <section
      aria-labelledby={titleId}
      className="dash-home-hero relative isolate py-8 sm:py-12 lg:pb-16 lg:pt-20"
    >
      <HeroBackground />
      <div className="grid items-start gap-6 sm:gap-12 lg:grid-cols-2 lg:gap-16 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] xl:gap-32">
        <div>
          <p className="mb-3 text-xl font-medium text-muted-foreground">
            Welcome to #1
          </p>
          <PageHeading id={titleId} label="Dash">
            Blockchain Explorer
          </PageHeading>
          <p className="dash-body mt-6 max-w-xl text-muted-foreground">
            Explore blocks, transactions, masternodes and governance proposals
            on the Dash network.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-8">
            <Link
              to="/statistics"
              className="dash-home-action dash-home-action-subtle flex min-h-12 items-center gap-3 rounded-full px-5 text-base font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              Explore statistics
              <span className="flex size-5 items-center justify-center">
                <HomeIcon name="explore" />
              </span>
            </Link>
            <Link
              to="/dao"
              className="inline-flex min-h-12 items-center rounded-lg px-3 text-base font-medium text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              Governance
            </Link>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:self-center xl:pr-24">
          <div className="dash-label-small flex flex-wrap items-center gap-2">
            <span
              className={
                dataAvailable
                  ? "inline-flex items-center gap-2 rounded-full bg-positive-brand/12 px-2 py-1 text-success"
                  : "inline-flex items-center gap-2 rounded-full bg-secondary px-2 py-1 text-muted-foreground"
              }
            >
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-current"
              />
              {network === "mainnet" ? "Mainnet" : "Testnet"} · {status}
            </span>
            <span
              aria-busy={marketPending}
              className="inline-flex items-center gap-2 rounded-full bg-card px-2 py-1 shadow-card"
            >
              <span className="text-muted-foreground">
                {network === "testnet"
                  ? "Mainnet Market Cap (USD):"
                  : "Market Cap (USD):"}
              </span>{" "}
              {marketCap?.usd !== undefined &&
              Number.isFinite(marketCap.usd) ? (
                formatCompactUsdShort(marketCap.usd)
              ) : marketPending ? (
                <SkeletonBar className="h-4 w-12" />
              ) : (
                "—"
              )}
              {change !== undefined && Number.isFinite(change) && (
                <span
                  className={change >= 0 ? "text-success" : "text-destructive"}
                >
                  {change > 0 ? "+" : ""}
                  {formatNumber(change, { maximumFractionDigits: 2 })}%
                </span>
              )}
            </span>
          </div>
          <div>
            <h2 className="dash-heading-page">Explore the network</h2>
            <p
              id={searchDescriptionId}
              className="dash-body mt-3 text-muted-foreground"
            >
              Blocks, transactions, addresses and masternodes.
            </p>
          </div>
          <div className="rounded-3xl shadow-card [&_form]:border-accent/60 [&_form]:bg-card">
            <SearchBar descriptionId={searchDescriptionId} />
          </div>
        </div>
      </div>
    </section>
  );
}
