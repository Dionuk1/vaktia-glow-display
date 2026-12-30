# Architecture rules

- Offline support uses vite-plugin-pwa generateSW registered only via src/lib/pwa-register.ts (guarded against dev/preview); navigation is NetworkFirst and the asset-pointer PDF is precached so previews never serve stale caches.
- MCP server is defined in src/lib/mcp/ (one tool per file) and mounted at /mcp by mcpPlugin; never hand-write its generated routes.
- Kosovo times, holidays and notes are read only through src/lib/bik-api.ts (official BIK API snapshot: bundled seed plus verified sync) in Europe/Tirane; never add city, DST or manual corrections, so the app cannot drift from the official Takvim.
- Keep the app-wide auth session in one provider at the root; magic-link callbacks return to the public homepage and open the Sunnah tracker after session confirmation.
- Chrome extension source lives in extension/ (plain MV3 JS, no bundler); scripts/build-extension.sh copies BIK data + icons into dist-extension/ and zips to public/ so the extension never drifts from app data.
