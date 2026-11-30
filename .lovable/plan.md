# Book Warm — frontend audit and redesign plan

## 1. What changed and what exists now
- The app is now called **Book Warm** (was "Book One"). Page titles use the new name; the saved-state key is still `book-one-state-v1`.
- The app is no longer demo-only: it tries a local service first and falls back to sample books ("demo" vs "backend" source). The Add Book window has a real import path plus the simulated one.
- The reader screen now exists (it was missing last time): real PDF pages via react-pdf, a sample text page in demo, page arrows, zoom, Generate insights, Explain selection, Ask this chapter, and a separate Listening view.
- Screens: Home (current book + Recently read), My Library (grid + search), Saved Insights (search list), Settings (theme, clear/reset), Reader, Add Book window. Sidebar collapses to icons.
- Palette is in place: ivory background, terracotta primary, charcoal dark mode, sand accent.

## 2. Problems found
Functional gaps
- Narration lives inside the Reader as local state, and the audio element only exists in the Listening view. Leaving Listening pauses and removes the player, so reading mode has no narration at all and position is lost on switching.
- Ask this chapter does not pause narration; there is no answer audio and no "Continue Listening".
- Demo insights bypass the store, so they never reach Saved Insights, and there is no Save button in the reader (save toggling exists only in the store).
- Saving an explanation replaces the explanation text with "Saved…".
- No chapter list, previous/next chapter or jump-to-page in the reader. Listening has no chapter skip or speed control.
- Demo listening shows an error instead of a simulated playback, so the listening UI cannot be tried in demo.
- Errors from insights, PDF, explain and ask share one message slot.
- Zoom buttons have no accessible names; the page arrows don't respond to keyboard arrows.

UX / visual problems
- Reader is a dashboard: two bordered cards stacked in a side column, insights shown as one long scroll with bold labels and bullets, no tabs.
- Header row with breadcrumb slash and outline buttons feels like an admin tool, not a book.
- Listening view is a plain icon in a tinted circle with text buttons ("-15 sec"); no orb, no calm full-screen feel.
- Home and Library use card boxes on card boxes; Home hero sits in a `bg-card` panel.
- Selection popup appears below the page, far from the selected text.

## 3. Prioritized changes
P1 — shared narration (requirement)
1. One app-wide narration controller (context above the routes) owning a single audio element: book, chapter, position, playing, speed, status. Both reading and listening views only read and command it — never create their own player.
2. Switching Reading ⇄ Listening keeps the exact `currentTime`; no reload of the source, no restart.
3. Ask AI while narrating: record exact position, pause book audio, mark state `pausedForQuestion`. Answer audio uses a separate, short-lived player (or simulated in demo). Book audio stays paused after the answer finishes; only an explicit **Continue Listening** resumes from the saved position.
4. Demo mode simulates narration with a timer so every control works.

P2 — reader redesign
5. Book-first layout: centred page on a soft sand "desk", minimal top bar (back, title, chapter, page x/y), everything else tucked away.
6. Compact inline narration bar in reading mode (see §4).
7. Right-side companion panel that slides in/out (closed by default) with tabs: Insights · Ask · Notes. Insights split into Summary, Key points, Concepts, Takeaways, Explanations, with a Save button.
8. Chapter drawer from the left: chapter list with current marker, progress per chapter, jump to page.
9. Selection: small floating "Explain · Ask about this" bubble next to the selected text.
10. Fix demo insights to go through the store so saving works; keep explanation text after saving.

P3 — calm, premium polish across screens
11. Remove nested cards; use whitespace, hairline dividers and serif headings. No gradients, no shadows beyond the page itself.
12. Home: large cover + title on the page background, one terracotta button, quiet Recently read shelf.
13. Library: shelf rows with covers, subtle progress line under each cover, search as an understated field.
14. Saved Insights: reading-journal list grouped by book.
15. Settings: add reading preferences (page fit, narration speed default, theme). Rename the saved-state key to Book Warm with migration of old data.
16. Separate loading/empty/error states per area; keyboard: ←/→ pages, Space play/pause, Esc closes panels.

## 4. Reader and listening specifics
Reading mode narration bar (bottom of the page area, ~48px, never covers the PDF):
```text
[▶/❚❚]  ⟲15  15⟳   Ch 3 · The Grafting   ───●──────  4:12 / 18:40   1.0×   [⤢ Listen]
```
- Appears once narration is started; collapses to a small pill when idle.
- "Listen" opens immersive mode at the same position.
- When paused for a question, shows "Paused for your question · Continue Listening".

Immersive Listening:
- Full-screen, page background only, a slowly breathing terracotta orb (gentle scale/opacity, reduced-motion respected) that pulses only while playing.
- Book title, chapter, large play/pause, ±15s, previous/next chapter, scrubber, speed.
- "Ask about this" button: pauses, opens a quiet answer sheet with its own play control for answer audio, then Continue Listening.
- "Back to page" returns to reading with the bar still playing.

```text
Narration states: idle → loading → playing ⇄ paused
                   playing → pausedForQuestion → (answer audio plays separately)
                   pausedForQuestion → playing  (only via Continue Listening)
```

## Technical details
- New `src/lib/narration.tsx`: `NarrationProvider` mounted in `__root.tsx`, holding one `HTMLAudioElement` (created once, client-only) or a demo timer; exposes `start(book, chapter, at?)`, `play`, `pause`, `seek`, `skip`, `setRate`, `pauseForQuestion()`, `resume()`, and state. Throttled position save through the existing store `saveListeningPosition`.
- Answer audio: separate `useAnswerAudio` hook with its own element; never touches the narration element.
- `read.$bookId.tsx` split into `ReaderPage`, `NarrationBar`, `ListeningView`, `CompanionPanel` (tabs), `ChapterDrawer`, `SelectionBubble`. Listening as a search param (`?mode=listen`) so back/forward works.
- Tests (vitest, existing setup): switching views keeps position; ask pauses and resume returns to saved position; answer audio never resumes narration; only one narration audio instance exists.
- No backend files touched; existing `lib/api.ts` calls reused as-is.

## Optional ideas
- Sentence highlight synced to narration.
- Sleep timer in listening mode.
