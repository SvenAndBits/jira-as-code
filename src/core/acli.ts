import type { AcliResult, AcliRunner, IssueData, LinkInfo } from '../types.ts';
import {
    AcliLinkResponseSchema,
    AcliIssueResponseSchema,
    AcliEditResponseSchema,
    transformAcliLinks,
} from './schemas.ts';

export class MockAcliRunner implements AcliRunner {
    private response: AcliResult;

    constructor(response: AcliResult) {
        this.response = response;
    }

    runAcli(_args: string[]): Promise<AcliResult> {
        return Promise.resolve(this.response);
    }
}

export class RealAcliRunner implements AcliRunner {
    async runAcli(args: string[]): Promise<AcliResult> {
        const command = new Deno.Command('acli', {
            args,
            stdout: 'piped',
            stderr: 'piped',
        });

        const { code, stdout, stderr } = await command.output();

        return {
            code,
            stdout: new TextDecoder().decode(stdout),
            stderr: new TextDecoder().decode(stderr),
        };
    }
}

const defaultRunner: AcliRunner = new RealAcliRunner();

// Default of jira.text.field.character.limit in Jira Cloud, see
// https://community.atlassian.com/forums/Jira-questions/ADF-Content-Size-Limit-CONTENT-LIMIT-EXCEEDED-Error-for-API/qaq-p/1927321
const JIRA_TEXT_FIELD_LIMIT = 32767;

function isContentLimitError(raw: string): boolean {
    return raw.includes('CONTENT_LIMIT_EXCEEDED');
}

function adfTextLength(node: unknown): number {
    if (Array.isArray(node)) {
        return node.reduce((sum, child) => sum + adfTextLength(child), 0);
    }
    if (typeof node !== 'object' || node === null) {
        return 0;
    }
    const record = node as Record<string, unknown>;
    const own = typeof record.text === 'string' ? record.text.length : 0;
    return own + adfTextLength(record.content);
}

function contentLimitError(
    raw: string,
    description?: Record<string, unknown>,
): Error {
    let sizeInfo = '';
    if (description) {
        const textLength = adfTextLength(description);
        const serializedLength = JSON.stringify(description).length;
        const overage = serializedLength - JIRA_TEXT_FIELD_LIMIT;
        // Jira enforces the limit on the serialized ADF JSON (verified
        // empirically: prose under 32767 chars still gets rejected), so the
        // overage is translated back into prose chars via the expansion ratio.
        const ratio = textLength > 0 ? serializedLength / textLength : 1;
        const trimEstimate = Math.ceil(overage / ratio);
        sizeInfo =
            `The serialized ADF description is ${serializedLength} characters ` +
            `(${textLength} characters of text, ${ratio.toFixed(1)}x JSON overhead)` +
            (overage > 0
                ? ` — ${overage} over the limit; trim roughly ${trimEstimate} characters of text. `
                : '. ');
    }
    return new Error(
        `Jira rejected the description as too large (CONTENT_LIMIT_EXCEEDED). ` +
            `${sizeInfo}Jira Cloud limits fields to ${JIRA_TEXT_FIELD_LIMIT} characters ` +
            `of serialized content (jira.text.field.character.limit). ` +
            `Shorten the story body or split it into separate linked stories.\n` +
            `Original error: ${raw}`,
    );
}

export async function checkAcliAvailable(
    runner: AcliRunner = defaultRunner,
): Promise<boolean> {
    try {
        const result = await runner.runAcli(['--version']);
        return result.code === 0;
    } catch (_error) {
        return false;
    }
}

export async function checkAuthStatus(
    runner: AcliRunner = defaultRunner,
): Promise<{ authenticated: boolean; message?: string }> {
    try {
        const result = await runner.runAcli(['auth', 'status']);

        // Check if authenticated based on success markers
        if (result.stdout.includes('✓ Authenticated')) {
            return { authenticated: true };
        }

        // Check for error markers
        if (
            result.stderr.includes('✗ Error') ||
            result.stderr.includes('unauthorized')
        ) {
            return { authenticated: false, message: result.stderr };
        }

        // Fallback: check exit code
        if (result.code === 0) {
            return { authenticated: true };
        } else {
            return { authenticated: false, message: result.stderr };
        }
    } catch (_error) {
        return { authenticated: false, message: 'Failed to check auth status' };
    }
}

