import { defineHandler, proxyRequest } from "nitro/h3";
import { useRuntimeConfig as getRuntimeConfig } from "nitro/runtime-config";
import { apiPath } from "./api-path";

// Local development and standalone builds do not have Vercel's edge rewrite.
export default defineHandler((event) => {
  const match = apiPath.exec(event.url.pathname);
  if (!match) return;

  const { apiUrl } = getRuntimeConfig();
  return proxyRequest(event, `${apiUrl}/${match[1]}${event.url.search}`);
});
