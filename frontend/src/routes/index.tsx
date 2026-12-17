import { createFileRoute } from "@tanstack/react-router";
import HomePage from "@/themes/dash/pages/home";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({ meta: [{ title: "Home | Dashscan" }] }),
});
