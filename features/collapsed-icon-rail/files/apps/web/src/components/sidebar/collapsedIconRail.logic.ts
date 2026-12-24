import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { createInboxReturnTracker } from "@t3tools/client-runtime/state/thread-inbox";
import { threadGroups } from "@t3tools/client-runtime/state/thread-groups";
import { partitionThreadList } from "@t3tools/client-runtime/state/thread-list";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { ThreadGroup } from "@t3tools/contracts";

import { resolveThreadLastVisitedAt } from "../Sidebar.logic";

// Shared with Sidebar.tsx so expanded and collapsed thread lists agree on inbox return order.
export const sidebarInboxReturns = createInboxReturnTracker();

export type CollapsedRailSeverity = "critical" | "attention" | "working" | "done";

export type CollapsedRailActionKind =
  | "approval"
  | "input"
  | "action"
  | "request"
  | "failed"
  | "limited";

export interface CollapsedRailThreadItem {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly status: ThreadListStatus;
  readonly unread: boolean;
  readonly severity: CollapsedRailSeverity | null;
  readonly actionKind: CollapsedRailActionKind | null;
  readonly section: "pinned" | "active" | "working" | "snoozed" | "settled";
}

export interface CollapsedRailGroupSummary {
  readonly id: string;
  readonly name: string;
  readonly icon: ThreadGroup["icon"];
  readonly members: readonly CollapsedRailThreadItem[];
  readonly totalCount: number;
  readonly activeCount: number;
  readonly workingCount: number;
  readonly needsActionCount: number;
  readonly highestSeverity: CollapsedRailSeverity | null;
  readonly hasActiveRoute: boolean;
}

export interface CollapsedSidebarSummary {
  readonly totalCount: number;
  readonly needsAction: readonly CollapsedRailThreadItem[];
  readonly highestActionSeverity: "critical" | "attention" | null;
  readonly working: readonly CollapsedRailThreadItem[];
  readonly active: readonly CollapsedRailThreadItem[];
  readonly unreadDoneCount: number;
  readonly snoozed: readonly CollapsedRailThreadItem[];
  readonly settled: readonly CollapsedRailThreadItem[];
  readonly settledTotalCount: number;
  readonly groups: readonly CollapsedRailGroupSummary[];
}

const ACTION_PRIORITY: Readonly<Record<CollapsedRailActionKind, number>> = {
  approval: 0,
  input: 1,
  action: 2,
  request: 3,
  failed: 4,
  limited: 5,
};

const SEVERITY_RANK: Readonly<Record<CollapsedRailSeverity, number>> = {
  critical: 0,
  attention: 1,
  working: 2,
  done: 3,
};

export function resolveActionKind(status: ThreadListStatus): CollapsedRailActionKind | null {
  if (
    status === "approval" ||
    status === "input" ||
    status === "action" ||
    status === "request" ||
    status === "failed" ||
    status === "limited"
  ) {
    return status;
  }
  return null;
}

export function resolveThreadSeverity(
  status: ThreadListStatus,
  unread: boolean,
): CollapsedRailSeverity | null {
  if (status === "approval" || status === "failed") return "critical";
  if (status === "input" || status === "action" || status === "request" || status === "limited") {
    return "attention";
  }
  if (status === "preparing" || status === "working" || status === "waiting") return "working";
  if (status === "ready" && unread) return "done";
  return null;
}

function moreUrgentSeverity(
  left: CollapsedRailSeverity | null,
  right: CollapsedRailSeverity | null,
): CollapsedRailSeverity | null {
  if (left === null) return right;
  if (right === null) return left;
  return SEVERITY_RANK[left] <= SEVERITY_RANK[right] ? left : right;
}

function buildItem(
  thread: EnvironmentThreadShell,
  section: CollapsedRailThreadItem["section"],
  localLastVisitedAtById: Readonly<Record<string, string>>,
): CollapsedRailThreadItem {
  const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
  const lastVisitedAt = resolveThreadLastVisitedAt(
    thread.lastVisitedAt,
    localLastVisitedAtById[key],
  );
  const row = { ...thread, lastVisitedAt };
  const status = resolveThreadListRowStatus(row);
  const unread = status === "ready" && hasUnseenCompletion(row);
  return {
    key,
    thread,
    status,
    unread,
    severity: resolveThreadSeverity(status, unread),
    actionKind: resolveActionKind(status),
    section,
  };
}

