"use client";

import React, { useState } from "react";
import Link from "next/link";

export function SignUpClient({
  siteName,
  nextUrl,
}: {
  siteName: string;
  nextUrl: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, mobile, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create account.");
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
        <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>Create account</h1>
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-muted)" }}>
          Register with {siteName} to manage your orders and saved cart.
        </p>

        {error ? (
          <p className="notice auth-error" role="alert">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label htmlFor="su-name">Full name</label>
            <input
              id="su-name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="su-email">Email</label>
            <input
              id="su-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="su-mobile">Mobile number</label>
            <input
              id="su-mobile"
              type="tel"
              autoComplete="tel"
              required
              placeholder="+91 9876543210"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="su-password">Password (at least 8 characters)</label>
            <input
              id="su-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            {busy ? "Creating account..." : "Create your account"}
          </button>
        </form>

        <div className="auth-foot">
          <span>Already have an account?</span>{" "}
          <Link href={nextUrl && nextUrl !== "/" ? `/login?next=${encodeURIComponent(nextUrl)}` : "/login"}>
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
