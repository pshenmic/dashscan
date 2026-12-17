import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import { HomeIcon } from "./home-icon";
import SearchBar from "./search-bar";

interface HeaderSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HeaderSearch({ open, onOpenChange }: HeaderSearchProps) {
  return (
    <Dialog.Root modal={false} open={open} onOpenChange={onOpenChange}>
      <Hint content="Search">
        <Dialog.Trigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="size-10 rounded-xl border-input bg-transparent text-foreground shadow-none hover:bg-secondary hover:text-foreground dark:bg-transparent dark:hover:bg-secondary"
            aria-label="Open search"
          >
            <HomeIcon name="search" />
          </Button>
        </Dialog.Trigger>
      </Hint>
      <Dialog.Content
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (
            event.target instanceof HTMLInputElement &&
            event.target.getAttribute("aria-expanded") === "true"
          )
            event.preventDefault();
        }}
        className="dash-header-search absolute inset-x-3 top-full z-50 mt-2 rounded-xl bg-background shadow-md outline-none sm:left-auto sm:right-8 sm:w-[26rem]"
      >
        <Dialog.Title className="sr-only">Network search</Dialog.Title>
        <SearchBar compact onNavigate={() => onOpenChange(false)} />
      </Dialog.Content>
    </Dialog.Root>
  );
}
