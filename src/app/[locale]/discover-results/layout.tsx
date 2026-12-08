import { resultsMetadata } from "@/lib/resultsMetadata";

export function generateMetadata({ params }: LayoutProps<"/[locale]/discover-results">) {
  return resultsMetadata(params, (d) => d.discoverResults.title);
}

export default function Layout({ children }: LayoutProps<"/[locale]/discover-results">) {
  return children;
}
