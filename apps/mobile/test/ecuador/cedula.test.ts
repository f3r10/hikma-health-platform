import {
  generateCedula,
  identityDocumentError,
  validateCedula,
} from "@hikmahealth/ecuador"

describe("Ecuadorian cédula módulo 10", () => {
  it("accepts a synthetically generated cédula", () => {
    const cedula = generateCedula()
    expect(cedula).toBe("1750000000")
    expect(validateCedula(cedula)).toEqual({ ok: true })
    expect(validateCedula(generateCedula({ province: "30" })).ok).toBe(true)
  })

  it("rejects a bad check digit", () => {
    expect(validateCedula("1750000001")).toEqual({ ok: false, code: "check_digit" })
  })

  it("rejects a bad province code", () => {
    expect(validateCedula("9950000000")).toEqual({ ok: false, code: "province" })
  })

  it("rejects the wrong length", () => {
    expect(validateCedula("12345")).toEqual({ ok: false, code: "length" })
  })

  it("rejects a third digit of 6 or more", () => {
    expect(validateCedula("1760000000")).toEqual({ ok: false, code: "third_digit" })
  })

  it("does not apply módulo 10 to a passport", () => {
    expect(identityDocumentError("pasaporte", "1750000001")).toBeNull()
    expect(identityDocumentError("passport", "not-a-cedula")).toBeNull()
    expect(identityDocumentError("cedula", "1750000001")).toBe("check_digit")
    expect(identityDocumentError("", "1750000001")).toBeNull()
  })
})
