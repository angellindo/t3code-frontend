/**
 * Build-time feature options for the Collapsed Sidebar IconRail.
 *
 * When built via `scripts/build.sh` or `scripts/build.ps1`, this file is
 * automatically generated from `features.json` + `.env` overrides.
 * Keeping defaults here allows the feature files to compile standalone as well.
 */
export interface CollapsedIconRailConfig {
  readonly urgentAlerts: boolean;
  readonly fullscreenQuietMode: boolean;
  readonly themeSafeColors: boolean;
  readonly footerUtilities: boolean;
}

export const COLLAPSED_ICON_RAIL_CONFIG: CollapsedIconRailConfig = {
  urgentAlerts: true,
  fullscreenQuietMode: true,
  themeSafeColors: true,
  footerUtilities: true,
};
