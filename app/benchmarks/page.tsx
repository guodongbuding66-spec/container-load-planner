import type { Metadata } from "next";
import { buildBenchmarkBaseline } from "./baseline";
import { BenchmarksClient } from "../../components/benchmarks-client";

export const metadata: Metadata = {
  title: "CargoFit Public Benchmark Center | Bischoff–Ratcliff & 500+ Stress Tests",
  description:
    "Transparent 3D container loading benchmarks: Bischoff–Ratcliff (BR1–BR7), 500+ seeded random stress tests, extreme geometry boundaries, real industry cases, and 12-metric competitor scorecard.",
};

export default function BenchmarksPage() {
  return <BenchmarksClient {...buildBenchmarkBaseline()} />;
}
