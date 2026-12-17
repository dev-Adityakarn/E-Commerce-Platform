"use client";

import React, { useState } from "react";
import Link from "next/link";

export function LoginClient({
  siteName,
  nextUrl,
  resetSuccess,
}: {
  siteName: string;
  nextUrl: string;
  resetSuccess: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password");
      } else {
        window.location.assign(nextUrl);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card-wrap">
      <div className="auth-card">
        <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>Sign in to {siteName}</h1>
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-muted)" }}>
          Access your orders, saved cart, and account details.
        </p>

        {resetSuccess ? (
          <p className="notice" role="status">
            Your password has been updated. Sign in with your new password.
          </p>
        ) : null}

        {error ? (
          <p className="notice auth-error" role="alert">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label htmlFor="login-password">Password</label>
              <Link href="/forgot-password" style={{ fontSize: 13 }}>
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="auth-foot">
          <span>New to {siteName}?</span>{" "}
          <Link href={nextUrl && nextUrl !== "/" ? `/sign-up?next=${encodeURIComponent(nextUrl)}` : "/sign-up"}>
            Create your account
          </Link>
        </div>
      </div>
    </div>
  );
}
