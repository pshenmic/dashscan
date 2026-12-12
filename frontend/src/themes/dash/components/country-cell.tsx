import { Globe, Network } from "lucide-react";
import { countryFlagEmoji } from "@/components/explorer/geo/iso-codes";
import {
  Hint,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const regionNames = new Intl.DisplayNames("en", {
  type: "region",
  fallback: "none",
});

export function CountryCell({
  geo,
  host,
}: {
  geo: { countryCode: string; city?: string | null } | null;
  host: string;
}) {
  const code = geo?.countryCode?.trim().toUpperCase() ?? "";
  const name =
    /^[A-Z]{2}$/.test(code) && code !== "ZZ" ? regionNames.of(code) : undefined;
  if (!name) {
    const privateNetwork =
      /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) ||
      /^\[?f[cd][0-9a-f]{2}:/i.test(host);
    const Icon = privateNetwork ? Network : Globe;
    return (
      <span className="inline-flex max-w-full items-center gap-2 whitespace-nowrap text-muted-foreground">
        <span
          aria-hidden="true"
          className="grid w-5 shrink-0 place-items-center"
        >
          <Icon className="size-4" />
        </span>
        {privateNetwork ? "Private network" : "Unknown country"}
      </span>
    );
  }
  const city = geo?.city?.trim();
  const country = (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden="true"
        className="grid w-5 shrink-0 place-items-center text-lg leading-none"
      >
        {countryFlagEmoji(code)}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
  if (!city) return <Hint content={name}>{country}</Hint>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          {country}
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <span className="max-w-[12ch] truncate text-muted-foreground lg:max-w-[16ch]">
            {city}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 break-words">
        {name} · {city}
      </TooltipContent>
    </Tooltip>
  );
}
