import type { IssueData, DiffResult } from "../types.ts";

export function diffIssues(
  local: IssueData,
  remote: IssueData,
  linksAdded: string[] = [],
  linksRemoved: string[] = [],
): DiffResult {
  return {
    titleChanged: local.summary !== remote.summary,
    bodyChanged: (local.description ?? "") !== (remote.description ?? ""),
    linksAdded,
    linksRemoved,
  };
}

export function formatDiff(diff: DiffResult): string {
  const changes: string[] = [];

  if (diff.titleChanged) {
    changes.push("- title changed");
  }

  if (diff.bodyChanged) {
    changes.push("- description changed");
  }

  if (diff.linksAdded.length > 0) {
    changes.push(`- links added: ${diff.linksAdded.join(", ")}`);
  }

  if (diff.linksRemoved.length > 0) {
    changes.push(`- links removed: ${diff.linksRemoved.join(", ")}`);
  }

  if (changes.length === 0) {
    return "No changes detected";
  }

  return "Changes detected:\n" + changes.join("\n");
}
