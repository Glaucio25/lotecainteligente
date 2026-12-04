import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/loteca-refresh")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const failure = await authenticateCronRequest(request);
        if (failure) return failure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { maybeSync } = await import("@/lib/loteca/sync.server");
        try {
          const updated = await maybeSync(supabaseAdmin);
          const { syncLotofacil } = await import("@/lib/lotofacil/lotofacil.server");
          await syncLotofacil(supabaseAdmin).catch((e) => console.error("Atualização Lotofácil", e));
          return Response.json({ updated }, { headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          console.error("Atualização automática Loteca", error);
          return Response.json({ error: "Atualização temporariamente indisponível." }, { status: 503 });
        }
      },
    },
  },
});