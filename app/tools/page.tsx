import type { Metadata } from "next";
import { SeoToolsDirectoryClient } from "../../components/seo-tools-client";

export const metadata: Metadata = {
  title: "CargoFit Global Logistics Tools Matrix — 12 Free Calculators",
  description:
    "12 free export container load, pallet stacking, CBM, SOLAS VGM, truck axle load, packaging size optimizer, shipping mark, and unit conversion calculators.",
};

export default function ToolsDirectoryPage() {
  return <SeoToolsDirectoryClient />;
}
