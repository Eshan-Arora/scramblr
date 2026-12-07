# Product requirements

- Treat mobile and desktop as first-class experiences. Prioritize fast startup, immediate input feedback, readable text, and usable touch controls.
- Do not shrink content to unreadable sizes to preserve a desktop layout. Adapt layouts to narrow screens and the on-screen keyboard.
- Keep input focus stable during rapid training; changing a target must not dismiss the mobile keyboard.
- Keep the UI minimal and consistent. Use shared design tokens and components; the light-theme accent is #174d3b, matching the personal BB theme and FlickTab.
- Verify important flows on narrow and wide viewports, with keyboard and touch input. Include mobile keyboard behavior in verification.
- Keep README.md limited to `scramblr`. Keep product and development guidance here instead of adding prose documentation.
- Desktop 3×3 scrambles stay on one line. Other events and mobile scrambles wrap at a readable size.
- The blind trainer quizzes solved-cube sticker positions using the selected letter scheme (Speffz by default, with a custom cube-net editor in Settings), with configurable orientation (default yellow U / blue F). Correct answers advance immediately; wrong answers show red “wrong” feedback and keep the target until answered correctly. Each consecutive wrong answer enlarges the feedback; a correct answer or practice context change resets it. No stats for now.
- Sidebar arrow keys switch pages immediately while navigation has focus. Escape returns focus without closing the desktop sidebar. Cmd/Ctrl+K is an unadvertised fuzzy page switcher.
- Use a fixed open-front cube outline with neutral walls. Shade the target face and show its grid and highlighted sticker; omit all other face grids. Do not show orientation color dots. On mobile, put practice selection behind a three-dot control, hide shortcut hints, and prioritize cube size. Do not detach or mirror faces or rotate between targets.
- After browser viewport testing, clear device emulation before handing the preview back. Verify the final preview uses the actual desktop window width; never leave a phone-width override on the user’s desktop tab.

- Blind contains Positions and Colors. Colors shows an isolated piece with all its colors visible and the target sticker outlined. Map colors to the home letter in the selected scheme using the saved orientation; preserve corner handedness. Both trainers share rapid input, mode selection, feedback, and mobile layout.

- Time starts with navigation closed and the session ledger in the left column. Navigation replaces the ledger in the same-width column. On mobile, session times expand on demand. Other pages start with desktop navigation open and mobile navigation closed. Time uses a 300 ms red-to-green hold, starts on release, and stops on the next Space press or touch. Keep the result visible while preparing the next scramble.

- In Positions, all target faces use short dashes at 30% opacity for the three edges meeting at the rear-left-bottom corner. Apply the same treatment to overlapping target-face borders; keep the other nine cube edges solid.

- Settings autofocuses search only on desktop. Mobile Settings has a sticky navigation header. Dropdowns scroll their option list without moving the surrounding page. `/` focuses search while on Settings unless another text field is being edited. Search filters Time and Blind Training settings. Inspection is optional and defaults off for blindfolded events. A tap starts inspection, then the normal 300 ms hold and release starts the solve. Timer update affects the live display only.

- Account data uses Dexie locally and a same-origin Worker with D1. Run the local D1 migrations, build the app, then run the local Worker to exercise auth and sync together. Configure APP_ORIGIN, EMAIL_FROM (an address on a domain verified for Cloudflare Email Sending), and the BETTER_AUTH_SECRET Worker secret. Production sends through the EMAIL binding on Workers Paid. For local development, use a gitignored .dev.vars and set LOCAL_MAILBOX=1 with a localhost APP_ORIGIN to deliver to the local test mailbox.
- For UI hot reload, run the Worker on its default local port alongside Vite. Set APP_ORIGIN to the Vite origin. Vite proxies /api to the local Worker.
- Production uses Cloudflare Workers Builds for pushes to main. The build runs the unit suite and production build, then applies pending remote D1 migrations and deploys. Keep production releases on that branch.
- Run `npm test` for the fast storage and SQL regression suite. Run `npx playwright install chromium` once and `npm run test:browser` for the two-device test. It starts a local Worker on port 8789, migrates a disposable local D1 database, and catches sign-in mail on loopback port 18794. Each device has its own browser cookies, IndexedDB, and offline state. To use an installed Chrome instead, set PLAYWRIGHT_CHANNEL=chrome.
