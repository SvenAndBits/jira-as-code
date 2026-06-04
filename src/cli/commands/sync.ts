import { Command } from '@cliffy/command';
import { confirmPrompt } from '../mod.ts';
import { parseMarkdown, serializeMarkdown } from '../../core/markdown.ts';
import { markdownToAdf, adfToMarkdown } from '../../core/adf.ts';
import { findConfig, loadConfig } from '../../core/config.ts';
import {
    JIRA_TEXT_FIELD_LIMIT,
    checkAuthStatus,
    checkAcliAvailable,
    createIssue,
    editIssue,
    createLink,
    deleteLink,
    getIssue,
    listLinks,
} from '../../core/acli.ts';
import {
    frontMatterToLinks,
    linksToFrontMatter,
    diffLinks,
} from '../../core/links.ts';
import { executeDiffCommand } from './diff.ts';
import { resolveAllRefs } from '../../core/refs.ts';
import { runTask, VerboseStreamingAcliRunner } from '../helpers.ts';
import type { AcliRunner, FrontMatter } from '../../types.ts';

interface SyncOptions {
    yes?: boolean;
    pull?: boolean;
    push?: boolean;
    verbose?: boolean;
}

async function executePush(
    key: string,
    frontMatter: FrontMatter,
    body: string,
    runner: AcliRunner | undefined,
    options: { verbose?: boolean },
): Promise<void> {
    const summary =
        typeof frontMatter.title === 'string' ? frontMatter.title : undefined;

    const adf = await runTask('Convert markdown to ADF', () => {
        return markdownToAdf(body);
    });

    await runTask('Update issue', async () => {
        await editIssue(key, summary, adf, runner);
    });

    const remoteLinks = await runTask('Fetch remote links', async () => {
        return await listLinks(key, runner);
    });

    const { toAdd, toRemove } = await runTask('Diff links', () => {
        const localLinks = frontMatterToLinks(frontMatter, key);
        return diffLinks(localLinks, remoteLinks);
    });

    await runTask(`Remove links (${toRemove.length})`, async () => {
        for (const linkId of toRemove) {
            if (options.verbose) {
                console.error(`[link] delete ${linkId}`);
            }
            await deleteLink(linkId, runner);
        }
    });

    await runTask(`Add links (${toAdd.length})`, async () => {
        for (const cmd of toAdd) {
            if (options.verbose) {
                console.error(
                    `[link] create ${cmd.outKey} -> ${cmd.inKey} (${cmd.type})`,
                );
            }
            await createLink(cmd.outKey, cmd.inKey, cmd.type, runner);
        }
    });

    console.log(`Pushed ${key} to Jira.`);
}

async function executePull(
    key: string,
    frontMatter: FrontMatter,
    filePath: string,
    runner: AcliRunner | undefined,
): Promise<void> {
    const issueData = await runTask('Fetch issue', async () => {
        return await getIssue(key, runner);
    });

    const links = await runTask('Fetch links', async () => {
        return await listLinks(key, runner);
    });

    const markdownBody = issueData.description
        ? adfToMarkdown(issueData.description as Record<string, unknown>)
        : '';

    const linkFields = linksToFrontMatter(links, key);

    const updatedFrontMatter = {
        ...frontMatter,
        key,
        title: issueData.summary,
        ...linkFields,
    };

    const updatedContent = serializeMarkdown(updatedFrontMatter, markdownBody);
    await Deno.writeTextFile(filePath, updatedContent);

    console.log(`Pulled ${key} from Jira.`);
}

