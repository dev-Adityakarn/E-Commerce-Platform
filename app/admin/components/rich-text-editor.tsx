"use client";

import React, { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Extension } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";
import ImageExtension from "@tiptap/extension-image";
import CharacterCount from "@tiptap/extension-character-count";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Eye,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Outdent,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    indentBlock: {
      increaseIndent: () => ReturnType;
      decreaseIndent: () => ReturnType;
    };
  }
}

const IndentExtension = Extension.create({
  name: "indentBlock",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => Number(element.getAttribute("data-indent") || 0) || 0,
            renderHTML: (attributes) => {
              if (!attributes.indent || attributes.indent <= 0) return {};
              return { "data-indent": String(Math.min(4, attributes.indent)) };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      increaseIndent:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) {
            return commands.sinkListItem("listItem");
          }
          const type = editor.isActive("heading") ? "heading" : "paragraph";
          const cur = Number(editor.getAttributes(type).indent || 0);
          return commands.updateAttributes(type, { indent: Math.min(4, cur + 1) });
        },
      decreaseIndent:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) {
            return commands.liftListItem("listItem");
          }
          const type = editor.isActive("heading") ? "heading" : "paragraph";
          const cur = Number(editor.getAttributes(type).indent || 0);
          return commands.updateAttributes(type, { indent: Math.max(0, cur - 1) });
        },
    };
  },
});

