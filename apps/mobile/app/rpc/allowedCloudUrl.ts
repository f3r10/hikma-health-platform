/**
 * Whether a cloud-server URL may be stored and contacted.
 *
 * Login and each sync put the provider password on this URL (the login JSON,
 * then Basic auth). HTTPS is allowed for any host. HTTP is allowed only when
 * the parsed hostname is loopback, an mDNS `.local` name, or an IPv4 address
 * in a private LAN range, so a clinic server on an isolated brigade network
 * can be reached without a certificate. Those addresses are not routed on the
 * public internet. A public hostname or public IP over HTTP is rejected.
 *
 * The decision uses `URL.hostname`, never a substring of the raw string.
 * `http://192.168.1.10.evil.com` is the public hostname `192.168.1.10.evil.com`,
 * and `http://192.168.1.10@evil.com` is the public host `evil.com`. Both are
 * rejected. Malformed input returns false.
 */
export function isAllowedCloudUrl(url: string): boolean {
  if (typeof url !== "string" || url.length === 0) return false

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }

  if (parsed.protocol === "https:") return true
  if (parsed.protocol !== "http:") return false
  return isPrivateHttpHostname(parsed.hostname)
}

/**
 * `URL.hostname` is already lowercase. Two normalizations the spec leaves to
 * the runtime:
 * - IPv6 brackets. The WHATWG hostname is `::1`; Node includes them (`[::1]`).
 * - One trailing dot, the DNS absolute-name marker (`clinic.local.`).
 */
function normalizeHostname(hostname: string): string {
  let host = hostname.toLowerCase()
  if (host.startsWith("[") && host.endsWith("]") && host.includes(":")) {
    host = host.slice(1, -1)
  }
  if (host.endsWith(".")) host = host.slice(0, -1)
  return host
}

function isPrivateHttpHostname(rawHostname: string): boolean {
  const hostname = normalizeHostname(rawHostname)
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") return true
  if (hostname.length > ".local".length && hostname.endsWith(".local")) return true
  return isPrivateLanIPv4(hostname)
}

/** 10.0.0.0/8, 172.16.0.0/12, or 192.168.0.0/16. Other IPv4, including 127.0.0.2, is not. */
function isPrivateLanIPv4(hostname: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname)
  if (!match) return false

  const octets: number[] = []
  for (const part of [match[1], match[2], match[3], match[4]]) {
    // A leading zero is octal to some parsers and decimal to others. The URL
    // parser emits the address it will connect to without one; anything left
    // is ambiguous, so refuse it.
    if (part.length > 1 && part.startsWith("0")) return false
    const value = Number(part)
    if (!Number.isInteger(value) || value > 255) return false
    octets.push(value)
  }

  const a = octets[0]
  const b = octets[1]
  if (a === 10) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}
