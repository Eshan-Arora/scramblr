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
