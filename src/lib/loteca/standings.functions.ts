import { createServerFn } from "@tanstack/react-start";

export const getBrasileirao = createServerFn({ method: "GET" }).handler(async () => {
  const { standings } = await import("./standings.server");
  return standings("bra.1");
});