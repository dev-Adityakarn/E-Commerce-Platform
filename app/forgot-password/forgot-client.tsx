"use client";

import React, { useState } from "react";
import Link from "next/link";

export function ForgotClient() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setMessage(
        data.message ||
          "If an account exists for that email, we've sent a reset link",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card-wrap">
      <div className="auth-card">
        <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>Reset password</h1>
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-muted)" }}>
          Enter the email associated with your account to receive a password reset
          link.
        </p>

        {message ? (
          <p className="notice" role="status">
            {message}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label htmlFor="fp-email">Email</label>
            <input
              id="fp-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            {busy ? "Sending link..." : "Send reset link"}
          </button>
        </form>

        <div className="auth-foot">
          <Link href="/login">Back to Sign in</Link>
        </div>
      </div>
    </div>
  );
}
