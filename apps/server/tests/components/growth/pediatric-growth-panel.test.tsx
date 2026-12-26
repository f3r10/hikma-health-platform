import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PediatricGrowthPanel } from "@/components/growth/pediatric-growth-panel";
import { StationBmiReadout } from "@/components/station/station-bmi-readout";
import { i18n } from "@/i18n/instance";

const asOf = new Date(2026, 0, 15);

describe("PediatricGrowthPanel", () => {
  it("shows OMS badges and SVG curves for a 2-year-old boy", () => {
    render(
      <PediatricGrowthPanel
        sex="male"
        dateOfBirth="2024-01-15"
        heightCm={87.1}
        weightKg={12.2}
        asOf={asOf}
      />,
    );
    expect(screen.getByTestId("oms-growth-panel")).toBeDefined();
    expect(screen.getByTestId("oms-badge-wfa")).toBeDefined();
    expect(screen.getByTestId("who-chart-wfa")).toBeDefined();
    expect(screen.getByTestId("who-chart-bfa")).toBeDefined();

    const chart = screen.getByTestId("who-chart-wfa");
    const svg = chart.querySelector("svg");
    expect(svg).toBeTruthy();
    expect(svg?.querySelector('[data-series="median"]')?.getAttribute("stroke")).toBe(
      "#15803D",
    );
    expect(
      Number(svg?.querySelector('[data-series="median"]')?.getAttribute("stroke-width")),
    ).toBeGreaterThan(
      Number(svg?.querySelector('[data-series="sd2"]')?.getAttribute("stroke-width")),
    );
    expect(svg?.querySelector('[data-series="sd1"]')?.getAttribute("stroke")).toBe(
      "#D97706",
    );
    expect(
      svg?.querySelector('[data-series="sd1"]')?.getAttribute("stroke-dasharray"),
    ).toBeTruthy();
    expect(svg?.querySelector('[data-series="sd1neg"]')?.getAttribute("stroke")).toBe(
      "#D97706",
    );
    expect(svg?.querySelector('[data-series="sd2"]')?.getAttribute("stroke")).toBe(
      "#DC2626",
    );
    expect(svg?.querySelector('[data-series="sd2neg"]')?.getAttribute("stroke")).toBe(
      "#DC2626",
    );
    expect(svg?.querySelector('[data-series="sd3"]')?.getAttribute("stroke")).toBe(
      "#7F1D1D",
    );
    expect(svg?.querySelector('[data-series="sd3neg"]')?.getAttribute("stroke")).toBe(
      "#7F1D1D",
    );
    expect(svg?.querySelector('[data-testid="who-normal-zone"]')?.getAttribute("fill")).toBe(
      "#DCFCE7",
    );
    expect(svg?.querySelector('[data-edge-label="median"]')?.textContent).toBe("0");
    expect(svg?.querySelector('[data-edge-label="sd3"]')?.textContent).toBe("+3");
    expect(svg?.querySelector('[data-edge-label="sd3neg"]')?.textContent).toBe("-3");
    expect(svg?.querySelector('[data-marker="current"]')?.getAttribute("fill")).toBe(
      "#1D4ED8",
    );
    expect(svg?.querySelector('[data-marker="current"]')?.getAttribute("stroke")).toBe(
      "#FFFFFF",
    );
  });

  it("shows OMS badges for a 10-year-old girl", () => {
    render(
      <PediatricGrowthPanel
        sex="female"
        dateOfBirth="2016-01-15"
        heightCm={138.6}
        weightKg={32}
        asOf={asOf}
      />,
    );
    expect(screen.getByTestId("oms-badge-hfa")).toBeDefined();
    expect(screen.getByTestId("oms-badge-bfa")).toBeDefined();
    expect(screen.queryByTestId("oms-badge-wfh")).toBeNull();
  });

  it("renders nothing for an adult, missing sex, or missing measurements", () => {
    const { container, rerender } = render(
      <PediatricGrowthPanel
        sex="male"
        dateOfBirth="1990-01-15"
        heightCm={170}
        weightKg={70}
        asOf={asOf}
      />,
    );
    expect(container.querySelector("[data-testid='oms-growth-panel']")).toBeNull();

    rerender(
      <PediatricGrowthPanel
        dateOfBirth="2024-01-15"
        heightCm={87}
        weightKg={12}
        asOf={asOf}
      />,
    );
    expect(container.querySelector("[data-testid='oms-growth-panel']")).toBeNull();
  });

  it("plots historical points on the patient chart curves", () => {
    render(
      <PediatricGrowthPanel
        sex="male"
        dateOfBirth="2024-01-15"
        heightCm={88}
        weightKg={12.4}
        asOf={asOf}
        history={[
          {
            timestamp: new Date(2025, 6, 15),
            heightCm: 82,
            weightKg: 11.2,
          },
          {
            timestamp: new Date(2025, 9, 15),
            heightCm: 85,
            weightKg: 11.8,
          },
        ]}
      />,
    );
    expect(screen.getAllByText("History").length).toBeGreaterThan(0);
    const chart = screen.getByTestId("who-chart-wfa");
    const svg = chart.querySelector("svg");
    expect(svg?.querySelector('[data-testid="who-patient-trend"]')?.getAttribute("stroke")).toBe(
      "#1D4ED8",
    );
    expect(svg?.querySelectorAll('[data-marker="history"]').length).toBe(2);
    expect(
      svg?.querySelector('[data-marker="history"]')?.getAttribute("fill"),
    ).toBe("#1D4ED8");
    expect(
      svg?.querySelector('[data-marker="history"]')?.getAttribute("stroke"),
    ).toBe("#FFFFFF");
  });
});

describe("StationBmiReadout pediatric OMS", () => {
  it("shows live OMS badges while a nurse enters a child's measurements", () => {
    render(
      <StationBmiReadout
        heightCm={87.1}
        weightKg={12.2}
        dateOfBirth="2024-01-15"
        sex="male"
        asOf={asOf}
      />,
    );
    expect(screen.getByTestId("oms-growth-panel")).toBeDefined();
    expect(screen.queryByTestId("bmi-category")).toBeNull();
  });

  it("keeps the adult WHO BMI badge for patients 18 and older", () => {
    render(
      <StationBmiReadout
        heightCm={170}
        weightKg={70}
        dateOfBirth="1990-01-15"
        sex="female"
        asOf={asOf}
      />,
    );
    expect(screen.getByTestId("bmi-category").textContent).toBe("Normal");
    expect(screen.queryByTestId("oms-growth-panel")).toBeNull();
  });

  it("shows Spanish OMS labels when the admin language is Spanish", async () => {
    await i18n.changeLanguage("es");
    const view = render(
      <StationBmiReadout
        heightCm={87.1}
        weightKg={12.2}
        dateOfBirth="2024-01-15"
        sex="male"
        asOf={asOf}
      />,
    );
    try {
      expect(screen.getByText("Curvas de crecimiento OMS")).toBeDefined();
      expect(screen.getAllByText("Mediana").length).toBeGreaterThan(0);
    } finally {
      view.unmount();
      await i18n.changeLanguage("en");
    }
  });
});
