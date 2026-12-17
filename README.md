# FileTwin app

The FileTwin mobile app, desktop app and the code they share. Plans and business rules are in the `filetwin-plans` repository.

The shared package is ready and the mobile app has a first version. The desktop app doesn't exist yet.

## Commands

Requires Node 22 or newer and pnpm.

```bash
pnpm install
pnpm check    # formatting, types and tests for every package
pnpm fix      # format and fix what can be fixed automatically
pnpm compare report.filetwin.gz D:/Photos    # check a phone report against folders
```

## Folders

| Folder | Contents |
|---|---|
| `apps/mobile` | Android app. See its [README](apps/mobile/README.md) |
| `apps/desktop` | Not created yet |
| `packages/core` | Report format, reader, writer and matching rules. Uses no Node, browser or React Native API |
| `packages/core/fixtures` | Test data that both apps must handle correctly |
| `tools` | Command-line comparison, until the desktop app exists |
| `spikes/hash-probe` | Does an Android app read a file's original bytes? |

Code in `spikes/` is throwaway. The apps must not import it.
