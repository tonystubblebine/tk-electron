# tk-electron

Desktop app for [TK](https://tk.xyz): wraps the website with top tabs.

- TK pages (`tk.xyz` and any subdomain) open as tabs in the app.
- Every other link opens in your default browser.
- Medium sign-in (`medium.com/m/*`) works in-app. Google/Apple/Facebook/X OAuth pages are allowed in-app only while a Medium login is in progress.
- `+` / Ctrl+T opens a new note (`tk.xyz/new`). Tabs are restored on relaunch.

## Develop

Node is pinned via [mise](https://mise.jdx.dev) (`mise.toml`).

    mise x -- npm install
    mise x -- npm start        # run
    mise x -- npm run debug    # run with navigation logging + DevTools (Ctrl+Shift+I)
    mise x -- npm test

## Build

    mise x -- npm run dist     # AppImage + pacman on Linux, dmg on macOS, nsis on Windows

Build each platform on that platform.

## Install on Linux (Omarchy)

    scripts/install-linux.sh

Installs to `~/.local/opt/tk` and adds a TK entry to the app launcher. Re-run it to update. (AppImage output needs FUSE, which Omarchy doesn't ship by default, hence the unpacked install.)

## Shortcuts

Ctrl/Cmd+T new note tab · +W close tab · Ctrl+Tab / Ctrl+Shift+Tab cycle · +1…9 jump · +R reload · Alt+←/→ back/forward

## Navigation rules

All in `src/nav-policy.js`. If a login flow or link opens in the wrong place, run with `npm run debug` and look for `[tk] external:` lines.

The icon comes from the TK iOS app's App Store listing (`build/icon.png`, `build/icon.ico`).
