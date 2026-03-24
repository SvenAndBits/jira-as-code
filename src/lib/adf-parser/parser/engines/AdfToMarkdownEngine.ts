/**
 * @file AdfToMarkdownEngine.ts
 * @description Core engine for converting ADF to Markdown - uses ConverterRegistry
 */

import type {
    ADFDocument,
    ADFNode,
    ConversionOptions,
} from '../../types/index.ts';
import type { ConversionContext } from '../types.ts';
import { ConverterRegistry } from '../ConverterRegistry.ts';

// Import node converters
import { ParagraphConverter } from '../adf-to-markdown/nodes/ParagraphConverter.ts';
import { TextConverter } from '../adf-to-markdown/nodes/TextConverter.ts';
import { HeadingConverter } from '../adf-to-markdown/nodes/HeadingConverter.ts';
import { PanelConverter } from '../adf-to-markdown/nodes/PanelConverter.ts';
import { CodeBlockConverter } from '../adf-to-markdown/nodes/CodeBlockConverter.ts';
import { BulletListConverter } from '../adf-to-markdown/nodes/BulletListConverter.ts';
import { OrderedListConverter } from '../adf-to-markdown/nodes/OrderedListConverter.ts';
import { ListItemConverter } from '../adf-to-markdown/nodes/ListItemConverter.ts';
import { MediaConverter } from '../adf-to-markdown/nodes/MediaConverter.ts';
import { MediaSingleConverter } from '../adf-to-markdown/nodes/MediaSingleConverter.ts';
import { TableConverter } from '../adf-to-markdown/nodes/TableConverter.ts';
import { TableRowConverter } from '../adf-to-markdown/nodes/TableRowConverter.ts';
import { TableHeaderConverter } from '../adf-to-markdown/nodes/TableHeaderConverter.ts';
import { TableCellConverter } from '../adf-to-markdown/nodes/TableCellConverter.ts';
import {
    ExpandConverter,
    NestedExpandConverter,
} from '../adf-to-markdown/nodes/ExpandConverter.ts';
import { BlockquoteConverter } from '../adf-to-markdown/nodes/BlockquoteConverter.ts';
import { RuleConverter } from '../adf-to-markdown/nodes/RuleConverter.ts';
import { HardBreakConverter } from '../adf-to-markdown/nodes/HardBreakConverter.ts';
import { MentionConverter } from '../adf-to-markdown/nodes/MentionConverter.ts';
import { DateConverter } from '../adf-to-markdown/nodes/DateConverter.ts';
import { EmojiConverter } from '../adf-to-markdown/nodes/EmojiConverter.ts';
import { StatusConverter } from '../adf-to-markdown/nodes/StatusConverter.ts';
import { InlineCardConverter } from '../adf-to-markdown/nodes/InlineCardConverter.ts';
import { MediaGroupConverter } from '../adf-to-markdown/nodes/MediaGroupConverter.ts';
import { DocConverter } from '../adf-to-markdown/nodes/DocConverter.ts';

// Import mark converters
import { StrongConverter } from '../adf-to-markdown/marks/StrongConverter.ts';
import { EmConverter } from '../adf-to-markdown/marks/EmConverter.ts';
import { CodeConverter } from '../adf-to-markdown/marks/CodeConverter.ts';
import { LinkConverter } from '../adf-to-markdown/marks/LinkConverter.ts';
import { StrikeConverter } from '../adf-to-markdown/marks/StrikeConverter.ts';
import { UnderlineConverter } from '../adf-to-markdown/marks/UnderlineConverter.ts';
import { TextColorConverter } from '../adf-to-markdown/marks/TextColorConverter.ts';
import { BackgroundColorConverter } from '../adf-to-markdown/marks/BackgroundColorConverter.ts';
import { SubsupConverter } from '../adf-to-markdown/marks/SubsupConverter.ts';

/**
 * Core engine for ADF to Markdown conversion
 * Uses the proven ConverterRegistry approach
 */
export class AdfToMarkdownEngine {
    private registry: ConverterRegistry;
    private options: Required<ConversionOptions>;

    constructor(options: ConversionOptions = {}) {
        this.options = {
            strict: false,
            gfm: true,
            frontmatter: true,
            enableAdfExtensions: true,
            maxDepth: 5,
            enableLogging: false,
            preserveWhitespace: false,
            validateInput: false,
            preserveUnknownNodes: true,
            maxRetries: 3,
            retryDelay: 100,
            fallbackStrategy: 'best-effort',
            ...options,
        } as Required<ConversionOptions>;

        this.registry = new ConverterRegistry();
        this.registerConverters();
    }

    /**
     * Convert ADF document to markdown
     */
    convert(adf: ADFDocument): string {
        if (!adf || typeof adf !== 'object') {
            if (this.options.strict) {
                throw new Error(
                    'Invalid ADF document: must be a non-null object',
                );
            }
            return '';
        }

        if (adf.type !== 'doc') {
            if (this.options.strict) {
                throw new Error(
                    'Invalid ADF document: root node must be of type "doc"',
                );
            }
            // Graceful fallback: try to convert anyway
        }

        try {
            // Convert using registered converters
            return this.convertAdfToMarkdown(adf);
        } catch (error) {
            if (this.options.strict) {
                throw error;
            }

            if (this.options.enableLogging) {
                console.warn(
                    'ADF to Markdown conversion failed, returning empty string:',
                    error,
                );
            }

            return '';
        }
    }

