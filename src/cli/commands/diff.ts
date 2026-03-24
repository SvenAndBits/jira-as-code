/**
 * Diff command - Show differences between local and Jira
 */

import { Command } from '@cliffy/command';
import { parseMarkdown, serializeMarkdown } from '../../core/markdown.ts';
import { adfToMarkdown } from '../../core/adf.ts';
import prettier from 'prettier';
import {
    checkAuthStatus,
    checkAcliAvailable,
    getIssue,
    listLinks,
} from '../../core/acli.ts';
import { linksToFrontMatter } from '../../core/links.ts';
import type { AcliRunner, FrontMatter, IssueData } from '../../types.ts';

const LINK_FRONTMATTER_FIELDS = [
    'blocks',
    'is_blocked_by',
    'relates_to',
    'duplicates',
    'is_duplicated_by',
] as const;

function normalizeLinkFrontMatterFields(
    fields: Partial<FrontMatter>,
): Partial<FrontMatter> {
    const out: Partial<FrontMatter> = {};

    for (const field of LINK_FRONTMATTER_FIELDS) {
        const value = fields[field];
        if (!Array.isArray(value)) continue;

        const items = value.filter((v): v is string => typeof v === 'string');
        items.sort();

        if (items.length > 0) {
            out[field] = items;
        }
    }

    return out;
}

function renderIssueDescriptionToMarkdown(
    description: IssueData['description'],
): string {
    if (!description) return '';

    if (typeof description === 'string') {
        try {
            const parsed = JSON.parse(description) as Record<string, unknown>;
            return adfToMarkdown(parsed);
        } catch {
            // Jira description might already be plain text/markdown in some cases.
            return description;
        }
    }

    return adfToMarkdown(description as Record<string, unknown>);
}

async function checkDifftAvailable(): Promise<boolean> {
    try {
        const command = new Deno.Command('difft', {
            args: ['--version'],
            stdout: 'piped',
            stderr: 'piped',
        });
        const { code } = await command.output();
        return code === 0;
    } catch {
        return false;
    }
}

async function formatMarkdownForDiff(markdown: string): Promise<string> {
    try {
        return await prettier.format(markdown, { parser: 'markdown' });
    } catch {
        return markdown;
    }
}

export async function executeDiffCommand(
    file: string,
    options?: { truth?: 'local' | 'remote'; runner?: AcliRunner },
): Promise<{ exitCode: number }> {
    const truth = options?.truth ?? 'local';
    const runner = options?.runner;
    const resolvedFile = await Deno.realPath(file);
    const content = await Deno.readTextFile(resolvedFile);

    const { frontMatter, body } = parseMarkdown(content);

    const key = frontMatter.key as string | undefined;
    if (!key) {
        throw new Error('No key found in frontmatter');
    }

    const authStatus = await checkAuthStatus(runner);
    if (!authStatus.authenticated) {
        throw new Error(
            "Not authenticated. Run 'acli auth login' to authenticate.",
        );
    }

    const available = await checkAcliAvailable(runner);
    if (!available) {
        throw new Error('ACLI not available');
    }

    const remoteIssue = await getIssue(key, runner);

    const remoteLinks = await listLinks(key, runner);

    const remoteMarkdownBody = renderIssueDescriptionToMarkdown(
        remoteIssue.description,
    );
    const remoteLinkFields = normalizeLinkFrontMatterFields(
        linksToFrontMatter(remoteLinks, key),
    );

    const remoteFrontMatter: FrontMatter = {
        key,
        title: remoteIssue.summary,
        ...remoteLinkFields,
    };

    const remoteContent = serializeMarkdown(
        remoteFrontMatter,
        remoteMarkdownBody,
    );

    const localLinkFields = normalizeLinkFrontMatterFields(frontMatter);
    const localFrontMatterCanonical: FrontMatter = {
        key,
        title: frontMatter.title as string,
        ...localLinkFields,
    };
    const localContentCanonical = serializeMarkdown(
        localFrontMatterCanonical,
        body,
    );

    const remoteContentFormatted = await formatMarkdownForDiff(remoteContent);
    const localContentFormatted = await formatMarkdownForDiff(
        localContentCanonical,
    );

    if (remoteContentFormatted === localContentFormatted) {
        console.log('Local and remote story are identical.');
        return { exitCode: 0 };
    }

    const difftAvailable = await checkDifftAvailable();
    if (!difftAvailable) {
        throw new Error(
            'difftastic not installed. Install `difft` and try again.',
        );
    }

    if (!Deno.stdin.isTerminal() || !Deno.stdout.isTerminal()) {
        throw new Error('difftastic requires a TTY (interactive terminal).');
    }

    const tempLocalFile = await Deno.makeTempFile({ suffix: '.md' });
    const tempRemoteFile = await Deno.makeTempFile({ suffix: '.md' });
    let cleanedUp = false;
    const cleanup = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        try {
            Deno.removeSync(tempLocalFile);
        } catch {
            // Ignore cleanup errors
        }
        try {
            Deno.removeSync(tempRemoteFile);
        } catch {
            // Ignore cleanup errors
        }
    };

    try {
        await Deno.writeTextFile(tempLocalFile, localContentFormatted);
        await Deno.writeTextFile(tempRemoteFile, remoteContentFormatted);

        const [leftFile, rightFile] =
            truth === 'local'
                ? [tempLocalFile, tempRemoteFile]
                : [tempRemoteFile, tempLocalFile];

        const command = new Deno.Command('difft', {
            args: [leftFile, rightFile],
            stdin: 'inherit',
            stdout: 'inherit',
            stderr: 'inherit',
        });

        const child = command.spawn();
        const { code } = await child.status;

        if (code === 0 || code === 1) {
            return { exitCode: 1 };
        }

        throw new Error(`difft exited with code ${code}`);
    } finally {
        cleanup();
    }
}

export const diffCommand = new Command()
    .name('diff')
    .description('Show differences between local and Jira')
    .option(
        '-t, --truth <truth:string>',
        'Which side is the original: "local" or "remote"',
        { default: 'local' },
    )
    .arguments('<file:string>')
    .action(async (options: { truth: string }, file: string) => {
        if (options.truth !== 'local' && options.truth !== 'remote') {
            console.error(
                `Invalid --truth value: "${options.truth}". Must be "local" or "remote".`,
            );
            Deno.exit(2);
        }
        const { exitCode } = await executeDiffCommand(file, {
            truth: options.truth,
        });
        Deno.exit(exitCode);
    });