export function deriveCollapsedSidebarSummary(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly now: string;
  readonly delegatedUnderParent?: ReadonlySet<string> | undefined;
  readonly localLastVisitedAtById: Readonly<Record<string, string>>;
  readonly activeThreadKey: string | null;
  readonly unloadedSettledCount?: number | undefined;
  readonly workingShelfEnabled?: boolean | undefined;
  readonly sortActiveBySend?: boolean | undefined;
  readonly isWorking?: ((thread: EnvironmentThreadShell) => boolean) | undefined;
  readonly inboxReturnAt?: ((thread: EnvironmentThreadShell) => number | undefined) | undefined;
}): CollapsedSidebarSummary {
  const partition = partitionThreadList({
    threads: input.threads,
    now: input.now,
    delegatedUnderParent: input.delegatedUnderParent,
    workingShelfEnabled: input.workingShelfEnabled === true,
    sortActiveBySend: input.sortActiveBySend === true,
    isWorking: input.isWorking,
    inboxReturnAt: input.inboxReturnAt,
  });

  const pinnedItems = partition.pinnedThreads.map((t) =>
    buildItem(t, "pinned", input.localLastVisitedAtById),
  );
  const activeOnlyItems = partition.activeThreads.map((t) =>
    buildItem(t, "active", input.localLastVisitedAtById),
  );
  const workingShelfItems = partition.workingThreads.map((t) =>
    buildItem(t, "working", input.localLastVisitedAtById),
  );
  const snoozedItems = partition.snoozedThreads.map((t) =>
    buildItem(t, "snoozed", input.localLastVisitedAtById),
  );
  const settledItems = partition.settledThreads.map((t) =>
    buildItem(t, "settled", input.localLastVisitedAtById),
  );

  // Preserve the exact expanded sidebar order: pinned -> active.
  const openItems = [...pinnedItems, ...activeOnlyItems];
  const nonParkedItems = [...openItems, ...workingShelfItems];

  const needsAction = nonParkedItems
    .filter((item) => item.actionKind !== null)
    .toSorted(
      (left, right) => ACTION_PRIORITY[left.actionKind!] - ACTION_PRIORITY[right.actionKind!],
    );

  let highestActionSeverity: "critical" | "attention" | null = null;
  for (const item of needsAction) {
    if (item.severity === "critical") {
      highestActionSeverity = "critical";
      break;
    }
    if (item.severity === "attention") {
      highestActionSeverity = "attention";
    }
  }

  // Keep the expanded Working shelf items first, followed by grouped/pinned working threads in sidebar order.
  const workingShelfKeys = new Set(workingShelfItems.map((item) => item.key));
  const working = [
    ...workingShelfItems,
    ...openItems.filter(
      (item) =>
        !workingShelfKeys.has(item.key) &&
        item.actionKind === null &&
        (item.status === "working" || item.status === "preparing" || item.status === "waiting"),
    ),
  ];

  const unreadDoneCount = openItems.filter((item) => item.unread).length;

  // Ordered exactly as the expanded sidebar renders sections top-to-bottom.
  const allItems = [...openItems, ...workingShelfItems, ...snoozedItems, ...settledItems];
  const orderedThreads = allItems.map((item) => item.thread);
  const itemByKey = new Map(allItems.map((item) => [item.key, item] as const));

  const groupIcons = new Map<string, NonNullable<ThreadGroup["icon"]>>();
  for (const item of allItems) {
    if (item.thread.group?.icon && !groupIcons.has(item.thread.group.id)) {
      groupIcons.set(item.thread.group.id, item.thread.group.icon);
    }
  }

  // threadGroups preserves first-seen order across orderedThreads, matching expanded sidebar order.
  const groupedThreads = threadGroups(orderedThreads);
  const groups: CollapsedRailGroupSummary[] = [];
  for (const [groupId, groupMembers] of groupedThreads) {
    const members: CollapsedRailThreadItem[] = [];
    for (const thread of groupMembers) {
      const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
      const item = itemByKey.get(key);
      if (item) members.push(item);
    }
    if (members.length === 0) continue;

    let activeCount = 0;
    let workingCount = 0;
    let needsActionCount = 0;
    let highestSeverity: CollapsedRailSeverity | null = null;
    let hasActiveRoute = false;

    for (const member of members) {
      if (member.key === input.activeThreadKey) hasActiveRoute = true;
      if (member.section === "pinned" || member.section === "active") activeCount += 1;
      if (member.actionKind !== null && member.section !== "settled") needsActionCount += 1;
      if (
        member.section !== "settled" &&
        member.actionKind === null &&
        (member.status === "working" ||
          member.status === "preparing" ||
          member.status === "waiting")
      ) {
        workingCount += 1;
      }
      if (member.section !== "settled") {
        highestSeverity = moreUrgentSeverity(highestSeverity, member.severity);
      }
    }

    const firstGroup = groupMembers[0]!.group!;
    groups.push({
      id: groupId,
      name: firstGroup.name,
      icon: groupIcons.get(groupId) ?? firstGroup.icon,
      members,
      totalCount: members.length,
      activeCount,
      workingCount,
      needsActionCount,
      highestSeverity,
      hasActiveRoute,
    });
  }

  const unloadedSettled = Math.max(0, input.unloadedSettledCount ?? 0);
  const settledTotalCount = settledItems.length + unloadedSettled;

  return {
    totalCount: partition.visibleThreads.length + unloadedSettled,
    needsAction,
    highestActionSeverity,
    working,
    active: openItems,
    unreadDoneCount,
    snoozed: snoozedItems,
    settled: settledItems,
    settledTotalCount,
    groups,
  };
}
