import type { AcliResult, AcliRunner } from '../types.ts';

function logTaskStart(name: string): void {
    console.error(`[start] ${name}`);
}

function logTaskOk(name: string): void {
    console.error(`[ok] ${name}`);
}

function logTaskFail(name: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[fail] ${name}: ${message}`);
}

export async function runTask<T>(
    name: string,
    fn: () => T | Promise<T>,
): Promise<T> {
    logTaskStart(name);
    try {
        const result = await fn();
        logTaskOk(name);
        return result;
    } catch (error) {
        logTaskFail(name, error);
        throw error;
    }
}

async function readStream(
    stream: ReadableStream<Uint8Array> | null,
    writer: WritableStreamDefaultWriter<Uint8Array> | null,
): Promise<string> {
    if (!stream) return '';

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let output = '';

    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!value) continue;
            output += decoder.decode(value, { stream: true });
            if (writer) {
                await writer.write(value);
            }
        }
    } finally {
        reader.releaseLock();
    }

    output += decoder.decode();
    return output;
}

export class VerboseStreamingAcliRunner implements AcliRunner {
    async runAcli(args: string[]): Promise<AcliResult> {
        console.error(`acli ${args.join(' ')}`);

        const command = new Deno.Command('acli', {
            args,
            stdout: 'piped',
            stderr: 'piped',
        });

        const child = command.spawn();
        const stdoutWriter = Deno.stdout.writable.getWriter();
        const stderrWriter = Deno.stderr.writable.getWriter();

        try {
            const [stdout, stderr, status] = await Promise.all([
                readStream(child.stdout, stdoutWriter),
                readStream(child.stderr, stderrWriter),
                child.status,
            ]);

            return {
                code: status.code,
                stdout,
                stderr,
            };
        } finally {
            stdoutWriter.releaseLock();
            stderrWriter.releaseLock();
        }
    }
}
