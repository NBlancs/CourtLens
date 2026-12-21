/**
 * Pure Markdown parser for CourtLens AI chat responses (zero React Native imports
 * so unit tests can import it directly under Node's test runner).
 */

const INLINE_RE =
  /(\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*([^*\s][^*]*)\*)/g;

function stripHtml(line) {
  return String(line || "").replace(/<\/?[A-Za-z][^>]*>/g, "");
}

function parseInline(text) {
  const input = String(text || "");
  const spans = [];
  let last = 0;
  for (const match of input.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > last) {
      spans.push({ kind: "text", text: input.slice(last, index) });
    }
    if (match[2] ?? match[3]) {
      spans.push({ kind: "bold", text: match[2] ?? match[3] });
    } else if (match[4]) {
      spans.push({ kind: "code", text: match[4] });
    } else if (match[5] && match[6]) {
      spans.push({ kind: "link", text: match[5], url: match[6] });
    } else {
      spans.push({ kind: "italic", text: match[7] });
    }
    last = index + match[0].length;
  }
  if (last < input.length) {
    spans.push({ kind: "text", text: input.slice(last) });
  }
  return spans.filter((s) => s.text !== "");
}

function isTableRow(trimmed) {
  return /^\|.*\|$/.test(trimmed) || (trimmed.includes("|") && trimmed.split("|").length >= 3);
}

function isTableSeparator(trimmed) {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed);
}

function splitTableCells(trimmed) {
  const clean = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return clean.split("|").map((c) => c.trim());
}

function parseMarkdown(markdown) {
  if (!markdown) return [];
  const lines = String(markdown).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", spans: parseInline(paragraph.join(" ")) });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = stripHtml(rawLine).replace(/\t/g, "  ");
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      flush();
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      let j = i + 1;
      while (j < lines.length && !lines[j].trim().startsWith("```")) {
        codeLines.push(lines[j]);
        j += 1;
      }
      blocks.push({ kind: "code", lang, text: codeLines.join("\n") });
      i = j;
      continue;
    }

    if (!trimmed) {
      flush();
      continue;
    }

    if (
      i + 1 < lines.length &&
      isTableRow(trimmed) &&
      isTableSeparator(lines[i + 1].trim())
    ) {
      flush();
      const headers = splitTableCells(trimmed);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && isTableRow(lines[j].trim()) && !isTableSeparator(lines[j].trim())) {
        rows.push(splitTableCells(stripHtml(lines[j]).trim()));
        j += 1;
      }
      blocks.push({ kind: "table", headers, rows });
      i = j - 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ kind: "rule" });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({
        kind: "heading",
        level: Math.min(3, heading[1].length),
        spans: parseInline(heading[2]),
      });
      continue;
    }

    const indent = line.length - line.trimStart().length;
    const depth = Math.min(2, Math.floor(indent / 2));
    const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flush();
      blocks.push({ kind: "bullet", depth, spans: parseInline(bullet[1]) });
      continue;
    }

    const numbered = /^(\d{1,3})[.)]\s+(.*)$/.exec(trimmed);
    if (numbered) {
      flush();
      blocks.push({
        kind: "numbered",
        depth,
        number: numbered[1],
        spans: parseInline(numbered[2]),
      });
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote) {
      flush();
      if (quote[1].trim()) {
        blocks.push({ kind: "quote", spans: parseInline(quote[1]) });
      }
      continue;
    }

    paragraph.push(trimmed);
  }

  flush();
  return blocks;
}

module.exports = { parseInline, parseMarkdown };
