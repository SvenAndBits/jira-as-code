import { parseMarkdown } from './markdown.ts';

export interface TempRef {
    fullMatch: string;
    prefix: string;
    number: string;
    expansion: string;
}

export type RefResolutionResult =
    | { status: 'resolved'; ref: TempRef; jiraKey: string; filePath: string }
    | { status: 'no_key'; ref: TempRef; filePath: string }
    | { status: 'not_found'; ref: TempRef }
    | { status: 'ambiguous'; ref: TempRef; matchingFiles: string[] };

/**
 * Scan markdown body for temporary references matching configured prefixes.
 * Temp refs have the format `{prefix}-{number}` (e.g. `b-9`, `f-5`).
 */
export function findTempRefs(
    body: string,
    prefixes: Record<string, string>,
): TempRef[] {
    const keys = Object.keys(prefixes);
    if (keys.length === 0) return [];

    const escaped = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(`\\b(${escaped.join('|')})-(\\d+)\\b`, 'g');

    const refs: TempRef[] = [];
    const seen = new Set<string>();
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(body)) !== null) {
        const fullMatch = match[0];
        if (seen.has(fullMatch)) continue;
        seen.add(fullMatch);

        refs.push({
            fullMatch,
            prefix: match[1],
            number: match[2],
            expansion: prefixes[match[1]],
        });
    }

    return refs;
}

/**
 * Resolve a single temp ref by finding a matching `.md` file in the
 * markdown directory. The file must match `^{expansion}-{number}-`.
 */
export async function resolveRef(
    ref: TempRef,
    markdownDir: string,
): Promise<RefResolutionResult> {
    const filePattern = new RegExp(
        `^${ref.expansion}-${ref.number}-.*\\.md$`,
    );
    const matches: string[] = [];

    async function walkDir(dir: string): Promise<void> {
        for await (const entry of Deno.readDir(dir)) {
            const path = `${dir}/${entry.name}`;
            if (entry.isDirectory) {
                await walkDir(path);
            } else if (entry.isFile && filePattern.test(entry.name)) {
                matches.push(path);
            }
        }
    }

    await walkDir(markdownDir);

    if (matches.length === 0) {
        return { status: 'not_found', ref };
    }

    if (matches.length > 1) {
        return { status: 'ambiguous', ref, matchingFiles: matches };
    }

    const filePath = matches[0];
    const content = await Deno.readTextFile(filePath);
    const { frontMatter } = parseMarkdown(content);

    if (typeof frontMatter.key === 'string' && frontMatter.key.length > 0) {
        return { status: 'resolved', ref, jiraKey: frontMatter.key, filePath };
    }

    return { status: 'no_key', ref, filePath };
}

/**
 * Find all temp refs in the body and resolve them. Returns the body with
 * resolved refs replaced by Jira keys, plus the full list of results.
 */
export async function resolveAllRefs(
    body: string,
    prefixes: Record<string, string>,
    markdownDir: string,
): Promise<{ resolvedBody: string; results: RefResolutionResult[] }> {
    const refs = findTempRefs(body, prefixes);
    if (refs.length === 0) {
        return { resolvedBody: body, results: [] };
    }

    const results: RefResolutionResult[] = [];
    let resolvedBody = body;

    for (const ref of refs) {
        const result = await resolveRef(ref, markdownDir);
        results.push(result);

        if (result.status === 'resolved') {
            resolvedBody = resolvedBody.replaceAll(
                ref.fullMatch,
                result.jiraKey,
            );
        }
    }

    return { resolvedBody, results };
}
