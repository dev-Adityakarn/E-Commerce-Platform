"use client";

import React, { useState } from "react";
import Link from "next/link";

export function ResetClient({
  token,
  valid,
}: {
  token: string;
  valid: boolean;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!valid) {
    return (
      <div className="auth-card-wrap">
        <div className="auth-card">
          <h1 style={{ margin: "0 0 8px", fontSize: 22 }}>
            Invalid or expired reset link
          </h1>
          <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-muted)" }}>
            This password reset link is invalid, already used, or expired after 30
            minutes.
          </p>
          <Link href="/forgot-password" className="buy" style={{ display: "inline-block", textDecoration: "none", textAlign: "center" }}>
            Request a new reset link
          </Link>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to reset password.");
      } else {
        window.location.assign("/login?reset=1");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card-wrap">
      <div className="auth-card">
        <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>Set a new password</h1>
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-muted)" }}>
          All existing sessions will be signed out after saving.
        </p>

        {error ? (
          <p className="notice auth-error" role="alert">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label htmlFor="rp-new">New password (min 8 characters)</label>
            <input
              id="rp-new"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="rp-confirm">Confirm new password</label>
            <input
              id="rp-confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            {busy ? "Saving password..." : "Reset password"}
          </button>
        </form>
      </div>
    </div>
  );
}
