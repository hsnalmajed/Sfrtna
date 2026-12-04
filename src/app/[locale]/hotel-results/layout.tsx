import { resultsMetadata } from "@/lib/resultsMetadata";

export function generateMetadata({ params }: LayoutProps<"/[locale]/hotel-results">) {
  return resultsMetadata(params, (d) => d.results.metaHotels);
}

export default function Layout({ children }: LayoutProps<"/[locale]/hotel-results">) {
  return children;
}