function cleanPastedWordHtml(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    doc.querySelectorAll("script, style, meta, link, iframe, xml").forEach((el) => el.remove());

    const allowedTags = new Set([
      "P",
      "BR",
      "STRONG",
      "B",
      "EM",
      "I",
      "U",
      "S",
      "DEL",
      "MARK",
      "BLOCKQUOTE",
      "HR",
      "H2",
      "H3",
      "H4",
      "UL",
      "OL",
      "LI",
      "A",
      "TABLE",
      "THEAD",
      "TBODY",
      "TFOOT",
      "TR",
      "TH",
      "TD",
    ]);

    const walk = (node: Element) => {
      for (const child of Array.from(node.children)) {
        walk(child);
      }
      if (node.tagName === "H1") {
        const h2 = doc.createElement("h2");
        h2.innerHTML = node.innerHTML;
        node.replaceWith(h2);
        return;
      }
      if (!allowedTags.has(node.tagName) && node.tagName !== "BODY") {
        const frag = doc.createDocumentFragment();
        while (node.firstChild) frag.appendChild(node.firstChild);
        node.replaceWith(frag);
        return;
      }
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase();
        if (node.tagName === "A" && name === "href") {
          if (/^\s*javascript:/i.test(attr.value)) node.removeAttribute(attr.name);
        } else if ((node.tagName === "TD" || node.tagName === "TH") && (name === "colspan" || name === "rowspan")) {
          continue;
        } else {
          node.removeAttribute(attr.name);
        }
      }
    };
    if (doc.body) {
      walk(doc.body);
      return doc.body.innerHTML;
    }
  } catch {
    // Fallback to raw TipTap sanitizer
  }
  return html;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write detailed description...",
  autosaveKey,
  productCode,
  productSlug,
  fullToolbar = true,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  autosaveKey?: string;
  productCode?: string;
  productSlug?: string;
  fullToolbar?: boolean;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [autosaveStatus, setAutosaveStatus] = useState("");
  const [restoreCandidate, setRestoreCandidate] = useState<string | null>(() => {
    if (typeof window === "undefined" || !autosaveKey) return null;
    try {
      const saved = localStorage.getItem(autosaveKey);
      if (saved && saved !== value && saved.replace(/<[^>]+>/g, "").trim().length > 0) {
        return saved;
      }
    } catch {
      // Ignore storage failures
    }
    return null;
  });
  const imgInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: "noopener noreferrer nofollow" },
        },
      }),
      Highlight,
      TextAlign.configure({
        types: ["heading", "paragraph", "tableCell", "tableHeader"],
        alignments: ["left", "center", "right"],
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      ImageExtension.configure({ allowBase64: false }),
      CharacterCount,
      IndentExtension,
    ],
    content: value || "",
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    editorProps: {
      attributes: {
        "aria-label": placeholder,
      },
      transformPastedHTML: (html) => cleanPastedWordHtml(html),
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [value, editor]);

  // Autosave every 30 seconds while unsaved edits exist
  useEffect(() => {
    if (!autosaveKey) return;
    const timer = setInterval(() => {
      try {
        const html = editor?.getHTML() || value || "";
        if (html) {
          localStorage.setItem(autosaveKey, html);
          setAutosaveStatus(
            `Autosaved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`,
          );
        }
      } catch {
        // Ignored
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [autosaveKey, editor, value]);

  if (!editor) {
    return (
      <div className="tiptap-wrap">
        <div className="tiptap-toolbar">
          <span>Loading editor...</span>
        </div>
        <textarea
          className="admin-textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={5}
        />
      </div>
    );
  }

  const wordCount =
    (editor.storage as { characterCount?: { words?: () => number } })?.characterCount?.words?.() ??
    (editor.getText().trim() ? editor.getText().trim().split(/\s+/).length : 0);

  const handleSetLink = () => {
    const prev = editor.getAttributes("link").href || "";
    const url = window.prompt("Enter link URL (https:// or http://)", prev);
    if (url === null) return;
    const clean = url.trim();
    if (!clean) {
      editor.chain().focus().unsetLink().run();
      return;
    }
    if (!/^https?:\/\//i.test(clean) && !/^mailto:/i.test(clean)) {
      window.alert("Only http://, https://, or mailto: links are allowed.");
      return;
    }
    editor.chain().focus().setLink({ href: clean }).run();
  };

  const handleInlineImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setUploadError("");
    try {
      const fd = new FormData();
      fd.append("kind", "description");
      if (productCode) fd.append("productCode", productCode);
      if (productSlug) fd.append("slug", productSlug);
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || "Image upload failed.");
      } else if (data.url) {
        editor.chain().focus().setImage({ src: data.url, alt: file.name.replace(/\.[^.]+$/, "") }).run();
      }
    } catch {
      setUploadError("Upload request failed.");
    } finally {
      setUploadingImg(false);
      e.target.value = "";
    }
  };

  return (
    <div className={`tiptap-wrap ${fullscreen ? "is-fullscreen" : ""}`}>
      {restoreCandidate ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 12px",
            background: "#fff8eb",
            borderBottom: "1px solid #f5deb3",
            fontSize: 12,
            gap: 8,
          }}
        >
          <span>An unsaved autosaved description draft was found.</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-primary"
              onClick={() => {
                onChange(restoreCandidate);
                editor.commands.setContent(restoreCandidate);
                setRestoreCandidate(null);
              }}
            >
              Restore draft
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              onClick={() => {
                setRestoreCandidate(null);
                if (autosaveKey) localStorage.removeItem(autosaveKey);
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <div className="tiptap-toolbar" role="toolbar" aria-label="Text formatting">
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          <Redo2 size={14} />
        </button>

        <span className="tiptap-sep" />

        <button
          type="button"
          className={editor.isActive("paragraph") ? "is-active" : ""}
          onClick={() => editor.chain().focus().setParagraph().run()}
        >
          P
        </button>
        <button
          type="button"
          className={editor.isActive("heading", { level: 2 }) ? "is-active" : ""}
          aria-label="Heading 2"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("heading", { level: 3 }) ? "is-active" : ""}
          aria-label="Heading 3"
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 size={14} />
        </button>

        <span className="tiptap-sep" />

        <button
          type="button"
          className={editor.isActive("bold") ? "is-active" : ""}
          title="Bold (Ctrl+B)"
          aria-label="Bold"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("italic") ? "is-active" : ""}
          title="Italic (Ctrl+I)"
          aria-label="Italic"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("underline") ? "is-active" : ""}
          title="Underline (Ctrl+U)"
          aria-label="Underline"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("strike") ? "is-active" : ""}
          title="Strikethrough"
          aria-label="Strikethrough"
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("highlight") ? "is-active" : ""}
          title="Highlight"
          aria-label="Highlight"
          onClick={() => editor.chain().focus().toggleHighlight().run()}
        >
          <Highlighter size={14} />
        </button>

        <span className="tiptap-sep" />

        <button
          type="button"
          className={editor.isActive("bulletList") ? "is-active" : ""}
          aria-label="Bullet list"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("orderedList") ? "is-active" : ""}
          aria-label="Numbered list"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={14} />
        </button>
        <button
          type="button"
          aria-label="Indent"
          title="Indent"
          onClick={() => editor.chain().focus().increaseIndent().run()}
        >
          <Indent size={14} />
        </button>
        <button
          type="button"
          aria-label="Outdent"
          title="Outdent"
          onClick={() => editor.chain().focus().decreaseIndent().run()}
        >
          <Outdent size={14} />
        </button>

        <span className="tiptap-sep" />

        <button
          type="button"
          className={editor.isActive({ textAlign: "left" }) ? "is-active" : ""}
          aria-label="Align left"
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
        >
          <AlignLeft size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive({ textAlign: "center" }) ? "is-active" : ""}
          aria-label="Align center"
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
        >
          <AlignCenter size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive({ textAlign: "right" }) ? "is-active" : ""}
          aria-label="Align right"
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
        >
          <AlignRight size={14} />
        </button>

        <span className="tiptap-sep" />

        <button
          type="button"
          className={editor.isActive("link") ? "is-active" : ""}
          aria-label="Insert link"
          onClick={handleSetLink}
        >
          <Link2 size={14} />
        </button>
        <button
          type="button"
          className={editor.isActive("blockquote") ? "is-active" : ""}
          aria-label="Quote"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={14} />
        </button>
        <button
          type="button"
          aria-label="Divider"
          title="Insert divider"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus size={14} />
        </button>

        {fullToolbar ? (
          <>
            <span className="tiptap-sep" />
            <button
              type="button"
              aria-label="Insert table"
              title="Insert 3x3 table"
              onClick={() =>
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
            >
              <TableIcon size={14} />
              <span style={{ marginLeft: 4 }}>Table</span>
            </button>
            {editor.isActive("table") ? (
              <>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addRowAfter().run()}
                >
                  +Row
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteRow().run()}
                >
                  -Row
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addColumnAfter().run()}
                >
                  +Col
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteColumn().run()}
                >
                  -Col
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().toggleHeaderRow().run()}
                >
                  Hdr
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteTable().run()}
                >
                  Del Tbl
                </button>
              </>
            ) : null}

            <button
              type="button"
              aria-label="Insert image"
              disabled={uploadingImg}
              onClick={() => imgInputRef.current?.click()}
            >
              <ImagePlus size={14} />
              <span style={{ marginLeft: 4 }}>{uploadingImg ? "..." : "Img"}</span>
            </button>
            <input
              ref={imgInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: "none" }}
              onChange={handleInlineImageUpload}
            />
          </>
        ) : null}

        <button
          type="button"
          title="Clear formatting"
          aria-label="Clear formatting"
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          <Eraser size={14} />
        </button>

        <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          {fullToolbar ? (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              aria-label="Preview as customer"
            >
              <Eye size={14} />
              <span style={{ marginLeft: 4 }}>Preview as customer</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen editing"}
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {uploadError ? (
        <div style={{ padding: "6px 12px", background: "#fef2f2", color: "#991b1b", fontSize: 12 }}>
          {uploadError}
        </div>
      ) : null}

      <div className="tiptap-editor-area">
        <EditorContent editor={editor} />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "6px 12px",
          background: "#faf8f4",
          borderTop: "1px solid var(--line, #d9d4cb)",
          fontSize: 12,
          color: "#6e6a63",
        }}
      >
        <span>{wordCount} words</span>
        <span>{autosaveStatus || "Word / Google Docs paste strips fonts & colors automatically"}</span>
      </div>

      {previewOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" style={{ zIndex: 90 }}>
          <div className="admin-modal" style={{ maxWidth: 760 }}>
            <div className="admin-modal-head">
              <h3 style={{ margin: 0, fontSize: 17 }}>Customer description preview</h3>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                onClick={() => setPreviewOpen(false)}
              >
                Close preview
              </button>
            </div>
            <div className="admin-modal-body">
              <div
                className="prod-rich-desc"
                dangerouslySetInnerHTML={{ __html: cleanPastedWordHtml(editor.getHTML()) }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
