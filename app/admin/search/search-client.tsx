"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

type SynonymGroup = {
  id: string;
  group_label: string;
  terms: string[];
};

type CorrectionRow = {
  id: string;
  wrong_term: string;
  corrected_term: string;
};

type SearchReports = {
  days: number;
  topSearches: { query: string; searches: number; avg_results: number; clicks: number }[];
  zeroResultSearches: { query: string; searches: number; last_searched_at: string }[];
  zeroClickSearches: { query: string; searches: number; avg_results: number; last_searched_at: string }[];
};

export function SearchSettingsClient({
  initialSynonyms,
  initialCorrections,
  initialReports,
}: {
  initialSynonyms: SynonymGroup[];
  initialCorrections: CorrectionRow[];
  initialReports: SearchReports;
}) {
  const [tab, setTab] = useState<"synonyms" | "corrections" | "reports">("synonyms");
  const [synonyms, setSynonyms] = useState<SynonymGroup[]>(initialSynonyms);
  const [corrections, setCorrections] = useState<CorrectionRow[]>(initialCorrections);
  const [reports, setReports] = useState<SearchReports>(initialReports);
  const [reportDays, setReportDays] = useState<7 | 30>(7);

  const [synLabel, setSynLabel] = useState("");
  const [synTermsText, setSynTermsText] = useState("");
  const [editingSynId, setEditingSynId] = useState<string | null>(null);

  const [corrWrong, setCorrWrong] = useState("");
  const [corrFixed, setCorrFixed] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshSettings() {
    const res = await fetch("/api/admin/search/settings");
    const data = await res.json();
    if (res.ok) {
      setSynonyms(data.synonyms || []);
      setCorrections(data.corrections || []);
    }
  }

  async function loadReports(days: 7 | 30) {
    setReportDays(days);
    const res = await fetch(`/api/admin/search/reports?days=${days}`);
    const data = await res.json();
    if (res.ok) setReports(data);
  }

  async function handleSaveSynonym(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const terms = synTermsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/search/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingSynId,
          group_label: synLabel,
          terms,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save synonym group.");
      } else {
        setSynLabel("");
        setSynTermsText("");
        setEditingSynId(null);
        setNotice("Synonym group saved and search index refreshed.");
        await refreshSettings();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCorrection(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/search/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "correction",
          wrong_term: corrWrong,
          corrected_term: corrFixed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save correction.");
      } else {
        setCorrWrong("");
        setCorrFixed("");
        setNotice("Search correction saved.");
        await refreshSettings();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(kind: "synonym" | "correction", id: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/admin/search/settings?kind=${kind}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Delete failed.");
      } else {
        await refreshSettings();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Search Settings & Reports</h1>
        <p style={{ margin: "4px 0 0", color: "#5c574f", fontSize: 14 }}>
          Manage two-way synonym groups, one-way model/typo corrections, and 7/30-day search performance.
        </p>
      </div>

      <div className="admin-tabs">
        <button
          type="button"
          className={`admin-btn ${tab === "synonyms" ? "admin-btn-primary" : ""}`}
          onClick={() => setTab("synonyms")}
        >
          Synonyms ({synonyms.length})
        </button>
        <button
          type="button"
          className={`admin-btn ${tab === "corrections" ? "admin-btn-primary" : ""}`}
          onClick={() => setTab("corrections")}
        >
          Corrections ({corrections.length})
        </button>
        <button
          type="button"
          className={`admin-btn ${tab === "reports" ? "admin-btn-primary" : ""}`}
          onClick={() => {
            setTab("reports");
            void loadReports(reportDays);
          }}
        >
          Search Reports
        </button>
      </div>

      {error ? <div className="admin-banner-error">{error}</div> : null}
      {notice ? <div className="admin-banner-ok">{notice}</div> : null}

      {tab === "synonyms" ? (
        <div style={{ display: "grid", gap: 14 }}>
          <form className="admin-card" onSubmit={handleSaveSynonym}>
            <h2 style={{ marginTop: 0, fontSize: 16 }}>
              {editingSynId ? "Edit synonym group" : "Add two-way synonym group"}
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr auto", gap: 10, alignItems: "end" }}>
              <div className="admin-field">
                <label htmlFor="syn-label">Group label</label>
                <input
                  id="syn-label"
                  className="admin-input"
                  value={synLabel}
                  onChange={(e) => setSynLabel(e.target.value)}
                  placeholder="e.g. LFP / LiFePO4"
                  required
                />
              </div>
              <div className="admin-field">
                <label htmlFor="syn-terms">Equivalent terms (comma-separated)</label>
                <input
                  id="syn-terms"
                  className="admin-input"
                  value={synTermsText}
                  onChange={(e) => setSynTermsText(e.target.value)}
                  placeholder="LFP, LiFePO4, lithium iron phosphate"
                  required
                />
              </div>
              <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
                <Plus size={14} />
                <span>{editingSynId ? "Update" : "Save"}</span>
              </button>
            </div>
          </form>

          <div className="admin-card" style={{ padding: 0 }}>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Terms (two-way)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {synonyms.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.group_label}</td>
                      <td>{(s.terms || []).join("  =  ")}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm"
                            onClick={() => {
                              setEditingSynId(s.id);
                              setSynLabel(s.group_label);
                              setSynTermsText((s.terms || []).join(", "));
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm admin-btn-danger"
                            onClick={() => handleDelete("synonym", s.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "corrections" ? (
        <div style={{ display: "grid", gap: 14 }}>
          <form className="admin-card" onSubmit={handleSaveCorrection}>
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Add one-way correction (including part numbers)</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 10, alignItems: "end" }}>
              <div className="admin-field">
                <label htmlFor="corr-wrong">Misspelled / wrong query</label>
                <input
                  id="corr-wrong"
                  className="admin-input"
                  value={corrWrong}
                  onChange={(e) => setCorrWrong(e.target.value)}
                  placeholder="e.g. 18560"
                  required
                />
              </div>
              <div className="admin-field">
                <label htmlFor="corr-fixed">Corrected term</label>
                <input
                  id="corr-fixed"
                  className="admin-input"
                  value={corrFixed}
                  onChange={(e) => setCorrFixed(e.target.value)}
                  placeholder="e.g. 18650"
                  required
                />
              </div>
              <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>
                Save rule
              </button>
            </div>
          </form>

          <div className="admin-card" style={{ padding: 0 }}>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Misspelling</th>
                    <th>Corrected to</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map((c) => (
                    <tr key={c.id}>
                      <td><code>{c.wrong_term}</code></td>
                      <td><code>{c.corrected_term}</code></td>
                      <td>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger"
                          onClick={() => handleDelete("correction", c.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "reports" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className={`admin-btn admin-btn-sm ${reportDays === 7 ? "admin-btn-primary" : ""}`}
              onClick={() => loadReports(7)}
            >
              Last 7 days
            </button>
            <button
              type="button"
              className={`admin-btn admin-btn-sm ${reportDays === 30 ? "admin-btn-primary" : ""}`}
              onClick={() => loadReports(30)}
            >
              Last 30 days
            </button>
          </div>

          <div className="admin-card">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Top searches (Last {reports.days} days)</h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Query</th>
                  <th>Searches</th>
                  <th>Avg Results</th>
                  <th>Clicks</th>
                </tr>
              </thead>
              <tbody>
                {reports.topSearches.map((r) => (
                  <tr key={r.query}>
                    <td>{r.query}</td>
                    <td>{r.searches}</td>
                    <td>{r.avg_results}</td>
                    <td>{r.clicks}</td>
                  </tr>
                ))}
                {reports.topSearches.length === 0 ? (
                  <tr><td colSpan={4}>No searches recorded in this window.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="admin-card">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Searches with no results (Last {reports.days} days)</h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Query</th>
                  <th>Searches</th>
                  <th>Last searched</th>
                </tr>
              </thead>
              <tbody>
                {reports.zeroResultSearches.map((r) => (
                  <tr key={r.query}>
                    <td>{r.query}</td>
                    <td>{r.searches}</td>
                    <td>{new Date(r.last_searched_at).toLocaleString()}</td>
                  </tr>
                ))}
                {reports.zeroResultSearches.length === 0 ? (
                  <tr><td colSpan={3}>No zero-result searches in this window.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="admin-card">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Searches with no clicks (Last {reports.days} days)</h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Query</th>
                  <th>Searches</th>
                  <th>Avg Results</th>
                </tr>
              </thead>
              <tbody>
                {reports.zeroClickSearches.map((r) => (
                  <tr key={r.query}>
                    <td>{r.query}</td>
                    <td>{r.searches}</td>
                    <td>{r.avg_results}</td>
                  </tr>
                ))}
                {reports.zeroClickSearches.length === 0 ? (
                  <tr><td colSpan={3}>No zero-click searches in this window.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