    /**
     * Get conversion statistics
     */
    getStats(adf: ADFDocument): {
        nodeCount: number;
        hasAdfExtensions: boolean;
        hasGfmFeatures: boolean;
        complexity: 'simple' | 'moderate' | 'complex';
        supportedTypes: string[];
        unsupportedTypes: string[];
    } {
        const stats = {
            nodeCount: 0,
            hasAdfExtensions: false,
            hasGfmFeatures: false,
            supportedTypes: new Set<string>(),
            unsupportedTypes: new Set<string>(),
        };

        const visit = (node: ADFNode) => {
            stats.nodeCount++;

            // Check if converter exists for this node type
            try {
                this.registry.getNodeConverter(node.type);
                stats.supportedTypes.add(node.type);
            } catch {
                stats.unsupportedTypes.add(node.type);
            }

            // Check for ADF extensions
            if (
                [
                    'panel',
                    'expand',
                    'mediaSingle',
                    'mediaGroup',
                    'mention',
                    'emoji',
                    'date',
                    'status',
                ].includes(node.type)
            ) {
                stats.hasAdfExtensions = true;
            }

            // Check for GFM features
            if (
                ['table', 'tableRow', 'tableHeader', 'tableCell'].includes(
                    node.type,
                )
            ) {
                stats.hasGfmFeatures = true;
            }

            if (node.content && Array.isArray(node.content)) {
                node.content.forEach(visit);
            }
        };

        if (adf.content) {
            adf.content.forEach(visit);
        }

        const complexity =
            stats.nodeCount < 10
                ? 'simple'
                : stats.nodeCount < 50
                  ? 'moderate'
                  : 'complex';

        return {
            nodeCount: stats.nodeCount,
            hasAdfExtensions: stats.hasAdfExtensions,
            hasGfmFeatures: stats.hasGfmFeatures,
            complexity,
            supportedTypes: Array.from(stats.supportedTypes),
            unsupportedTypes: Array.from(stats.unsupportedTypes),
        };
    }

    /**
     * Register all node and mark converters
     */
    private registerConverters(): void {
        // Register node converters
        this.registry.registerNodes([
            new ParagraphConverter(),
            new TextConverter(),
            new HeadingConverter(),
            new PanelConverter(),
            new CodeBlockConverter(),
            new BulletListConverter(),
            new OrderedListConverter(),
            new ListItemConverter(),
            new MediaConverter(),
            new MediaSingleConverter(),
            new TableConverter(),
            new TableRowConverter(),
            new TableHeaderConverter(),
            new TableCellConverter(),
            new ExpandConverter(),
            new NestedExpandConverter(),
            new BlockquoteConverter(),
            new RuleConverter(),
            new HardBreakConverter(),
            new MentionConverter(),
            new DateConverter(),
            new EmojiConverter(),
            new StatusConverter(),
            new InlineCardConverter(),
            new MediaGroupConverter(),
            new DocConverter(),
        ]);

        // Register mark converters
        this.registry.registerMarks([
            new StrongConverter(),
            new EmConverter(),
            new CodeConverter(),
            new LinkConverter(),
            new StrikeConverter(),
            new UnderlineConverter(),
            new TextColorConverter(),
            new BackgroundColorConverter(),
            new SubsupConverter(),
        ]);
    }

    /**
     * Core ADF to markdown conversion logic
     */
    private convertAdfToMarkdown(adf: ADFDocument): string {
        const context: ConversionContext = {
            convertChildren: (nodes: ADFNode[]) => {
                if (!Array.isArray(nodes)) return '';
                return nodes
                    .map((node) => {
                        try {
                            const converter = this.registry.getNodeConverter(
                                node.type,
                            );
                            return converter.toMarkdown(node, context);
                        } catch (error: unknown) {
                            // Graceful degradation for unknown node types
                            if (this.options.enableLogging) {
                                console.warn(
                                    `Failed to convert node type "${node.type}":`,
                                    error,
                                );
                            }
                            return this.options.preserveUnknownNodes
                                ? `<!-- Unknown node: ${node.type} -->`
                                : '';
                        }
                    })
                    .join('');
            },
            depth: 0,
            options: {
                ...this.options,
                registry: this.registry,
            },
        };

        // Handle missing or invalid content array
        if (!adf.content || !Array.isArray(adf.content)) {
            return '';
        }

        // For the top-level document, we need to join block elements with double newlines
        const content = adf.content
            .map((node) => {
                try {
                    const converter = this.registry.getNodeConverter(node.type);
                    return converter.toMarkdown(node, context);
                } catch (error: unknown) {
                    // Graceful degradation for unknown node types
                    if (this.options.enableLogging) {
                        console.warn(
                            `Failed to convert node type "${node.type}":`,
                            error,
                        );
                    }
                    return this.options.preserveUnknownNodes
                        ? `<!-- Unknown node: ${node.type} -->`
                        : '';
                }
            })
            .filter((content) => content.length > 0)
            .join('\n\n');

        // Normalize excessive newlines (e.g. from trailing hardBreaks)
        return content.replace(/\n{3,}/g, '\n\n');
    }
}
