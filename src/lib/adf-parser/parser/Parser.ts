/**
 * @file Parser.ts
 * @description Main unified Parser class (forked & trimmed for jira-as-code)
 */

import type { ADFDocument, ConversionOptions } from '../types/index.ts';
import { MarkdownToAdfEngine } from './engines/MarkdownToAdfEngine.ts';
import { AdfToMarkdownEngine } from './engines/AdfToMarkdownEngine.ts';

/**
 * Main parser class – delegates to the two conversion engines.
 */
export class Parser {
    private mdToAdfEngine: MarkdownToAdfEngine;
    private adfToMdEngine: AdfToMarkdownEngine;
    private options: ConversionOptions;

    constructor(options?: ConversionOptions) {
        this.options = options || {};
        this.mdToAdfEngine = new MarkdownToAdfEngine(this.options);
        this.adfToMdEngine = new AdfToMarkdownEngine(this.options);
    }

    /** Convert ADF document to Extended Markdown */
    adfToMarkdown(adf: ADFDocument, options?: ConversionOptions): string {
        if (options && Object.keys(options).length > 0) {
            const merged = { ...this.options, ...options };
            return new AdfToMarkdownEngine(merged).convert(adf);
        }
        return this.adfToMdEngine.convert(adf);
    }

    /** Convert Extended Markdown to ADF document */
    markdownToAdf(markdown: string, options?: ConversionOptions): ADFDocument {
        if (options && Object.keys(options).length > 0) {
            const merged = { ...this.options, ...options };
            return new MarkdownToAdfEngine(merged).convert(markdown);
        }
        return this.mdToAdfEngine.convert(markdown);
    }
}
