/**
 * B58 — recognising the browser somebody signs in from.
 *
 * The threat this answers is a stolen *password*: an intruder who has it signs
 * in normally, from their own machine, and nothing about the request is
 * invalid. The account owner is the only person who can tell that it was not
 * them, and they can only do that if somebody tells them it happened.
 *
 * A device is identified by a long-lived signed cookie, and by nothing else.
 * A user agent is not identity — it is a string an attacker can copy and a
 * browser changes on every update — so it is used for the label and never for
 * the decision. The honest consequence is that clearing cookies looks like a
 * new device, and the email says so rather than pretending otherwise.
 */

/** What the notification calls the browser. Never used to identify one. */
export function describeDevice(userAgent: string | null | undefined): string {
  const agent = (userAgent ?? "").trim();
  if (!agent) return "an unknown browser";
  const browser = /\bEdg\//.test(agent)
    ? "Edge"
    : /\bOPR\/|\bOpera\b/.test(agent)
      ? "Opera"
      : /\bChrome\/|\bCriOS\//.test(agent)
        ? "Chrome"
        : /\bFirefox\/|\bFxiOS\//.test(agent)
          ? "Firefox"
          : /\bSafari\//.test(agent)
            ? "Safari"
            : "a browser";
  const platform = /\bAndroid\b/.test(agent)
    ? "Android"
    : /\biPhone\b|\biPad\b|\biOS\b/.test(agent)
      ? "iOS"
      : /\bMac OS X\b|\bMacintosh\b/.test(agent)
        ? "macOS"
        : /\bWindows\b/.test(agent)
          ? "Windows"
          : /\bLinux\b/.test(agent)
            ? "Linux"
            : "";
  return platform ? `${browser} on ${platform}` : browser;
}

export interface SignInDecision {
  /** Does this sign-in come from a browser we have seen before? */
  recognised: boolean;
  /** Should the account owner be told about it? */
  notify: boolean;
}

/**
 * Whether to recognise this sign-in, and whether it is worth an email.
 *
 * The two answers are not the same, and the gap between them is the whole
 * design. An account's FIRST device is unrecognised by definition — there was
 * nothing to recognise it against — and emailing somebody "a new device
 * signed in" seconds after they created the account teaches them that the
 * warning means nothing. So the first one is recorded silently, and every
 * later stranger is not.
 */
export function signInDecision(input: {
  /** The device id carried by the request's cookie, if any. */
  cookieDeviceId: string | null;
  /** Device ids already known for this account. */
  knownDeviceIds: readonly string[];
}): SignInDecision {
  const recognised =
    input.cookieDeviceId !== null && input.knownDeviceIds.includes(input.cookieDeviceId);
  if (recognised) return { recognised: true, notify: false };
  return { recognised: false, notify: input.knownDeviceIds.length > 0 };
}

/**
 * The network a sign-in came from, coarsened.
 *
 * Stored instead of the exact address: an IP is personal data, the question a
 * risk signal actually asks is "a different network?", and a /24 (or an IPv6
 * /48) answers that without keeping a precise location history of somebody's
 * movements. Returns null for anything unparseable rather than inventing a
 * network — an unknown network must not compare equal to another unknown one.
 *
 * Loopback is unknown too. It used to arrive here only by accident; since the
 * address comes from Fastify's `TRUST_PROXY`-aware reading (L1), a request
 * from the same host is honestly `127.0.0.1` — which says nothing about where
 * a person is, and would make every local sign-in "the same network".
 */
export function networkOf(ip: string | null | undefined): string | null {
  const address = (ip ?? "").trim();
  if (!address) return null;
  if (/^127\./.test(address) || address === "::1" || /^::ffff:127\./i.test(address)) return null;
  const v4 = address.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) {
    const parts = v4.slice(1, 4).map(Number);
    if (parts.some((part) => part > 255)) return null;
    return `${parts.join(".")}.0/24`;
  }
  if (address.includes(":")) {
    const groups = address.split(":").filter(Boolean);
    if (groups.length < 3) return null;
    return `${groups.slice(0, 3).join(":")}::/48`;
  }
  return null;
}
