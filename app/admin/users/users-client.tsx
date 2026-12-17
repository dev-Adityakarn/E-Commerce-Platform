"use client";

import React, { useState } from "react";
import {
  ALL_PERMISSION_CODES,
  PERMISSION_LABELS,
} from "../../../lib/permissions.mjs";
import { ConfirmDialog } from "../components/confirm-dialog";

type RoleRow = {
  id: string;
  name: string;
  slug: string;
  permissions: string[];
  is_system: boolean;
  user_count: number;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  seller_id: string | null;
  roles: { id: string; name: string; slug: string }[];
};

export function UsersClient({
  currentUserId,
  actorIsSuperAdmin,
  initialUsers,
  initialRoles,
  initialTotal,
}: {
  currentUserId: string;
  actorIsSuperAdmin: boolean;
  initialUsers: UserRow[];
  initialRoles: RoleRow[];
  initialTotal: number;
}) {
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [roles, setRoles] = useState<RoleRow[]>(initialRoles);
  const [total, setTotal] = useState(initialTotal);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Role editor state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState("");
  const [rolePerms, setRolePerms] = useState<string[]>([]);
  const [roleFormOpen, setRoleFormOpen] = useState(false);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleRow | null>(null);

  async function refreshAll(q = search) {
    const res = await fetch(`/api/admin/users?search=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (res.ok) {
      setUsers(data.users);
      setRoles(data.roles);
      setTotal(data.total);
    }
  }

  async function handleToggleUserRole(user: UserRow, role: RoleRow) {
    setError("");
    setNotice("");
    const currentIds = new Set(user.roles.map((r) => r.id));
    if (currentIds.has(role.id)) {
      currentIds.delete(role.id);
    } else {
      currentIds.add(role.id);
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: user.id,
          roleIds: Array.from(currentIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update roles.");
      } else {
        setNotice(`Updated roles for ${user.email}.`);
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  function openNewRole() {
    setEditingRoleId(null);
    setRoleName("");
    setRolePerms([]);
    setRoleFormOpen(true);
  }

  function openEditRole(role: RoleRow) {
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRolePerms([...role.permissions]);
    setRoleFormOpen(true);
  }

  async function handleSaveRole(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const method = editingRoleId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/roles", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingRoleId,
          name: roleName,
          permissions: rolePerms,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save role.");
      } else {
        setRoleFormOpen(false);
        setNotice(editingRoleId ? `Updated role "${roleName}".` : `Created role "${roleName}".`);
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRole() {
    if (!deleteRoleTarget) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/roles?id=${deleteRoleTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete role.");
      } else {
        setNotice(`Deleted custom role "${deleteRoleTarget.name}".`);
        await refreshAll();
      }
    } finally {
      setBusy(false);
      setDeleteRoleTarget(null);
    }
  }

  return (
    <div>
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Users & Roles</h1>
      <p style={{ margin: "0 0 18px", color: "#5c574f", fontSize: 14 }}>
        Assign staff/seller roles by account and create custom permission roles.
      </p>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      <section className="admin-card" style={{ marginBottom: 20 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>Accounts ({total})</h2>
          <form
            style={{ display: "flex", gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              void refreshAll(search);
            }}
          >
            <input
              className="admin-input"
              placeholder="Search name, email, or mobile"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 250 }}
            />
            <button type="submit" className="admin-btn">
              Search
            </button>
          </form>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Assigned Roles</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const userRoleSlugs = new Set(u.roles.map((r) => r.slug));
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {u.name} {isSelf ? <span className="admin-badge admin-badge-muted">You</span> : null}
                      </div>
                      <div style={{ color: "#5c574f", fontSize: 12 }}>{u.email}</div>
                      <div style={{ color: "#6e6a63", fontSize: 12 }}>{u.mobile}</div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                        {roles.map((r) => {
                          const checked = userRoleSlugs.has(r.slug);
                          const blockedSuper = r.slug === "super-admin" && !actorIsSuperAdmin;
                          return (
                            <label
                              key={r.id}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "5px 9px",
                                borderRadius: 6,
                                border: "1px solid var(--line, #d9d4cb)",
                                background: checked ? "#f5ebe4" : "#fff",
                                opacity: isSelf || blockedSuper ? 0.55 : 1,
                                cursor: isSelf || blockedSuper ? "not-allowed" : "pointer",
                                fontSize: 13,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={busy || isSelf || blockedSuper}
                                onChange={() => handleToggleUserRole(u, r)}
                              />
                              <span>{r.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 ? (
                <tr>
                  <td colSpan={2} style={{ color: "#6e6a63" }}>
                    No accounts matched your search.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>Roles & Permissions</h2>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={openNewRole}
          >
            + Create custom role
          </button>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Permissions</th>
                <th>Users</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    {r.is_system ? (
                      <span className="admin-badge admin-badge-muted">Built-in</span>
                    ) : (
                      <span className="admin-badge admin-badge-pending">Custom</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {(r.permissions || []).map((p) => (
                        <span key={p} className="admin-badge admin-badge-draft">
                          {(PERMISSION_LABELS as Record<string, string>)[p] || p}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>{r.user_count}</td>
                  <td>
                    {!r.is_system ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          onClick={() => openEditRole(r)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger"
                          onClick={() => setDeleteRoleTarget(r)}
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <span style={{ color: "#6e6a63", fontSize: 12 }}>Immutable</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {roleFormOpen ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <form className="admin-modal" style={{ maxWidth: 520 }} onSubmit={handleSaveRole}>
            <div className="admin-modal-head">
              <h3 style={{ margin: 0, fontSize: 17 }}>
                {editingRoleId ? "Edit custom role" : "Create custom role"}
              </h3>
            </div>
            <div className="admin-modal-body">
              <div className="admin-field">
                <label htmlFor="role-name-input">Role name</label>
                <input
                  id="role-name-input"
                  className="admin-input"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  required
                />
              </div>
              <div className="admin-field">
                <label>Permissions</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {ALL_PERMISSION_CODES.map((code: string) => {
                    const checked = rolePerms.includes(code);
                    return (
                      <label
                        key={code}
                        style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setRolePerms((prev) =>
                              prev.includes(code)
                                ? prev.filter((x) => x !== code)
                                : [...prev, code],
                            );
                          }}
                        />
                        <span>
                          {(PERMISSION_LABELS as Record<string, string>)[code] || code}{" "}
                          <code style={{ fontSize: 11, color: "#6e6a63" }}>({code})</code>
                        </span>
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
                onClick={() => setRoleFormOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="admin-btn admin-btn-primary"
                disabled={busy || rolePerms.length === 0 || !roleName.trim()}
              >
                Save role
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteRoleTarget)}
        title={`Delete role "${deleteRoleTarget?.name || ""}"?`}
        message="Users who held only this custom role will lose access granted by it."
        confirmLabel="Delete role"
        busy={busy}
        onConfirm={handleDeleteRole}
        onCancel={() => setDeleteRoleTarget(null)}
      />
    </div>
  );
}
