import type { Metadata } from "next";
import { getDictionary } from "@/lib/dictionaries";
import { pageMetadata } from "@/lib/seo";
import type { Locale } from "@/lib/types";
import { INTENTS } from "@/lib/companion/scenarios";
import type { Intent } from "@/lib/companion/types";
import CompanionChat from "@/components/companion/CompanionChat";
import Companion2 from "@/components/companion2/Companion2";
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
  const sp = await searchParams;
  const i = sp.i;
  // «رفيق السفر» v2 = the journey is the default on the site and in the apps (owner 15 Dec); the first
  // conversation stays at ?v=1 (its saved conversations and the way back to them keep working).
  const v2 = sp.v !== "1";
  const startIntent = typeof i === "string" && INTENTS.includes(i as Intent) ? (i as Intent) : null;
  // Every page opens on a hero that runs under the fixed header (layout.tsx); the planner's photograph fits a trip being shaped.
  const hero = await sectionHero("itinerary", loc);
  return (
    <div>
      <PageHero {...hero} size="sm" align="center" title={`🧭 ${t.title}`} subtitle={v2 ? getDictionary(loc).companion2.heroSub : t.greetingSub} />
      {v2 ? (
        <div className="mx-auto w-full max-w-5xl px-2 py-4 sm:px-5 sm:py-8">
          <Companion2 locale={loc} />
        </div>
      ) : (
        <div className="mx-auto w-full max-w-3xl px-3 py-5 sm:px-5 sm:py-8">
          <CompanionChat locale={loc} startIntent={startIntent} />
        </div>
      )}
    </div>
  );
}
