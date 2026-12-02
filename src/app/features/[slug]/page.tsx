import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { featureDetails, getFeatureDetail } from "@/lib/feature-details";

export function generateStaticParams() {
  return featureDetails.map(feature => ({ slug: feature.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const feature = getFeatureDetail((await params).slug);
  return feature ? { title: feature.name, description: feature.description } : { title: "功能未找到" };
}

export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const feature = getFeatureDetail((await params).slug);
  if (!feature) notFound();
  const sections: Record<string, string> = {
    image: "showcase-video",
    video: "showcase-video",
    retouch: "showcase-tools",
    workflow: "showcase-details",
    canvas: "create-heading",
  };
  redirect(`/#${sections[feature.id]}`);
}
