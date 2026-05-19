/**
 * Core type definitions for jac CLI
 */

import { z } from 'zod';

export interface Config {
    jiraHost: string;
    jiraUser: string;
    jiraApiToken: string;
    outputFormat: 'json' | 'yaml' | 'markdown';
}

/**
 * File-based configuration for jac-cli
 * Loaded from .jira-as-code.json
 */
export const FileConfigSchema = z
    .object({
        project: z
            .string()
            .min(1, "Config file must contain a 'project' field"),
        issueType: z
            .string()
            .min(1, "Config file must contain an 'issueType' field"),
        markdownDir: z.preprocess(
            (value) => (value === null ? undefined : value),
            z.string().min(1).optional(),
        ),
        prefixes: z.record(z.string(), z.string()).optional(),
        additionalAttributes: z.record(z.string(), z.unknown()).optional(),
    })
    .strip();

export type FileConfig = z.infer<typeof FileConfigSchema>;

export interface IssueData {
    key: string;
    summary: string;
    description?: string | Record<string, unknown>;
    customFields?: Record<string, unknown>;
}

export interface LinkData {
    sourceKey: string;
    linkType: string;
    targetKey: string;
    description?: string;
}

export interface FrontMatter {
    [key: string]: unknown;
}

/**
 * Result from ACLI command execution
 */
export interface AcliResult {
    code: number;
    stdout: string;
    stderr: string;
}

/**
 * AcliRunner interface for dependency injection pattern
 * Enables testing without real Jira/ACLI calls
 */
export interface AcliRunner {
    runAcli(args: string[]): Promise<AcliResult>;
}

/**
 * Link information returned from ACLI
 */
export interface LinkInfo {
    id: string;
    outKey: string;
    inKey: string;
    type: string;
}

/**
 * Result of diffing two issues to detect field-level changes
 */
export interface DiffResult {
    titleChanged: boolean;
    bodyChanged: boolean;
    linksAdded: string[];
    linksRemoved: string[];
}
