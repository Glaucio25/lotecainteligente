<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Read public dashboard/history through the publishable client; run fixed-source ingestion only through the rate-limited refresh function so initial rendering never waits on providers.
- Bound ingestion to six outbound requests and calculate three games concurrently; try league-specific histories before fallbacks to avoid empty all-league schedules.
- Keep visitor tickets in browser storage rather than exposing privileged device-ID CRUD; hydrate storage after mount to preserve SSR and privacy.
- Format match/update timestamps explicitly in America/Sao_Paulo to keep SSR and browser displays identical.
- Share a five-minute standings cache between predictions and the league table; neutral-site context travels in the game's JSON events.
- Freeze predictions for live/finished fixtures; model revisions apply only before kickoff and never rewrite errors into wins.
- Match stats come from ESPN summary via `getMatchStats`, cached 10s live / 10min finished, with in-flight request deduplication and fetching only when a card dialog opens — avoids duplicate provider calls.
- Brasileirão table applies in-progress games provisionally (`applyLive`: 3/1/0) over cached standings; live scoreboard cached 10s with in-flight request deduplication — reduces delay without fetching per visitor.
- Contests stay `official_published` once 14 games are stored, because Caixa removes the programação after games are played.
- Prefer a complete newer Caixa schedule over the previous result's next-contest field; check every minute after the round ends and retain previous pending contests in scoreboard sync — new schedules must not hide older live games.
- Selected-contest dashboard reads use the publishable client and separate query keys from the automatic next-contest dashboard — refreshing must not overwrite the visitor's selected contest.
- Match interpretation lives in a client-safe fixed-rule module fed only by published statistics and events; it never writes probabilities or predictions — observed match information must not rewrite historical prognostics.
- Fetch Caixa results and schedule independently and store the schedule before backfilling history — a results outage must not block the next contest.
- A managed minute-by-minute HTTP callback uses the generated cron authenticator and the same fixed-source sync lock as visitor refreshes — contest discovery must work without an open browser.
