import type { Metadata } from "next";
import { getDictionary } from "@/lib/dictionaries";
import type { Locale } from "@/lib/types";

/**
 * The results pages are client pages, so they cannot export metadata; their
 * layouts do. Before this (audit 4 Dec 2026) every results tab carried the
 * home page's title. Built from a visitor's own query → never indexed
 * (robots.ts closes them too). A layout gets no search params, so the title
 * names the kind of results, not the route.
 */
export async function resultsMetadata(
  params: Promise<{ locale: string }>,
  pick: (d: ReturnType<typeof getDictionary>) => string
): Promise<Metadata> {
  const { locale } = await params;
  const loc = (locale === "en" ? "en" : "ar") as Locale;
  const dict = getDictionary(loc);
  return { title: `${pick(dict)} | ${dict.siteName}`, robots: { index: false, follow: true } };
}
