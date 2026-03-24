import { FileConfigSchema } from '../types.ts';
import type { FileConfig } from '../types.ts';
import { z } from 'zod';

export async function findConfig(startDir: string): Promise<string | null> {
    let currentDir = startDir.replace(/\/$/, '');

    while (true) {
        const configPath = `${currentDir}/.jira-as-code.json`;

        try {
            await Deno.stat(configPath);
            return configPath;
        } catch (error) {
            if (!(error instanceof Deno.errors.NotFound)) {
                throw error;
            }
        }

        const parent = new URL('..', `file://${currentDir}/`).pathname;
        const normalizedParent = parent.replace(/\/$/, '');

        if (normalizedParent === currentDir) {
            return null;
        }

        currentDir = normalizedParent;
    }
}

export async function loadConfig(path: string): Promise<FileConfig> {
    const content = await Deno.readTextFile(path);
    const parsed = JSON.parse(content);

    try {
        return FileConfigSchema.parse(parsed);
    } catch (error) {
        if (error instanceof z.ZodError) {
            const details = error.issues
                .map((issue) => {
                    const path = issue.path.join('.');
                    return path ? `${path}: ${issue.message}` : issue.message;
                })
                .join('; ');
            throw new Error(`Invalid config file ${path}: ${details}`);
        }
        throw error;
    }
}
