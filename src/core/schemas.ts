import { z } from 'zod';
import type { LinkInfo, IssueData } from '../types.ts';

const AcliLinkItemSchema = z
    .object({
        id: z.string(),
        outwardIssueKey: z.string().nullable(),
        inwardIssueKey: z.string().nullable().optional(),
        typeName: z.string(),
    })
    .passthrough();

const AcliLinkResponseSchema = z
    .object({
        issueLinks: z.array(AcliLinkItemSchema).nullable(),
    })
    .passthrough();

// acli 1.3.x returns the Jira REST issue shape (key + fields.*)
const AcliIssueJiraSchema = z
    .object({
        key: z.string(),
        fields: z
            .object({
                summary: z.string(),
                description: z.unknown().optional(),
            })
            .passthrough(),
    })
    .passthrough();

const AcliEditResultSchema = z
    .object({
        status: z.string(),
        message: z.string().optional(),
        id: z.string(),
    })
    .passthrough();

const AcliEditResponseSchema = z
    .object({
        results: z.array(AcliEditResultSchema),
        totalCount: z.number(),
        successCount: z.number(),
    })
    .passthrough();

const AcliIssueResponseSchema = AcliIssueJiraSchema.transform(
    (raw): IssueData => ({
        key: raw.key,
        summary: raw.fields.summary,
        description: raw.fields.description as IssueData['description'],
    }),
);

export function transformAcliLinks(
    response: z.infer<typeof AcliLinkResponseSchema>,
    issueKey: string,
): LinkInfo[] {
    const links = response.issueLinks ?? [];
    return links.map((link: z.infer<typeof AcliLinkItemSchema>) => {
        const inwardIssueKey = link.inwardIssueKey;
        return {
            id: link.id,
            outKey: link.outwardIssueKey ?? issueKey,
            inKey: inwardIssueKey || issueKey,
            type: link.typeName,
        };
    });
}

export {
    AcliLinkResponseSchema,
    AcliIssueResponseSchema,
    AcliEditResponseSchema,
};
