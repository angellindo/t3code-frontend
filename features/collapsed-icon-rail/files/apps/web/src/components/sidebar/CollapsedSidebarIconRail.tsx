import { useAtomValue } from "@effect/atom-react";
import {
  scopeProjectRef,
  scopedThreadKey,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { resolveOlderSettledScopes } from "@t3tools/client-runtime/state/thread-list";
import {
  resolveSettledThreadTimestamp,
  resolveThreadActivityTimestamp,
} from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentId, EnvironmentMachineKind } from "@t3tools/contracts";
import { useLocation, useMatches, useRouter } from "@tanstack/react-router";
import { T, useGT, plural, part } from "gt-react";
import {
  ArrowLeftIcon,
  ChartNoAxesColumnIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClockIcon,
  MessageSquareIcon,
  PanelLeftOpenIcon,
  SettingsIcon,
  SquarePenIcon,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useClientSettings } from "../../hooks/useSettings";
import { useRightPanelStore } from "../../rightPanelStore";
import {
  useDelegatedUnderParent,
  useProjects,
  useQuietThreadShells,
  useServerConfigs,
} from "../../state/entities";
import {
  useEnvironmentIdentities,
  useEnvironmentMachines,
  useIssuesSupported,
  usePullRequestsSupported,
} from "../../state/environments";
import { useOlderSettledShelf } from "../../state/olderSettledShelf";
import { hasMcpFailuresAtom } from "../../state/presentation";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams, resolveThreadRouteRef } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";
import { cn } from "~/lib/utils";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { IssueGlyph } from "../issue/issuePresentation";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { isSidebarUtilityPage, useNavigateToMainApp } from "./mainAppLocation";
import {
  CircleAlertFilledIcon,
  CircleHelpFilledIcon,
  ShieldAlertFilledIcon,
  UserAlertFilledIcon,
  UserFilledIcon,
} from "../Icons";
import { ProjectFavicon, ThreadGroupIcon } from "../ProjectFavicon";
import { useSnoozeWakeClock } from "../Sidebar.logic";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { COLLAPSED_ICON_RAIL_CONFIG } from "./collapsedIconRail.config";
import {
  deriveCollapsedSidebarSummary,
  sidebarInboxReturns,
  type CollapsedRailActionKind,
  type CollapsedRailGroupSummary,
  type CollapsedRailSeverity,
  type CollapsedRailThreadItem,
} from "./collapsedIconRail.logic";
import {
  RelativeTimeLabel,
  SidebarProviderStack,
  SnoozeWakeLabel,
  type SidebarProviderEntry,
} from "./SidebarThreadRow";
import { sidebarProviderEntriesAtom } from "./sidebarProviderEntries";

const EMPTY_PROVIDER_ENTRIES: ReadonlyMap<string, SidebarProviderEntry> = new Map();

export const COLLAPSED_ICON_RAIL_WIDTH = "3.5rem";

const RAIL_INHERIT_THEME_STYLE: CSSProperties | undefined =
  COLLAPSED_ICON_RAIL_CONFIG.themeSafeColors
    ? undefined
    : ({
        "--rail-working": "var(--success)",
        "--rail-working-foreground": "var(--success-foreground)",
        "--rail-working-badge-foreground": "var(--primary-foreground)",
        "--rail-critical": "var(--destructive)",
        "--rail-critical-foreground": "var(--destructive-foreground)",
        "--rail-critical-surface": "color-mix(in srgb, var(--destructive) 14%, transparent)",
        "--rail-critical-badge-foreground": "var(--primary-foreground)",
        "--rail-attention": "var(--warning)",
        "--rail-attention-foreground": "var(--warning-foreground)",
        "--rail-attention-surface": "var(--warning-surface)",
        "--rail-attention-badge-foreground": "var(--primary-foreground)",
        "--rail-snoozed": "var(--info)",
        "--rail-snoozed-foreground": "var(--info-foreground)",
        "--rail-snoozed-surface": "color-mix(in srgb, var(--info) 14%, transparent)",
        "--rail-group": "var(--primary)",
      } as CSSProperties);

function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

function subscribeMediaFullscreenOverlay(onChange: (open: boolean) => void): () => void {
  const check = () => {
    const hasMediaDialog =
      document.querySelector('[data-slot="dialog-popup"][data-media-dialog="true"]') !== null;
    const hasMcpFullscreen = document.querySelector("[data-mcp-app-fullscreen]") !== null;
    onChange(hasMediaDialog || hasMcpFullscreen);
  };
  check();
  const observer = new MutationObserver(check);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-media-dialog", "data-mcp-app-fullscreen"],
  });
  return () => observer.disconnect();
}

