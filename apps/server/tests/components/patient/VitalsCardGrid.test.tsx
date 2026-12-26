import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VitalsCardGrid } from "@/components/patient/VitalsCardGrid";
import { VitalsSummaryCard } from "@/components/patient/VitalsSummaryCard";
import { VITAL_CARD_META } from "@/components/patient/vitals-card-meta";
import { i18n } from "@/i18n/instance";

const filledVital = {
  systolic_bp: 120,
  diastolic_bp: 80,
  heart_rate: 72,
  temperature_celsius: 37,
  oxygen_saturation: 98,
  respiratory_rate: 16,
  weight_kg: 70,
  height_cm: 175,
  bmi: 22.9,
  timestamp: new Date("2025-01-15T10:00:00Z"),
};

describe("shared vitals card metadata", () => {
  it("defines the eight Patient Chart cards in order", () => {
    expect(VITAL_CARD_META.map((meta) => meta.key)).toEqual([
      "bp",
      "hr",
      "temp",
      "o2",
      "rr",
      "weight",
      "height",
      "bmi",
    ]);
    expect(VITAL_CARD_META.map((meta) => meta.iconColor)).toEqual([
      "text-red-500",
      "text-pink-500",
      "text-orange-500",
      "text-blue-500",
      "text-teal-500",
      "text-purple-500",
      "text-green-500",
      "text-indigo-500",
    ]);
  });
});

describe("VitalsCardGrid", () => {
  it("renders eight labeled cards with units and missing values as em dashes", () => {
    render(
      <VitalsCardGrid
        vital={{
          systolic_bp: 118,
          diastolic_bp: 76,
          heart_rate: 70,
        }}
      />,
    );

    expect(screen.getByTestId("vitals-card-grid")).toBeDefined();
    expect(screen.getByText("Blood Pressure")).toBeDefined();
    expect(screen.getByText("118/76")).toBeDefined();
    expect(screen.getByText("mmHg")).toBeDefined();
    expect(screen.getByText("bpm")).toBeDefined();
    expect(screen.getByText("°C")).toBeDefined();
    expect(screen.getByText("%")).toBeDefined();
    expect(screen.getByText("breaths/min")).toBeDefined();
    expect(screen.getByText("kg")).toBeDefined();
    expect(screen.getByText("cm")).toBeDefined();
    expect(screen.getByText("kg/m²")).toBeDefined();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(5);
  });

  it("computes BMI from height and weight when asked", () => {
    render(
      <VitalsCardGrid
        computeMissingBmi
        dateOfBirth="1990-01-15"
        vital={{
          weight_kg: 70,
          height_cm: 175,
          timestamp: new Date("2025-01-15T10:00:00Z"),
        }}
      />,
    );

    expect(screen.getByText("22.9")).toBeDefined();
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");
  });

  it("uses Spanish labels and units", async () => {
    await i18n.changeLanguage("es");
    const view = render(<VitalsCardGrid vital={filledVital} />);
    try {
      expect(screen.getByText("Presión arterial")).toBeDefined();
      expect(screen.getByText("Frecuencia cardíaca")).toBeDefined();
      expect(screen.getByText("Saturación de O₂")).toBeDefined();
      expect(screen.getByText("lpm")).toBeDefined();
      expect(screen.getByText("resp./min")).toBeDefined();
      expect(screen.getByText("IMC")).toBeDefined();
    } finally {
      view.unmount();
      await i18n.changeLanguage("en");
    }
  });
});

describe("VitalsSummaryCard", () => {
  it("shows the title, last-recorded timestamp, and empty state", () => {
    const { rerender } = render(
      <VitalsSummaryCard
        title="Today's vital signs"
        vital={filledVital}
        emptyMessage="No vital signs have been recorded for this visit yet."
      />,
    );
    expect(screen.getByText("Today's vital signs")).toBeDefined();
    expect(screen.getByText(/Last recorded:/)).toBeDefined();
    expect(screen.getByText("120/80")).toBeDefined();

    rerender(
      <VitalsSummaryCard
        title="Today's vital signs"
        vital={null}
        emptyMessage="No vital signs have been recorded for this visit yet."
      />,
    );
    expect(
      screen.getByText("No vital signs have been recorded for this visit yet."),
    ).toBeDefined();
  });
});
