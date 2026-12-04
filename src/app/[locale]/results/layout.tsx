import { resultsMetadata } from "@/lib/resultsMetadata";

export function generateMetadata({ params }: LayoutProps<"/[locale]/results">) {
  return resultsMetadata(params, (d) => d.results.metaFlights);
}

export default function Layout({ children }: LayoutProps<"/[locale]/results">) {
  return children;
}
