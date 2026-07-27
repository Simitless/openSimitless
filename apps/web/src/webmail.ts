/**
 * B18 P2 — webmail compose deep links (legacy defaultEmailButtons): for
 * people whose mail lives in a browser tab, `mailto:` opens nothing useful.
 * Modernised to the three big providers; a single recipient goes in `to`,
 * several go in `bcc` (never leak a mailing list in `to`/`cc`).
 */

export interface ComposeTarget {
  addresses: string[];
  subject?: string;
}

function recipientParams(addresses: string[]): Record<string, string> {
  if (addresses.length === 1) return { to: addresses[0]! };
  return { bcc: addresses.join(",") };
}

export function webmailLinks({ addresses, subject }: ComposeTarget): {
  name: string;
  href: string;
}[] {
  if (addresses.length === 0) return [];
  const recipients = recipientParams(addresses);
  const build = (base: string, subjectKey: string) => {
    const params = new URLSearchParams({
      ...recipients,
      ...(subject ? { [subjectKey]: subject } : {}),
    });
    return `${base}${base.includes("?") ? "&" : "?"}${params}`;
  };
  return [
    { name: "Gmail", href: build("https://mail.google.com/mail/?view=cm&fs=1", "su") },
    {
      name: "Outlook",
      href: build("https://outlook.live.com/mail/0/deeplink/compose", "subject"),
    },
    { name: "Yahoo", href: build("https://compose.mail.yahoo.com/", "subject") },
  ];
}
