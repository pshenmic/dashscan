import DOMPurify from "dompurify";
import { ChevronDown } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";

function parseDescription(encoded: string) {
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  const content = DOMPurify.sanitize(new TextDecoder().decode(bytes), {
    ALLOWED_TAGS: [
      "a",
      "b",
      "strong",
      "em",
      "i",
      "u",
      "s",
      "br",
      "p",
      "div",
      "ul",
      "ol",
      "li",
      "h1",
      "h2",
      "h3",
      "h4",
      "blockquote",
      "code",
      "pre",
    ],
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  if (!content) return null;
  for (const link of content.querySelectorAll("a")) {
    if (!/^https?:\/\//i.test(link.getAttribute("href") ?? "")) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    link.target = "_blank";
    link.rel = "noopener noreferrer nofollow ugc";
  }
  for (const element of content.querySelectorAll(
    "br, p, div, li, h1, h2, h3, h4",
  )) {
    element.after("\n");
  }
  const summary = content.textContent?.replace(/\s+/g, " ").trim();
  const renderContent = (node: HTMLDivElement | null) => {
    node?.replaceChildren(content.cloneNode(true));
  };
  return summary ? { renderContent, summary } : null;
}

export function ProposalDescription({
  title,
  encoded,
}: {
  title?: string | null;
  encoded: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const section = useRef<HTMLElement>(null);
  const id = useId();
  const description = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      return parseDescription(encoded);
    } catch {
      return null;
    }
  }, [encoded]);
  if (!description) return null;
  const { summary, renderContent } = description;

  const truncated = summary.length > 280;
  const preview = summary.slice(0, 280);
  return (
    <section
      ref={section}
      className="min-w-0 scroll-mt-24 rounded-3xl bg-card p-4 [overflow-wrap:anywhere] sm:px-6"
    >
      <h2 className="mb-2 font-semibold">{title || "Description"}</h2>
      <div id={id} className="text-base leading-7">
        {expanded || !truncated ? (
          <div
            ref={renderContent}
            className="prose max-w-none text-foreground prose-headings:text-foreground prose-a:text-accent prose-a:underline-offset-2 prose-strong:text-foreground dark:prose-invert"
          />
        ) : (
          <p>{preview.replace(/\s+\S*$/, "")}…</p>
        )}
      </div>
      {truncated && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => {
            if (expanded) section.current?.scrollIntoView();
            setExpanded(!expanded);
          }}
          className="mt-1 inline-flex min-h-8 items-center gap-1 rounded text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {expanded ? "Show less" : "Read more"}
          <ChevronDown
            aria-hidden="true"
            className={expanded ? "size-4 rotate-180" : "size-4"}
          />
        </button>
      )}
    </section>
  );
}
