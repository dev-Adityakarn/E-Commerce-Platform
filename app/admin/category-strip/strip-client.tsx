"use client";

import React, { useMemo, useState } from "react";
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
import { CategoryIconBadge } from "../components/category-icon";

const STRIP_ICON_OPTIONS = [
  "Folder",
  "Battery",
  "BatteryCharging",
  "Cpu",
  "Zap",
  "Sun",
  "Wrench",
  "Lightbulb",
  "BookOpen",
  "LampDesk",
  "Coffee",
  "Plug",
  "Gauge",
  "Shield",
  "Package",
];
import { ConfirmDialog } from "../components/confirm-dialog";

type StripRow = {
  id: string;
  category_id: string;
  label: string;
  icon: string | null;
  visible: boolean;
  sort_order: number;
  category_name: string;
  category_hidden_or_deleted: boolean;
};

type CatOption = {
  id: string;
  name: string;
  icon: string | null;
  path: string;
};

function SortableStripRow({
  item,
  idx,
  total,
  onMove,
  onEdit,
  onDelete,
}: {
  item: StripRow;
  idx: number;
  total: number;
  onMove: (idx: number, dir: -1 | 1) => void;
  onEdit: (item: StripRow) => void;
  onDelete: (item: StripRow) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: item.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <tr ref={setNodeRef} style={style}>
      <td>
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          aria-label={`Drag ${item.label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={14} />
        </button>
      </td>
      <td>
        <CategoryIconBadge icon={item.icon || "Folder"} size={18} />
      </td>
      <td>
        <strong>{item.label}</strong>
        <div className="adm-muted" style={{ fontSize: 12 }}>Category: {item.category_name}</div>
        {item.category_hidden_or_deleted ? (
          <div style={{ color: "#b91c1c", fontSize: 12, fontWeight: 600 }}>
            Warning: linked category is hidden or deleted (not shown on site)
          </div>
        ) : null}
      </td>
      <td>
        <span className={`adm-badge ${item.visible ? "is-ok" : ""}`}>
          {item.visible ? "Visible" : "Hidden"}
        </span>
      </td>
      <td>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            aria-label={`Move ${item.label} up`}
            disabled={idx === 0}
            onClick={() => onMove(idx, -1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            aria-label={`Move ${item.label} down`}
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
            aria-label={`Delete ${item.label}`}
            onClick={() => onDelete(item)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export function StripClient({
  initialItems,
  visibleCategories,
}: {
  initialItems: StripRow[];
  visibleCategories: CatOption[];
}) {
  const [items, setItems] = useState<StripRow[]>(initialItems);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StripRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StripRow | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [catQuery, setCatQuery] = useState("");
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState("Folder");
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const filteredCats = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return visibleCategories.slice(0, 60);
    return visibleCategories.filter((c) => c.path.toLowerCase().includes(q)).slice(0, 60);
  }, [catQuery, visibleCategories]);

  async function refresh() {
    const r = await fetch("/api/admin/category-strip", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setItems(d.items || []);
    }
  }

  function openNew() {
    setEditing(null);
    setCategoryId(visibleCategories[0]?.id || "");
    setCatQuery("");
    setLabel(visibleCategories[0]?.name.slice(0, 16) || "");
    setIcon(visibleCategories[0]?.icon || "Folder");
    setVisible(true);
    setError("");
    setFormOpen(true);
  }

  function openEdit(item: StripRow) {
    setEditing(item);
    setCategoryId(item.category_id);
    setCatQuery("");
    setLabel(item.label);
    setIcon(item.icon || "Folder");
    setVisible(item.visible);
    setError("");
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(
        editing ? `/api/admin/category-strip/${editing.id}` : "/api/admin/category-strip",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category_id: categoryId, label, icon, visible }),
        },
      );
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Save failed.");
        return;
      }
      setNotice(editing ? "Strip item updated." : "Strip item added.");
      setFormOpen(false);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function persistOrder(nextItems: StripRow[]) {
    setItems(nextItems);
    await fetch("/api/admin/category-strip", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: nextItems.map((i) => i.id) }),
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
      const r = await fetch(`/api/admin/category-strip/${deleteTarget.id}`, { method: "DELETE" });
      if (r.ok) {
        setNotice("Strip item deleted.");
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
          <h1>Category Strip</h1>
          <p className="adm-muted">Manage the horizontal category bar below the header.</p>
        </div>
        <button type="button" className="adm-btn adm-btn-primary" onClick={openNew}>
          <Plus size={16} /> Add strip item
        </button>
      </div>

      {error ? <div className="adm-alert is-err">{error}</div> : null}
      {notice ? <div className="adm-alert is-ok">{notice}</div> : null}

      {formOpen ? (
        <form className="adm-card" onSubmit={handleSave} style={{ marginBottom: 20 }}>
          <h2>{editing ? "Edit strip item" : "Add strip item"}</h2>
          <div className="adm-form-grid">
            <label>
              Search visible categories
              <input
                placeholder="Filter category path..."
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
              />
            </label>
            <label>
              Category *
              <select
                required
                value={categoryId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCategoryId(id);
                  const found = visibleCategories.find((c) => c.id === id);
                  if (found) {
                    if (!editing) setLabel(found.name.slice(0, 16));
                    if (found.icon) setIcon(found.icon);
                  }
                }}
              >
                {filteredCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.path}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="adm-form-grid" style={{ marginTop: 12 }}>
            <label>
              Label (max 16 characters) *
              <input
                required
                maxLength={16}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <label>
              Icon
              <select value={icon} onChange={(e) => setIcon(e.target.value)}>
                {STRIP_ICON_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12 }}>
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Visible
          </label>

          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button type="submit" className="adm-btn adm-btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save item"}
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
                  <th>Icon</th>
                  <th>Label & Category</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>—</td>
                  <td>Bag</td>
                  <td>
                    <strong>For You</strong> <span className="adm-muted">(Pinned first)</span>
                  </td>
                  <td><span className="adm-badge is-ok">Always shown</span></td>
                  <td className="adm-muted">Locked</td>
                </tr>
                {items.map((item, idx) => (
                  <SortableStripRow
                    key={item.id}
                    item={item}
                    idx={idx}
                    total={items.length}
                    onMove={handleMove}
                    onEdit={openEdit}
                    onDelete={setDeleteTarget}
                  />
                ))}
                <tr>
                  <td>—</td>
                  <td>Grid</td>
                  <td>
                    <strong>All categories</strong> <span className="adm-muted">(Pinned last)</span>
                  </td>
                  <td><span className="adm-badge is-ok">Always shown</span></td>
                  <td className="adm-muted">Locked</td>
                </tr>
              </tbody>
            </table>
          </SortableContext>
        </DndContext>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove strip item?"
        message={`Remove "${deleteTarget?.label || ""}" from the home category strip?`}
        confirmLabel="Remove"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
