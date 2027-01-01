# Put the backend online and connect the frontend

No coding needed. Takes about 15 minutes. You'll end up with a web address for the backend, like `https://quackback-backend.onrender.com`, and the web app will talk to it.

## 1. Get an OpenAI API key (5 min)

1. Go to https://platform.openai.com and log in.
2. Make sure your account has credits under **Billing**.
3. Open https://platform.openai.com/api-keys, click **Create new secret key**, name it `quackback`, and copy it. It starts with `sk-`.
4. Keep it somewhere private. Don't paste it in the repo or in a group chat.

You can skip this step for now. The backend then runs in demo mode with sample replies.

## 2. Put the backend on Render (5 min)

1. Go to https://render.com and click **Get Started**. Sign up with **GitHub** (the account that owns the repo).
2. Open this link: https://render.com/deploy?repo=https://github.com/zaina1405/QuackbackAI
3. Render reads `render.yaml` from the repo and shows one service called **quackback-backend**.
4. It asks for **OPENAI_API_KEY**. Paste the key from step 1 (or leave it empty for demo mode).
5. Click **Apply** (or **Deploy Blueprint**). Wait for it to say **Live**. The first build takes 2 to 4 minutes.
6. Click the service and copy its web address at the top, for example `https://quackback-backend.onrender.com`.
7. Check it works: open that address with `/health` on the end. You should see `{"ok":true,...}`. If it says `"mock_llm":true`, the key wasn't picked up (see the "Changing the key later" section below).

## 3. Point the web app at it (2 min)

In Vercel, open the project, go to **Settings**, then **Environment Variables**, and add `VITE_API_URL` with your real address, for example `https://quackback-backend.onrender.com`. Then redeploy, because the address is built into the site.

Open the site, start a session, and check that the "Demo mode" badge is gone.

## 4. Voice

Nothing to set up. Voice runs in the browser: the mic button uses the browser's built-in speech recognition (Chrome, Edge and Safari), and Sam's replies are read out with the device's own voices. It costs nothing. In browsers without speech recognition, such as Firefox, people type instead.

## 5. Live Sam (optional, costs money)

Live calls use GPT-Live, which OpenAI bills by the minute, so they are off by default. In Render, open the service, go to **Environment**, and add `LIVE_ENABLED` = `true`. A **Call Sam** button then appears on the dashboard. `LIVE_MAX_SECONDS` (default 600) and `LIVE_MAX_CALLS_PER_DAY` (default 10, across everyone) limit the cost. Set a monthly budget in your OpenAI account too, because the daily count resets when the backend restarts.

## Good to know

- **The free plan sleeps.** After 15 minutes with no visitors, the backend naps, and the next request takes about a minute to wake it. Before a demo, open the `/health` address once to wake it up.
- **Sessions reset** when the backend restarts or redeploys, because they're kept in memory for now.
- **Changing the key later:** in Render, open the service, go to **Environment**, edit `OPENAI_API_KEY`, and save. It restarts by itself.
- **Changing the model:** the backend uses `gpt-6-luna`. To use another OpenAI model, edit `AI_MODEL` the same way.
- **Updates deploy themselves.** Every merge to `main` on GitHub redeploys the backend.
