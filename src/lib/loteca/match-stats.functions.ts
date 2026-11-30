import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getMatchStats = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ eventId: z.string().regex(/^\d{1,12}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { matchStats } = await import("./match-stats.server");
    return matchStats(data.eventId);
  });
