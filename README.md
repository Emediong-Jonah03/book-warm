# Book One Reading Companion

Build a complete, polished FRONTEND UI for a personal desktop reading companion app named "Book One". This is a single-user personal tool, NOT a SaaS platform. Timebox scope: the UI must be realistically finishable in 3 days. Build frontend-only with realistic local mock data and working client-side interactions; no backend, auth, cloud database, billing, teams, analytics, or overengineering. Use Lovable's standard stack (React/TypeScript, Tailwind, shadcn). Make the UI functional, not just static screenshots.

DESIGN: warm, bookish, minimalist. Use warm ivory (#F5F1E9) backgrounds, warm white surfaces, dark brown/charcoal text, muted terracotta accent (#C58B79), sand secondary (#D9BCA7). Dark mode: soft charcoal (#242423) surfaces with warm muted terracotta. Terracotta is subtle: active navigation, buttons, progress, selected states, listening orb. Avoid bright red, gradients, flashy SaaS dashboard style, excessive cards, generic AI slop. Elegant typography with good readability, calm spacing, macOS-like polish. Light and dark theme toggle. Do NOT use teal as the primary palette.

PRODUCT/UX:
- App name: Book One. Personal PDF reading + on-demand AI book insights + listening mode.
- App opens to Home / Continue Reading view: a current book hero/card with Continue Reading, reading progress, last chapter, and a compact Recently Read/library section.
- Collapsible left sidebar. Expanded shows small brand "Book One", Home, My Library, Saved Insights, Settings. Toggle collapse/expand; collapsed should use icon-only rail and tooltips. Toggle must work.
- Library is a bookshelf-like GRID (not list) of PDF book cards. Cards show cover preview (tasteful generic illustrated/typographic book-cover placeholders, no copyrighted real covers), title, author if known, progress, last chapter, Continue/Open. Responsive 3-4 columns desktop. Search input and Add Book button. Empty library state too.
- Add Book flow: file-picker UI for PDF; mock file selection/upload and processing progress/status; after processing show book ready and allow opening. UI copy should represent copying locally into an app-managed book folder (not cloud upload). Since no backend, simulate status and clearly demo interactions.
- Reader screen: original PDF/document visual panel on LEFT (realistic PDF page mock/placeholder with readable sample text and page controls, chapter page range, previous/next page, zoom); AI insights panel on RIGHT. Reader has book/chapter context and chapter navigation Previous, Next, Skip chapter. User can freely skip chapters. Collapse insights panel or expand PDF. Save reading progress visually.
- Reading/Listening mode toggle prominent in reader. Reading mode shows PDF plus AI panel. Listening mode hides PDF and insights/captions, becomes full-screen minimal voice player: glowing animated/pulsing orb in center, book/chapter title, 'Listening' indicator, play/pause, back/forward 15 sec, previous/next chapter, progress scrubber, playback speed choices 0.75x,1x,1.25x,1.5x,2x, exit back to reading. Simulate audio and orb animation. No caption text. Listening playback progress separate from reading progress.
- AI insights: generation is NEVER automatic. Provide a single Generate Insights button that on demand reveals mock generated sections/tabs: Summary, Key Points, Concepts, Takeaways, Explanations. Initially empty state says nothing generated and user can choose Generate Insights. Simulate loading then show believable placeholder content. Do not imply real AI is running. Save generated insights persist in local browser state across navigation during session. No Ask AI button (future feature).
- Saved Insights screen: simple searchable saved chapter insights, no complex filtering.
- Settings screen: theme (light/dark), minimal.
- Sidebar, mode switches, file selection UI, page navigation, chapter navigation, progress, playback controls, insight generation, saving, search, and theme toggles must actually respond in the demo.
- Use sample books with fictional titles and chapter lists; don't pretend files are actually loaded or AI/audio services connected.
- Include polished loading, empty, and error states; ensure responsiveness. Build the frontend UI only, avoid adding backend infrastructure.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/672501a2-4990-4231-8dac-4a671fac14f0).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
