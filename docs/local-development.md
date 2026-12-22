# Local development

Use Node.js 24. Local development requires no Cloudflare credentials.

1. Install dependencies from the lockfile.

   ```sh
   npm ci
   ```

2. From the repo root, create `.dev.vars` with a local signing key. If the file exists, keep its key and set `APP_ORIGIN` to the URL you open in your browser.

   ```sh
   node -e "require('node:fs').writeFileSync('.dev.vars', 'APP_ORIGIN=http://localhost:8787\nBETTER_AUTH_SECRET=' + require('node:crypto').randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' })"
   ```

3. Create the local schema, build the frontend, and start the Worker.

   ```sh
   npm run worker:migrate:local &&
   npm run build &&
   npm run worker:dev
   ```

4. Open http://localhost:8787. To sign in, enter a test email. Open the file listed after `Text:` in the Worker terminal and follow the link inside.

For hot reload, set `APP_ORIGIN=http://localhost:5173`, restart the Worker, and run `npm run dev -- --port 5173 --strictPort` in another terminal. Open http://localhost:5173.

## Offline launch

Use the production build with the local Worker for offline testing. The Vite development server skips service worker registration.

1. While online, sign in and install Scramblr. In Safari, use **Add to Home Screen** on iPhone or **Add to Dock** on Mac. A physical phone needs an HTTPS origin.
2. Launch from the new icon while online. The installed app can have separate storage from the browser. In **Account**, wait for **Sync up to date** and for **Preparing offline access…** to disappear. This first sync includes letter-pair images.
3. Close the app, disconnect, and launch from the icon again. Try a solve and a 3-Style drill, then reconnect and check that both synced. Sign-in and links to external reference sites require a connection.

The service worker installs a complete build before replacing the previous cache. Close all Scramblr windows and tabs on the same origin to let a pending update activate.

## Letter pair images

Wrangler emulates the private `PAIR_IMAGES` bucket locally. Apply the D1 migrations before starting the Worker. Guest images stay in IndexedDB. Signing in queues those images for the local Worker. The local bucket and the deployed bucket are independent.

Before releasing the image feature from main, enable R2 Standard on the deployment account, provision the private `scramblr-pair-images` bucket from `wrangler.jsonc`, and apply `0003_pair_images.sql` to the production D1 database. Leave public access disabled. Test a second signed-in device with one image before loading a deck.

The Worker accepts one image up to 100,000 bytes per pair. D1 reserves storage before writes, with limits of 50 MB per account and 8 GB across the bucket. Daily UTC limits cover 600 image changes per account, 20,000 changes across the app, and 250,000 object reads across the app. Changes include deletions and retries. These counters cover only requests through this Worker.
