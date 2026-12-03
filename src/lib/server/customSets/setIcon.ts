/**
 * Custom set symbols. Set icons are rendered inline with
 * dangerouslySetInnerHTML (src/components/SetSvg.tsx) and custom sets are
 * visible to every user, so uploaded SVGs are checked strictly: anything that
 * could script, embed, or load external content is rejected rather than
 * "cleaned".
 */

const FORBIDDEN: Array<[RegExp, string]> = [
  [/<\s*script/i, "scripts"],
  [/<\s*foreignObject/i, "foreignObject"],
  [/<\s*(iframe|object|embed|audio|video|image|use)\b/i, "embedded or linked content"],
  [/\son[a-z]+\s*=/i, "event handlers"],
  [/javascript:/i, "javascript: URLs"],
  [/<!ENTITY/i, "XML entities"],
  [/(?:xlink:)?href\s*=\s*["'](?!#)/i, "external links"],
  [/url\(\s*["']?(?!#)/i, "external CSS references"],
  [/@import/i, "CSS imports"]
];

export class InvalidSetIconError extends Error {}

/**
 * Validates and normalizes an uploaded set-symbol SVG. Strips the XML
 * prolog, doctype and comments, then rejects anything that isn't a plain
 * `<svg>` drawing.
 */
export function sanitizeSetIcon(svg: string): string {
  if (svg.length > 200_000) throw new InvalidSetIconError("Set icons must be under 200 KB");
  const cleaned = svg
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
  if (!/^<svg[\s>]/i.test(cleaned) || !/<\/svg>\s*$/i.test(cleaned)) {
    throw new InvalidSetIconError("Set icons must be a single <svg> document");
  }
  for (const [pattern, what] of FORBIDDEN) {
    if (pattern.test(cleaned)) {
      throw new InvalidSetIconError(`Set icons can't contain ${what}`);
    }
  }
  return cleaned;
}

/** A plain monogram symbol (the set code) for custom sets without an icon. */
export function monogramSetIcon(code: string): string {
  const text = code.toUpperCase().slice(0, 4);
  const size = text.length <= 2 ? 18 : text.length === 3 ? 13 : 10;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<text x="16" y="16" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="sans-serif" font-weight="700" font-size="${size}">${text}</text></svg>`
  );
}
