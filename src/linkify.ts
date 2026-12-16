export interface Segment {
  text: string;
  href?: string;
}

const URL_START = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;

function count(text: string, char: string) {
  return text.split(char).length - 1;
}

function trimTrailing(url: string) {
  while (/[.,;:!?'"]$/.test(url) || (url.endsWith(")") && count(url, ")") > count(url, "("))) url = url.slice(0, -1);
  return url;
}

/** Splits note text into plain runs and web links, leaving trailing punctuation and unmatched brackets outside the link. */
export function linkify(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_START)) {
    const url = trimTrailing(match[0]);
    if (match.index > last) segments.push({ text: text.slice(last, match.index) });
    segments.push({ text: url, href: /^www\./i.test(url) ? `https://${url}` : url });
    last = match.index + url.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments;
}
