"use client";

import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { deferredPanel } from "./deferred-panel";

type Props = { children: ReactNode };
const PublicPage = deferredPanel<Props>({ component: ({children}) => <>{children}</> }, { localeStep: "site" });

/** Public routes share their dictionary with the tutorial. A Next Link can
 * navigate here from /app without reinitializing the language store. */
export function SiteLanguage({children}: Props) {
  const path = usePathname();
  return /^\/app(?:\.html)?\/?$/.test(path) ? children : <PublicPage>{children}</PublicPage>;
}
