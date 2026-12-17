# FileTwin desktop

Windows app that opens a phone report, searches folders and drives, and shows which phone files are already there.

## Commands

Run these in `apps/desktop`.

| Command | Use |
|---|---|
| `pnpm dev` | Start the app with live reload |
| `pnpm test` | Tests of the scanner, with real folders on disk. Windows only |
| `pnpm test:app` | Build the app and use its window like a person would |
| `pnpm run installer` | Create `release/FileTwin-Setup-<version>.exe` |

## How it is organised

| Folder | Runs in | Does |
|---|---|---|
| `src/scanner` | Its own process | Everything with files: listing, hashing, comparing, saving |
| `src/main` | Electron's main process | Window, file dialogs, and passing messages on |
| `src/preload` | Between the two | The few actions the window may ask for |
| `src/renderer` | The window | React interface, with no access to files |
| `src/shared` | All of them | Types and validation of the messages |

`src/scanner/service.ts` is the place to start reading. It doesn't use Electron.

## Good to know

- The installer isn't signed, so Windows SmartScreen warns about an unknown publisher.
- The window can't open any network connection.
- Saved data is in `%APPDATA%\FileTwin`.
