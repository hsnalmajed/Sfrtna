import type { Metadata } from "next";
import { getDictionary } from "@/lib/dictionaries";
import { pageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/types";
import { INTENTS } from "@/lib/companion/scenarios";
import type { Intent } from "@/lib/companion/types";
import CompanionChat from "@/components/companion/CompanionChat";
import PageHero from "@/components/ui/PageHero";
import { sectionHero } from "@/lib/sectionHero";

/**
 * «رفيق السفر»'s own page (owner 9 Dec). Kept out of search engines while it
 * is a preview: nothing links here except the floating button shown with
 * `?companion=1` (CompanionFab). `?i=` opens a service straight away; `?c=` is the
 * conversation kept on this device.
 */
export async function generateMetadata({ params }: PageProps<"/[locale]/companion">): Promise<Metadata> {
  const { locale } = await params;
  const loc = (locale === "en" ? "en" : "ar") as Locale;
  const t = getDictionary(loc).companion;
  return { ...pageMetadata({ locale: loc, path: "/companion", title: t.title, description: t.pageDescription }), robots: { index: false, follow: false } };
}

export default async function CompanionPage({ params, searchParams }: PageProps<"/[locale]/companion">) {
  const { locale } = await params;
  const loc = (locale === "en" ? "en" : "ar") as Locale;
  const t = getDictionary(loc).companion;
  const i = (await searchParams).i;
  const startIntent = typeof i === "string" && INTENTS.includes(i as Intent) ? (i as Intent) : null;
  // Every page opens on a hero that runs under the fixed header (layout.tsx); the planner's photograph fits a trip being shaped.
  const hero = await sectionHero("itinerary", loc);
  return (
    <div>
      <PageHero {...hero} size="sm" align="center" title={`🧭 ${t.title}`} subtitle={t.greetingSub} />
      <div className="mx-auto w-full max-w-3xl px-3 py-5 sm:px-5 sm:py-8">
        <CompanionChat locale={loc} startIntent={startIntent} />
      </div>
    </div>
  );
}
