import {
    Parser as ExtendedAdfMarkdownParser,
    type ADFDocument,
} from '../lib/adf-parser/index.ts';

const extendedParser = new ExtendedAdfMarkdownParser();

/**
 * Sanitize ADF nodes for Jira compatibility:
 *
 *   1. The `code` mark is exclusive — Jira rejects a text node that carries
 *      `code` together with `strong`, `em`, etc. Strip the other marks.
 *   2. `tableCell` and `tableHeader` must contain at least one block-level
 *      child. The markdown parser emits empty cells (`content: []`) for empty
 *      table cells, which Jira rejects with INVALID_INPUT. Replace empty
 *      content with a single empty paragraph.
 */
function sanitizeForJira(
    node: Record<string, unknown>,
): Record<string, unknown> {
    if (!node || typeof node !== 'object') return node;

    const cleaned = { ...node };

    if (cleaned.type === 'text' && Array.isArray(cleaned.marks)) {
        const marks = cleaned.marks as Array<Record<string, unknown>>;
        const hasCode = marks.some((m) => m.type === 'code');
        if (hasCode && marks.length > 1) {
            cleaned.marks = marks.filter((m) => m.type === 'code');
        }
    }

    if (
        (cleaned.type === 'tableCell' || cleaned.type === 'tableHeader') &&
        Array.isArray(cleaned.content) &&
        cleaned.content.length === 0
    ) {
        cleaned.content = [{ type: 'paragraph', content: [] }];
    }

    // ADF: listItem may only contain paragraph / orderedList / bulletList /
    // codeBlock / mediaSingle. Markdown allows blockquote inside a list item,
    // which Jira rejects with INVALID_INPUT. Unwrap such blockquotes, lifting
    // their children into the listItem.
    if (cleaned.type === 'listItem' && Array.isArray(cleaned.content)) {
        const children = cleaned.content as Record<string, unknown>[];
        const lifted: Record<string, unknown>[] = [];
        for (const child of children) {
            if (child?.type === 'blockquote' && Array.isArray(child.content)) {
                lifted.push(...(child.content as Record<string, unknown>[]));
            } else {
                lifted.push(child);
            }
        }
        cleaned.content = lifted;
    }

    if (Array.isArray(cleaned.content)) {
        cleaned.content = (cleaned.content as Record<string, unknown>[]).map(
            (child) => sanitizeForJira(child),
        );
    }

    return cleaned;
}

export function markdownToAdf(markdown: string): Record<string, unknown> {
    if (!markdown || markdown.trim() === '') {
        return {
            type: 'doc',
            version: 1,
            content: [],
        };
    }

    try {
        const extended = extendedParser.markdownToAdf(markdown);
        if (extended && typeof extended === 'object') {
            const parsed = JSON.parse(
                JSON.stringify(extended),
            ) as Record<string, unknown>;
            return sanitizeForJira(parsed);
        }
        return { type: 'doc', version: 1, content: [] };
    } catch (_e) {
        return {
            type: 'doc',
            version: 1,
            content: [
                {
                    type: 'paragraph',
                    content: [{ type: 'text', text: markdown }],
                },
            ],
        };
    }
}

/**
 * Attributes to strip from ADF nodes before converting to markdown.
 * These are Jira-internal tracking IDs that change on every edit and
 * pollute diffs with meaningless noise.
 */
const NOISY_ATTRS = new Set(['localId']);

/**
 * Recursively strip noisy attributes (e.g. localId) from every ADF node
 * so they don't leak into the markdown representation.
 */
function stripNoisyAttrs(
    node: Record<string, unknown>,
): Record<string, unknown> {
    if (!node || typeof node !== 'object') return node;

    const cleaned = { ...node };

    if (cleaned.attrs && typeof cleaned.attrs === 'object') {
        const attrs = { ...(cleaned.attrs as Record<string, unknown>) };
        for (const key of NOISY_ATTRS) {
            delete attrs[key];
        }
        if (Object.keys(attrs).length === 0) {
            delete cleaned.attrs;
        } else {
            cleaned.attrs = attrs;
        }
    }

    if (Array.isArray(cleaned.content)) {
        cleaned.content = (cleaned.content as Record<string, unknown>[]).map(
            (child) => stripNoisyAttrs(child),
        );
    }

    return cleaned;
}

export function adfToMarkdown(adf: Record<string, unknown>): string {
    if (!adf || typeof adf !== 'object') {
        return '';
    }

    try {
        const maybeDoc = adf as Partial<ADFDocument>;
        if (
            maybeDoc.type === 'doc' &&
            typeof maybeDoc.version === 'number' &&
            Array.isArray(maybeDoc.content)
        ) {
            const sanitized = stripNoisyAttrs(
                maybeDoc as Record<string, unknown>,
            ) as unknown as ADFDocument;
            const extended = extendedParser.adfToMarkdown(sanitized);
            return typeof extended === 'string' ? extended : '';
        }

        return '';
    } catch (_e) {
        return '';
    }
}
