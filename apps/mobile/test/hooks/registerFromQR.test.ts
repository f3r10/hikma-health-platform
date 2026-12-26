/**
 * `registerFromQR` must return a result for a QR it cannot parse.
 * LoginScreen does not catch a throw from this hook.
 */

import { act, renderHook } from "@testing-library/react-native"

const mockUpsertCloud = jest.fn()
const mockPair = jest.fn()

jest.mock("@/models/Peer", () => ({
  __esModule: true,
  default: {
    DB: { upsertCloud: (...args: unknown[]) => mockUpsertCloud(...args) },
    Hub: { pair: (...args: unknown[]) => mockPair(...args) },
  },
}))

jest.mock("@hikmahealth/js-utils", () => ({
  Logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}))

import { usePeerRegistration } from "../../app/hooks/usePeerRegistration"

const fetchMock = jest.fn()

describe("registerFromQR", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    fetchMock.mockResolvedValue({ ok: true })
    global.fetch = fetchMock as unknown as typeof fetch
    mockUpsertCloud.mockResolvedValue("cloud:stored")
  })

  it("returns an invalid QR error and does not fetch an unparseable code", async () => {
    const { result } = renderHook(() => usePeerRegistration())

    let registration: Awaited<ReturnType<typeof result.current.registerFromQR>> | undefined
    await act(async () => {
      registration = await result.current.registerFromQR("not-a-url")
    })

    expect(registration).toEqual({ ok: false, error: "Invalid QR code" })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockUpsertCloud).not.toHaveBeenCalled()
    expect(mockPair).not.toHaveBeenCalled()
  })

  it("returns an invalid QR error for a public http URL", async () => {
    const { result } = renderHook(() => usePeerRegistration())

    let registration: Awaited<ReturnType<typeof result.current.registerFromQR>> | undefined
    await act(async () => {
      registration = await result.current.registerFromQR("http://example.com")
    })

    expect(registration).toEqual({ ok: false, error: "Invalid QR code" })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockUpsertCloud).not.toHaveBeenCalled()
  })

  it("registers an allowed private http cloud URL", async () => {
    const { result } = renderHook(() => usePeerRegistration())
    const url = "http://192.168.1.10:3000"

    let registration: Awaited<ReturnType<typeof result.current.registerFromQR>> | undefined
    await act(async () => {
      registration = await result.current.registerFromQR(url)
    })

    expect(registration).toEqual({ ok: true, type: "cloud_server", url })
    expect(fetchMock).toHaveBeenCalledWith(url, { method: "HEAD" })
    expect(mockUpsertCloud).toHaveBeenCalledWith(url)
  })

  it("still pairs a hub QR", async () => {
    const session = {
      hubUrl: "http://192.168.1.100:8080",
      hubId: "hub-1",
      hubName: "Clinic hub",
      clientId: "client-1",
      sharedKey: new Uint8Array(32),
      token: null,
    }
    mockPair.mockResolvedValue({ ok: true, data: session })
    const { result } = renderHook(() => usePeerRegistration())
    const data = JSON.stringify({ type: "sync_hub", url: session.hubUrl })

    let registration: Awaited<ReturnType<typeof result.current.registerFromQR>> | undefined
    await act(async () => {
      registration = await result.current.registerFromQR(data)
    })

    expect(registration).toEqual({ ok: true, type: "sync_hub", hubSession: session })
    expect(mockPair).toHaveBeenCalledWith(session.hubUrl)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockUpsertCloud).not.toHaveBeenCalled()
  })
})
