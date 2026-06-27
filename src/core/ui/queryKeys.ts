export const figOpsQueryKeys = {
  settings: {
    active: ["settings", "active"] as const,
    diagnostics: (target: string) => ["settings", "diagnostics", target] as const,
    panel: ["settings", "panel"] as const
  },
  task: {
    outbox: ["task", "outbox"] as const,
    auditTimeline: (fileKey: string) => ["task", "auditTimeline", fileKey] as const,
    linkedTask: (selectedNodeId: string) => ["task", "linkedTask", selectedNodeId] as const,
    panel: (itemId: string) => ["task", "panel", itemId] as const,
    trackedItem: (itemId: string) => ["task", "trackedItem", itemId] as const,
    developmentFeed: (itemId: string) => ["task", "developmentFeed", itemId] as const,
    sprintCoverage: (sprintName: string) => ["task", "sprintCoverage", sprintName] as const
  },
  visualQa: {
    baselineSummary: ["visualQa", "baselineSummary"] as const,
    overlay: ["visualQa", "overlay"] as const
  },
  implementationIntake: {
    comparison: (sourceKind: string, sourceFingerprint: string) =>
      ["implementationIntake", "comparison", sourceKind, sourceFingerprint] as const,
    workbench: (sourceKind: string, sourceFingerprint: string) =>
      ["implementationIntake", "workbench", sourceKind, sourceFingerprint] as const
  },
  codegen: {
    selection: ["codegen", "selection"] as const,
    handoffPreparation: (framework: string) => ["codegen", "handoffPreparation", framework] as const
  }
};
