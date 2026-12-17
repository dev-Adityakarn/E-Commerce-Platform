"use client";

import React, { useState } from "react";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../components/confirm-dialog";

type BannerRow = {
  id: string;
  slide_type: "big" | "pair";
  internal_name: string;
  alt_text: string;
  link_url: string | null;
  desktop_image_prefix: string;
  desktop_widths: number[];
  mobile_image_prefix: string | null;
  mobile_widths: number[];
  sponsored: boolean;
  right_alt_text: string | null;
  right_link_url: string | null;
  right_image_prefix: string | null;
  right_widths: number[];
  right_sponsored: boolean;
  mobile_is_legacy_2_1: boolean;
  visible: boolean;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  status: string;
  desktop_thumb_url: string | null;
  mobile_thumb_url: string | null;
  right_thumb_url: string | null;
};

type LinkOption = { label: string; href: string; kind: string };

function toIstInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

function formatIstDisplay(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }) + " IST";
}

function SortableBannerRow({
  item,
  idx,
  total,
  onMove,
  onEdit,
  onDelete,
}: {
  item: BannerRow;
  idx: number;
  total: number;
  onMove: (idx: number, dir: -1 | 1) => void;
  onEdit: (b: BannerRow) => void;
  onDelete: (b: BannerRow) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: item.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <tr ref={setNodeRef} style={style}>
      <td>
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          aria-label={`Drag ${item.internal_name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={14} />
        </button>
      </td>
      <td>
        <div style={{ display: "flex", gap: 4 }}>
          {item.desktop_thumb_url ? (
            <img
              src={item.desktop_thumb_url}
              alt=""
              style={{
                width: item.slide_type === "pair" ? 46 : 96,
                height: 32,
                objectFit: "cover",
                borderRadius: 6,
                border: "1px solid #e2e8f0",
              }}
            />
          ) : null}
          {item.slide_type === "pair" && item.right_thumb_url ? (
            <img
              src={item.right_thumb_url}
              alt=""
              style={{
                width: 46,
                height: 32,
                objectFit: "cover",
                borderRadius: 6,
                border: "1px solid #e2e8f0",
              }}
            />
          ) : null}
        </div>
      </td>
      <td>
        <strong>{item.internal_name}</strong>{" "}
        <span className="adm-badge">{item.slide_type === "pair" ? "Two half banners" : "Big banner"}</span>
        <div className="adm-muted" style={{ fontSize: 12 }}>{item.alt_text}</div>
        {item.mobile_is_legacy_2_1 ? (
          <div style={{ color: "#b91c1c", fontSize: 12, fontWeight: 600 }}>
            Legacy 2:1 phone image — upload a 2.5:1 (1200×480) phone image to show on phones
          </div>
        ) : null}
      </td>
      <td>
        <span className={`adm-badge ${item.status === "Live" ? "is-ok" : ""}`}>{item.status}</span>
        {item.sponsored ? <span className="adm-badge" style={{ marginLeft: 6 }}>Sponsored (L)</span> : null}
        {item.right_sponsored ? <span className="adm-badge" style={{ marginLeft: 6 }}>Sponsored (R)</span> : null}
      </td>
      <td style={{ fontSize: 12 }}>
        <div>Start: {formatIstDisplay(item.starts_at)}</div>
        <div>End: {formatIstDisplay(item.ends_at)}</div>
      </td>
      <td>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            aria-label={`Move ${item.internal_name} up`}
            disabled={idx === 0}
            onClick={() => onMove(idx, -1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            aria-label={`Move ${item.internal_name} down`}
            disabled={idx === total - 1}
            onClick={() => onMove(idx, 1)}
          >
            <ArrowDown size={14} />
          </button>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => onEdit(item)}>
            Edit
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-sm adm-btn-danger"
            aria-label={`Delete ${item.internal_name}`}
            onClick={() => onDelete(item)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export function BannersClient({
  initialItems,
  initialWarnings,
}: {
  initialItems: BannerRow[];
  initialWarnings: { tooMany: string | null };
}) {
  const [items, setItems] = useState<BannerRow[]>(initialItems);
  const [warnings, setWarnings] = useState(initialWarnings);
  const [editing, setEditing] = useState<BannerRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BannerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Form state
  const [slideType, setSlideType] = useState<"big" | "pair">("big");
  const [internalName, setInternalName] = useState("");
  const [altText, setAltText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkSearch, setLinkSearch] = useState("");
  const [linkOptions, setLinkOptions] = useState<LinkOption[]>([]);
  const [desktopPrefix, setDesktopPrefix] = useState("");
  const [desktopWidths, setDesktopWidths] = useState<number[]>([]);
  const [desktopPreview, setDesktopPreview] = useState("");
  const [mobilePrefix, setMobilePrefix] = useState("");
  const [mobileWidths, setMobileWidths] = useState<number[]>([]);
  const [mobilePreview, setMobilePreview] = useState("");
  const [sponsored, setSponsored] = useState(false);

  const [rightAltText, setRightAltText] = useState("");
  const [rightLinkUrl, setRightLinkUrl] = useState("");
  const [rightPrefix, setRightPrefix] = useState("");
  const [rightWidths, setRightWidths] = useState<number[]>([]);
  const [rightPreview, setRightPreview] = useState("");
  const [rightSponsored, setRightSponsored] = useState(false);

  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [visible, setVisible] = useState(true);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function refresh() {
    const r = await fetch("/api/admin/banners", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setItems(d.items || []);
      setWarnings(d.warnings || { tooMany: null });
    }
  }

  function openNew(type: "big" | "pair") {
    setEditing(null);
    setSlideType(type);
    setInternalName("");
    setAltText("");
    setLinkUrl("");
    setLinkSearch("");
    setLinkOptions([]);
    setDesktopPrefix("");
    setDesktopWidths([]);
    setDesktopPreview("");
    setMobilePrefix("");
    setMobileWidths([]);
    setMobilePreview("");
    setSponsored(false);
    setRightAltText("");
    setRightLinkUrl("");
    setRightPrefix("");
    setRightWidths([]);
    setRightPreview("");
    setRightSponsored(false);
    setStartsAt("");
    setEndsAt("");
    setVisible(true);
    setError("");
    setFormOpen(true);
  }

  function openEdit(b: BannerRow) {
    setEditing(b);
    setSlideType(b.slide_type || "big");
    setInternalName(b.internal_name);
    setAltText(b.alt_text);
    setLinkUrl(b.link_url || "");
    setLinkSearch("");
    setLinkOptions([]);
    setDesktopPrefix(b.desktop_image_prefix);
    setDesktopWidths(b.desktop_widths || []);
    setDesktopPreview(b.desktop_thumb_url || "");
    setMobilePrefix(b.mobile_image_prefix || "");
    setMobileWidths(b.mobile_widths || []);
    setMobilePreview(b.mobile_thumb_url || "");
    setSponsored(b.sponsored);
    setRightAltText(b.right_alt_text || "");
    setRightLinkUrl(b.right_link_url || "");
    setRightPrefix(b.right_image_prefix || "");
    setRightWidths(b.right_widths || []);
    setRightPreview(b.right_thumb_url || "");
    setRightSponsored(b.right_sponsored);
    setStartsAt(toIstInput(b.starts_at));
    setEndsAt(toIstInput(b.ends_at));
    setVisible(b.visible);
    setError("");
    setFormOpen(true);
  }

  async function handleImageUpload(file: File, target: "desktop" | "mobile" | "right") {
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", "banner");
    fd.append("rowType", slideType);
    fd.append("variant", target === "mobile" ? "mobile" : "desktop");
    const r = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || "Upload failed.");
      return;
    }
    if (target === "desktop") {
      setDesktopPrefix(d.prefix);
      setDesktopWidths(d.widths);
      setDesktopPreview(d.previewUrl);
    } else if (target === "mobile") {
      setMobilePrefix(d.prefix);
      setMobileWidths(d.widths);
      setMobilePreview(d.previewUrl);
    } else {
      setRightPrefix(d.prefix);
      setRightWidths(d.widths);
      setRightPreview(d.previewUrl);
    }
  }

  async function searchLinks(q: string) {
    setLinkSearch(q);
    if (q.trim().length < 2) {
      setLinkOptions([]);
      return;
    }
    const r = await fetch(`/api/search?mode=autocomplete&q=${encodeURIComponent(q.trim())}`);
    if (!r.ok) return;
    const d = await r.json();
    const opts: LinkOption[] = [
      ...(d.categories || []).map((c: { name: string; href: string }) => ({
        label: c.name,
        href: c.href,
        kind: "Category",
      })),
      ...(d.brands || []).map((b: { name: string; href: string }) => ({
        label: b.name,
        href: b.href,
        kind: "Brand search",
      })),
      ...(d.products || []).map((p: { title: string; href: string }) => ({
        label: p.title,
        href: p.href,
        kind: "Product",
      })),
    ];
    setLinkOptions(opts);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        slide_type: slideType,
        internal_name: internalName,
        alt_text: altText,
        link_url: linkUrl.trim() || null,
        desktop_image_prefix: desktopPrefix,
        desktop_widths: desktopWidths,
        mobile_image_prefix: slideType === "big" ? mobilePrefix : null,
        mobile_widths: slideType === "big" ? mobileWidths : [],
        sponsored,
        right_alt_text: slideType === "pair" ? rightAltText : null,
        right_link_url: slideType === "pair" ? rightLinkUrl.trim() || null : null,
        right_image_prefix: slideType === "pair" ? rightPrefix || null : null,
        right_widths: slideType === "pair" ? rightWidths : [],
        right_sponsored: slideType === "pair" ? rightSponsored : false,
        visible,
        starts_at: startsAt || null,
        ends_at: endsAt || null,
      };
      const r = await fetch(editing ? `/api/admin/banners/${editing.id}` : "/api/admin/banners", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Save failed.");
        return;
      }
      setNotice(editing ? "Slide updated." : "Slide created.");
      setFormOpen(false);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function persistOrder(nextItems: BannerRow[]) {
    setItems(nextItems);
    await fetch("/api/admin/banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: nextItems.map((b) => b.id) }),
    });
    await refresh();
  }

  function handleDragEnd(ev: DragEndEvent) {
    const { active, over } = ev;
    if (!over || active.id === over.id) return;
    const oldIdx = items.findIndex((i) => i.id === active.id);
    const newIdx = items.findIndex((i) => i.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    void persistOrder(arrayMove(items, oldIdx, newIdx));
  }

  function handleMove(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    void persistOrder(arrayMove(items, idx, target));
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/banners/${deleteTarget.id}`, { method: "DELETE" });
      if (r.ok) {
        setNotice("Slide deleted and R2 images removed.");
        setDeleteTarget(null);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-page">
      <div className="adm-page-head">
        <div>
          <h1>Banners</h1>
          <p className="adm-muted">Manage home page carousel slides (Big banner or Two half banners).</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => openNew("big")}>
            <Plus size={16} /> Add Big banner
          </button>
          <button type="button" className="adm-btn" onClick={() => openNew("pair")}>
            <Plus size={16} /> Add Two half banners
          </button>
        </div>
      </div>

      {warnings.tooMany ? <div className="adm-alert">{warnings.tooMany}</div> : null}
      {error ? <div className="adm-alert is-err">{error}</div> : null}
      {notice ? <div className="adm-alert is-ok">{notice}</div> : null}

      {formOpen ? (
        <form className="adm-card" onSubmit={handleSave} style={{ marginBottom: 20 }}>
          <h2>{editing ? "Edit slide" : `New ${slideType === "big" ? "Big banner" : "Two half banners"} slide`}</h2>
          <p className="adm-muted" style={{ fontSize: 13 }}>
            Keep text and logos away from the edges. Mark paid placements as Sponsored. From 1 January 2027, a banner
            that announces a price reduction must also show the prior price (the lowest price in the 30 days before the
            reduction).
          </p>

          <div className="adm-form-grid">
            <label>
              Internal name (admin only) *
              <input
                required
                maxLength={120}
                value={internalName}
                onChange={(e) => setInternalName(e.target.value)}
              />
            </label>
            <label>
              {slideType === "pair" ? "Left half alt text (max 150 chars) *" : "Alt text (max 150 chars) *"}
              <input
                required
                maxLength={150}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
              />
            </label>
          </div>

          <div className="adm-form-grid" style={{ marginTop: 12 }}>
            <div>
              <label>
                {slideType === "big"
                  ? "Desktop image (required: 2400×480, 5:1, min 1600px wide)"
                  : "Left half image (required: 1200×480, 2.5:1, min 800px wide)"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageUpload(f, "desktop");
                  }}
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
                <input type="checkbox" checked={sponsored} onChange={(e) => setSponsored(e.target.checked)} />
                {slideType === "pair" ? "Left half Sponsored" : "Sponsored"}
              </label>
              <label style={{ marginTop: 8, display: "block" }}>
                {slideType === "pair" ? "Left half link (optional, starts with /)" : "Link URL (optional, starts with /)"}
                <input
                  placeholder="/categories/... or /products/... or /search?q=..."
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                />
              </label>
            </div>

            {slideType === "big" ? (
              <div>
                <label>
                  Phone image (required: 1200×480, 2.5:1, min 800px wide)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImageUpload(f, "mobile");
                    }}
                  />
                </label>
              </div>
            ) : (
              <div>
                <label>
                  Right half image (required for Visible: 1200×480, 2.5:1, min 800px wide)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImageUpload(f, "right");
                    }}
                  />
                </label>
                <label style={{ display: "block", marginTop: 8 }}>
                  Right half alt text (max 150 chars)
                  <input
                    maxLength={150}
                    value={rightAltText}
                    onChange={(e) => setRightAltText(e.target.value)}
                  />
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={rightSponsored}
                    onChange={(e) => setRightSponsored(e.target.checked)}
                  />
                  Right half Sponsored
                </label>
                <label style={{ marginTop: 8, display: "block" }}>
                  Right half link (optional, starts with /)
                  <input
                    placeholder="/categories/... or /search?q=..."
                    value={rightLinkUrl}
                    onChange={(e) => setRightLinkUrl(e.target.value)}
                  />
                </label>
              </div>
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            <label>
              Search category, product, or brand to copy link
              <input
                placeholder="Type to search..."
                value={linkSearch}
                onChange={(e) => void searchLinks(e.target.value)}
              />
            </label>
            {linkOptions.length > 0 ? (
              <div style={{ border: "1px solid #cbd5e1", borderRadius: 8, marginTop: 4, maxHeight: 160, overflowY: "auto" }}>
                {linkOptions.map((opt, idx) => (
                  <button
                    key={`${opt.href}-${idx}`}
                    type="button"
                    style={{ display: "block", width: "100%", textAlign: "left", padding: "6px 10px", background: "#fff", border: 0, borderBottom: "1px solid #f1f5f9", cursor: "pointer" }}
                    onClick={() => {
                      setLinkUrl(opt.href);
                      setLinkOptions([]);
                      setLinkSearch("");
                    }}
                  >
                    <strong>{opt.label}</strong> <span className="adm-muted">({opt.kind})</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Live Desktop & Phone Split Preview */}
          {(desktopPreview || mobilePreview || rightPreview) ? (
            <div style={{ marginTop: 16, padding: 12, background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
              <div className="adm-muted" style={{ fontSize: 12, marginBottom: 6 }}>Desktop preview (5:1):</div>
              {slideType === "big" ? (
                desktopPreview ? (
                  <img
                    src={desktopPreview}
                    alt="Desktop preview"
                    style={{ width: "100%", maxWidth: 600, aspectRatio: "5 / 1", objectFit: "cover", borderRadius: 8 }}
                  />
                ) : null
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, maxWidth: 600 }}>
                  {desktopPreview ? (
                    <img src={desktopPreview} alt="Left half" style={{ width: "100%", aspectRatio: "2.5 / 1", objectFit: "cover", borderRadius: 8 }} />
                  ) : <div style={{ aspectRatio: "2.5 / 1", background: "#e2e8f0", borderRadius: 8 }} />}
                  {rightPreview ? (
                    <img src={rightPreview} alt="Right half" style={{ width: "100%", aspectRatio: "2.5 / 1", objectFit: "cover", borderRadius: 8 }} />
                  ) : <div style={{ aspectRatio: "2.5 / 1", background: "#e2e8f0", borderRadius: 8 }} />}
                </div>
              )}

              <div className="adm-muted" style={{ fontSize: 12, marginTop: 10, marginBottom: 6 }}>
                Phone slides preview (2.5:1):
              </div>
              <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
                {slideType === "big" ? (
                  mobilePreview ? (
                    <img src={mobilePreview} alt="Phone preview" style={{ width: 220, aspectRatio: "2.5 / 1", objectFit: "cover", borderRadius: 8 }} />
                  ) : null
                ) : (
                  <>
                    {desktopPreview ? <img src={desktopPreview} alt="Phone slide 1" style={{ width: 220, aspectRatio: "2.5 / 1", objectFit: "cover", borderRadius: 8 }} /> : null}
                    {rightPreview ? <img src={rightPreview} alt="Phone slide 2" style={{ width: 220, aspectRatio: "2.5 / 1", objectFit: "cover", borderRadius: 8 }} /> : null}
                  </>
                )}
              </div>
            </div>
          ) : null}

          <div className="adm-form-grid" style={{ marginTop: 12 }}>
            <label>
              Start date & time (IST, optional)
              <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </label>
            <label>
              End date & time (IST, optional)
              <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </label>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12 }}>
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Visible
          </label>

          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button type="submit" className="adm-btn adm-btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save slide"}
            </button>
            <button type="button" className="adm-btn" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="adm-card" style={{ overflowX: "auto" }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }} />
                  <th>Preview</th>
                  <th>Slide</th>
                  <th>Status</th>
                  <th>Schedule (IST)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="adm-muted">
                      No carousel slides yet.
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <SortableBannerRow
                      key={item.id}
                      item={item}
                      idx={idx}
                      total={items.length}
                      onMove={handleMove}
                      onEdit={openEdit}
                      onDelete={setDeleteTarget}
                    />
                  ))
                )}
              </tbody>
            </table>
          </SortableContext>
        </DndContext>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete slide?"
        message={`Delete "${deleteTarget?.internal_name || ""}" and remove all its images from R2?`}
        confirmLabel="Delete slide"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
