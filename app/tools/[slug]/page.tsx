import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GLOBAL_SEO_TOOLS, getSeoToolBySlug } from "../../../lib/packing/seo-tools-engine";
import { SeoToolInteractiveClient } from "../../../components/seo-tools-client";

export function generateStaticParams() {
  return GLOBAL_SEO_TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getSeoToolBySlug(slug);
  if (!tool) return { title: "Tool Not Found | CargoFit" };
  return {
    title: { absolute: tool.seoTitleEn },
    description: tool.seoDescriptionEn,
  };
}

export default async function SingleSeoToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getSeoToolBySlug(slug);
  if (!tool) notFound();
  return <SeoToolInteractiveClient tool={tool} />;
}
