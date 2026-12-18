import type { Metadata } from "next";
import { CinematicLanding } from "../../components/cinematic-landing";

// The root URL is canonical on both public domains and for the /landing alias.
export const metadata: Metadata = { alternates: { canonical: "https://container-load-planner.pages.dev/" } };

export default function LandingPage() {
  return <CinematicLanding />;
}
