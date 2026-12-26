import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VitalsInputCardGrid } from "@/components/station/vitals-input-card-grid";
import { i18n } from "@/i18n/instance";

const emptyValues = {
  systolic_bp: null,
  diastolic_bp: null,
  heart_rate: null,
  temperature_celsius: null,
  oxygen_saturation: null,
  respiratory_rate: null,
  weight_kg: null,
  height_cm: null,
  pain_level: null,
};

describe("VitalsInputCardGrid", () => {
  it("renders eight input cards with accessible labels and empty BMI", () => {
    render(
      <VitalsInputCardGrid
        values={emptyValues}
        dateOfBirth="1990-01-15"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId("vitals-input-card-grid")).toBeDefined();
    expect(screen.getByLabelText("Systolic BP")).toBeDefined();
    expect(screen.getByLabelText("Diastolic BP")).toBeDefined();
    expect(screen.getByLabelText("Heart Rate")).toBeDefined();
    expect(screen.getByLabelText("Temperature")).toBeDefined();
    expect(screen.getByTestId("triage-bmi-value").textContent).toBe("—");
    expect(screen.queryByTestId("bmi-category")).toBeNull();
    expect(screen.getByText("mmHg")).toBeDefined();
    expect(screen.getByText("kg/m²")).toBeDefined();
  });

  it("shows the live BMI and the adult category for a patient 18 or older", () => {
    render(
      <VitalsInputCardGrid
        values={{ ...emptyValues, height_cm: 170, weight_kg: 70 }}
        dateOfBirth="1990-01-15"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("triage-bmi-value").textContent).toBe("24.2");
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");
  });

  it("updates the category when the entered weight changes", () => {
    const { rerender } = render(
      <VitalsInputCardGrid
        values={{ ...emptyValues, height_cm: 170, weight_kg: 70 }}
        dateOfBirth="1990-01-15"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");

    rerender(
      <VitalsInputCardGrid
        values={{ ...emptyValues, height_cm: 170, weight_kg: 85 }}
        dateOfBirth="1990-01-15"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("triage-bmi-value").textContent).toBe("29.4");
    expect(screen.getByTestId("bmi-category").textContent).toBe("Overweight");
  });

  it("shows the Spanish category when the admin language is Spanish", async () => {
    await i18n.changeLanguage("es");
    const view = render(
      <VitalsInputCardGrid
        values={{ ...emptyValues, height_cm: 170, weight_kg: 95 }}
        dateOfBirth="1988-06-01"
        onChange={vi.fn()}
      />,
    );
    try {
      expect(screen.getByText("Presión arterial")).toBeDefined();
      expect(screen.getByLabelText("PA sistólica")).toBeDefined();
      expect(screen.getByTestId("bmi-category").textContent).toBe("Obesidad I");
      expect(screen.getByText("lpm")).toBeDefined();
    } finally {
      view.unmount();
      await i18n.changeLanguage("en");
    }
  });

  it("shows the BMI without an adult category under 18", () => {
    render(
      <VitalsInputCardGrid
        values={{ ...emptyValues, height_cm: 140, weight_kg: 40 }}
        dateOfBirth="2015-01-15"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId("triage-bmi-value").textContent).toBe("20.4");
    expect(screen.queryByTestId("bmi-category")).toBeNull();
  });
});
