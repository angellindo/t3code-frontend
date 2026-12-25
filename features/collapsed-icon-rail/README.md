# `collapsed-icon-rail`

Replaces T3 Code's `0px` offcanvas collapsed sidebar on desktop with a `56px` (`3.5rem`) **IconRail** so thread state remains visible while the sidebar is collapsed.

![Collapsed Sidebar IconRail Preview](../../docs/assets/collapsed-icon-rail-preview.png)

## What it adds
- **Top-to-bottom section parity with the expanded sidebar**: New thread, conditional **Needs your action** alert (`Alt+Shift+N`), **Thread Groups** at the top, then **Active**, **Working**, **Snoozed**, and **Settled** with live badges and pulsing severity dots.
- **Exact row ordering & rich popovers**: Shares `sidebarInboxReturns` with `Sidebar.tsx`; each popover row displays thread title, `[ProjectFavicon] Project · [MachineIcon] Machine`, relative timestamp, and native provider logos (`SidebarProviderStack`).
- **Theme-safe collapsed tokens**: Dedicated `--rail-*` CSS variables keep status badges and icons legible on muted or monochrome themes without changing the expanded sidebar.
- **Fullscreen quiet mode**: Detects maximized right panels and fullscreen media/HTML dialogs (`data-media-dialog="true"`), elevates the rail above the backdrop, and dims to `80%` until hover (unless a thread needs human action).
- **Footer utility parity**: Displays **Settings**, **Pull requests**, **Issues**, and **Usage**, swapping all four to a single **Back** button on utility routes (`/pull-requests`, `/issues`, `/workflows`, `/projects/*`).

## Sub-options
| Option | Env override | Default | Effect when `false` |
| --- | --- | --- | --- |
| `urgentAlerts` | `T3CF_OPT_COLLAPSED_ICON_RAIL_URGENT_ALERTS` | `true` | Hides the `Needs your action` alert button and disables `Alt+Shift+N`. |
| `fullscreenQuietMode` | `T3CF_OPT_COLLAPSED_ICON_RAIL_FULLSCREEN_QUIET_MODE` | `true` | Disables fullscreen dimming and modal overlay elevation. |
| `themeSafeColors` | `T3CF_OPT_COLLAPSED_ICON_RAIL_THEME_SAFE_COLORS` | `true` | Inherits active theme tokens (`--success`, `--destructive`, `--warning`, `--info`, `--primary`) instead of `--rail-*`. |
| `footerUtilities` | `T3CF_OPT_COLLAPSED_ICON_RAIL_FOOTER_UTILITIES` | `true` | Omits the 4 footer utility icons and Back swap. |

## Upstream files touched by patch
- `apps/web/src/components/AppSidebarLayout.tsx`
- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/ui/dialog.tsx`
- `apps/web/src/components/ui/sidebar.tsx`
- `apps/web/src/index.css`
- `apps/web/src/workspaceTitlebar.ts`

## How to disable or remove
- **Disable temporarily**: Set `"enabled": false` under `features["collapsed-icon-rail"]` in `features.json`, or set `T3CF_FEATURE_COLLAPSED_ICON_RAIL=false` in `.env`, then run `./scripts/build.sh` (or `.\scripts\build.ps1`).
- **Remove permanently** (e.g., if upstream T3 Code adopts this feature): Delete `features/collapsed-icon-rail/`, remove `"collapsed-icon-rail"` from `features.json`, and rebuild.
