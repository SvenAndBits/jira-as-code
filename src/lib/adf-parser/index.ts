/**
 * @file Entry point for the forked ADF parser
 *
 * Forked from extended-markdown-adf-parser v2.4.0
 * Trimmed to the subset used by jira-as-code, with two bug-fixes:
 *   1. HardBreak no longer emits trailing double-space (prevents blank lines)
 *   2. HTML nodes (e.g. <internalName>) are kept as-is instead of wrapped in [HTML: …]
 */

export { Parser } from './parser/Parser.ts';
export type { ADFDocument, ADFNode } from './types/adf.types.ts';
export type { ConversionOptions, ValidationResult } from './types/index.ts';
