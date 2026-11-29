import { isAllowedCloudUrl } from "../../app/rpc/allowedCloudUrl"

/**
 * https is allowed for any host. http is allowed only for loopback, `.local`,
 * and the private IPv4 ranges. Classification uses the parsed hostname, so a
 * public host wearing a private-looking userinfo or label is rejected.
 */
describe("isAllowedCloudUrl", () => {
  it.each([
    ["https://example.com", true],
    ["https://api.example.com/v1", true],
    ["https://8.8.8.8", true],
    ["https://192.168.1.10.evil.com", true],
    ["HTTPS://Example.COM", true],
    ["http://192.168.1.10:3000", true],
    ["http://10.0.2.2:3000", true],
    ["http://172.16.0.5", true],
    ["http://172.31.255.1", true],
    ["http://localhost:3000", true],
    ["http://127.0.0.1:3000", true],
    ["http://[::1]:3000", true],
    ["http://clinic.local:3000", true],
    ["http://CLINIC.LOCAL:3000", true],
    // The real host is private; the userinfo is not the hostname.
    ["http://user:pass@192.168.1.10:3000", true],
    // The URL parser rewrites this decimal form to 192.168.1.10 before we look.
    ["http://3232235786", true],
    ["http://example.com", false],
    ["http://8.8.8.8", false],
    ["http://172.32.0.1", false],
    ["http://172.15.255.255", false],
    ["http://127.0.0.2", false],
    ["http://192.168.1.10.evil.com", false],
    ["http://192.168.1.10@evil.com", false],
    ["http://foo.local.evil.com", false],
    ["ftp://192.168.1.10", false],
    ["ftp://example.com/file", false],
    ["not a url", false],
    ["", false],
    ["http://", false],
    ["https://", false],
  ] as const)("%s -> %s", (url, allowed) => {
    expect(isAllowedCloudUrl(url)).toBe(allowed)
  })

  it("does not throw on malformed input", () => {
    expect(() => isAllowedCloudUrl("http://[")).not.toThrow()
    expect(isAllowedCloudUrl("http://[")).toBe(false)
    expect(isAllowedCloudUrl(undefined as unknown as string)).toBe(false)
  })
})
