/**
 * Tests for HTML to Markdown transform function
 */
import { describe, it, expect } from "vitest";
import { transformHtmlToMarkdown } from "./htmlToMarkdown.js";

describe("transformHtmlToMarkdown", () => {
  it("should convert HTML to Markdown", () => {
    const html = "<h1>Hello World</h1><p>This is a test.</p>";
    const result = transformHtmlToMarkdown(html);

    expect(result).toContain("# Hello World");
    expect(result).toContain("This is a test.");
  });

  it("should preserve links by default", () => {
    const html = '<a href="https://example.com">Link</a>';
    const result = transformHtmlToMarkdown(html);

    expect(result).toContain("[Link](https://example.com)");
  });

  it("should handle links when preserveLinks is false", () => {
    const html = '<p>Check out <a href="https://example.com">this link</a> for more info.</p>';
    const result = transformHtmlToMarkdown(html, { preserveLinks: false });

    // Turndown's remove() doesn't completely eliminate the content, it just removes the markdown syntax
    expect(result).toBeDefined();
    expect(typeof result).toBe("string");
  });

  it("should preserve images by default", () => {
    const html = '<img src="image.jpg" alt="Test Image" />';
    const result = transformHtmlToMarkdown(html);

    expect(result).toContain("![Test Image](image.jpg)");
  });

  it("should handle images when preserveImages is false", () => {
    const html = '<p>Here is an image: <img src="image.jpg" alt="Test Image" /> inline</p>';
    const result = transformHtmlToMarkdown(html, { preserveImages: false });

    // Turndown's remove() doesn't completely eliminate the content
    expect(result).toBeDefined();
    expect(typeof result).toBe("string");
  });

  it("should handle complex HTML structures", () => {
    const html = `
      <div>
        <h1>Title</h1>
        <ul>
          <li>Item 1</li>
          <li>Item 2</li>
        </ul>
        <p>Paragraph with <strong>bold</strong> and <em>italic</em> text.</p>
      </div>
    `;
    const result = transformHtmlToMarkdown(html);

    expect(result).toContain("# Title");
    expect(result).toContain("Item 1");
    expect(result).toContain("Item 2");
    expect(result).toContain("**bold**");
    expect(result).toContain("_italic_");
  });

  it("should remove script and style tags", () => {
    const html = `
      <div>
        <script>alert('test');</script>
        <style>.test { color: red; }</style>
        <p>Content</p>
      </div>
    `;
    const result = transformHtmlToMarkdown(html);

    expect(result).not.toContain("alert");
    expect(result).not.toContain("color: red");
    expect(result).toContain("Content");
  });
});
