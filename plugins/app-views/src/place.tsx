import type { PlaceLink } from "@simitless/plugin-sdk/client";
import type { CSSProperties, ReactNode } from "react";

/**
 * A control that goes to a place: a table, the dashboards, the workflows.
 *
 * A link wherever the host gives an address (B103), so it can be opened in a
 * new tab, copied and bookmarked, and so a screen reader calls it what it is.
 * A button calling the host's function where it does not, which is how every
 * one of these was drawn before and is all an older host can offer.
 */
export function Place({
  link,
  onOpen,
  className,
  style,
  children,
}: {
  link: PlaceLink | undefined;
  onOpen: () => void;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return link ? (
    <a {...link} className={className} style={style}>
      {children}
    </a>
  ) : (
    <button type="button" onClick={onOpen} className={className} style={style}>
      {children}
    </button>
  );
}
