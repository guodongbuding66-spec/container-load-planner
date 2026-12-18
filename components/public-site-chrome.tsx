"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import { setAppLanguage, SUPPORTED_LANGUAGES, tr, useLanguage, type UiLanguage } from "./language";

const NAV_ITEMS = [
  { href: "/", zh: "产品首页", en: "Overview" },
  { href: "/cases", zh: "行业案例", en: "Cases" },
  { href: "/tools", zh: "免费工具", en: "Free Tools" },
  { href: "/integrations", zh: "企业集成", en: "Integrations" },
  { href: "/pricing", zh: "服务方案", en: "Pricing" },
  { href: "/benchmarks", zh: "公开基准", en: "Benchmarks" },
  { href: "/help", zh: "教程帮助", en: "Help" },
] as const;

export function PublicSiteHeader({ dark = false }: { dark?: boolean }) {
  const lang = useLanguage();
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
          href="/landing"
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
          {tr("导航", "Menu")}
        </button>

        <nav
          id={navId}
          className="public-site-navigation"
          data-expanded={menuOpen}
          aria-label={tr("主导航", "Primary navigation")}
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
                {tr(item.zh, item.en)}
              </Link>
            );
          })}
        </nav>

        <div className="public-site-header-actions" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <select
            aria-label={tr("界面语言", "Interface language")}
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
            {tr("免费开始装柜 →", "Open Workbench →")}
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicSiteFooter({ dark = false }: { dark?: boolean }) {
  useLanguage();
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
          <strong style={{ color: ink, fontSize: 15 }}>CargoFit · {tr("装柜智算", "Container Load Planner")}</strong>
          <p style={{ margin: "8px 0 0", lineHeight: 1.6 }}>
            {tr(
              "面向外贸业务、跟单、包装工程与仓库现场的 3D 装柜、打托、CAD 自由调整与单证协同平台。",
              "3D container load planning, pallet engineering, CAD manual layout, and warehouse handover.",
            )}
          </p>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: dark ? "#b7c5d1" : "#4f6576" }}>
            Version {BUILD_METADATA.appVersion} · Engine {BUILD_METADATA.engineVersion}
          </p>
        </div>
        <div>
          <strong style={{ color: ink }}>{tr("产品与工作台", "Product")}</strong>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 6 }}>
            <li><Link href="/app" style={{ color: muted, textDecoration: "none" }}>{tr("3D 装柜工作台", "3D Loading Workbench")}</Link></li>
            <li><Link href="/tools" style={{ color: muted, textDecoration: "none" }}>{tr("12 个免费外贸工具", "12 Free Trade Calculators")}</Link></li>
            <li><Link href="/crew" style={{ color: muted, textDecoration: "none" }}>{tr("现场扫码装柜页", "Field Crew Mobile")}</Link></li>
            <li><Link href="/cases" style={{ color: muted, textDecoration: "none" }}>{tr("行业可复算案例", "Reproducible Industry Cases")}</Link></li>
          </ul>
        </div>
        <div>
          <strong style={{ color: ink }}>{tr("企业与验证", "Enterprise & Verification")}</strong>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 6 }}>
            <li><Link href="/pricing" style={{ color: muted, textDecoration: "none" }}>{tr("服务方案与隐私模式", "Pricing & Local Privacy")}</Link></li>
            <li><Link href="/integrations" style={{ color: muted, textDecoration: "none" }}>{tr("企业集成 · API / SDK / MCP", "Enterprise Integrations")}</Link></li>
            <li><Link href="/benchmarks" style={{ color: muted, textDecoration: "none" }}>{tr("公开基准与边界说明", "Public Benchmarks & Limits")}</Link></li>
            <li><Link href="/help" style={{ color: muted, textDecoration: "none" }}>{tr("新手教程与常见问题", "Guides & FAQ")}</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
