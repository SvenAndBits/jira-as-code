import { Command } from '@cliffy/command';
import { parseMarkdown } from '../../core/markdown.ts';
import { markdownToAdf, adfToMarkdown } from '../../core/adf.ts';

interface ConvertOptions {
    output: string;
}

function detectAdf(content: string): Record<string, unknown> | null {
    try {
        const parsed = JSON.parse(content);
        if (
            typeof parsed === 'object' &&
            parsed !== null &&
            !Array.isArray(parsed) &&
            (parsed as Record<string, unknown>).type === 'doc'
        ) {
            return parsed as Record<string, unknown>;
        }
        return null;
    } catch {
        return null;
    }
}

function markdownBody(content: string): string {
    if (!content.startsWith('---')) {
        return content;
    }
    return parseMarkdown(content).body;
}

export async function executeConvertCommand(
    input: string,
    options: ConvertOptions,
): Promise<void> {
    const content =
        input === '-'
            ? await new Response(Deno.stdin.readable).text()
            : await Deno.readTextFile(input);

    const adf = detectAdf(content);
    const result = adf
        ? adfToMarkdown(adf)
        : JSON.stringify(markdownToAdf(markdownBody(content)), null, 2);

    const output = result.endsWith('\n') ? result : result + '\n';

    if (options.output === '-') {
        try {
            await Deno.stdout.write(new TextEncoder().encode(output));
        } catch (error) {
            if (error instanceof Deno.errors.BrokenPipe) {
                return;
            }
            throw error;
        }
    } else {
        await Deno.writeTextFile(options.output, output);
    }
}

export const convertCommand = new Command()
    .name('convert')
    .description(
        'Convert between markdown and ADF (direction auto-detected from input)',
    )
    .arguments('<input:string>')
    .option('-o, --output <output:string>', 'Output file, or - for stdout', {
        default: '-',
    })
    .action(async (options: ConvertOptions, input: string) => {
        await executeConvertCommand(input, options);
    });
