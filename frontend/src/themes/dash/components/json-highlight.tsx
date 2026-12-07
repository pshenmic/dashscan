import { highlightTree, tagHighlighter, tags } from "@lezer/highlight";
import { parser } from "@lezer/json";
import { memo, type ReactNode } from "react";

const highlighter = tagHighlighter([
  { tag: tags.propertyName, class: "text-accent" },
  { tag: tags.string, class: "text-success" },
  { tag: tags.number, class: "text-foreground font-medium" },
  { tag: [tags.bool, tags.null], class: "text-muted-foreground italic" },
]);

export const JsonHighlight = memo(function JsonHighlight({
  text,
}: {
  text: string;
}) {
  const fragments: ReactNode[] = [];
  let end = 0;
  highlightTree(parser.parse(text), highlighter, (from, to, className) => {
    fragments.push(
      text.slice(end, from),
      <span key={from} className={className}>
        {text.slice(from, to)}
      </span>,
    );
    end = to;
  });
  return (
    <code>
      {fragments}
      {text.slice(end)}
    </code>
  );
});
