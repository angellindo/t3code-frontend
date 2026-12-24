import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { deriveCollapsedSidebarSummary } from "./collapsedIconRail.logic";

const ENV_ID = EnvironmentId.make("env-1");
const PROJECT_ID = ProjectId.make("proj-1");
const NOW = "2026-12-24T15:00:00.000Z";

function makeThread(
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    environmentId: ENV_ID,
    id: ThreadId.make(id),
    projectId: PROJECT_ID,
    title: `Thread ${id}`,
    archivedAt: null,
    createdAt: "2026-12-24T12:00:00.000Z",
    updatedAt: "2026-12-24T14:00:00.000Z",
    lastVisitedAt: "2026-12-24T13:00:00.000Z",
    latestUserMessageAt: "2026-12-24T13:00:00.000Z",
    latestUserAuthoredMessageAt: "2026-12-24T13:00:00.000Z",
    pinnedAt: null,
    pinOrderKey: null,
    activeOrderKey: null,
    settledAt: null,
    settledOverride: null,
    unsettledAt: null,
    snoozedAt: null,
    snoozedUntil: null,
    branch: null,
    worktreePath: null,
    group: null,
    lineage: {
      relationshipToParent: null,
      parentThreadId: null,
      sideChat: false,
      workflowStep: false,
    },
    handoff: null,
    goal: null,
    interactionMode: "default",
    hasActionableProposedPlan: false,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingUserInputAt: null,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    pendingBackgroundTasks: [],
    blockedOnThreadWait: false,
    remoteWorking: false,
    connectionPhase: "connected",
    runtime: null,
    latestRun: null,
    pullRequests: [],
    providerInstanceHistory: [],
    source: {
      pendingRuntimeRequest: null,
      latestRunQuiet: false,
    },
    ...overrides,
  } as unknown as EnvironmentThreadShell;
}

describe("deriveCollapsedSidebarSummary", () => {
  it("partitions needsAction, working, active, snoozed, settled, and groups by severity", () => {
    const apiGroup = {
      id: "grp-api",
      name: "Backend API",
      icon: { kind: "lucide" as const, name: "zap", color: "purple" as const },
    };
    const uiGroup = {
      id: "grp-ui",
      name: "UI Polish",
      icon: { kind: "lucide" as const, name: "palette", color: "cyan" as const },
    };

    const threads = [
      makeThread("approval-1", {
        hasPendingApprovals: true,
        group: apiGroup,
      }),
      makeThread("input-1", {
        hasPendingUserInput: true,
        group: uiGroup,
      }),
      makeThread("working-1", {
        runtime: { status: "running" } as EnvironmentThreadShell["runtime"],
        group: apiGroup,
      }),
      makeThread("done-1", {
        latestRun: {
          status: "completed",
          completedAt: "2026-12-24T14:30:00.000Z",
        } as EnvironmentThreadShell["latestRun"],
      }),
      makeThread("snoozed-1", {
        snoozedAt: "2026-12-24T14:00:00.000Z",
        snoozedUntil: "2026-12-25T14:00:00.000Z",
      }),
      makeThread("settled-1", {
        settledOverride: "settled",
        settledAt: "2026-12-23T14:00:00.000Z",
      }),
    ];

    const summary = deriveCollapsedSidebarSummary({
      threads,
      now: NOW,
      localLastVisitedAtById: {},
      activeThreadKey: null,
      unloadedSettledCount: 5,
    });

    expect(summary.needsAction.map((i) => i.thread.id)).toEqual(["approval-1", "input-1"]);
    expect(summary.highestActionSeverity).toBe("critical");
    expect(summary.working.map((i) => i.thread.id)).toEqual(["working-1"]);
    expect(summary.active).toHaveLength(4);
    expect(summary.unreadDoneCount).toBe(1);
    expect(summary.snoozed).toHaveLength(1);
    expect(summary.settled).toHaveLength(1);
    expect(summary.settledTotalCount).toBe(6);
    expect(summary.totalCount).toBe(11);

    expect(summary.groups).toHaveLength(2);
    // Backend API has critical approval + working -> critical wins and sorts first.
    expect(summary.groups[0]?.id).toBe("grp-api");
    expect(summary.groups[0]?.highestSeverity).toBe("critical");
    expect(summary.groups[0]?.workingCount).toBe(1);
    expect(summary.groups[0]?.needsActionCount).toBe(1);

    // UI Polish has attention input.
    expect(summary.groups[1]?.id).toBe("grp-ui");
    expect(summary.groups[1]?.highestSeverity).toBe("attention");
  });

  it("reports attention severity when only questions are pending", () => {
    const summary = deriveCollapsedSidebarSummary({
      threads: [makeThread("q-1", { hasPendingUserInput: true })],
      now: NOW,
      localLastVisitedAtById: {},
      activeThreadKey: null,
    });

    expect(summary.needsAction).toHaveLength(1);
    expect(summary.highestActionSeverity).toBe("attention");
    expect(summary.needsAction[0]?.actionKind).toBe("input");
  });

  it("matches expanded sidebar inbox-return ordering when workingShelfEnabled is true", () => {
    const summary = deriveCollapsedSidebarSummary({
      threads: [
        makeThread("older", {
          createdAt: "2026-12-24T10:00:00.000Z",
          latestRun: {
            status: "completed",
            completedAt: "2026-12-24T11:00:00.000Z",
          } as EnvironmentThreadShell["latestRun"],
        }),
        makeThread("recent-return", {
          createdAt: "2026-12-24T09:00:00.000Z",
          latestRun: {
            status: "completed",
            completedAt: "2026-12-24T14:57:00.000Z",
          } as EnvironmentThreadShell["latestRun"],
        }),
        makeThread("bg-working", {
          createdAt: "2026-12-24T14:00:00.000Z",
          runtime: { status: "running" } as EnvironmentThreadShell["runtime"],
        }),
      ],
      now: NOW,
      localLastVisitedAtById: {},
      activeThreadKey: null,
      workingShelfEnabled: true,
    });

    expect(summary.active.map((i) => i.thread.id)).toEqual(["recent-return", "older"]);
    expect(summary.working.map((i) => i.thread.id)).toEqual(["bg-working"]);
  });
});
