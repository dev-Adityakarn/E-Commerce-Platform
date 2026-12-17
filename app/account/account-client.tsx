"use client";

import React, { useState } from "react";
import Link from "next/link";

type AccountInfo = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  isAdminStaff: boolean;
};

export function AccountClient({ initialAccount }: { initialAccount: AccountInfo }) {
  const [name, setName] = useState(initialAccount.name);
  const [email, setEmail] = useState(initialAccount.email);
  const [mobile, setMobile] = useState(initialAccount.mobile);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProfileMsg("");
    setProfileErr("");
    try {
      const res = await fetch("/api/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, mobile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileErr(data.error || "Failed to update details.");
      } else {
        setProfileMsg("Account details saved.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setPwMsg("");
    setPwErr("");
    try {
      const res = await fetch("/api/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "password",
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwErr(data.error || "Failed to update password.");
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setPwMsg("Password updated. Other sessions have been signed out.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/");
  }

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <p className="eyebrow">Account settings</p>
          <h1 style={{ margin: 0 }}>Your Account</h1>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/orders" className="btn-secondary-link">
            Your Orders
          </Link>
          {initialAccount.isAdminStaff ? (
            <Link href="/admin" className="btn-secondary-link">
              Admin Panel
            </Link>
          ) : null}
          <button
            type="button"
            className="btn-secondary-link"
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
      </div>

      <section className="auth-card" style={{ maxWidth: "none", marginBottom: 18 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Profile Details</h2>
        {profileErr ? <p className="notice auth-error">{profileErr}</p> : null}
        {profileMsg ? <p className="notice">{profileMsg}</p> : null}

        <form onSubmit={saveProfile} className="auth-form">
          <div className="auth-field">
            <label htmlFor="ac-name">Name</label>
            <input
              id="ac-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="ac-email">Email</label>
            <input
              id="ac-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="ac-mobile">Mobile</label>
            <input
              id="ac-mobile"
              type="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            Save changes
          </button>
        </form>
      </section>

      <section className="auth-card" style={{ maxWidth: "none" }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Change Password</h2>
        {pwErr ? <p className="notice auth-error">{pwErr}</p> : null}
        {pwMsg ? <p className="notice">{pwMsg}</p> : null}

        <form onSubmit={changePassword} className="auth-form">
          <div className="auth-field">
            <label htmlFor="ac-cur-pw">Current password</label>
            <input
              id="ac-cur-pw"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="ac-new-pw">New password (min 8 characters)</label>
            <input
              id="ac-new-pw"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="buy" disabled={busy}>
            Update password
          </button>
        </form>
      </section>
    </div>
  );
}
