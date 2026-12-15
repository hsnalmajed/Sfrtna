"use client";

import { Suspense } from "react";
import ReturnPill from "@/components/companion/ReturnPill";
import HotelResultsBody from "@/components/results/HotelResultsBody";

/** Hotel results: the body is shared with «رفيق السفر» (src/components/results/HotelResultsBody.tsx). */
export default function HotelResultsPage() {
  return (
    <Suspense fallback={null}>
      <HotelResultsBody />
      <ReturnPill />
    </Suspense>
  );
}
