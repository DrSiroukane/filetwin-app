# FileTwin app

The FileTwin mobile app, desktop app and the code they share. Plans and business rules are in the `filetwin-plans` repository.

The shared package is ready. The apps don't exist yet, and the mobile app comes first.

## Commands

Requires Node 22 or newer and pnpm.

```bash
pnpm install
pnpm check    # formatting, types and tests for every package
pnpm fix      # format and fix what can be fixed automatically
```

## Folders

| Folder | Contents |
|---|---|
| `apps/mobile`, `apps/desktop` | Not created yet |
| `packages/core` | Report format, reader, writer and matching rules. Uses no Node, browser or React Native API |
| `packages/core/fixtures` | Test data that both apps must handle correctly |
| `spikes/hash-probe` | Does an Android app read a file's original bytes? |

Code in `spikes/` is throwaway. The apps must not import it.
