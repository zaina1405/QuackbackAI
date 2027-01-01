# Quackback web app

React, TanStack Start and Vite. Backend calls live in `src/lib/api.ts` and follow [docs/API.md](../docs/API.md).

```sh
npm install
npm run dev        # http://localhost:8080
npm test
npm run build
```

Set `VITE_API_URL` to the backend's address, for example in `.env.local`. Without it, the app runs in demo mode with scripted replies.
