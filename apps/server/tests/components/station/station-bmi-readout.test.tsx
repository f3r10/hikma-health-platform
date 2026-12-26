import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StationBmiReadout } from "@/components/station/station-bmi-readout";
import { i18n } from "@/i18n/instance";

const measuredOn = new Date(2026, 0, 15);

describe("StationBmiReadout", () => {
  it("shows the live BMI and the adult category for a patient 18 or older", () => {
    render(
      <StationBmiReadout
        heightCm={170}
        weightKg={70}
        dateOfBirth="1990-01-15"
        asOf={measuredOn}
      />,
    );
    expect(screen.getByTestId("station-bmi-value").textContent).toBe(
      "24.2 kg/m²",
    );
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");
  });

  it("updates the category when the entered weight changes", () => {
    const { rerender } = render(
      <StationBmiReadout
        heightCm={170}
        weightKg={70}
        dateOfBirth="1990-01-15"
        asOf={measuredOn}
      />,
    );
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");

    rerender(
      <StationBmiReadout
        heightCm={170}
        weightKg={85}
        dateOfBirth="1990-01-15"
        asOf={measuredOn}
      />,
    );
    expect(screen.getByTestId("station-bmi-value").textContent).toBe(
      "29.4 kg/m²",
    );
    expect(screen.getByTestId("bmi-category").textContent).toBe("Overweight");
  });

  it("shows the Spanish category when the admin language is Spanish", async () => {
    await i18n.changeLanguage("es");
    const view = render(
      <StationBmiReadout
        heightCm={170}
        weightKg={95}
        dateOfBirth="1988-06-01"
        asOf={measuredOn}
      />,
    );
    try {
      expect(screen.getByTestId("bmi-category").textContent).toBe("Obesidad I");
    } finally {
      view.unmount();
      await i18n.changeLanguage("en");
    }
  });

  it("shows the BMI without an adult category under 18", () => {
    render(
      <StationBmiReadout
        heightCm={140}
        weightKg={40}
        dateOfBirth="2015-01-15"
        asOf={measuredOn}
      />,
    );
    expect(screen.getByTestId("station-bmi-value").textContent).toBe(
      "20.4 kg/m²",
    );
    expect(screen.queryByTestId("bmi-category")).toBeNull();
    expect(screen.getByTestId("station-bmi-note").textContent).toMatch(
      /age 18/,
    );
  });

  it("shows the BMI without an adult category when the date of birth is missing", () => {
    render(
      <StationBmiReadout
        heightCm={170}
        weightKg={70}
        dateOfBirth={null}
        asOf={measuredOn}
      />,
    );
    expect(screen.getByTestId("station-bmi-value")).toBeDefined();
    expect(screen.queryByTestId("bmi-category")).toBeNull();
    expect(screen.getByTestId("station-bmi-note").textContent).toMatch(
      /date of birth/,
    );
  });

  it("renders nothing when height or weight is missing", () => {
    const { container } = render(
      <StationBmiReadout
        heightCm={null}
        weightKg={70}
        dateOfBirth="1990-01-15"
        asOf={measuredOn}
      />,
    );
    expect(container.querySelector("[data-testid='station-bmi']")).toBeNull();
  });
});
