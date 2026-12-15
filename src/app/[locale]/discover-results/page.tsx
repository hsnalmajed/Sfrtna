"use client";

import { Suspense } from "react";
import ReturnPill from "@/components/companion/ReturnPill";
import DiscoverResultsBody from "@/components/results/DiscoverResultsBody";

/** Suggested destinations: the body is shared with «رفيق السفر» (src/components/results/DiscoverResultsBody.tsx). */
export default function DiscoverResultsPage() {
  return (
    <Suspense fallback={null}>
      <DiscoverResultsBody />
      <ReturnPill />
    </Suspense>
  );
}
