import { Marked } from "marked";

// Markdown to plain HTML for web pages (the public changelog), styled by the page's own CSS
// rather than inline like emails. Raw HTML in the markdown is dropped, and links open in a
// new tab.

const md = new Marked({ gfm: true, breaks: false });

md.use({
  renderer: {
    html() {
      return "";
    },
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      const safe = /^(https?:|mailto:|\/|#)/i.test(href) ? href.replace(/"/g, "&quot;") : "#";
      return `<a href="${safe}" target="_blank" rel="noreferrer">${text}</a>`;
    },
  },
});

export function markdownToPageHtml(source: string): string {
  return md.parse(source, { async: false }) as string;
}
