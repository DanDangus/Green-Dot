# Green Dot

Green Dot is a tiny scheduler that keeps your status active during a set window. It runs quietly in the menu bar and starts at login when enabled.

## Run (dev)

```bash
npm install
npm start
```

## Build a macOS app

```bash
npm run pack
```

The unsigned app will be created at:

```
dist/mac-arm64/Green Dot.app
```

You can move the app to `/Applications` and launch it like any other app.

## Build Windows (x64 + ARM64)

From a Windows machine:

```bash
npm run dist
```

This will output zip builds in `dist/` for both architectures.

## Notes

- The app uses a small input jiggle on macOS to keep presence active.
- macOS will prompt for Accessibility permission so the jiggle can run.
- Windows uses a small synthetic key press; some security tools may block it.
- Settings are stored in `~/Library/Application Support/Green Dot/`.