function dismissMediaFullscreenIfOpen() {
  if (
    document.querySelector(
      '[data-slot="dialog-popup"][data-media-dialog="true"], [data-mcp-app-fullscreen]',
    ) === null
  ) {
    return;
  }
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

function resolveActionChip(
  gt: ReturnType<typeof useGT>,
  kind: CollapsedRailActionKind,
): { readonly label: string; readonly className: string; readonly icon: ReactNode } {
  if (kind === "approval") {
    return {
      label: gt({ context: "thread status: needs approval" })`Approval`,
      className: "bg-rail-critical-surface text-rail-critical-foreground",
      icon: (
        <ShieldAlertFilledIcon
          aria-hidden
          className="size-3 shrink-0 text-rail-critical-foreground"
        />
      ),
    };
  }
  if (kind === "input") {
    return {
      label: gt({ context: "thread status: needs user input" })`Question`,
      className: "bg-rail-attention-surface text-rail-attention-foreground",
      icon: (
        <CircleHelpFilledIcon
          aria-hidden
          className="size-3 shrink-0 text-rail-attention-foreground"
        />
      ),
    };
  }
  if (kind === "action") {
    return {
      label: gt({
        context: "thread status: the agent waits until the user does something outside the thread",
      })`Needs you`,
      className: "bg-rail-attention-surface text-rail-attention-foreground",
      icon: (
        <UserAlertFilledIcon
          aria-hidden
          className="size-3 shrink-0 text-rail-attention-foreground"
        />
      ),
    };
  }
  if (kind === "request") {
    return {
      label: gt({ context: "thread status: guest request" })`Request`,
      className: "bg-rail-snoozed-surface text-rail-snoozed-foreground",
      icon: <UserFilledIcon aria-hidden className="size-3 shrink-0 text-rail-snoozed-foreground" />,
    };
  }
  if (kind === "limited") {
    return {
      label: gt({ context: "thread status: usage limited" })`Limited`,
      className: "bg-rail-attention-surface text-rail-attention-foreground",
      icon: (
        <CircleAlertFilledIcon
          aria-hidden
          className="size-3 shrink-0 text-rail-attention-foreground"
        />
      ),
    };
  }
  return {
    label: gt({ context: "thread status" })`Failed`,
    className: "bg-rail-critical-surface text-rail-critical-foreground",
    icon: (
      <CircleAlertFilledIcon
        aria-hidden
        className="size-3 shrink-0 text-rail-critical-foreground"
      />
    ),
  };
}

function SeverityDot(props: { readonly severity: CollapsedRailSeverity | null }) {
  if (props.severity === "critical") {
    return (
      <span className="relative inline-flex size-2 shrink-0">
        <span className="absolute inline-flex size-full rounded-full bg-rail-critical opacity-75 animate-status-ping motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-rail-critical" />
      </span>
    );
  }
  if (props.severity === "attention") {
    return (
      <span className="relative inline-flex size-2 shrink-0">
        <span className="absolute inline-flex size-full rounded-full bg-rail-attention opacity-75 animate-status-pulse motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-rail-attention" />
      </span>
    );
  }
  if (props.severity === "working") {
    return (
      <span className="relative inline-flex size-2 shrink-0">
        <span className="absolute inline-flex size-full rounded-full bg-rail-working opacity-70 animate-status-pulse motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-rail-working" />
      </span>
    );
  }
  if (props.severity === "done") {
    return <span className="inline-flex size-2 shrink-0 rounded-full bg-rail-working" />;
  }
  return <span className="inline-flex size-1.5 shrink-0 rounded-full bg-muted-foreground/45" />;
}

function RailCountBadge(props: {
  readonly count: number;
  readonly tone?: "neutral" | "critical" | "attention" | "working" | undefined;
}) {
  if (props.count <= 0) return null;
  const toneClass =
    props.tone === "critical"
      ? "bg-rail-critical text-rail-critical-badge-foreground border-transparent"
      : props.tone === "attention"
        ? "bg-rail-attention text-rail-attention-badge-foreground border-transparent"
        : props.tone === "working"
          ? "bg-rail-working text-rail-working-badge-foreground border-transparent"
          : "bg-sidebar-control-surface text-sidebar-foreground border-sidebar-border";
  return (
    <span
      className={cn(
        "pointer-events-none absolute top-0 right-0 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full border px-1 text-4xs font-bold tabular-nums leading-none shadow-xs",
        toneClass,
      )}
    >
      {formatBadgeCount(props.count)}
    </span>
  );
}

interface RailPopoverSectionProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly label: string;
  readonly tooltip: ReactNode;
  readonly icon: ReactNode;
  readonly count: number;
  readonly badgeTone?: "neutral" | "critical" | "attention" | "working";
  readonly buttonTone?: "neutral" | "critical" | "attention";
  readonly cornerSeverity?: CollapsedRailSeverity | null;
  readonly active?: boolean;
  readonly children: ReactNode;
}