export async function createIssue(
    project: string,
    type: string,
    summary: string,
    description: Record<string, unknown>,
    runner: AcliRunner = defaultRunner,
    additionalAttributes?: Record<string, unknown>,
): Promise<string> {
    const payload: Record<string, unknown> = {
        projectKey: project,
        type,
        summary,
        description,
    };
    if (additionalAttributes && Object.keys(additionalAttributes).length > 0) {
        payload.additionalAttributes = additionalAttributes;
    }
    const tempFile = await Deno.makeTempFile({ suffix: '.json' });

    try {
        await Deno.writeTextFile(tempFile, JSON.stringify(payload));

        const args = ['jira', 'workitem', 'create', '--from-json', tempFile];

        const result = await runner.runAcli(args);

        if (result.code !== 0) {
            if (isContentLimitError(result.stderr + result.stdout)) {
                throw contentLimitError(result.stderr, description);
            }
            throw new Error(result.stderr);
        }

        const match = result.stdout.match(/([A-Z]+-\d+)/);
        if (!match) {
            throw new Error('Failed to extract issue key from output');
        }

        return match[1];
    } finally {
        try {
            await Deno.remove(tempFile);
        } catch {
            // Ignore cleanup errors
        }
    }
}

export async function editIssue(
    key: string,
    summary?: string,
    description?: Record<string, unknown>,
    runner: AcliRunner = defaultRunner,
): Promise<void> {
    const payload: Record<string, unknown> = { issues: [key] };

    if (summary) {
        payload.summary = summary;
    }

    if (description) {
        payload.description = description;
    }

    const tempFile = await Deno.makeTempFile({ suffix: '.json' });

    try {
        await Deno.writeTextFile(tempFile, JSON.stringify(payload));

        const args = [
            'jira',
            'workitem',
            'edit',
            '--from-json',
            tempFile,
            '--yes',
            '--json',
        ];

        const result = await runner.runAcli(args);

        if (result.code !== 0) {
            if (isContentLimitError(result.stderr + result.stdout)) {
                throw contentLimitError(result.stderr, description);
            }
            throw new Error(result.stderr);
        }

        const parsed = AcliEditResponseSchema.parse(JSON.parse(result.stdout));
        const failures = parsed.results.filter((r) => r.status !== 'SUCCESS');
        if (failures.length > 0) {
            const detail = failures
                .map((f) => `${f.id}: ${f.message ?? f.status}`)
                .join('; ');
            if (isContentLimitError(detail)) {
                throw contentLimitError(detail, description);
            }
            throw new Error(`Failed to edit issue(s): ${detail}`);
        }
    } finally {
        try {
            await Deno.remove(tempFile);
        } catch {
            // Ignore cleanup errors
        }
    }
}

export async function getIssue(
    key: string,
    runner: AcliRunner = defaultRunner,
): Promise<IssueData> {
    const args = ['jira', 'workitem', 'view', key, '--json'];

    const result = await runner.runAcli(args);

    if (result.code !== 0) {
        throw new Error(result.stderr);
    }

    return AcliIssueResponseSchema.parse(JSON.parse(result.stdout));
}

export async function createLink(
    outKey: string,
    inKey: string,
    type: string,
    runner: AcliRunner = defaultRunner,
): Promise<void> {
    const args = [
        'jira',
        'workitem',
        'link',
        'create',
        '--out',
        outKey,
        '--in',
        inKey,
        '--type',
        type,
    ];

    const result = await runner.runAcli(args);

    if (result.code !== 0) {
        throw new Error(result.stderr);
    }
}

export async function listLinks(
    key: string,
    runner: AcliRunner = defaultRunner,
): Promise<LinkInfo[]> {
    const args = ['jira', 'workitem', 'link', 'list', '--key', key, '--json'];

    const result = await runner.runAcli(args);

    if (result.code !== 0) {
        throw new Error(result.stderr);
    }

    const parsed = AcliLinkResponseSchema.parse(JSON.parse(result.stdout));
    return transformAcliLinks(parsed, key);
}

export async function deleteLink(
    linkId: string,
    runner: AcliRunner = defaultRunner,
): Promise<void> {
    const args = ['jira', 'workitem', 'link', 'delete', '--id', linkId];

    const result = await runner.runAcli(args);

    if (result.code !== 0) {
        throw new Error(result.stderr);
    }
}
