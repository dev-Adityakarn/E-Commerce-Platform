import sanitizeHtml from "sanitize-html";

const ALLOWED_PROTOCOLS = ["http", "https", "mailto"];

const SANITIZE_OPTIONS = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "mark",
    "blockquote",
    "hr",
    "h2",
    "h3",
    "h4",
    "ul",
    "ol",
    "li",
    "a",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "img",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt", "width", "height"],
    th: ["colspan", "rowspan", "style"],
    td: ["colspan", "rowspan", "style"],
    p: ["style", "data-indent"],
    h2: ["style", "data-indent"],
    h3: ["style", "data-indent"],
    h4: ["style", "data-indent"],
    li: ["style", "data-indent"],
  },
  allowedStyles: {
    p: { "text-align": [/^(left|center|right)$/] },
    h2: { "text-align": [/^(left|center|right)$/] },
    h3: { "text-align": [/^(left|center|right)$/] },
    h4: { "text-align": [/^(left|center|right)$/] },
    li: { "text-align": [/^(left|center|right)$/] },
    th: { "text-align": [/^(left|center|right)$/] },
    td: { "text-align": [/^(left|center|right)$/] },
  },
  allowedSchemes: ALLOWED_PROTOCOLS,
  allowedSchemesByTag: {
    a: ALLOWED_PROTOCOLS,
    img: ["http", "https"],
  },
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", {
      rel: "noopener noreferrer nofollow",
    }),
    img: (tagName, attribs) => {
      const src = (attribs.src || "").trim();
      const lower = src.toLowerCase();
      if (
        !src ||
        lower.startsWith("javascript:") ||
        lower.startsWith("data:") ||
        lower.endsWith(".svg") ||
        lower.includes(".svg?")
      ) {
        return { tagName: "span", text: "" };
      }
      return {
        tagName,
        attribs: {
          src,
          alt: (attribs.alt || "").slice(0, 240),
          ...(attribs.width ? { width: attribs.width } : {}),
          ...(attribs.height ? { height: attribs.height } : {}),
        },
      };
    },
  },
};

export function sanitizeRichHtml(input) {
  if (!input || typeof input !== "string") return "";
  const cleaned = sanitizeHtml(input, SANITIZE_OPTIONS).trim();
  if (cleaned === "<p></p>" || cleaned === "<p><br /></p>") return "";
  return cleaned;
}

export function stripHtmlToText(input) {
  if (!input || typeof input !== "string") return "";
  return sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, " ")
    .trim();
}
