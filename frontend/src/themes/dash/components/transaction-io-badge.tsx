import { Badge } from "@/components/explorer/ui/badge";

export function TransactionIoBadge({ type }: { type: "Input" | "Output" }) {
  return (
    <Badge variant={type === "Input" ? "soft-success" : "soft-destructive"}>
      {type}
    </Badge>
  );
}
