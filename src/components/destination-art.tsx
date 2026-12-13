"use client";

import { createContext, useContext } from "react";
import { businessMark, BusinessIcon } from "./business-icon";
import { usePathname } from "next/navigation";
import { IllustratedIcon } from "./illustrated-icon";
import { iconForDestination, iconForMenu } from "./navigation-art";

export const BusinessArtwork = createContext(false);

/**
 * Never replaces a link's text or accessible name. A destination with no
 * artwork (e.g. Get Tohyee) keeps an empty space the same size, so its label
 * lines up with the others in the list.
 */
export function DestinationArt({ href, menu, size = 28 }: { href?: string; menu?: Parameters<typeof iconForMenu>[0]; size?: 28 | 32 | 40 | 48 }) {
  const name = menu ? iconForMenu(menu) : iconForDestination(href ?? null);
  const mark = useContext(BusinessArtwork) && businessMark(href, name);
  if (mark) return <BusinessIcon name={mark} size={size} />;
  return name ? <IllustratedIcon name={name} size={size} /> : <span aria-hidden="true" style={{ width: size, height: size, flex: "0 0 auto" }} />;
}

export function PageHeadingArt() {
  const path = usePathname();
  const name = iconForDestination(path);
  const mark = useContext(BusinessArtwork) && businessMark(path ?? undefined, name);
  if (mark) return <BusinessIcon name={mark} size={40} />;
  return name ? <IllustratedIcon name={name} size={40} /> : null;
}
