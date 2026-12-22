import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { apiPath } from "./src/server/api-path";

const publicHtmlCacheHeaders = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Vercel-CDN-Cache-Control": "public, s-maxage=5, stale-while-revalidate=55",
};

const publicHtmlRouteRules = Object.fromEntries(
  [
    "/",
    "/address/**",
    "/addresses",
    "/addresses/**",
    "/blocks",
    "/blocks/**",
    "/dao",
    "/dao/**",
    "/masternodes",
    "/masternodes/**",
    "/peers",
    "/peers/**",
    "/transactions",
    "/transactions/**",
  ].map((route) => [route, { headers: publicHtmlCacheHeaders }]),
);

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiUrl = (
    process.env.DASHSCAN_API_URL ??
    env.DASHSCAN_API_URL ??
    "https://testnet.dashscan.pshenmic.dev"
  ).replace(/\/+$/, "");
  return {
    define: {
      "process.env.DASHSCAN_API_URL": JSON.stringify(apiUrl),
      "process.env.NETWORK": JSON.stringify(process.env.NETWORK ?? env.NETWORK),
    },
    plugins: [
      ...(command === "serve" ? [devtools()] : []),
      nitro({
        rollupConfig: { external: [/^@sentry\//] },
        routeRules: publicHtmlRouteRules,
        runtimeConfig: { apiUrl },
        handlers: [
          {
            route: "/**",
            middleware: true,
            handler: "./src/server/api-proxy.ts",
          },
        ],
        vercel: {
          config: {
            version: 3,
            routes: [{ src: apiPath.source, dest: `${apiUrl}/$1` }],
          },
        },
      }),
      tsconfigPaths({ projects: ["./tsconfig.json"] }),
      tailwindcss(),
      tanstackStart(),
      viteReact(),
    ],
  };
});
