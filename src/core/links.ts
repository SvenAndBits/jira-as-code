import type { FrontMatter, LinkInfo } from "../types.ts";

/**
 * Link command for creating/updating links
 */
export interface LinkCommand {
  outKey: string;
  inKey: string;
  type: string;
}

/**
 * Map frontmatter field names to link types and directions
 */
const LINK_TYPE_MAP: Record<string, { type: string; reversed: boolean }> = {
  blocks: { type: "Blocks", reversed: false },
  is_blocked_by: { type: "Blocks", reversed: true },
  relates_to: { type: "Relates", reversed: false },
  duplicates: { type: "Duplicates", reversed: false },
  is_duplicated_by: { type: "Duplicates", reversed: true },
};

/**
 * Convert frontmatter link fields to LinkCommand array
 * @param fm FrontMatter object with link fields
 * @param issueKey The source issue key
 * @returns Array of LinkCommand objects
 */
export function frontMatterToLinks(
  fm: FrontMatter,
  issueKey: string,
): LinkCommand[] {
  const links: LinkCommand[] = [];

  for (const [fieldName, config] of Object.entries(LINK_TYPE_MAP)) {
    const values = fm[fieldName];
    if (!Array.isArray(values)) continue;

    for (const targetKey of values) {
      if (config.reversed) {
        links.push({
          outKey: targetKey,
          inKey: issueKey,
          type: config.type,
        });
      } else {
        links.push({
          outKey: issueKey,
          inKey: targetKey,
          type: config.type,
        });
      }
    }
  }

  return links;
}

/**
 * Convert Jira links to frontmatter fields
 * @param links Array of LinkInfo from Jira
 * @param issueKey The issue key to filter by
 * @returns Partial FrontMatter object with link fields
 */
export function linksToFrontMatter(
  links: LinkInfo[],
  issueKey: string,
): Partial<FrontMatter> {
  const result: Partial<FrontMatter> = {};

  for (const link of links) {
    let fieldName: string | undefined;
    let targetKey: string | undefined;

    if (link.type === "Blocks") {
      if (link.outKey === issueKey) {
        fieldName = "blocks";
        targetKey = link.inKey;
      } else if (link.inKey === issueKey) {
        fieldName = "is_blocked_by";
        targetKey = link.outKey;
      }
    } else if (link.type === "Relates") {
      if (link.outKey === issueKey) {
        fieldName = "relates_to";
        targetKey = link.inKey;
      } else if (link.inKey === issueKey) {
        fieldName = "relates_to";
        targetKey = link.outKey;
      }
    } else if (link.type === "Duplicates") {
      if (link.outKey === issueKey) {
        fieldName = "duplicates";
        targetKey = link.inKey;
      } else if (link.inKey === issueKey) {
        fieldName = "is_duplicated_by";
        targetKey = link.outKey;
      }
    }

    if (fieldName && targetKey) {
      if (!Array.isArray(result[fieldName])) {
        result[fieldName] = [];
      }
      (result[fieldName] as string[]).push(targetKey);
    }
  }

  return result;
}

/**
 * Diff local and remote links to identify additions and removals
 * @param local Array of LinkCommand to be created
 * @param remote Array of LinkInfo from Jira
 * @returns Object with toAdd (LinkCommand[]) and toRemove (string[] of link IDs)
 */
export function diffLinks(
  local: LinkCommand[],
  remote: LinkInfo[],
): { toAdd: LinkCommand[]; toRemove: string[] } {
  const toAdd: LinkCommand[] = [];
  const toRemove: string[] = [];

  for (const link of local) {
    const found = remote.some(
      (r) =>
        r.outKey === link.outKey &&
        r.inKey === link.inKey &&
        r.type === link.type,
    );
    if (!found) {
      toAdd.push(link);
    }
  }

  for (const link of remote) {
    const found = local.some(
      (l) =>
        l.outKey === link.outKey &&
        l.inKey === link.inKey &&
        l.type === link.type,
    );
    if (!found) {
      toRemove.push(link.id);
    }
  }

  return { toAdd, toRemove };
}
