/**
 * Core type definitions for jac CLI
 */

export interface Config {
  jiraHost: string;
  jiraUser: string;
  jiraApiToken: string;
  outputFormat: "json" | "yaml" | "markdown";
}

export interface IssueData {
  key: string;
  summary: string;
  description?: string;
  issueType: string;
  status: string;
  priority?: string;
  assignee?: string;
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
 * AcliRunner interface for dependency injection pattern
 * Enables testing without real Jira/ACLI calls
 */
export interface AcliRunner {
  runAcli(command: string, args?: string[]): Promise<string>;
}
