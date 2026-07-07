/**
 * HTML to Markdown transform function
 */
import TurndownService from "turndown";
import type { HtmlToMarkdownParams } from "../types.js";

/**
 * Pure function to transform HTML to Markdown
 * @param htmlContent The HTML string to transform
 * @param params Optional parameters for the transformation
 * @returns Markdown string
 */
export function transformHtmlToMarkdown(
  htmlContent: string,
  params?: HtmlToMarkdownParams,
): string {
  // Initialize Turndown service
  const turndownService = new TurndownService({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    linkStyle: "inlined",
  });

  // Remove scripts and styles
  turndownService.addRule("removeScripts", {
    filter: ["script", "style"],
    replacement: () => "",
  });

  // Configure based on parameters
  if (params?.preserveLinks === false) {
    turndownService.remove("a");
  }
  if (params?.preserveImages === false) {
    turndownService.remove("img");
  }

  // Convert HTML to Markdown
  return turndownService.turndown(htmlContent);
}
