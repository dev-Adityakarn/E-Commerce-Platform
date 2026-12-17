"use client";

import React, { useState } from "react";
import { CheckCircle2, GitMerge, Plus, Trash2, Upload } from "lucide-react";
import { slugifyCategoryName } from "../../../lib/slug-utils.mjs";
import { ConfirmDialog } from "../components/confirm-dialog";

export type BrandRow = {
  id: string;
  name: string;
  slug: string;
  logo_key: string | null;
  logo_url: string | null;
  country: string | null;
  website: string | null;
  status: "Approved" | "Pending";
  product_count: number;
  created_by_name?: string | null;
};

export function BrandsClient({ initialBrands }: { initialBrands: BrandRow[] }) {
  const [brands, setBrands] = useState<BrandRow[]>(initialBrands);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCountry, setFormCountry] = useState("");
  const [formWebsite, setFormWebsite] = useState("");
  const [formLogoKey, setFormLogoKey] = useState("");
  const [formLogoUrl, setFormLogoUrl] = useState("");
  const [formStatus, setFormStatus] = useState<"Approved" | "Pending">("Approved");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Merge modal
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState("");
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BrandRow | null>(null);

  async function refreshBrands(q = search) {
    const res = await fetch(`/api/admin/brands?search=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (res.ok) setBrands(data.brands || []);
  }

  function openNew() {
    setEditingId(null);
    setFormName("");
    setFormSlug("");
    setFormCountry("");
    setFormWebsite("");
    setFormLogoKey("");
    setFormLogoUrl("");
    setFormStatus("Approved");
    setModalOpen(true);
  }

  function openEdit(b: BrandRow) {
    setEditingId(b.id);
    setFormName(b.name);
    setFormSlug(b.slug);
    setFormCountry(b.country || "");
    setFormWebsite(b.website || "");
    setFormLogoKey(b.logo_key || "");
    setFormLogoUrl(b.logo_url || "");
    setFormStatus(b.status);
    setModalOpen(true);
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("kind", "brand");
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to upload brand logo.");
      } else {
        setFormLogoKey(data.key);
        setFormLogoUrl(data.url);
      }
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        name: formName.trim(),
        slug: formSlug.trim() || slugifyCategoryName(formName),
        country: formCountry.trim() || null,
        website: formWebsite.trim() || null,
        logo_key: formLogoKey || null,
        status: formStatus,
      };
      const res = await fetch(
        editingId ? `/api/admin/brands/${editingId}` : "/api/admin/brands",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save brand.");
      } else {
        setModalOpen(false);
        setNotice(editingId ? `Updated "${formName}".` : `Created "${formName}".`);
        await refreshBrands();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(b: BrandRow) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/brands/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: b.name,
          slug: b.slug,
          country: b.country,
          website: b.website,
          logo_key: b.logo_key,
          status: "Approved",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to approve brand.");
      } else {
        setNotice(`Approved "${b.name}".`);
        await refreshBrands();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleMerge(e: React.FormEvent) {
    e.preventDefault();
    if (!mergeSourceId || !mergeTargetId) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/brands/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: mergeSourceId, targetId: mergeTargetId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Merge failed.");
      } else {
        setMergeOpen(false);
        setNotice(`Merged brand and updated ${data.movedCount} product(s).`);
        await refreshBrands();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/brands/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Cannot delete brand.");
      } else {
        setNotice(`Deleted "${deleteTarget.name}".`);
        await refreshBrands();
      }
    } finally {
      setBusy(false);
      setDeleteTarget(null);
    }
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
          <h1 style={{ margin: 0, fontSize: 24 }}>Brands ({brands.length})</h1>
          <p style={{ margin: "4px 0 0", color: "#5c574f", fontSize: 14 }}>
            Approve seller brand suggestions, manage logos, and merge duplicate brands cleanly.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="admin-btn"
            onClick={() => {
              setMergeSourceId(brands[0]?.id || "");
              setMergeTargetId(brands[1]?.id || "");
              setMergeOpen(true);
            }}
            disabled={brands.length < 2}
          >
            <GitMerge size={15} />
            <span>Merge brands</span>
          </button>
          <button type="button" className="admin-btn admin-btn-primary" onClick={openNew}>
            <Plus size={15} />
            <span>Add brand</span>
          </button>
        </div>
      </div>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      <div className="admin-card" style={{ marginBottom: 14 }}>
        <form
          style={{ display: "flex", gap: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            void refreshBrands();
          }}
        >
          <input
            className="admin-input"
            placeholder="Search brands by name or slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="admin-btn">
            Filter
          </button>
        </form>
      </div>

      <div className="admin-card" style={{ padding: 0 }}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Country</th>
                <th>Website</th>
                <th>Status</th>
                <th>Products</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {b.logo_url ? (
                        <img
                          src={b.logo_url}
                          alt={b.name}
                          width={34}
                          height={34}
                          style={{ objectFit: "contain", borderRadius: 4, border: "1px solid #e5dfd5" }}
                        />
                      ) : null}
                      <div>
                        <div style={{ fontWeight: 600 }}>{b.name}</div>
                        <code style={{ fontSize: 11, color: "#6e6a63" }}>{b.slug}</code>
                      </div>
                    </div>
                  </td>
                  <td>{b.country || "—"}</td>
                  <td>
                    {b.website ? (
                      <a href={b.website} target="_blank" rel="noopener noreferrer">
                        {b.website}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <span
                      className={`admin-badge ${
                        b.status === "Approved" ? "admin-badge-live" : "admin-badge-pending"
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td>{b.product_count}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {b.status === "Pending" ? (
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-accent"
                          onClick={() => handleApprove(b)}
                          disabled={busy}
                        >
                          <CheckCircle2 size={13} />
                          <span>Approve</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        onClick={() => openEdit(b)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm admin-btn-danger"
                        onClick={() => setDeleteTarget(b)}
                        aria-label={`Delete ${b.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {brands.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: "#6e6a63" }}>
                    No brands matched your query.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form className="admin-modal" style={{ maxWidth: 560 }} onSubmit={handleSave}>
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>{editingId ? "Edit brand" : "Add brand"}</h2>
              <button type="button" className="admin-btn admin-btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <div className="admin-modal-body">
              <div className="admin-field">
                <label htmlFor="brand-name">Brand name</label>
                <input
                  id="brand-name"
                  className="admin-input"
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (!editingId) setFormSlug(slugifyCategoryName(e.target.value));
                  }}
                  required
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="brand-slug">Slug</label>
                  <input
                    id="brand-slug"
                    className="admin-input"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="brand-status">Status</label>
                  <select
                    id="brand-status"
                    className="admin-select"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as "Approved" | "Pending")}
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="admin-field">
                  <label htmlFor="brand-country">Country</label>
                  <input
                    id="brand-country"
                    className="admin-input"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    placeholder="e.g. India, South Korea"
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="brand-website">Official Website</label>
                  <input
                    id="brand-website"
                    className="admin-input"
                    value={formWebsite}
                    onChange={(e) => setFormWebsite(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              </div>
              <div className="admin-field">
                <label>Brand logo (optional)</label>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  {formLogoUrl ? (
                    <img
                      src={formLogoUrl}
                      alt="Brand logo preview"
                      width={48}
                      height={48}
                      style={{ objectFit: "contain", borderRadius: 6, border: "1px solid #d9d4cb" }}
                    />
                  ) : null}
                  <label className="admin-btn admin-btn-sm" style={{ cursor: "pointer" }}>
                    <Upload size={13} />
                    <span>{uploadingLogo ? "Uploading..." : "Upload logo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: "none" }}
                      onChange={handleLogoUpload}
                    />
                  </label>
                  {formLogoKey ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm"
                      onClick={() => {
                        setFormLogoKey("");
                        setFormLogoUrl("");
                      }}
                    >
                      Remove logo
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="admin-modal-foot">
              <button type="button" className="admin-btn" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save brand"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {mergeOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form className="admin-modal" style={{ maxWidth: 480 }} onSubmit={handleMerge}>
            <div className="admin-modal-head">
              <h2 style={{ margin: 0, fontSize: 18 }}>Merge duplicate brands</h2>
              <button type="button" className="admin-btn admin-btn-sm" onClick={() => setMergeOpen(false)}>
                Close
              </button>
            </div>
            <div className="admin-modal-body">
              <p style={{ margin: 0, fontSize: 13, color: "#5c574f" }}>
                Move all products from the duplicate source brand into the target brand, then remove the duplicate.
              </p>
              <div className="admin-field">
                <label htmlFor="merge-src">Source brand (will be deleted)</label>
                <select
                  id="merge-src"
                  className="admin-select"
                  value={mergeSourceId}
                  onChange={(e) => setMergeSourceId(e.target.value)}
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.product_count} products)
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="merge-tgt">Target brand (keeps all products)</label>
                <select
                  id="merge-tgt"
                  className="admin-select"
                  value={mergeTargetId}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.product_count} products)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="admin-modal-foot">
              <button type="button" className="admin-btn" onClick={() => setMergeOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="admin-btn admin-btn-danger" disabled={busy}>
                Merge brands
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete brand "${deleteTarget?.name || ""}"?`}
        message="Brands still linked to products cannot be deleted until reassigned or merged."
        confirmLabel="Delete brand"
        danger
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