function RailPopoverButton(props: RailPopoverSectionProps) {
  const toneClass =
    props.buttonTone === "critical"
      ? "border-rail-critical/45 bg-rail-critical-surface text-rail-critical-foreground hover:bg-rail-critical-surface"
      : props.buttonTone === "attention"
        ? "border-rail-attention/50 bg-rail-attention-surface text-rail-attention-foreground hover:bg-rail-attention-surface"
        : props.active
          ? "border-sidebar-border bg-sidebar-row-active text-sidebar-foreground"
          : "border-transparent text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground";

  return (
    <Popover open={props.open} onOpenChange={props.onOpenChange}>
      <SharedTooltipTrigger
        label={props.tooltip}
        side="right"
        render={
          <PopoverTrigger
            render={
              <button
                type="button"
                aria-label={props.label}
                className={cn(
                  "relative flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border pt-1 pr-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[popup-open]:border-sidebar-border data-[popup-open]:bg-sidebar-row-active data-[popup-open]:text-sidebar-foreground [-webkit-app-region:no-drag]",
                  toneClass,
                )}
              />
            }
          />
        }
      >
        {props.icon}
        <RailCountBadge count={props.count} tone={props.badgeTone} />
        {props.cornerSeverity ? (
          <span className="pointer-events-none absolute bottom-1 left-1 flex">
            <SeverityDot severity={props.cornerSeverity} />
          </span>
        ) : null}
      </SharedTooltipTrigger>
      <PopoverPopup
        side="right"
        align="start"
        sideOffset={8}
        padding="compact"
        width="md"
        style={RAIL_INHERIT_THEME_STYLE}
      >
        {props.children}
      </PopoverPopup>
    </Popover>
  );
}

function PopoverHeader(props: {
  readonly title: ReactNode;
  readonly count: number;
  readonly onExpand: () => void;
}) {
  const gt = useGT();
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-border/70 pb-1.5">
      <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
        <span className="truncate">{props.title}</span>
        <span className="text-2xs font-medium text-muted-foreground tabular-nums">
          {props.count}
        </span>
      </div>
      <Button size="xs" variant="ghost" onClick={props.onExpand} aria-label={gt`Expand sidebar`}>
        <PanelLeftOpenIcon className="size-3.5" />
        <T>Expand</T>
      </Button>
    </div>
  );
}

