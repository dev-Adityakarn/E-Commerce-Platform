"use client";

import React, { useMemo, useState } from "react";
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
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { slugifyCategoryName } from "../../../lib/slug-utils.mjs";
import {
  CategoryIconBadge,
  LUCIDE_ICON_NAMES,
} from "../components/category-icon";
import { ConfirmDialog } from "../components/confirm-dialog";
import { RichTextEditor } from "../components/rich-text-editor";

export type CategoryFilterDef = {
  name: string;
  type: "text" | "number" | "dropdown" | "multi_select" | "boolean";
  options: string[];
  unit?: string | null;
  filterable: boolean;
  key_spec?: boolean;
  spec_group?: "General" | "Electrical" | "Physical" | "Certifications";
};

export type CategoryNode = {
  id: string;
  name: string;
  slug: string;
  category_number: number;
  parent: string | null;
  level: number;
  group_id: string | null;
  group_name: string | null;
  show_on_home: boolean;
  sort_order: number;
  visible: boolean;
  icon: string | null;
  short_description: string | null;
  page_title_override: string | null;
  title_template?: string | null;
  meta_title: string | null;
  meta_description: string | null;
  intro_text: string;
  filters: CategoryFilterDef[];
  inherited_filters: CategoryFilterDef[];
  related_category_ids: string[];
  direct_product_count: number;
  total_product_count: number;
  children: CategoryNode[];
};

type HomeGroup = {
  id: string;
  name: string;
  sort_order: number;
};

