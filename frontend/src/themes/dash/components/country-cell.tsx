import { countryFlagEmoji } from "@/components/explorer/geo/iso-codes";
import {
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
}: {
  geo: { countryCode: string; city?: string | null } | null;
}) {
  const code = geo?.countryCode?.trim().toUpperCase() ?? "";
  const name =
    /^[A-Z]{2}$/.test(code) && code !== "ZZ" ? regionNames.of(code) : undefined;
  if (!name)
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">Unknown country</span>
      </>
    );
  const city = geo?.city?.trim();
  const country = (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2 whitespace-nowrap">
      <span aria-hidden="true" className="text-lg leading-none">
        {countryFlagEmoji(code)}
      </span>
      <span className="truncate" title={name}>
        {name}
      </span>
    </span>
  );
  if (!city) return country;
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
