import { createServerFn } from "@tanstack/react-start";

export const getBrasileirao = createServerFn({ method: "GET" }).handler(async () => {
  const { liveStandings } = await import("./standings.server");
  return liveStandings("bra.1");
});