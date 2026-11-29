import fc from "fast-check"
import { parseQRCode, isHubQR, isCloudQR } from "../../app/rpc/qrParser"

describe("rpc/qrParser", () => {
  it("parses hub JSON QR to HubQRData", () => {
    fc.assert(
      fc.property(fc.webUrl({ withFragments: false, withQueryParameters: false }), (url) => {
        const data = JSON.stringify({ type: "sync_hub", url })
        const result = parseQRCode(data)
        expect(result).not.toBeNull()
        expect(result!.type).toBe("sync_hub")
        expect(result!.url).toBe(url)
        expect(isHubQR(result!)).toBe(true)
        expect(isCloudQR(result!)).toBe(false)
      }),
    )
  })

  it("parses HTTPS URL to CloudQRData", () => {
    fc.assert(
      fc.property(
        fc
          .webUrl({ withFragments: false, withQueryParameters: false })
          .filter((u) => u.startsWith("https://")),
        (url) => {
          const result = parseQRCode(url)
          expect(result).not.toBeNull()
          expect(result!.type).toBe("cloud")
          expect(result!.url).toBe(url)
          expect(isCloudQR(result!)).toBe(true)
          expect(isHubQR(result!)).toBe(false)
        },
      ),
    )
  })

  it("returns null for garbage input", () => {
    expect(parseQRCode("")).toBeNull()
    expect(parseQRCode("not-a-url")).toBeNull()
    expect(parseQRCode("ftp://something")).toBeNull()
    expect(parseQRCode("{}")).toBeNull()
    expect(parseQRCode('{"type":"unknown"}')).toBeNull()
    expect(parseQRCode('{"type":"sync_hub"}')).toBeNull() // missing url
    expect(parseQRCode('{"type":"sync_hub","url":""}')).toBeNull() // empty url
  })

  it("accepts a private-network http URL as a cloud peer", () => {
    const result = parseQRCode("http://192.168.1.100:8080")
    expect(result).toEqual({ type: "cloud", url: "http://192.168.1.100:8080" })
    expect(isCloudQR(result!)).toBe(true)
    expect(isHubQR(result!)).toBe(false)
  })

  it("rejects a public http URL", () => {
    expect(parseQRCode("http://example.com")).toBeNull()
    expect(parseQRCode("http://8.8.8.8")).toBeNull()
    expect(parseQRCode("http://192.168.1.10.evil.com")).toBeNull()
    expect(parseQRCode("http://192.168.1.10@evil.com")).toBeNull()
  })

  it("hub JSON takes precedence over URL-like content", () => {
    const data = JSON.stringify({ type: "sync_hub", url: "http://192.168.1.100:8080" })
    const result = parseQRCode(data)
    expect(result).not.toBeNull()
    expect(result!.type).toBe("sync_hub")
  })
})
