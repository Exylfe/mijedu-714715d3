# Task: Replace app icon everywhere — Capacitor native builds + Web/PWA install

**Source asset:** a single high-res icon file named `mijedu-icon` (confirm exact filename/extension provided — should be at least 1024×1024 PNG). If the provided file isn't square or isn't high-res enough for all required sizes, flag it back to the user before generating — don't silently upscale a low-res source.

There are **two separate icon systems** in this app and both need fixing. Do not assume fixing one fixes the other.

---

## 1. Native app icon (Android + iOS, via Capacitor)

This controls the icon shown on the home screen after installing the built app (APK/IPA), not the web install prompt.

1. Install the generator tool if not already present:
   ```
   npm install @capacitor/assets --save-dev
   ```
2. Place the source icon at `assets/icon.png` (1024×1024, no transparency for iOS — flatten if needed).
   - If you want Android adaptive icons (recommended, avoids the icon looking wrong on different launchers), also prepare `assets/icon-foreground.png` and `assets/icon-background.png`. If the user only gave one flat icon, it's fine to use it as both foreground and a plain background, or ask the user if they want a proper adaptive split.
3. Generate all platform sizes:
   ```
   npx capacitor-assets generate
   ```
   This populates `android/app/src/main/res/mipmap-*/` and `ios/App/App/Assets.xcassets/AppIcon.appiconset/` automatically — don't hand-edit these folders if the generator ran successfully.
4. Sync and rebuild:
   ```
   npx cap sync
   ```
   Then rebuild in Android Studio / Xcode (or your CI build pipeline) and confirm the new icon actually appears on a test device/emulator install — a successful `cap sync` does not guarantee the icon is correct, visually confirm it.
5. Note for the user: this only affects **new installs and future updates** — anyone with the app already installed won't see the new icon until they update via Play Store / App Store (or reinstall, if sideloaded). Mention this back to the user, don't just silently note it in code comments.

---

## 2. Web app icon + PWA install prompt

This is a **completely separate system** — controlled by `public/manifest.json` (or `manifest.webmanifest`) and `index.html`, not by Capacitor. This is almost certainly why the install prompt currently shows "Mijedu AI" instead of "Mijedu" — the manifest's `name`/`short_name` and icon fields are set incorrectly or generically, likely left over from a template or an AI-assistant-specific naming pass.

**Steps:**

1. Locate the web manifest file (commonly `public/manifest.json` or `public/manifest.webmanifest`) and check current values:
   - `name` — full app name shown in install prompts. Change to `"Mijedu"` (or the full correct branding — confirm exact casing/spacing with the user, e.g. "Mijedu" vs "MIJEDU").
   - `short_name` — shown under the home screen icon (shorter, e.g. `"Mijedu"`).
   - `icons` array — currently likely pointing at a generic or AI-specific icon file. Replace all sizes (typically 192x192, 512x512, and a maskable variant if present) with versions generated from `mijedu-icon`.
2. Generate the required web icon sizes from the same source file (192×192, 512×512 minimum; also produce a `maskable` version with safe-zone padding if the manifest specifies `purpose: "maskable"` — check current manifest for this).
3. Update `index.html`:
   - `<link rel="icon" ...>` (favicon)
   - `<link rel="apple-touch-icon" ...>` (iOS Safari "Add to Home Screen")
   - Any `<meta name="theme-color">` or `<meta property="og:image">` referencing the old icon — update these too if present, since they affect share previews, not just install prompts.
4. **Find and fix the "Mijedu AI" naming specifically** — search the codebase for the literal string `"Mijedu AI"` (manifest, meta tags, any hardcoded PWA install-prompt copy, service worker config). Determine where it's coming from:
   - If it's a leftover/incorrect manifest `name` for the whole app → fix as in step 1.
   - If there's a genuinely separate PWA manifest specifically for an AI-assistant sub-feature (unlikely, but check) → confirm with the user whether that's intentional before changing it, since it might be a deliberate separate installable surface rather than a bug.
5. Clear any cached manifest/service worker during testing (`Application` tab in Chrome DevTools → Manifest + Service Workers → unregister/update) since browsers cache the manifest aggressively — a code fix won't visibly show up in an install prompt on a device that already cached the old one until it's cleared or enough time passes.
6. Confirm the fix by triggering the install prompt fresh (private/incognito window, or a cache-cleared device) and checking the app name and icon shown match "Mijedu" and the new icon.

---

## Reporting

- List every file changed (native asset folders, manifest, `index.html`, any service worker config).
- Confirm: did you find where "Mijedu AI" was coming from, and what was it actually set to before the fix?
- Confirm: tested on both a fresh native install and a fresh web/PWA install prompt, not just one.
- Flag if the source icon needed any adjustment (transparency flattened, resolution insufficient, etc.) before it could be used.
