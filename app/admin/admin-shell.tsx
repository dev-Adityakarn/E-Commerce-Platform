"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Award,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Package,
  PanelTop,
  Search,
  Store,
  Users,
  X,
} from "lucide-react";

type AdminShellProps = {
  siteName: string;
  logoPath: string;
  userName: string;
  userEmail: string;
  roleNames: string[];
  permissions: string[];
  children: React.ReactNode;
};

export function AdminShell({
  siteName,
  logoPath,
  userName,
  userEmail,
  roleNames,
  permissions,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const permSet = new Set(permissions);

  const navItems = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, show: true },
    {
      href: "/admin/categories",
      label: "Categories",
      icon: FolderTree,
      show: permSet.has("manage_categories"),
    },
    {
      href: "/admin/groups",
      label: "Home Page Groups",
      icon: Layers,
      show: permSet.has("manage_home_groups"),
    },
    {
      href: "/admin/banners",
      label: "Banners",
      icon: ImageIcon,
      show: permSet.has("manage_banners_strip"),
    },
    {
      href: "/admin/category-strip",
      label: "Category Strip",
      icon: PanelTop,
      show: permSet.has("manage_banners_strip"),
    },
    {
      href: "/admin/products",
      label: "Products",
      icon: Package,
      show:
        permSet.has("manage_all_products") ||
        permSet.has("manage_own_products") ||
        permSet.has("approve_products"),
    },
    {
      href: "/admin/brands",
      label: "Brands",
      icon: Award,
      show: permSet.has("manage_brands"),
    },
    {
      href: "/admin/search",
      label: "Search Settings",
      icon: Search,
      show: permSet.has("manage_search_settings"),
    },
    {
      href: "/admin/users",
      label: "Users & Roles",
      icon: Users,
      show: permSet.has("manage_users_roles"),
    },
    {
      href: "/admin/activity",
      label: "Activity Log",
      icon: Activity,
      show: permSet.has("view_activity_log"),
    },
  ].filter((item) => item.show);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="admin-root">
      {sidebarOpen ? (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}
        aria-label="Admin navigation"
      >
        <div className="admin-brand">
          <img src={logoPath} alt={siteName} width={28} height={28} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>
              {siteName}
            </div>
            <span className="admin-brand-tag">Admin</span>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            style={{ display: sidebarOpen ? "inline-flex" : "none" }}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="admin-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar-foot">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>{userName}</div>
            <div style={{ color: "#6e6a63", fontSize: 12, wordBreak: "break-word" }}>
              {userEmail}
            </div>
            <div style={{ color: "#8b3e1f", fontSize: 11, fontWeight: 600, marginTop: 3 }}>
              {roleNames.join(" · ")}
            </div>
          </div>
          <Link href="/" className="admin-btn admin-btn-sm">
            <Store size={14} aria-hidden="true" />
            <span>Back to storefront</span>
          </Link>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={handleLogout}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Open menu"
            aria-expanded={sidebarOpen}
          >
            <Menu size={18} />
            <span>Menu</span>
          </button>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{siteName} Admin</span>
          <Link href="/" className="admin-btn admin-btn-sm">
            Store
          </Link>
        </header>

        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