function RailThreadList(props: {
  readonly items: readonly CollapsedRailThreadItem[];
  readonly activeThreadKey: string | null;
  readonly projectByKey: ReadonlyMap<string, ReturnType<typeof useProjects>[number]>;
  readonly environmentLabelById: ReadonlyMap<EnvironmentId, string>;
  readonly environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly providerEntriesByEnvironment: ReadonlyMap<
    string,
    ReadonlyMap<string, SidebarProviderEntry>
  >;
  readonly onSelectThread: (item: CollapsedRailThreadItem) => void;
  readonly emptyLabel: ReactNode;
  readonly showActionCards?: boolean;
}) {
  const gt = useGT();
  if (props.items.length === 0) {
    return <p className="py-3 text-center text-xs text-muted-foreground">{props.emptyLabel}</p>;
  }

  return (
    <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
      {props.items.slice(0, 30).map((item) => {
        const projectKey = `${item.thread.environmentId}:${item.thread.projectId}`;
        const project = props.projectByKey.get(projectKey) ?? null;
        const environmentLabel = props.environmentLabelById.get(item.thread.environmentId) ?? null;
        const environmentMachine =
          props.environmentMachineById.get(item.thread.environmentId) ?? "server";
        const providerEntries =
          props.providerEntriesByEnvironment.get(item.thread.environmentId) ??
          EMPTY_PROVIDER_ENTRIES;
        const isCurrent = item.key === props.activeThreadKey;
        const actionChip = item.actionKind ? resolveActionChip(gt, item.actionKind) : null;

        if (props.showActionCards && actionChip) {
          const borderClass =
            item.severity === "critical" ? "border-rail-critical/40" : "border-rail-attention/40";
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => props.onSelectThread(item)}
              className={cn(
                "flex w-full cursor-pointer flex-col gap-1.5 rounded-md border bg-card/60 px-2.5 py-2 text-left transition-colors hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring outline-none",
                borderClass,
                isCurrent && "bg-sidebar-row-active",
              )}
            >
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-3xs font-semibold",
                    actionChip.className,
                  )}
                >
                  {actionChip.icon}
                  {actionChip.label}
                </span>
                <span className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
                  {project ? (
                    <span className="flex min-w-0 items-center gap-1">
                      <ProjectFavicon project={project} className="size-3 shrink-0" />
                      <span className="truncate">{project.title}</span>
                    </span>
                  ) : null}
                  {environmentLabel ? (
                    <span className="flex shrink-0 items-center gap-1">
                      {project ? (
                        <span aria-hidden className="text-muted-foreground/50">
                          ·
                        </span>
                      ) : null}
                      <EnvironmentMachineIcon
                        kind={environmentMachine}
                        className="size-2.5 shrink-0 text-muted-foreground"
                      />
                      <span className="max-w-24 truncate">{environmentLabel}</span>
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <div
                  className="line-clamp-2 min-w-0 flex-1 text-xs font-medium text-foreground"
                  dir={textDirection(item.thread.title)}
                >
                  {item.thread.title}
                </div>
                <SidebarProviderStack
                  thread={item.thread}
                  providerEntryByInstanceId={providerEntries}
                />
              </div>
            </button>
          );
        }

        return (
          <button
            key={item.key}
            type="button"
            onClick={() => props.onSelectThread(item)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring outline-none",
              isCurrent && "bg-sidebar-row-active text-foreground",
            )}
          >
            <SeverityDot severity={item.severity} />
            <div className="min-w-0 flex-1">
              <div
                className="truncate text-xs font-medium text-foreground"
                dir={textDirection(item.thread.title)}
              >
                {item.thread.title}
              </div>
              <div className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
                {project ? (
                  <span className="flex min-w-0 items-center gap-1">
                    <ProjectFavicon project={project} className="size-2.5 shrink-0" />
                    <span className="truncate">{project.title}</span>
                  </span>
                ) : null}
                {environmentLabel ? (
                  <span className="flex shrink-0 items-center gap-1">
                    {project ? (
                      <span aria-hidden className="text-muted-foreground/50">
                        ·
                      </span>
                    ) : null}
                    <EnvironmentMachineIcon
                      kind={environmentMachine}
                      className="size-2.5 shrink-0 text-muted-foreground"
                    />
                    <span className="max-w-28 truncate">{environmentLabel}</span>
                  </span>
                ) : null}
                {actionChip ? (
                  <span
                    className={cn(
                      "shrink-0 rounded px-1 text-3xs font-medium",
                      actionChip.className,
                    )}
                  >
                    {actionChip.label}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end justify-between gap-0.5">
              <span className="text-2xs text-muted-foreground tabular-nums">
                {item.section === "snoozed" && item.thread.snoozedUntil ? (
                  <SnoozeWakeLabel snoozedUntil={item.thread.snoozedUntil} />
                ) : item.section === "settled" ? (
                  <RelativeTimeLabel timestamp={resolveSettledThreadTimestamp(item.thread)} />
                ) : (
                  <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(item.thread)} />
                )}
              </span>
              <SidebarProviderStack
                thread={item.thread}
                providerEntryByInstanceId={providerEntries}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

function GroupPopoverItem(props: {
  readonly group: CollapsedRailGroupSummary;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly activeThreadKey: string | null;
  readonly projectByKey: ReadonlyMap<string, ReturnType<typeof useProjects>[number]>;
  readonly environmentLabelById: ReadonlyMap<EnvironmentId, string>;
  readonly environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly providerEntriesByEnvironment: ReadonlyMap<
    string,
    ReadonlyMap<string, SidebarProviderEntry>
  >;
  readonly onSelectThread: (item: CollapsedRailThreadItem) => void;
  readonly onExpand: () => void;
}) {
  const gt = useGT();
  const countLabel = gt`${plural(
    { count: props.group.totalCount },
    {
      one: part`${{ count: props.group.totalCount }} thread`,
      other: part`${{ count: props.group.totalCount }} threads`,
    },
  )}`;
  const tooltip = (
    <span className="flex flex-col gap-0.5">
      <span className="font-medium">{props.group.name}</span>
      <span className="text-muted-foreground">{countLabel}</span>
    </span>
  );

  return (
    <RailPopoverButton
      open={props.open}
      onOpenChange={props.onOpenChange}
      label={`${props.group.name} (${props.group.totalCount})`}
      tooltip={tooltip}
      icon={
        <ThreadGroupIcon
          icon={props.group.icon}
          className={cn("size-4 shrink-0", !props.group.icon && "text-rail-group")}
        />
      }
      count={props.group.totalCount}
      badgeTone={
        props.group.needsActionCount > 0
          ? props.group.highestSeverity === "critical"
            ? "critical"
            : "attention"
          : props.group.workingCount > 0
            ? "working"
            : "neutral"
      }
      cornerSeverity={props.group.highestSeverity}
      active={props.group.hasActiveRoute}
    >
      <PopoverHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <ThreadGroupIcon icon={props.group.icon} className="size-3.5 shrink-0" />
            <span className="truncate">{props.group.name}</span>
          </span>
        }
        count={props.group.totalCount}
        onExpand={props.onExpand}
      />
      <RailThreadList
        items={props.group.members}
        activeThreadKey={props.activeThreadKey}
        projectByKey={props.projectByKey}
        environmentLabelById={props.environmentLabelById}
        environmentMachineById={props.environmentMachineById}
        providerEntriesByEnvironment={props.providerEntriesByEnvironment}
        onSelectThread={props.onSelectThread}
        emptyLabel={<T>No threads in this group</T>}
      />
    </RailPopoverButton>
  );
}

function CollapsedRailUtilityFooter(props: { readonly onBeforeNavigate: () => void }) {
  const gt = useGT();
  const router = useRouter();
  const navigateToMainApp = useNavigateToMainApp();
  const isOnUtilityPage = useLocation({
    select: (location) => isSidebarUtilityPage(location.pathname),
  });
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const [hiddenEntries] = useHiddenNavigationEntries();

  const buttonClass =
    "relative flex h-8 w-11 cursor-pointer items-center justify-center rounded-md border border-transparent text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag] [&_svg]:size-4 [&_svg]:shrink-0";

  if (isOnUtilityPage) {
    return (
      <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t border-sidebar-border/70 px-1.5 py-2">
        <SharedTooltipTrigger
          label={gt`Back`}
          side="right"
          render={
            <button
              type="button"
              aria-label={gt`Back`}
              onClick={() => {
                props.onBeforeNavigate();
                void navigateToMainApp();
              }}
              className={buttonClass}
            />
          }
        >
          <ArrowLeftIcon />
        </SharedTooltipTrigger>
      </div>
    );
  }

  return (
    <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t border-sidebar-border/70 px-1.5 py-2">
      <SharedTooltipTrigger
        label={gt`Settings`}
        side="right"
        render={
          <button
            type="button"
            aria-label={gt`Settings`}
            onClick={() => {
              props.onBeforeNavigate();
              void router.navigate({ to: "/settings" });
            }}
            className={buttonClass}
          />
        }
      >
        <SettingsIcon />
        {hasMcpFailures ? (
          <span
            aria-hidden
            className="absolute top-1 right-2 size-2 rounded-full bg-warning ring-2 ring-sidebar"
          />
        ) : null}
      </SharedTooltipTrigger>

      {pullRequestsSupported && !hiddenEntries.includes("pullRequests") ? (
        <SharedTooltipTrigger
          label={gt`Pull requests`}
          side="right"
          render={
            <button
              type="button"
              aria-label={gt`Pull requests`}
              onClick={() => {
                props.onBeforeNavigate();
                void router.navigate({
                  to: "/pull-requests",
                  search: readPullRequestListPreferences(),
                });
              }}
              className={buttonClass}
            />
          }
        >
          <PullRequestGlyph.pullRequest />
        </SharedTooltipTrigger>
      ) : null}

      {issuesSupported && !hiddenEntries.includes("issues") ? (
        <SharedTooltipTrigger
          label={gt({ context: "sidebar link to the list of issues" })`Issues`}
          side="right"
          render={
            <button
              type="button"
              aria-label={gt({ context: "sidebar link to the list of issues" })`Issues`}
              onClick={() => {
                props.onBeforeNavigate();
                void router.navigate({
                  to: "/issues",
                  search: readIssueListPreferences(),
                });
              }}
              className={buttonClass}
            />
          }
        >
          <IssueGlyph.issue />
        </SharedTooltipTrigger>
      ) : null}

      {!hiddenEntries.includes("usage") ? (
        <SharedTooltipTrigger
          label={gt`Usage`}
          side="right"
          render={
            <button
              type="button"
              aria-label={gt`Usage`}
              onClick={() => {
                props.onBeforeNavigate();
                void router.navigate({ to: "/usage" });
              }}
              className={buttonClass}
            />
          }
        >
          <ChartNoAxesColumnIcon />
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
}

export function CollapsedSidebarIconRail() {
  const { isMobile, state, setOpen } = useSidebar();
  if (isMobile || state !== "collapsed") return null;
  return <CollapsedSidebarIconRailInner onExpandSidebar={() => setOpen(true)} />;
}

function CollapsedSidebarIconRailInner({ onExpandSidebar }: { onExpandSidebar: () => void }) {
  const gt = useGT();
  const router = useRouter();
  const handleNewThread = useNewThreadHandler();
  const allThreads = useQuietThreadShells(true);
  const delegatedUnderParent = useDelegatedUnderParent();
  const projects = useProjects();
  const environments = useEnvironmentIdentities();
  const environmentMachineById = useEnvironmentMachines();
  const providerEntriesByEnvironment = useAtomValue(sidebarProviderEntriesAtom);
  const serverConfigs = useServerConfigs();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const boringSidebarEnabled = useClientSettings((settings) => settings.boringSidebarEnabled);
  const workingShelfEnabled =
    useClientSettings((settings) => settings.sidebarWorkingShelfEnabled) && !boringSidebarEnabled;
  const snoozeWakeClock = useSnoozeWakeClock(allThreads);
  // Subscribe so the collapsed rail re-renders on the exact same inbox-return ticks as Sidebar.tsx.
  const inboxReturnsVersion = useSyncExternalStore(
    sidebarInboxReturns.subscribe,
    sidebarInboxReturns.getSnapshot,
  );
  const inboxObservation = sidebarInboxReturns.observe(workingShelfEnabled ? allThreads : null);
  void inboxReturnsVersion;

  const activeThreadRef = useMatches({
    select: (matches) => resolveThreadRouteRef(matches.at(-1)?.params ?? {}),
  });
  const activeThreadKey = activeThreadRef ? scopedThreadKey(activeThreadRef) : null;

  const isRightPanelMaximized = useRightPanelStore((state) =>
    activeThreadKey ? state.byThreadKey[activeThreadKey]?.maximized === true : false,
  );
  const [hasMediaFullscreen, setHasMediaFullscreen] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- observes fullscreen media/HTML dialogs in document.body to elevate the rail above their backdrop
  useEffect(() => {
    if (!COLLAPSED_ICON_RAIL_CONFIG.fullscreenQuietMode) {
      setHasMediaFullscreen(false);
      return;
    }
    return subscribeMediaFullscreenOverlay(setHasMediaFullscreen);
  }, []);

  const olderSettledShelf = useOlderSettledShelf({
    scopes: resolveOlderSettledScopes({
      environmentIds: [...serverConfigs.keys()],
      scopedProjectKeys: null,
    }),
    expanded: false,
    visibleCount: 0,
  });

  const summary = deriveCollapsedSidebarSummary({
    threads: allThreads,
    now: new Date(snoozeWakeClock).toISOString(),
    delegatedUnderParent,
    localLastVisitedAtById,
    activeThreadKey,
    unloadedSettledCount: olderSettledShelf.unloadedCount(allThreads),
    workingShelfEnabled,
    sortActiveBySend: boringSidebarEnabled,
    isWorking: inboxObservation.isWorking,
    inboxReturnAt: inboxObservation.returnedAt,
  });

  const projectByKey = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project] as const),
  );
  const environmentLabelById = new Map(
    environments.map((environment) => [environment.environmentId, environment.label] as const),
  );

  const [openKey, setOpenKey] = useState<string | null>(null);

  const openThread = (item: CollapsedRailThreadItem) => {
    setOpenKey(null);
    dismissMediaFullscreenIfOpen();
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(item.thread.environmentId, item.thread.id)),
    });
  };

  const expandFromPopover = () => {
    setOpenKey(null);
    dismissMediaFullscreenIfOpen();
    onExpandSidebar();
  };

  const handleQuickNewThread = () => {
    setOpenKey(null);
    dismissMediaFullscreenIfOpen();
    const firstProject = projects[0] ?? null;
    if (firstProject) {
      void handleNewThread(scopeProjectRef(firstProject.environmentId, firstProject.id));
      return;
    }
    void router.navigate({ to: "/new" });
  };

  const nextActionItem = summary.needsAction[0] ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Alt+Shift+N jumps to the next thread needing human input while collapsed
  useEffect(() => {
    if (!COLLAPSED_ICON_RAIL_CONFIG.urgentAlerts || nextActionItem === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !event.altKey || !event.shiftKey) return;
      if (event.metaKey || event.ctrlKey) return;
      if (event.code !== "KeyN") return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("[data-keybinding-capture]")
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setOpenKey(null);
      dismissMediaFullscreenIfOpen();
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(
          scopeThreadRef(nextActionItem.thread.environmentId, nextActionItem.thread.id),
        ),
      });
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [nextActionItem, router]);

  const isFullscreenContext =
    COLLAPSED_ICON_RAIL_CONFIG.fullscreenQuietMode && (isRightPanelMaximized || hasMediaFullscreen);
  const hasVisibleUrgentAlerts =
    COLLAPSED_ICON_RAIL_CONFIG.urgentAlerts && summary.needsAction.length > 0;
  const shouldQuietInFullscreen = isFullscreenContext && !hasVisibleUrgentAlerts;
  const urgentTone = summary.highestActionSeverity ?? "attention";

  return (
    <aside
      aria-label={gt`Collapsed sidebar indicators`}
      data-slot="sidebar-collapsed-rail"
      data-fullscreen-overlay={
        COLLAPSED_ICON_RAIL_CONFIG.fullscreenQuietMode && hasMediaFullscreen ? "true" : undefined
      }
      style={RAIL_INHERIT_THEME_STYLE}
      className={cn(
        "fixed inset-y-0 left-0 hidden w-(--sidebar-icon-rail-width,3.5rem) flex-col items-center border-r border-sidebar-border bg-sidebar surface-grain text-sidebar-foreground transition-opacity md:flex",
        COLLAPSED_ICON_RAIL_CONFIG.fullscreenQuietMode && hasMediaFullscreen ? "z-[65]" : "z-20",
        shouldQuietInFullscreen && "opacity-80 hover:opacity-100 focus-within:opacity-100",
      )}
    >
      {/* Reserve topbar height for the fixed SidebarTrigger in AppSidebarLayout */}
      <div className="h-[calc(var(--workspace-controls-top)+var(--workspace-topbar-height))] w-full shrink-0" />

      <div className="flex w-full shrink-0 flex-col items-center gap-1 px-1.5 pb-1">
        <SharedTooltipTrigger
          label={gt`New thread`}
          side="right"
          render={
            <button
              type="button"
              aria-label={gt`New thread`}
              onClick={handleQuickNewThread}
              className="flex h-8 w-11 cursor-pointer items-center justify-center rounded-md border border-transparent text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
            />
          }
        >
          <SquarePenIcon className="size-4 shrink-0" />
        </SharedTooltipTrigger>

        <div className="my-1 h-px w-7 bg-sidebar-border" />

        {hasVisibleUrgentAlerts ? (
          <RailPopoverButton
            open={openKey === "needsAction"}
            onOpenChange={(open) => setOpenKey(open ? "needsAction" : null)}
            label={gt`Needs your action (${{ count: summary.needsAction.length }})`}
            tooltip={
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">
                  <T>Needs your action</T>
                </span>
                <span className="text-muted-foreground">
                  {gt`${{ count: summary.needsAction.length }} waiting · Alt+Shift+N`}
                </span>
              </span>
            }
            icon={
              urgentTone === "critical" ? (
                <ShieldAlertFilledIcon className="size-4 shrink-0" />
              ) : (
                <CircleHelpFilledIcon className="size-4 shrink-0" />
              )
            }
            count={summary.needsAction.length}
            badgeTone={urgentTone}
            buttonTone={urgentTone}
            cornerSeverity={urgentTone}
          >
            <PopoverHeader
              title={<T>Needs your action</T>}
              count={summary.needsAction.length}
              onExpand={expandFromPopover}
            />
            <RailThreadList
              items={summary.needsAction}
              activeThreadKey={activeThreadKey}
              projectByKey={projectByKey}
              environmentLabelById={environmentLabelById}
              environmentMachineById={environmentMachineById}
              providerEntriesByEnvironment={providerEntriesByEnvironment}
              onSelectThread={openThread}
              emptyLabel={<T>No threads waiting on you</T>}
              showActionCards
            />
          </RailPopoverButton>
        ) : null}
      </div>

      <ScrollArea hideScrollbars className="min-h-0 w-full flex-1">
        <div className="flex flex-col items-center gap-1 px-1.5 py-1">
          {summary.groups.map((group) => {
            const groupKey = `group:${group.id}`;
            return (
              <GroupPopoverItem
                key={group.id}
                group={group}
                open={openKey === groupKey}
                onOpenChange={(open) => setOpenKey(open ? groupKey : null)}
                activeThreadKey={activeThreadKey}
                projectByKey={projectByKey}
                environmentLabelById={environmentLabelById}
                environmentMachineById={environmentMachineById}
                providerEntriesByEnvironment={providerEntriesByEnvironment}
                onSelectThread={openThread}
                onExpand={expandFromPopover}
              />
            );
          })}

          {summary.groups.length > 0 ? (
            <div className="my-1 h-px w-7 shrink-0 bg-sidebar-border" />
          ) : null}

          <RailPopoverButton
            open={openKey === "active"}
            onOpenChange={(open) => setOpenKey(open ? "active" : null)}
            label={gt`Active threads (${{ count: summary.active.length }})`}
            tooltip={
              summary.unreadDoneCount > 0
                ? gt`Active (${{ count: summary.active.length }}) · ${{ done: summary.unreadDoneCount }} done`
                : gt`Active (${{ count: summary.active.length }})`
            }
            icon={
              <MessageSquareIcon
                className={cn(
                  "size-4 shrink-0",
                  summary.unreadDoneCount > 0 && "text-rail-working-foreground",
                )}
              />
            }
            count={summary.active.length}
            cornerSeverity={summary.unreadDoneCount > 0 ? "done" : null}
          >
            <PopoverHeader
              title={<T>Active threads</T>}
              count={summary.active.length}
              onExpand={expandFromPopover}
            />
            <RailThreadList
              items={summary.active}
              activeThreadKey={activeThreadKey}
              projectByKey={projectByKey}
              environmentLabelById={environmentLabelById}
              environmentMachineById={environmentMachineById}
              providerEntriesByEnvironment={providerEntriesByEnvironment}
              onSelectThread={openThread}
              emptyLabel={<T>No active threads</T>}
            />
          </RailPopoverButton>

          <RailPopoverButton
            open={openKey === "working"}
            onOpenChange={(open) => setOpenKey(open ? "working" : null)}
            label={gt`Working threads (${{ count: summary.working.length }})`}
            tooltip={gt`Working (${{ count: summary.working.length }})`}
            icon={
              <CircleDashedIcon
                className={cn(
                  "size-4 shrink-0",
                  summary.working.length > 0 && "text-rail-working-foreground",
                )}
              />
            }
            count={summary.working.length}
            badgeTone={summary.working.length > 0 ? "working" : "neutral"}
            cornerSeverity={summary.working.length > 0 ? "working" : null}
          >
            <PopoverHeader
              title={<T>Working</T>}
              count={summary.working.length}
              onExpand={expandFromPopover}
            />
            <RailThreadList
              items={summary.working}
              activeThreadKey={activeThreadKey}
              projectByKey={projectByKey}
              environmentLabelById={environmentLabelById}
              environmentMachineById={environmentMachineById}
              providerEntriesByEnvironment={providerEntriesByEnvironment}
              onSelectThread={openThread}
              emptyLabel={<T>No threads currently working</T>}
            />
          </RailPopoverButton>

          <RailPopoverButton
            open={openKey === "snoozed"}
            onOpenChange={(open) => setOpenKey(open ? "snoozed" : null)}
            label={gt`Snoozed threads (${{ count: summary.snoozed.length }})`}
            tooltip={gt`Snoozed (${{ count: summary.snoozed.length }})`}
            icon={
              <ClockIcon
                className={cn(
                  "size-4 shrink-0",
                  summary.snoozed.length > 0 && "text-rail-snoozed-foreground",
                )}
              />
            }
            count={summary.snoozed.length}
          >
            <PopoverHeader
              title={<T>Snoozed</T>}
              count={summary.snoozed.length}
              onExpand={expandFromPopover}
            />
            <RailThreadList
              items={summary.snoozed}
              activeThreadKey={activeThreadKey}
              projectByKey={projectByKey}
              environmentLabelById={environmentLabelById}
              environmentMachineById={environmentMachineById}
              providerEntriesByEnvironment={providerEntriesByEnvironment}
              onSelectThread={openThread}
              emptyLabel={<T>No snoozed threads</T>}
            />
          </RailPopoverButton>

          <RailPopoverButton
            open={openKey === "settled"}
            onOpenChange={(open) => setOpenKey(open ? "settled" : null)}
            label={gt`Settled threads (${{ count: summary.settledTotalCount }})`}
            tooltip={gt`Settled (${{ count: summary.settledTotalCount }})`}
            icon={<CircleCheckIcon className="size-4 shrink-0" />}
            count={summary.settledTotalCount}
          >
            <PopoverHeader
              title={<T>Settled</T>}
              count={summary.settledTotalCount}
              onExpand={expandFromPopover}
            />
            <RailThreadList
              items={summary.settled}
              activeThreadKey={activeThreadKey}
              projectByKey={projectByKey}
              environmentLabelById={environmentLabelById}
              environmentMachineById={environmentMachineById}
              providerEntriesByEnvironment={providerEntriesByEnvironment}
              onSelectThread={openThread}
              emptyLabel={<T>No settled threads loaded</T>}
            />
          </RailPopoverButton>
        </div>
      </ScrollArea>

      {COLLAPSED_ICON_RAIL_CONFIG.footerUtilities ? (
        <CollapsedRailUtilityFooter
          onBeforeNavigate={() => {
            setOpenKey(null);
            dismissMediaFullscreenIfOpen();
          }}
        />
      ) : null}
    </aside>
  );
}
