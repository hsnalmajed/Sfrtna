import { resultsMetadata } from "@/lib/resultsMetadata";

export function generateMetadata({ params }: LayoutProps<"/[locale]/multicity-results">) {
  return resultsMetadata(params, (d) => d.results.metaMulticity);
}

export default function Layout({ children }: LayoutProps<"/[locale]/multicity-results">) {
  return children;
}
