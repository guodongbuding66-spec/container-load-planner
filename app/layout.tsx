import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./features.css";
import "./scene-workbench.css";
import "./cinematic-home.css";
import "./compact-workspace.css";
import "./cargo-workbench.css";
import "./tokens.css";
import "./workbench-layout.css";
import "./manifest.css";
import "./task-workbench.css";
import { GalaxyEcosystemMenu } from "../components/galaxy-ecosystem-menu";
import { PublicLocaleGate } from "../components/public-locale-gate";
import { AppLanguageTitle } from "../components/language";
import { SiteLanguage } from "../components/site-language";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1117" },
  ],
};

export const metadata: Metadata = {
  title: {
    // Keep the title neutral until the saved browser language is available.
    default: "CargoFit",
    template: "%s | CargoFit",
  },
  description:
    "3D container load planner for exporters, merchandisers, and warehouses. Paste Excel orders, mix pallets and loose cartons, fill gaps, compare FCL vs LCL, and export Packing Lists.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    title: "CargoFit | 3D Container Load Planner",
    description:
      "Plan mixed cartons, kits and pallets in 3D. Compare layouts, review gaps and share a loading guide with the warehouse.",
    siteName: "CargoFit",
  },
  twitter: {
    card: "summary_large_image",
    title: "CargoFit | 3D Container Load Planner",
    description:
      "3D container load planner for exporters, merchandisers, and warehouses.",
  },
  other: {
    "codex-preview": "development",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" dir="ltr">
      <body className="antialiased">
        <PublicLocaleGate />
        <AppLanguageTitle />
        <GalaxyEcosystemMenu />
        <SiteLanguage>{children}</SiteLanguage>
      </body>
    </html>
  );
}