function SortableTreeRow({
  node,
  index,
  siblingCount,
  expanded,
  onToggleExpand,
  onEdit,
  onAddSub,
  onToggleVisible,
  onMoveSibling,
  onDeleteAsk,
  imageBaseUrl,
  childrenSlot,
}: {
  node: CategoryNode;
  index: number;
  siblingCount: number;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
  onEdit: (node: CategoryNode) => void;
  onAddSub: (parent: CategoryNode) => void;
  onToggleVisible: (node: CategoryNode) => void;
  onMoveSibling: (parentId: string | null, index: number, delta: -1 | 1) => void;
  onDeleteAsk: (node: CategoryNode) => void;
  imageBaseUrl: string;
  childrenSlot: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: node.id,
  });

  const hasChildren = node.children.length > 0;
  const indent = (node.level - 1) * 22;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "9px 12px",
          paddingLeft: 12 + indent,
          borderBottom: "1px solid #ede9e1",
          background: node.visible ? "#ffffff" : "#faf7f2",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          className="admin-btn admin-btn-sm"
          style={{ cursor: "grab", padding: "4px 6px" }}
          aria-label={`Drag ${node.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={14} />
        </button>

        {hasChildren ? (
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            style={{ padding: "4px 6px" }}
            aria-label={expanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            onClick={() => onToggleExpand(node.id)}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <span style={{ width: 28, display: "inline-block" }} />
        )}

        <CategoryIconBadge
          icon={node.icon}
          alt={node.name}
          size={18}
          imageBaseUrl={imageBaseUrl}
        />

        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 14 }}>{node.name}</strong>
            <code style={{ fontSize: 11, color: "#6e6a63" }}>
              #{node.category_number} · /categories/{node.slug}/{node.category_number}
            </code>
            <span className="admin-badge admin-badge-muted">L{node.level}</span>
            {node.group_name ? (
              <span className="admin-badge admin-badge-pending">{node.group_name}</span>
            ) : null}
            {node.show_on_home ? (
              <span className="admin-badge admin-badge-live">Home</span>
            ) : null}
            {!node.visible ? (
              <span className="admin-badge admin-badge-rejected">Hidden</span>
            ) : null}
            <span className="admin-badge admin-badge-draft">
              {node.total_product_count} products
            </span>
          </div>
        </div>

        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            disabled={index === 0}
            onClick={() => onMoveSibling(node.parent, index, -1)}
            aria-label={`Move ${node.name} up`}
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            disabled={index === siblingCount - 1}
            onClick={() => onMoveSibling(node.parent, index, 1)}
            aria-label={`Move ${node.name} down`}
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => onEdit(node)}
          >
            Edit
          </button>
          {node.level < 3 ? (
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              onClick={() => onAddSub(node)}
            >
              <Plus size={13} /> Sub
            </button>
          ) : null}
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => onToggleVisible(node)}
            title={node.visible ? "Hide category" : "Show category"}
          >
            {node.visible ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{node.visible ? "Hide" : "Show"}</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-danger"
            onClick={() => onDeleteAsk(node)}
            aria-label={`Delete ${node.name}`}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {childrenSlot}
    </div>
  );
}

export function CategoriesClient({
  initialRoots,
  initialFlat,
  initialGroups,
  imageBaseUrl,
}: {
  initialRoots: CategoryNode[];
  initialFlat: CategoryNode[];
  initialGroups: HomeGroup[];
  imageBaseUrl: string;
}) {
  const [roots, setRoots] = useState<CategoryNode[]>(initialRoots);
  const [flat, setFlat] = useState<CategoryNode[]>(initialFlat);
  const [groups] = useState<HomeGroup[]>(initialGroups);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<number | null>(null);
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formParent, setFormParent] = useState<string>("");
  const [formGroupId, setFormGroupId] = useState<string>("");
  const [formShowOnHome, setFormShowOnHome] = useState(false);
  const [formVisible, setFormVisible] = useState(true);
  const [formIcon, setFormIcon] = useState("");
  const [formShortDesc, setFormShortDesc] = useState("");
  const [formPageTitle, setFormPageTitle] = useState("");
  const [formTitleTemplate, setFormTitleTemplate] = useState("");
  const [formMetaTitle, setFormMetaTitle] = useState("");
  const [formMetaDesc, setFormMetaDesc] = useState("");
  const [formIntro, setFormIntro] = useState("");
  const [formFilters, setFormFilters] = useState<CategoryFilterDef[]>([]);
  const [formRelatedIds, setFormRelatedIds] = useState<string[]>([]);
  const [relatedSearch, setRelatedSearch] = useState("");
  const [iconSearch, setIconSearch] = useState("");
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CategoryNode | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, CategoryNode>();
    for (const c of flat) map.set(c.id, c);
    return map;
  }, [flat]);

  async function reloadTree() {
    const res = await fetch("/api/admin/categories");
    const data = await res.json();
    if (res.ok) {
      setRoots(data.roots);
      setFlat(data.flat);
    }
  }

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openNewTop() {
    setEditingId(null);
    setEditingNumber(null);
    setFormName("");
    setFormSlug("");
    setFormParent("");
    setFormGroupId(groups[0]?.id || "");
    setFormShowOnHome(false);
    setFormVisible(true);
    setFormIcon("Package");
    setFormShortDesc("");
    setFormPageTitle("");
    setFormTitleTemplate("");
    setFormMetaTitle("");
    setFormMetaDesc("");
    setFormIntro("");
    setFormFilters([]);
    setFormRelatedIds([]);
    setModalOpen(true);
  }

  function openNewSub(parent: CategoryNode) {
    setEditingId(null);
    setEditingNumber(null);
    setFormName("");
    setFormSlug("");
    setFormParent(parent.id);
    setFormGroupId("");
    setFormShowOnHome(false);
    setFormVisible(true);
    setFormIcon("");
    setFormShortDesc("");
    setFormPageTitle("");
    setFormTitleTemplate("");
    setFormMetaTitle("");
    setFormMetaDesc("");
    setFormIntro("");
    setFormFilters([]);
    setFormRelatedIds([]);
    setModalOpen(true);
  }

  function openEdit(node: CategoryNode) {
    setEditingId(node.id);
    setEditingNumber(node.category_number);
    setFormName(node.name);
    setFormSlug(node.slug);
    setFormParent(node.parent || "");
    setFormGroupId(node.group_id || "");
    setFormShowOnHome(node.show_on_home);
    setFormVisible(node.visible);
    setFormIcon(node.icon || "");
    setFormShortDesc(node.short_description || "");
    setFormPageTitle(node.page_title_override || "");
    setFormTitleTemplate(node.title_template || "");
    setFormMetaTitle(node.meta_title || "");
    setFormMetaDesc(node.meta_description || "");
    setFormIntro(node.intro_text || "");
    setFormFilters(Array.isArray(node.filters) ? node.filters : []);
    setFormRelatedIds(node.related_category_ids || []);
    setModalOpen(true);
  }

  const inheritedFiltersPreview = useMemo(() => {
    if (!formParent) return [];
    const parentNode = nodeById.get(formParent);
    return parentNode?.inherited_filters || [];
  }, [formParent, nodeById]);

  const disallowedParents = useMemo(() => {
    const blocked = new Set<string>();
    if (!editingId) return blocked;
    const walk = (id: string) => {
      blocked.add(id);
      const node = nodeById.get(id);
      for (const ch of node?.children || []) walk(ch.id);
    };
    walk(editingId);
    return blocked;
  }, [editingId, nodeById]);

  async function handleIconUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingIcon(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("kind", "category");
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to upload icon image.");
      } else {
        setFormIcon(data.key);
      }
    } finally {
      setUploadingIcon(false);
    }
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      name: formName,
      slug: formSlug.trim() || slugifyCategoryName(formName),
      parent: formParent || null,
      group_id: !formParent ? formGroupId || null : null,
      show_on_home: !formParent ? formShowOnHome : false,
      visible: formVisible,
      icon: formIcon || null,
      short_description: formShortDesc || null,
      page_title_override: formPageTitle || null,
      title_template: formTitleTemplate || null,
      meta_title: formMetaTitle || null,
      meta_description: formMetaDesc || null,
      intro_text: formIntro,
      filters: formFilters,
      related_category_ids: formRelatedIds,
    };

    try {
      const res = await fetch(
        editingId ? `/api/admin/categories/${editingId}` : "/api/admin/categories",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save category.");
      } else {
        setModalOpen(false);
        if (formParent) {
          setExpandedIds((prev) => new Set(prev).add(formParent));
        }
        setNotice(editingId ? `Updated "${formName}".` : `Created "${formName}".`);
        await reloadTree();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleVisible(node: CategoryNode) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/admin/categories/${node.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visible: !node.visible }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to update visibility.");
    } else {
      setNotice(
        !node.visible ? `"${node.name}" is now visible.` : `"${node.name}" is now hidden.`,
      );
      await reloadTree();
    }
  }

  async function persistSiblingOrder(parentId: string | null, orderedNodes: CategoryNode[]) {
    setError("");
    const res = await fetch("/api/admin/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parentId,
        orderedIds: orderedNodes.map((n) => n.id),
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to reorder categories.");
    } else {
      setNotice("Updated category order.");
    }
    await reloadTree();
  }

  function handleMoveSibling(parentId: string | null, index: number, delta: -1 | 1) {
    const siblings = parentId ? nodeById.get(parentId)?.children || [] : roots;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= siblings.length) return;
    void persistSiblingOrder(parentId, arrayMove(siblings, index, nextIdx));
  }

  function handleDragEndSiblings(parentId: string | null, siblings: CategoryNode[], event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = siblings.findIndex((s) => s.id === active.id);
    const newIndex = siblings.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    void persistSiblingOrder(parentId, arrayMove(siblings, oldIndex, newIndex));
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/categories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Cannot delete category.");
      } else {
        setNotice(`Deleted "${deleteTarget.name}".`);
        await reloadTree();
      }
    } finally {
      setBusy(false);
      setDeleteTarget(null);
    }
  }

  const visibleMatchSet = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const matched = new Set<string>();
    const ancestors = new Set<string>();
    for (const c of flat) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        String(c.category_number).includes(q)
      ) {
        matched.add(c.id);
        let p = c.parent;
        while (p) {
          ancestors.add(p);
          p = nodeById.get(p)?.parent || null;
        }
      }
    }
    return { matched, ancestors };
  }, [search, flat, nodeById]);

  function renderLevelList(parentId: string | null, list: CategoryNode[]) {
    const filtered = visibleMatchSet
      ? list.filter(
          (n) => visibleMatchSet.matched.has(n.id) || visibleMatchSet.ancestors.has(n.id),
        )
      : list;
    if (filtered.length === 0) return null;

    return (
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={(e) => handleDragEndSiblings(parentId, list, e)}
      >
        <SortableContext
          items={filtered.map((n) => n.id)}
          strategy={verticalListSortingStrategy}
        >
          {filtered.map((node, index) => {
            const isExpanded = visibleMatchSet
              ? visibleMatchSet.ancestors.has(node.id) || expandedIds.has(node.id)
              : expandedIds.has(node.id);
            return (
              <SortableTreeRow
                key={node.id}
                node={node}
                index={index}
                siblingCount={list.length}
                expanded={isExpanded}
                onToggleExpand={toggleExpand}
                onEdit={openEdit}
                onAddSub={openNewSub}
                onToggleVisible={handleToggleVisible}
                onMoveSibling={handleMoveSibling}
                onDeleteAsk={setDeleteTarget}
                imageBaseUrl={imageBaseUrl}
                childrenSlot={
                  isExpanded && node.children.length > 0
                    ? renderLevelList(node.id, node.children)
                    : null
                }
              />
            );
          })}
        </SortableContext>
      </DndContext>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Categories ({flat.length})</h1>
          <p style={{ margin: "4px 0 0", color: "#5c574f", fontSize: 14 }}>
            3-level category tree with permanent numbers, inherited filters, and SEO controls.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="admin-btn"
            onClick={() => setExpandedIds(new Set(flat.filter((c) => c.level < 3).map((c) => c.id)))}
          >
            Expand all
          </button>
          <button
            type="button"
            className="admin-btn"
            onClick={() => setExpandedIds(new Set())}
          >
            Collapse all
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={openNewTop}
          >
            + Add top-level category
          </button>
        </div>
      </div>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      <div className="admin-card" style={{ marginBottom: 14 }}>
        <input
          className="admin-input"
          placeholder="Filter categories by name, slug, or number (e.g. Lamps or 1003)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="admin-card" style={{ padding: 0, overflow: "hidden" }}>
        {renderLevelList(null, roots)}
      </div>

      {modalOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form className="admin-modal" onSubmit={handleSaveModal}>
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {editingId
                  ? `Edit category #${editingNumber}`
                  : formParent
                    ? `Add subcategory under "${nodeById.get(formParent)?.name || ""}"`
                    : "Add top-level category"}
              </h2>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                onClick={() => setModalOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="admin-modal-body">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <label htmlFor="cat-name">Category name</label>
                  <input
                    id="cat-name"
                    className="admin-input"
                    value={formName}
                    onChange={(e) => {
                      setFormName(e.target.value);
                      if (!editingId) setFormSlug(slugifyCategoryName(e.target.value));
                    }}
                    required
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="cat-slug">URL slug {editingId ? "(301 created on change)" : ""}</label>
                  <input
                    id="cat-slug"
                    className="admin-input"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <label htmlFor="cat-parent">Parent category (Move)</label>
                  <select
                    id="cat-parent"
                    className="admin-select"
                    value={formParent}
                    onChange={(e) => setFormParent(e.target.value)}
                  >
                    <option value="">None — Top-level category (Level 1)</option>
                    {flat
                      .filter((c) => c.level < 3 && !disallowedParents.has(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.level === 2 ? `↳ ${c.name}` : c.name} (L{c.level})
                        </option>
                      ))}
                  </select>
                </div>

                {!formParent ? (
                  <div className="admin-field">
                    <label htmlFor="cat-group">Home page group</label>
                    <select
                      id="cat-group"
                      className="admin-select"
                      value={formGroupId}
                      onChange={(e) => setFormGroupId(e.target.value)}
                    >
                      <option value="">None</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="admin-field">
                    <label>Level</label>
                    <div style={{ paddingTop: 8, fontSize: 13, color: "#5c574f" }}>
                      Subcategory (Level {(nodeById.get(formParent)?.level || 1) + 1})
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={formVisible}
                    onChange={(e) => setFormVisible(e.target.checked)}
                  />
                  <span>Visible on storefront</span>
                </label>
                {!formParent ? (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={formShowOnHome}
                      onChange={(e) => setFormShowOnHome(e.target.checked)}
                    />
                    <span>Show on homepage</span>
                  </label>
                ) : null}
              </div>

              <div className="admin-field">
                <label>Category icon (Lucide icon or upload image to R2)</label>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <CategoryIconBadge
                    icon={formIcon}
                    alt={formName}
                    size={28}
                    imageBaseUrl={imageBaseUrl}
                  />
                  <input
                    className="admin-input"
                    style={{ maxWidth: 220 }}
                    placeholder="Filter icons..."
                    value={iconSearch}
                    onChange={(e) => setIconSearch(e.target.value)}
                  />
                  <label className="admin-btn admin-btn-sm" style={{ cursor: "pointer" }}>
                    <Upload size={13} />
                    <span>{uploadingIcon ? "Uploading..." : "Upload icon image"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: "none" }}
                      onChange={handleIconUpload}
                    />
                  </label>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    maxHeight: 110,
                    overflowY: "auto",
                    padding: 6,
                    border: "1px solid var(--line, #d9d4cb)",
                    borderRadius: 7,
                    marginTop: 6,
                  }}
                >
                  {LUCIDE_ICON_NAMES.filter((n) =>
                    n.toLowerCase().includes(iconSearch.trim().toLowerCase()),
                  ).map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      className={`admin-btn admin-btn-sm ${
                        formIcon === iconName ? "admin-btn-primary" : ""
                      }`}
                      onClick={() => setFormIcon(iconName)}
                    >
                      <CategoryIconBadge icon={iconName} size={14} />
                      <span>{iconName}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="admin-field">
                <label htmlFor="cat-short-desc">Short description (sub-category subtitle)</label>
                <input
                  id="cat-short-desc"
                  className="admin-input"
                  value={formShortDesc}
                  onChange={(e) => setFormShortDesc(e.target.value)}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div className="admin-field">
                  <label htmlFor="cat-h1">H1 Page title override</label>
                  <input
                    id="cat-h1"
                    className="admin-input"
                    value={formPageTitle}
                    onChange={(e) => setFormPageTitle(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="cat-meta-title">Custom SEO meta title</label>
                  <input
                    id="cat-meta-title"
                    className="admin-input"
                    value={formMetaTitle}
                    onChange={(e) => setFormMetaTitle(e.target.value)}
                  />
                </div>
              </div>

              <div className="admin-field">
                <label htmlFor="cat-title-template">
                  Product title template (e.g. {"{Brand} {Model} 18650 {Chemistry} Cell, {Capacity}mAh {Voltage}V {Max discharge}A"})
                </label>
                <input
                  id="cat-title-template"
                  className="admin-input"
                  value={formTitleTemplate}
                  onChange={(e) => setFormTitleTemplate(e.target.value)}
                  placeholder="{Brand} {Model} ..."
                />
              </div>

              <div className="admin-field">
                <label htmlFor="cat-meta-desc">SEO meta description</label>
                <textarea
                  id="cat-meta-desc"
                  className="admin-textarea"
                  rows={2}
                  value={formMetaDesc}
                  onChange={(e) => setFormMetaDesc(e.target.value)}
                />
              </div>

              <div className="admin-field">
                <label>Category intro text (Rich text rendered above products)</label>
                <RichTextEditor value={formIntro} onChange={setFormIntro} fullToolbar={false} />
              </div>

              <div className="admin-field">
                <label>Category Filters / Specifications (inherited by subcategories)</label>
                {inheritedFiltersPreview.length > 0 ? (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 7,
                      background: "#faf8f4",
                      border: "1px solid #e5dfd5",
                      fontSize: 12,
                      marginBottom: 8,
                    }}
                  >
                    <strong>Inherited from parent:</strong>{" "}
                    {inheritedFiltersPreview.map((f) => `${f.name} (${f.type})`).join(", ")}
                  </div>
                ) : null}

                {formFilters.map((flt, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.1fr 0.9fr 1fr 0.6fr 0.85fr auto auto auto",
                      gap: 6,
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <input
                      className="admin-input"
                      placeholder="Filter name"
                      value={flt.name}
                      onChange={(e) => {
                        const copy = [...formFilters];
                        copy[idx] = { ...flt, name: e.target.value };
                        setFormFilters(copy);
                      }}
                      required
                    />
                    <select
                      className="admin-select"
                      value={flt.type}
                      onChange={(e) => {
                        const copy = [...formFilters];
                        copy[idx] = {
                          ...flt,
                          type: e.target.value as CategoryFilterDef["type"],
                        };
                        setFormFilters(copy);
                      }}
                    >
                      <option value="text">text</option>
                      <option value="number">number</option>
                      <option value="dropdown">dropdown</option>
                      <option value="multi_select">multi_select</option>
                      <option value="boolean">yes/no</option>
                    </select>
                    <input
                      className="admin-input"
                      placeholder="Options (comma-sep)"
                      value={(flt.options || []).join(", ")}
                      disabled={flt.type === "text" || flt.type === "number" || flt.type === "boolean"}
                      onChange={(e) => {
                        const copy = [...formFilters];
                        copy[idx] = {
                          ...flt,
                          options: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setFormFilters(copy);
                      }}
                    />
                    <input
                      className="admin-input"
                      placeholder="Unit"
                      value={flt.unit || ""}
                      onChange={(e) => {
                        const copy = [...formFilters];
                        copy[idx] = { ...flt, unit: e.target.value || null };
                        setFormFilters(copy);
                      }}
                    />
                    <select
                      className="admin-select"
                      value={flt.spec_group || "General"}
                      onChange={(e) => {
                        const copy = [...formFilters];
                        copy[idx] = {
                          ...flt,
                          spec_group: e.target.value as CategoryFilterDef["spec_group"],
                        };
                        setFormFilters(copy);
                      }}
                    >
                      <option value="General">General</option>
                      <option value="Electrical">Electrical</option>
                      <option value="Physical">Physical</option>
                      <option value="Certifications">Certifications</option>
                    </select>
                    <label style={{ fontSize: 11, display: "flex", gap: 4, alignItems: "center", whiteSpace: "nowrap" }}>
                      <input
                        type="checkbox"
                        checked={flt.filterable !== false}
                        onChange={(e) => {
                          const copy = [...formFilters];
                          copy[idx] = { ...flt, filterable: e.target.checked };
                          setFormFilters(copy);
                        }}
                      />
                      <span>Show as filter</span>
                    </label>
                    <label style={{ fontSize: 11, display: "flex", gap: 4, alignItems: "center", whiteSpace: "nowrap" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(flt.key_spec)}
                        onChange={(e) => {
                          const copy = [...formFilters];
                          copy[idx] = { ...flt, key_spec: e.target.checked };
                          setFormFilters(copy);
                        }}
                      />
                      <span>Key spec</span>
                    </label>
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      onClick={() =>
                        setFormFilters((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    onClick={() =>
                      setFormFilters((prev) => [
                        ...prev,
                        {
                          name: "",
                          type: "text",
                          options: [],
                          unit: "",
                          filterable: true,
                          key_spec: false,
                          spec_group: "General",
                        },
                      ])
                    }
                  >
                    + Add filter field
                  </button>
                </div>
              </div>

              <div className="admin-field">
                <label>Related categories</label>
                <input
                  className="admin-input"
                  placeholder="Search related categories..."
                  value={relatedSearch}
                  onChange={(e) => setRelatedSearch(e.target.value)}
                />
                <div
                  style={{
                    maxHeight: 140,
                    overflowY: "auto",
                    border: "1px solid var(--line, #d9d4cb)",
                    borderRadius: 7,
                    padding: 8,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {flat
                    .filter(
                      (c) =>
                        c.id !== editingId &&
                        (!relatedSearch.trim() ||
                          c.name.toLowerCase().includes(relatedSearch.trim().toLowerCase())),
                    )
                    .slice(0, 40)
                    .map((c) => {
                      const checked = formRelatedIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 12,
                            padding: "3px 7px",
                            borderRadius: 5,
                            border: "1px solid #d9d4cb",
                            background: checked ? "#f5ebe4" : "#fff",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setFormRelatedIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((x) => x !== c.id)
                                  : [...prev, c.id],
                              )
                            }
                          />
                          <span>{c.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="admin-modal-foot">
              <button
                type="button"
                className="admin-btn"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="admin-btn admin-btn-primary"
                disabled={busy}
              >
                {busy ? "Saving..." : editingId ? "Save changes" : "Create category"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name || ""}"?`}
        message={`This will permanently remove "${deleteTarget?.name || ""}" if it has no child categories or products, and set up a 301 redirect from its URL.`}
        confirmLabel="Delete category"
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
