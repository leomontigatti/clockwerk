// WhatsApp sends a text's format in the text itself: `*Total*` is Total in bold.

/** Between asterisks that hold whole words of one line: "2*3*4" has no bold. */
const marked = /(?<![\p{L}\p{N}*])\*(?![\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu;

/** A message's text in the parts WhatsApp shows it in, without the asterisks of what is in bold. */
export function boldParts(text: string) {
  const parts: { text: string; isBold: boolean }[] = [];
  let shown = 0;
  for (const match of text.matchAll(marked)) {
    if (match.index > shown) {
      parts.push({ text: text.slice(shown, match.index), isBold: false });
    }
    parts.push({ text: match[1] ?? "", isBold: true });
    shown = match.index + match[0].length;
  }
  if (shown < text.length) {
    parts.push({ text: text.slice(shown), isBold: false });
  }
  return parts;
}

/** The same text where nothing can be in bold. */
export const withoutMarks = (text: string) => text.replaceAll(marked, "$1");