export async function syncAction(
    options: SyncOptions,
    file: string,
    runner?: AcliRunner,
): Promise<void> {
    const effectiveRunner =
        runner ??
        (options.verbose ? new VerboseStreamingAcliRunner() : undefined);

    // Phase 0: Preflight checks
    await runTask('Check auth status', async () => {
        const authStatus = await checkAuthStatus(effectiveRunner);
        if (!authStatus.authenticated) {
            throw new Error(
                "Not authenticated. Run 'acli auth login' to authenticate.",
            );
        }
    });

    await runTask('Check ACLI availability', async () => {
        const available = await checkAcliAvailable(effectiveRunner);
        if (!available) {
            throw new Error('ACLI not available');
        }
    });

    const resolvedFile = await Deno.realPath(file);
    const lastSlash = resolvedFile.lastIndexOf('/');
    const fileDir =
        lastSlash === -1 ? '.' : resolvedFile.substring(0, lastSlash);

    const configPath = await runTask('Find config', async () => {
        const path = await findConfig(fileDir);
        if (!path) {
            throw new Error('Config file not found');
        }
        return path;
    });

    const config = await runTask('Load config', async () => {
        return await loadConfig(configPath);
    });

    // Phase 1: Parse local file
    const content = await Deno.readTextFile(resolvedFile);
    const { frontMatter, body: rawBody } = parseMarkdown(content);
    const key = frontMatter.key;

    // Phase 1.5: Resolve temporary references (push only)
    let body = rawBody;
    const direction = options.pull ? 'pull' : 'push';

    if (
        direction === 'push' &&
        config.prefixes &&
        Object.keys(config.prefixes).length > 0
    ) {
        const configDir = configPath.substring(
            0,
            configPath.lastIndexOf('/'),
        );
        const markdownDir = config.markdownDir
            ? `${configDir}/${config.markdownDir}`
            : fileDir;

        const { resolvedBody, results } = await resolveAllRefs(
            rawBody,
            config.prefixes,
            markdownDir,
        );

        const ambiguous = results.filter((r) => r.status === 'ambiguous');
        if (ambiguous.length > 0) {
            for (const r of ambiguous) {
                if (r.status === 'ambiguous') {
                    console.error(
                        `Error: '${r.ref.fullMatch}' is ambiguous — matches: ${r.matchingFiles.join(', ')}`,
                    );
                }
            }
            throw new Error('Ambiguous temporary references. Aborting.');
        }

        const warnings = results.filter(
            (r) => r.status === 'no_key' || r.status === 'not_found',
        );

        if (warnings.length > 0) {
            for (const w of warnings) {
                if (w.status === 'not_found') {
                    console.warn(
                        `Warning: '${w.ref.fullMatch}' — no file matching '${w.ref.expansion}-${w.ref.number}-*' found`,
                    );
                } else if (w.status === 'no_key') {
                    console.warn(
                        `Warning: '${w.ref.fullMatch}' — file '${w.filePath}' has no Jira key yet`,
                    );
                }
            }

            const proceed =
                options.yes ||
                (await confirmPrompt(
                    'Some references could not be resolved. Push anyway?',
                ));
            if (!proceed) {
                console.log('Aborted.');
                return;
            }
        }

        const resolved = results.filter((r) => r.status === 'resolved');
        if (resolved.length > 0) {
            body = resolvedBody;
            const updatedContent = serializeMarkdown(frontMatter, body);
            await Deno.writeTextFile(resolvedFile, updatedContent);
            console.log(
                `Resolved ${resolved.length} temporary reference(s).`,
            );
        }
    }

    // Phase 1.6: Fail fast when the body cannot fit Jira's text field limit.
    // The markdown body length closely tracks what Jira measures (formatted
    // text incl. markup), but undershoots slightly: a 32654-char body was
    // rejected. The margin absorbs that markup-accounting difference.
    const effectiveLimit = JIRA_TEXT_FIELD_LIMIT - 1024;
    if (direction === 'push' && body.length > effectiveLimit) {
        throw new Error(
            `Story body is ${body.length} characters; Jira limits ` +
                `descriptions to ${JIRA_TEXT_FIELD_LIMIT} characters of ` +
                `formatted text, which markdown bodies above ` +
                `${effectiveLimit} characters are likely to exceed. ` +
                `Trim at least ${body.length - effectiveLimit} characters ` +
                `or split the story.`,
        );
    }

    // Phase 2: Create if no key exists
    if (!key || typeof key !== 'string') {
        const proceed =
            options.yes ||
            (await confirmPrompt('No Jira key found. Create a new issue?'));
        if (!proceed) {
            console.log('Aborted.');
            return;
        }

        const adf = markdownToAdf(body);
        const title = (frontMatter.title as string) || 'Untitled';
        const fmAttrs =
            frontMatter.additionalAttributes &&
            typeof frontMatter.additionalAttributes === 'object' &&
            !Array.isArray(frontMatter.additionalAttributes)
                ? (frontMatter.additionalAttributes as Record<string, unknown>)
                : {};
        const additionalAttributes = {
            ...(config.additionalAttributes ?? {}),
            ...fmAttrs,
        };
        const issueKey = await runTask('Create issue', async () => {
            return await createIssue(
                config.project,
                config.issueType,
                title,
                adf,
                effectiveRunner,
                additionalAttributes,
            );
        });

        const links = frontMatterToLinks(frontMatter, issueKey);
        for (const link of links) {
            await createLink(
                link.outKey,
                link.inKey,
                link.type,
                effectiveRunner,
            );
        }

        frontMatter.key = issueKey;
        const updatedContent = serializeMarkdown(frontMatter, body);
        await Deno.writeTextFile(file, updatedContent);

        console.log(`Created issue ${issueKey}`);
        return;
    }

    // Phase 3: Compute and display diff
    const truth: 'local' | 'remote' = direction === 'push' ? 'remote' : 'local';

    if (!options.yes) {
        const { exitCode } = await executeDiffCommand(file, {
            truth,
            runner: effectiveRunner,
        });
        if (exitCode === 0) {
            console.log('Already in sync. Nothing to do.');
            return;
        }
    }

    // Phase 4: Confirm action
    const verb =
        direction === 'push'
            ? 'Push changes to Jira?'
            : 'Pull changes from Jira (overwrite local)?';
    const proceed = options.yes || (await confirmPrompt(verb));
    if (!proceed) {
        console.log('Aborted by user.');
        return;
    }

    // Phase 5: Execute sync
    if (direction === 'push') {
        await executePush(key, frontMatter, body, effectiveRunner, options);
    } else {
        await executePull(key, frontMatter, resolvedFile, effectiveRunner);
    }
}

export const syncCommand = new Command()
    .name('sync')
    .description('Sync a markdown file with Jira (create, push, or pull)')
    .arguments('<file:string>')
    .option('--pull', 'Pull changes from Jira (remote is truth)', {
        default: false,
    })
    .option('--push', 'Push changes to Jira (local is truth, default)', {
        default: false,
    })
    .option('-v, --verbose', 'Stream acli stdout/stderr', { default: false })
    .action(
        async (
            options: {
                yes?: boolean;
                pull?: boolean;
                push?: boolean;
                verbose?: boolean;
            },
            file: string,
        ) => {
            if (options.pull && options.push) {
                console.error('Cannot specify both --pull and --push.');
                Deno.exit(2);
            }
            await syncAction(options, file);
        },
    );
