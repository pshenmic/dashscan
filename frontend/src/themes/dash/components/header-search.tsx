import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { HomeIcon } from "./home-icon";
import SearchBar from "./search-bar";

interface HeaderSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HeaderSearch({ open, onOpenChange }: HeaderSearchProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="size-10 rounded-xl border-input bg-transparent text-foreground shadow-none hover:bg-secondary hover:text-foreground dark:bg-transparent dark:hover:bg-secondary"
          aria-label="Open search"
          title="Search"
        >
          <HomeIcon name="search" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Network search"
        align="end"
        sideOffset={-40}
        collisionPadding={12}
        className="dash-header-search w-[26rem] max-w-[calc(100vw-1.5rem)] rounded-xl border-0 bg-background p-0 shadow-sm"
      >
        <SearchBar compact onNavigate={() => onOpenChange(false)} />
      </PopoverContent>
    </Popover>
  );
}
