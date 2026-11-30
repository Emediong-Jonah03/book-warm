# Book Warm frontend

React/TypeScript TanStack Start frontend managed with Bun.

## Run

From this directory:

```sh
bun install --frozen-lockfile
bun run dev
```

Set `VITE_BOOKWARM_API_URL` when FastAPI is not running at
`http://localhost:8000`. If the backend is unavailable, the app clearly labels
its local sample-data demo mode.

## Checks

```sh
bun run test
bun run build
```
