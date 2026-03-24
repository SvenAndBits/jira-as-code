import { extract } from "@std/front-matter/yaml";
import { stringify } from "@std/yaml";
import type { FrontMatter } from "../types.ts";

/**
 * Parses markdown content with YAML frontmatter
 * Returns frontmatter object and body content separately
 */
export function parseMarkdown(
  content: string,
): { frontMatter: FrontMatter; body: string } {
  try {
    const { attrs, body } = extract<FrontMatter>(content);
    return { frontMatter: attrs, body };
  } catch {
    throw new Error(
      "No YAML frontmatter found in markdown. Content must start with --- followed by YAML.",
    );
  }
}

/**
 * Serializes frontmatter and body back into markdown format
 * Produces valid markdown with YAML frontmatter block
 */
export function serializeMarkdown(
  frontMatter: FrontMatter,
  body: string,
): string {
  const yamlString = stringify(frontMatter);
  return `---\n${yamlString}---\n${body}`;
}
