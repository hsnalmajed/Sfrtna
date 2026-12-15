"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * The search a results component reads (owner 15 Dec, «رفيق السفر» journey).
 *
 * On a results page it is the page's own address. Inside «رفيق السفر» the
 * same components are drawn in the conversation, whose address is the
 * conversation's (`/companion?v=2&c=…`), so the conversation hands them its
 * search here instead. One component, one set of requests: the chat shows
 * what the page shows for the same search.
 */
export interface ResultParams {
  /** The search, read only. */
  sp: URLSearchParams;
  /** The results page this search belongs to, e.g. "/ar/hotel-results". */
  pathname: string;
  /** Drawn inside the companion, not on its own page. */
  embedded: boolean;
  /** A tap that leaves the conversation (our hotel page or a partner's site). */
  onExit?: (kind: "hotel" | "flight" | "partner", label: string, href: string) => void;
}

const Given = createContext<ResultParams | null>(null);

export function ResultParamsProvider({
  path,
  query,
  onExit,
  children,
}: {
  path: string;
  query: string;
  onExit?: ResultParams["onExit"];
  children: ReactNode;
}) {
  const value = useMemo<ResultParams>(() => ({ sp: new URLSearchParams(query), pathname: path, embedded: true, onExit }), [path, query, onExit]);
  return <Given.Provider value={value}>{children}</Given.Provider>;
}

/** The given search, else the page's own address. */
export function useResultParams(): ResultParams {
  const given = useContext(Given);
  const own = useSearchParams();
  const pathname = usePathname();
  const fromPage = useMemo<ResultParams>(() => ({ sp: new URLSearchParams(own?.toString() ?? ""), pathname, embedded: false }), [own, pathname]);
  return given ?? fromPage;
}
