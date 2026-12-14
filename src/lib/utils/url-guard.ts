const PRIVATE_IPV4_LITERAL =
  /^(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|0\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;

export function validateOutboundWebhookUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid outbound webhook URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Outbound webhook URL must use HTTPS.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Outbound webhook URL must not contain embedded credentials.");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    throw new Error("Outbound webhook hostname is empty.");
  }

  const blockedHosts = new Set([
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "169.254.169.254",
    "::1",
    "[::1]",
  ]);

  if (
    blockedHosts.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    PRIVATE_IPV4_LITERAL.test(host)
  ) {
    throw new Error(`Blocked internal or reserved hostname '${host}'.`);
  }

  return parsed;
}
