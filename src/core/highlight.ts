let hljsPromise: Promise<{
  highlight: (code: string, opts: { language: string }) => { value: string };
}> | null = null;

async function loadHighlighter() {
  if (!hljsPromise) {
    hljsPromise = (async () => {
      const [{ default: hljs }, js, css, json, bash] = await Promise.all([
        import("highlight.js/lib/core"),
        import("highlight.js/lib/languages/javascript"),
        import("highlight.js/lib/languages/css"),
        import("highlight.js/lib/languages/json"),
        import("highlight.js/lib/languages/bash"),
      ]);
      hljs.registerLanguage("javascript", js.default);
      hljs.registerLanguage("css", css.default);
      hljs.registerLanguage("json", json.default);
      hljs.registerLanguage("bash", bash.default);
      return hljs;
    })();
  }
  return hljsPromise;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function highlightCode(
  code: string,
  lang: "javascript" | "css" | "json" | "bash" = "javascript"
): Promise<string> {
  try {
    const hljs = await loadHighlighter();
    return hljs.highlight(code.trim(), { language: lang }).value;
  } catch {
    return escapeHtml(code.trim());
  }
}
