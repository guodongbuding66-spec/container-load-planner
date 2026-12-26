"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import { setAppLanguage, SUPPORTED_LANGUAGES, useLanguage, useInitialLocaleReady, type UiLanguage } from "./language";
import { PUBLIC_SITE_COPY } from "./public-site-copy";

const NAV_ITEMS = [
  { href: "/", label: "overview" },
  { href: "/cases", label: "cases" },
  { href: "/tools", label: "tools" },
  { href: "/integrations", label: "integrations" },
  { href: "/pricing", label: "pricing" },
  { href: "/benchmarks", label: "benchmarks" },
  { href: "/help", label: "help" },
] as const;

export function PublicSiteHeader({ dark = false }: { dark?: boolean }) {
  const lang = useLanguage();
  const interactive = useInitialLocaleReady();
  const text = PUBLIC_SITE_COPY[lang];
  const pathname = usePathname();
  const navId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const bg = dark ? "rgba(9, 14, 22, 0.88)" : "rgba(255, 255, 255, 0.94)";
  const border = dark ? "rgba(148, 163, 184, 0.16)" : "#e2e8f0";
  const ink = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#475569";

  return (
    <header
      className="public-site-header"
      onKeyDown={event => {
        if (event.key !== "Escape" || !menuOpen) return;
        setMenuOpen(false);
        menuButton.current?.focus();
      }}
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        backdropFilter: "blur(14px)",
        background: bg,
        borderBottom: `1px solid ${border}`,
        color: ink,
      }}
    >
      <div
        className="public-site-header-inner"
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          padding: "12px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <Link
          href="/"
          prefetch={pathname === "/" || pathname === "/landing" ? false : undefined}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            textDecoration: "none",
            color: ink,
            fontWeight: 800,
            fontSize: 17,
            letterSpacing: "-0.02em",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 28,
              height: 28,
              borderRadius: 7,
              background: "linear-gradient(135deg, #0f766e, #0284c7)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            CF
          </span>
          <span>CargoFit</span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "2px 6px",
              borderRadius: 99,
              background: dark ? "rgba(20, 184, 166, 0.18)" : "#e6f4f0",
              color: dark ? "#5eead4" : "#0f766e",
            }}
          >
            v{BUILD_METADATA.appVersion}
          </span>
        </Link>

        <button
          ref={menuButton}
          type="button"
          className="public-site-menu-toggle"
          aria-controls={navId}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(open => !open)}
        >
          {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          {text.menu}
        </button>

        <nav
          id={navId}
          className="public-site-navigation"
          data-expanded={menuOpen}
          aria-label={text.navigation}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || (item.href === "/" && pathname === "/landing") || (item.href === "/tools" && pathname?.startsWith("/tools"));
            return (
              <Link
                key={item.href}
                prefetch={pathname === "/" || pathname === "/landing" ? false : undefined}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                style={{
                  textDecoration: "none",
                  fontSize: 14,
                  fontWeight: active ? 700 : 500,
                  color: active ? (dark ? "#5eead4" : "#0f766e") : muted,
                  borderBottom: active ? `2px solid ${dark ? "#5eead4" : "#0f766e"}` : "2px solid transparent",
                  paddingBottom: 2,
                }}
              >
                {text[item.label]}
              </Link>
            );
          })}
        </nav>

        <div className="public-site-header-actions" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <select
            aria-label={text.language}
            disabled={!interactive}
            value={lang}
            onChange={(e) => setAppLanguage(e.target.value as UiLanguage)}
            style={{
              padding: "6px 10px",
              borderRadius: 8,
              border: `1px solid ${border}`,
              background: dark ? "#111827" : "#ffffff",
              color: ink,
              fontSize: 13,
            }}
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <Link
            prefetch={false}
            href="/app"
            style={{
              background: "#0f766e",
              color: "#ffffff",
              padding: "8px 16px",
              borderRadius: 8,
              textDecoration: "none",
              fontSize: 14,
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {text.open}<span aria-hidden="true">{lang === "ar" ? " ←" : " →"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicSiteFooter({ dark = false }: { dark?: boolean }) {
  const text = PUBLIC_SITE_COPY[useLanguage()];
  const bg = dark ? "#070b12" : "#f8fafc";
  const border = dark ? "rgba(148, 163, 184, 0.14)" : "#e2e8f0";
  const ink = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "#94a3b8" : "#64748b";

  return (
    <footer
      style={{
        background: bg,
        borderTop: `1px solid ${border}`,
        color: muted,
        padding: "40px 20px",
        fontSize: 13,
      }}
    >
      <div
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: 24,
        }}
      >
        <div>
          <strong style={{ color: ink, fontSize: 15 }}>CargoFit · {text.productName}</strong>
          <p style={{ margin: "8px 0 0", lineHeight: 1.6 }}>
            {text.tagline}
          </p>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: dark ? "#b7c5d1" : "#4f6576" }}>
            {text.version} <bdi dir="ltr">{BUILD_METADATA.appVersion}</bdi> · {text.engine} <bdi dir="ltr">{BUILD_METADATA.engineVersion}</bdi>
          </p>
        </div>
        <div>
          <strong style={{ color: ink }}>{text.product}</strong>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 6 }}>
            <li><Link href="/app" style={{ color: muted, textDecoration: "none" }}>{text.workbench}</Link></li>
            <li><Link href="/tools" style={{ color: muted, textDecoration: "none" }}>{text.calculators}</Link></li>
            <li><Link href="/crew" style={{ color: muted, textDecoration: "none" }}>{text.crew}</Link></li>
            <li><Link href="/cases" style={{ color: muted, textDecoration: "none" }}>{text.industry}</Link></li>
          </ul>
        </div>
        <div>
          <strong style={{ color: ink }}>{text.enterprise}</strong>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 6 }}>
            <li><Link href="/pricing" style={{ color: muted, textDecoration: "none" }}>{text.privacy}</Link></li>
            <li><Link href="/integrations" style={{ color: muted, textDecoration: "none" }}>{text.api}</Link></li>
            <li><Link href="/benchmarks" style={{ color: muted, textDecoration: "none" }}>{text.limits}</Link></li>
            <li><Link href="/help" style={{ color: muted, textDecoration: "none" }}>{text.faq}</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
