import { CornerDownLeft, Loader2, Settings2, Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { examples, isQuestion } from "@/lib/ask";
import {
  connect,
  disconnect,
  hasKey,
  RouterError,
  respond,
  type Turn,
  type Update,
} from "@/lib/openrouter";
import type { Network } from "@/lib/store";

const AskCard = lazy(() => import("./ask-card"));

export function useAsk() {
  const [answer, setAnswer] = useState<Update>();
  const [history, setHistory] = useState<Turn[]>([]);
  const [settings, setSettings] = useState(false);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function reset(clear = false) {
    if (clear) setHistory([]);
    request.current?.abort();
    setPending(false);
    setAnswer(undefined);
    setSettings(false);
  }
  async function submit(question: string) {
    if (!isQuestion(question) || pending) return;
    reset();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      if (question === "?") {
        setAnswer({ text: "Choose a question" });
        return;
      }
      const next = await respond(
        question,
        history,
        controller.signal,
        (update) => {
          if (!controller.signal.aborted)
            setAnswer((current) => ({ ...current, ...update }));
        },
      );
      if (!controller.signal.aborted && next)
        setHistory((current) => [...current.slice(-2), next]);
    } catch (error) {
      if (!controller.signal.aborted)
        setAnswer((current) => ({
          ...current,
          error:
            error instanceof RouterError
              ? error.message
              : "DashScan data is unavailable. Please try again.",
        }));
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return { answer, pending, settings, setSettings, submit, reset, history };
}

function KeySettings({ close }: { close: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    input.current?.focus();
    return () => controller.current?.abort();
  }, []);
  return (
    <form
      className="space-y-3 rounded-xl bg-secondary p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !input.current) return;
        setBusy(true);
        setError("");
        const attempt = new AbortController();
        controller.current = attempt;
        try {
          await connect(input.current.value.trim(), attempt.signal);
          if (!attempt.signal.aborted) close();
        } catch (error) {
          if (!attempt.signal.aborted)
            setError(
              error instanceof RouterError
                ? error.message
                : "Key verification failed.",
            );
        } finally {
          if (!attempt.signal.aborted) setBusy(false);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 font-semibold">
        OpenRouter
        <span className="text-xs font-medium text-muted-foreground">
          DeepSeek V4.1 Flash
        </span>
      </div>
      {!hasKey() && (
        <input
          ref={input}
          aria-label="OpenRouter API key"
          placeholder="OpenRouter API key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          className="h-10 w-full rounded-lg border border-border bg-card px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Your key stays in memory until reload and is sent only to OpenRouter.
        Questions, recent context and public metrics may go to the model. Up to
        two paid calls per question. Never enter wallet secrets.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="rounded-lg px-3 py-2 hover:bg-card"
          onClick={close}
        >
          Cancel
        </button>
        {hasKey() ? (
          <button
            type="button"
            className="rounded-lg bg-card px-3 py-2 text-destructive"
            onClick={() => {
              disconnect();
              close();
            }}
          >
            Disconnect
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary px-3 py-2 font-semibold text-primary-foreground"
          >
            {busy ? "Checking…" : "Connect"}
          </button>
        )}
      </div>
    </form>
  );
}

export function AskPanel({
  state,
  question,
  network,
  onSubmit,
  onNavigate,
  id,
}: {
  state: ReturnType<typeof useAsk>;
  question: string;
  network: Network;
  onSubmit: (text: string) => void;
  onNavigate: () => void;
  id: string;
}) {
  const { answer, pending, settings } = state;
  const connected = hasKey();
  return (
    <div
      id={id}
      role="dialog"
      aria-label="Ask AI"
      className="space-y-2 p-1 text-sm"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={pending || settings}
          className="flex min-h-10 flex-1 items-center gap-2 rounded-xl px-2 font-semibold text-accent enabled:hover:bg-action-subtle"
          onClick={() => onSubmit(question)}
        >
          <Sparkles className="size-4" /> Ask AI
          {!answer && !pending && !settings && (
            <CornerDownLeft aria-hidden="true" className="size-3.5" />
          )}
        </button>
        <span className="text-xs text-muted-foreground">
          {network === "mainnet" ? "Mainnet" : "Testnet"}
        </span>
        <button
          type="button"
          aria-label="AI settings"
          aria-expanded={settings}
          className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-accent hover:bg-action-subtle"
          onClick={() => {
            state.reset(true);
            state.setSettings(!settings);
          }}
        >
          {connected ? "DeepSeek" : "Connect AI"}
          <Settings2 className="size-4" />
        </button>
      </div>
      {settings ? (
        <KeySettings close={() => state.reset(true)} />
      ) : (
        <div aria-live="polite">
          {pending && (
            <div className="flex items-center gap-2 p-2 text-muted-foreground">
              <Loader2 className="size-4 motion-safe:animate-spin" />
              {answer?.stage ?? "Checking…"}
              <button
                type="button"
                className="ml-auto text-accent"
                onClick={() => state.reset()}
              >
                Stop
              </button>
            </div>
          )}
          {answer?.error && (
            <p role="alert" className="p-2">
              {answer.error}{" "}
              <button
                type="button"
                className="text-accent underline"
                onClick={() => onSubmit(question)}
              >
                Retry
              </button>
            </p>
          )}
          {answer?.text && (
            <p className="whitespace-pre-wrap break-words px-2 pb-3 leading-relaxed">
              {answer.text}
            </p>
          )}
          {answer?.cards && (
            <Suspense
              fallback={
                <div className="h-32 rounded-xl bg-secondary motion-safe:animate-pulse" />
              }
            >
              <AskCard cards={answer.cards} onNavigate={onNavigate} />
            </Suspense>
          )}
          {state.history.length > 0 && !pending && (
            <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
              <span className="flex-1 truncate">
                Context: {state.history.at(-1)?.question}
              </span>
              <button
                type="button"
                className="text-accent"
                onClick={() => state.reset(true)}
              >
                Clear context
              </button>
            </div>
          )}
          {!pending && !answer?.error && (
            <div className="flex flex-wrap gap-1.5">
              {examples
                .filter(
                  (text) =>
                    text !== question &&
                    (!answer?.scope || text === examples[2]),
                )
                .map((text) => (
                  <button
                    type="button"
                    key={text}
                    className="rounded-xl border border-border px-2.5 py-2 text-left text-xs font-medium hover:border-brand hover:text-accent"
                    onClick={() => onSubmit(text)}
                  >
                    {text}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
