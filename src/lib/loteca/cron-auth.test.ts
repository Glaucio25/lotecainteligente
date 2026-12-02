import { afterEach, expect, it, vi } from "vitest";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

afterEach(() => vi.unstubAllEnvs());
it("rejects automatic refresh requests without a valid managed credential", async () => {
  vi.stubEnv("LOVABLE_CRON_SECRET", "test-only-managed-credential");
  vi.stubEnv("LOVABLE_CRON_SECRET_PREVIOUS", "");
  const missing = await authenticateCronRequest(new Request("https://example.test/api/public/jobs/loteca-refresh"));
  const wrong = await authenticateCronRequest(new Request("https://example.test/api/public/jobs/loteca-refresh", { headers: { authorization: "Bearer wrong-test-credential" } }));
  expect(missing?.status).toBe(401);
  expect(wrong?.status).toBe(401);
});
it("accepts only the valid managed credential", async () => {
  vi.stubEnv("LOVABLE_CRON_SECRET", "test-only-managed-credential");
  const result = await authenticateCronRequest(new Request("https://example.test/api/public/jobs/loteca-refresh", { headers: { authorization: "Bearer test-only-managed-credential" } }));
  expect(result).toBeNull();
});