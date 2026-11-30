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

## Frontend rules (frontend/)
- Book narration audio is owned only by `NarrationProvider` (src/lib/narration.tsx), mounted in __root above routes; views never create their own book `<audio>`. Why: Reading and Listening must share one player and exact position.
- Answer audio uses the provider's separate element; it pauses the book first and never resumes it. Only `continueListening()` resumes from the held offset. Why: product rule, no auto-resume.
- Demo books (no `backend` flag) simulate narration/AI with timers and visible "Demo" labels. Why: honest labelling, all controls testable offline.
- Never show TTS engine names, chunk numbers or provider internals in UI. Why: spec.
- Chapter Q&A history stays in reader component memory only, cleared on chapter change. Why: no persistent chat history.
- Do not edit backend/ from frontend work. Why: backend is a separate contract.
