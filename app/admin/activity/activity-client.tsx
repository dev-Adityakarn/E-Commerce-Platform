"use client";

import React, { useState } from "react";

type ActivityRow = {
  id: number;
  actor_email: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_value: unknown;
  new_value: unknown;
  created_at: string;
};

export function ActivityClient({
  initialEntries,
  initialTotal,
}: {
  initialEntries: ActivityRow[];
  initialTotal: number;
}) {
  const [entries, setEntries] = useState<ActivityRow[]>(initialEntries);
  const [total, setTotal] = useState(initialTotal);
  const [actorFilter, setActorFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  async function loadPage(nextPage = 1) {
    const qs = new URLSearchParams({
      actor: actorFilter,
      action: actionFilter,
      entityType: entityFilter,
      dateFrom,
      dateTo,
      page: String(nextPage),
    });
    const res = await fetch(`/api/admin/activity?${qs.toString()}`);
    const data = await res.json();
    if (res.ok) {
      setEntries(data.entries);
      setTotal(data.total);
      setPage(nextPage);
    }
  }

  return (
    <div>
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Activity Log</h1>
      <p style={{ margin: "0 0 16px", color: "#5c574f", fontSize: 14 }}>
        Immutable append-only audit trail of all catalog, home group, product, and RBAC
        changes ({total} entries).
      </p>

      <div className="admin-card" style={{ marginBottom: 14 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPage(1);
          }}
          style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}
        >
          <div className="admin-field" style={{ flex: "1 1 180px" }}>
            <label htmlFor="log-actor">Actor email</label>
            <input
              id="log-actor"
              className="admin-input"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              placeholder="e.g. admin@..."
            />
          </div>
          <div className="admin-field" style={{ flex: "1 1 180px" }}>
            <label htmlFor="log-action">Action</label>
            <input
              id="log-action"
              className="admin-input"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="e.g. Category, approved"
            />
          </div>
          <div className="admin-field" style={{ flex: "1 1 160px" }}>
            <label htmlFor="log-entity">Entity type</label>
            <select
              id="log-entity"
              className="admin-select"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
            >
              <option value="">All types</option>
              <option value="category">category</option>
              <option value="home_page_group">home_page_group</option>
              <option value="product">product</option>
              <option value="rbac_role">rbac_role</option>
              <option value="user_role">user_role</option>
            </select>
          </div>
          <div className="admin-field" style={{ flex: "0 1 145px" }}>
            <label htmlFor="log-from">From date</label>
            <input
              id="log-from"
              type="date"
              className="admin-input"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="admin-field" style={{ flex: "0 1 145px" }}>
            <label htmlFor="log-to">To date</label>
            <input
              id="log-to"
              type="date"
              className="admin-input"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <button type="submit" className="admin-btn admin-btn-primary">
            Filter
          </button>
        </form>
      </div>

      <div className="admin-card" style={{ padding: 0 }}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Changes</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                    {new Date(entry.created_at).toLocaleString("en-IN")}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{entry.actor_name}</div>
                    <div style={{ color: "#6e6a63", fontSize: 12 }}>{entry.actor_email}</div>
                  </td>
                  <td>
                    <span className="admin-badge admin-badge-muted">{entry.action}</span>
                  </td>
                  <td style={{ fontSize: 12 }}>
                    <div>{entry.entity_type}</div>
                    <code>{entry.entity_id}</code>
                  </td>
                  <td style={{ fontSize: 12, maxWidth: 340 }}>
                    {entry.old_value ? (
                      <div style={{ color: "#991b1b", marginBottom: 4 }}>
                        <strong>Old:</strong> <code>{JSON.stringify(entry.old_value)}</code>
                      </div>
                    ) : null}
                    {entry.new_value ? (
                      <div style={{ color: "#166534" }}>
                        <strong>New:</strong> <code>{JSON.stringify(entry.new_value)}</code>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: "#6e6a63" }}>
                    No audit entries matched.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {total > 30 ? (
          <div style={{ display: "flex", justifyContent: "space-between", padding: 12 }}>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={page <= 1}
              onClick={() => loadPage(page - 1)}
            >
              Previous
            </button>
            <span style={{ fontSize: 13 }}>Page {page}</span>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={page * 30 >= total}
              onClick={() => loadPage(page + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
