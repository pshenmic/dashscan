import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { ArrowRightLeft, Box, Loader2, Server, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { Hint } from "@/components/ui/tooltip";
import { searchQueryOptions } from "@/lib/api/search";
import { isQuestion } from "@/lib/ask";
import { formatNumber } from "@/lib/format";
import { appStore } from "@/lib/store";
import {
  type SearchEntry,
  searchHint,
  searchPath,
  useSearchHistory,
} from "@/themes/dash/lib/search-history";
import { AskPanel, useAsk } from "./ask-panel";
import { HomeIcon } from "./home-icon";

interface SearchBarProps {
  onNavigate?: () => void;
  descriptionId?: string;
  compact?: boolean;
  value?: string;
  onValueChange?: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
}

const resultIcons = {
  block: Box,
  transaction: ArrowRightLeft,
  masternode: Server,
  address: Wallet,
};

export default function SearchBar({
  onNavigate,
  descriptionId,
  compact = false,
  value,
  onValueChange,
  onOpenChange,
  open: controlledOpen,
}: SearchBarProps) {
  const [localQuery, setLocalQuery] = useState("");
  const query = value ?? localQuery;
  const setQuery = onValueChange ?? setLocalQuery;
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [localOpen, setLocalOpen] = useState(false);
  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setLocalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const instructionsId = useId();
  const network = useStore(appStore, (state) => state.network);
  const previousNetwork = useRef(network);
  const navigate = useNavigate();
  const history = useSearchHistory(network);
  const trimmedQuery = query.trim();
  const hint = searchHint(trimmedQuery, network);
  const canAsk = !!hint && isQuestion(trimmedQuery);
  const assistant = useAsk();
  function submitQuestion(text: string) {
    setQuery(text);
    void assistant.submit(text);
    setOpen(true);
    inputRef.current?.focus();
  }
  const showingHistory = trimmedQuery.length === 0;
  const open =
    (controlledOpen ?? localOpen) &&
    (!showingHistory || history.entries.length > 0);

  useEffect(() => {
    if (!open || compact) return;
    const onScroll = (event: Event) => {
      if (
        event.target instanceof Node &&
        (contentRef.current?.contains(event.target) ||
          inputRef.current?.form?.contains(event.target))
      )
        return;
      setOpen(false);
    };
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [compact, open, setOpen]);

  useEffect(() => {
    if (previousNetwork.current !== network) {
      previousNetwork.current = network;
      setActiveIndex(-1);
    }
  }, [network]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isFetching, isError, refetch } = useQuery({
    ...searchQueryOptions({ network, query: debouncedQuery }),
    enabled: !hint && trimmedQuery === debouncedQuery,
  });
  const pending = !hint && (trimmedQuery !== debouncedQuery || isFetching);
  const current = !hint && !pending && !isError ? data : undefined;
  const results: SearchEntry[] = [
    ...(current?.block
      ? [
          {
            label: `Block #${formatNumber(current.block.height)}`,
            kind: "block" as const,
            id: current.block.hash,
            network,
          },
        ]
      : []),
    ...(current?.transaction
      ? [
          {
            label: `Transaction ${current.transaction.hash}`,
            kind: "transaction" as const,
            id: current.transaction.hash,
            network,
          },
        ]
      : []),
    ...(current?.masternode
      ? [
          {
            label: `Masternode ${current.masternode.proTxHash}`,
            kind: "masternode" as const,
            id: current.masternode.proTxHash,
            network,
          },
        ]
      : []),
    ...(current?.address
      ? [
          {
            label: `Address ${current.address.address}`,
            kind: "address" as const,
            id: current.address.address,
            network,
          },
        ]
      : []),
  ];
  const options = showingHistory ? history.entries : results;

  function selectResult(index: number) {
    const result = options[index];
    if (!result) return;
    if (history.enabled) history.remember(result);
    void navigate({ to: searchPath(result) });
    setQuery("");
    setDebouncedQuery("");
    setOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
  }

  const suggestions = canAsk ? (
    <AskPanel
      id={listId}
      state={assistant}
      question={trimmedQuery}
      network={network}
      onSubmit={submitQuestion}
      onNavigate={() => {
        assistant.reset(true);
        setOpen(false);
        setQuery("");
        onNavigate?.();
      }}
    />
  ) : (
    <>
      <div aria-live="polite" className="text-sm text-muted-foreground">
        {showingHistory ? null : hint ? (
          <p className="p-3">{hint}</p>
        ) : pending ? (
          <p className="p-3">Searching…</p>
        ) : isError ? (
          <div className="p-3">
            Search is unavailable.{" "}
            <button
              type="button"
              className="text-accent underline"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </div>
        ) : !results.length ? (
          <p className="p-3">
            No results found on {network === "mainnet" ? "Mainnet" : "Testnet"}.
            Check the identifier and selected network.
          </p>
        ) : (
          <p className="sr-only">{results.length} results available.</p>
        )}
      </div>
      {!showingHistory && history.available && !history.enabled && (
        <button
          type="button"
          className="rounded-lg px-3 py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={history.toggle}
        >
          Enable recent searches
        </button>
      )}
      <div className="flex">
        <div
          id={listId}
          role="listbox"
          aria-label={showingHistory ? "Recent searches" : "Search results"}
          className="min-w-0 flex-1"
        >
          {!pending &&
            options.map((result, index) => {
              const Icon = resultIcons[result.kind];
              return (
                <Hint key={searchPath(result)} content={result.label}>
                  <button
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={activeIndex === index}
                    className="flex h-12 w-full min-w-0 items-center gap-3 rounded-xl p-3 text-left text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring aria-selected:bg-secondary"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectResult(index)}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-accent"
                    />
                    <span className="truncate">{result.label}</span>
                  </button>
                </Hint>
              );
            })}
        </div>
        {showingHistory && options.length > 0 && (
          <div className="shrink-0">
            {options.map((entry) => (
              <button
                key={searchPath(entry)}
                type="button"
                aria-label={`Remove ${entry.label} from recent searches`}
                className="flex size-12 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => {
                  history.remove(entry);
                  setActiveIndex(-1);
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <search aria-label="Network search">
        <PopoverAnchor asChild>
          <form
            className={`flex w-full min-w-0 items-center gap-2 border border-input bg-background transition-shadow duration-150 focus-within:ring-2 focus-within:ring-ring ${compact ? "h-10 rounded-xl p-1 pl-3" : "rounded-3xl p-1.5 pl-6"}`}
            onSubmit={(event) => {
              event.preventDefault();
              if (canAsk) {
                submitQuestion(trimmedQuery);
                return;
              }
              setOpen(true);
              setDebouncedQuery(query.trim());
              if (!pending && (!showingHistory || activeIndex >= 0))
                selectResult(Math.max(activeIndex, 0));
              inputRef.current?.focus();
            }}
          >
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-haspopup={canAsk ? "dialog" : "listbox"}
              aria-label="Search blocks, transactions, addresses and masternodes"
              aria-autocomplete="list"
              aria-busy={pending || assistant.pending}
              aria-expanded={open}
              aria-describedby={
                descriptionId
                  ? `${descriptionId} ${instructionsId}`
                  : instructionsId
              }
              aria-controls={open ? listId : undefined}
              aria-activedescendant={
                open && !pending && options[activeIndex]
                  ? `${listId}-${activeIndex}`
                  : undefined
              }
              autoComplete="off"
              spellCheck={false}
              placeholder="Search or ask AI…"
              value={query}
              onChange={(event) => {
                assistant.reset();
                setQuery(event.target.value);
                setOpen(true);
                setActiveIndex(-1);
              }}
              onFocus={() => {
                history.reload();
                setOpen(true);
              }}
              onClick={() => setOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && open) {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(false);
                  return;
                }
                if (
                  (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                  options.length
                ) {
                  event.preventDefault();
                  setOpen(true);
                  setActiveIndex((index) =>
                    event.key === "ArrowDown"
                      ? (index + 1) % options.length
                      : index <= 0
                        ? options.length - 1
                        : index - 1,
                  );
                }
              }}
              className={`min-w-0 flex-1 bg-transparent font-medium text-foreground outline-none placeholder:text-muted-foreground ${compact ? "text-sm [&::-webkit-search-cancel-button]:appearance-none" : "text-lg"}`}
            />
            <span id={instructionsId} className="sr-only">
              Ask a question with Enter, or enter an address, transaction or
              block hash, block height, or masternode ProTxHash. Use arrow keys
              to choose a result, Enter to open it, and Escape to close
              suggestions.
            </span>
            {compact && query && (
              <button
                type="button"
                aria-label="Clear search"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => {
                  assistant.reset(true);
                  setQuery("");
                  setDebouncedQuery("");
                  setActiveIndex(-1);
                  inputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Search"
              className={`dash-home-action flex shrink-0 items-center justify-center bg-foreground/8 text-foreground hover:bg-foreground/12 focus-visible:outline-2 focus-visible:outline-ring ${compact ? "size-8 rounded-lg" : "size-12 rounded-[18px]"}`}
            >
              {pending ? (
                <Loader2
                  aria-hidden="true"
                  className="size-4 motion-safe:animate-spin"
                />
              ) : (
                <HomeIcon name="search" />
              )}
            </button>
          </form>
        </PopoverAnchor>
      </search>
      {compact ? (
        open && (
          <div
            ref={contentRef}
            className="mt-1 max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover p-2 text-popover-foreground"
          >
            {suggestions}
          </div>
        )
      ) : (
        <PopoverContent
          ref={contentRef}
          className="max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl p-2"
          align="start"
          hideWhenDetached
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (
              event.target instanceof Node &&
              inputRef.current?.form?.contains(event.target)
            )
              event.preventDefault();
          }}
        >
          {suggestions}
        </PopoverContent>
      )}
    </Popover>
  );
}
