"use client";

import React, { useState } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../components/confirm-dialog";

type HomeGroup = {
  id: string;
  name: string;
  sort_order: number;
  category_count: number;
};

function SortableGroupRow({
  group,
  index,
  total,
  onRename,
  onMove,
  onDeleteAsk,
}: {
  group: HomeGroup;
  index: number;
  total: number;
  onRename: (g: HomeGroup, name: string) => Promise<void>;
  onMove: (index: number, delta: -1 | 1) => void;
  onDeleteAsk: (g: HomeGroup) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: group.id,
  });
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(group.name);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 12px",
    borderBottom: "1px solid var(--line, #d9d4cb)",
    background: "#ffffff",
    flexWrap: "wrap" as const,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <button
        type="button"
        className="admin-btn admin-btn-sm"
        style={{ cursor: "grab", padding: "5px 6px" }}
        aria-label={`Drag ${group.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={15} />
      </button>

      <div style={{ flex: "1 1 200px", minWidth: 0 }}>
        {editing ? (
          <form
            style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
            onSubmit={async (e) => {
              e.preventDefault();
              await onRename(group, draftName);
              setEditing(false);
            }}
          >
            <input
              className="admin-input"
              style={{ maxWidth: 260 }}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              required
            />
            <button type="submit" className="admin-btn admin-btn-sm admin-btn-primary">
              Save
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              onClick={() => {
                setDraftName(group.name);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </form>
        ) : (
          <div>
            <strong>{group.name}</strong>{" "}
            <span className="admin-badge admin-badge-muted">
              {group.category_count} categories
            </span>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 6 }}>
        <button
          type="button"
          className="admin-btn admin-btn-sm"
          disabled={index === 0}
          onClick={() => onMove(index, -1)}
          aria-label={`Move ${group.name} up`}
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          className="admin-btn admin-btn-sm"
          disabled={index === total - 1}
          onClick={() => onMove(index, 1)}
          aria-label={`Move ${group.name} down`}
        >
          <ArrowDown size={14} />
        </button>
        {!editing ? (
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => {
              setDraftName(group.name);
              setEditing(true);
            }}
          >
            Rename
          </button>
        ) : null}
        <button
          type="button"
          className="admin-btn admin-btn-sm admin-btn-danger"
          onClick={() => onDeleteAsk(group)}
        >
          <Trash2 size={14} />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
}

export function GroupsClient({ initialGroups }: { initialGroups: HomeGroup[] }) {
  const [groups, setGroups] = useState<HomeGroup[]>(initialGroups);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<HomeGroup | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function refreshGroups() {
    const res = await fetch("/api/admin/groups");
    const data = await res.json();
    if (res.ok && data.groups) setGroups(data.groups);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add group.");
      } else {
        setNewName("");
        setNotice(`Added "${data.group.name}".`);
        await refreshGroups();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(group: HomeGroup, name: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/admin/groups/${group.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to rename group.");
    } else {
      setNotice(`Renamed to "${name}".`);
      await refreshGroups();
    }
  }

  async function persistOrder(nextList: HomeGroup[]) {
    setGroups(nextList);
    setError("");
    const res = await fetch("/api/admin/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: nextList.map((g) => g.id) }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to reorder groups.");
      await refreshGroups();
    } else {
      setNotice("Updated group order.");
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = groups.findIndex((g) => g.id === active.id);
    const newIndex = groups.findIndex((g) => g.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    void persistOrder(arrayMove(groups, oldIndex, newIndex));
  }

  function handleMove(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= groups.length) return;
    void persistOrder(arrayMove(groups, index, nextIdx));
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/groups/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Cannot delete group.");
      } else {
        setNotice(`Deleted "${deleteTarget.name}".`);
        await refreshGroups();
      }
    } finally {
      setBusy(false);
      setDeleteTarget(null);
    }
  }

  return (
    <div>
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Home Page Groups</h1>
      <p style={{ margin: "0 0 16px", color: "#5c574f", fontSize: 14 }}>
        Organize top-level categories into ordered groups on the homepage and Categories
        index.
      </p>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      <div className="admin-card" style={{ marginBottom: 16 }}>
        <form
          onSubmit={handleCreate}
          style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}
        >
          <div className="admin-field" style={{ flex: "1 1 260px" }}>
            <label htmlFor="new-group-name">Add a new group</label>
            <input
              id="new-group-name"
              className="admin-input"
              placeholder="e.g., Power Electronics"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="admin-btn admin-btn-primary"
            disabled={busy || !newName.trim()}
          >
            Add group
          </button>
        </form>
      </div>

      <div className="admin-card" style={{ padding: 0, overflow: "hidden" }}>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={groups.map((g) => g.id)}
            strategy={verticalListSortingStrategy}
          >
            {groups.map((group, index) => (
              <SortableGroupRow
                key={group.id}
                group={group}
                index={index}
                total={groups.length}
                onRename={handleRename}
                onMove={handleMove}
                onDeleteAsk={setDeleteTarget}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name || ""}"?`}
        message={
          deleteTarget && deleteTarget.category_count > 0
            ? `"${deleteTarget.name}" currently holds ${deleteTarget.category_count} categories. Attempting deletion will be blocked until categories are moved to another group.`
            : `Delete the empty group "${deleteTarget?.name || ""}"? This action is logged.`
        }
        confirmLabel="Delete group"
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
