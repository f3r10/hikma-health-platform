import type { WhoCurvePoint, WhoGrowthCurve } from "@hikmahealth/common";

export type WhoChartMarker = {
  x: number;
  y: number;
  current?: boolean;
  label?: string;
};

type Props = {
  curve: WhoGrowthCurve;
  markers: WhoChartMarker[];
  title: string;
  xLabel: string;
  yLabel: string;
  legend: {
    sd3: string;
    sd2: string;
    sd1: string;
    median: string;
    child: string;
    history: string;
  };
  width?: number;
  height?: number;
};

const SERIES: Array<{
  key: keyof Omit<WhoCurvePoint, "x">;
  stroke: string;
  width: number;
  dash?: string;
}> = [
  { key: "sd3neg", stroke: "#991B1B", width: 1.25 },
  { key: "sd2neg", stroke: "#9A3412", width: 1.25 },
  { key: "sd1neg", stroke: "#7A4F01", width: 1 },
  { key: "median", stroke: "#1B5E20", width: 2 },
  { key: "sd1", stroke: "#7A4F01", width: 1 },
  { key: "sd2", stroke: "#9A3412", width: 1.25 },
  { key: "sd3", stroke: "#991B1B", width: 1.25 },
];

function niceTicks(min: number, max: number, count: number): number[] {
  if (!(max > min)) return [min];
  const span = max - min;
  const raw = span / Math.max(count - 1, 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const residual = raw / mag;
  const step =
    residual >= 5 ? 5 * mag : residual >= 2 ? 2 * mag : mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step * 0.01; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return ticks.length > 0 ? ticks : [min, max];
}

function pathFor(
  points: WhoCurvePoint[],
  key: keyof Omit<WhoCurvePoint, "x">,
  xScale: (x: number) => number,
  yScale: (y: number) => number,
): string {
  return points
    .map((point, index) => {
      const cmd = index === 0 ? "M" : "L";
      return `${cmd}${xScale(point.x).toFixed(2)},${yScale(point[key]).toFixed(2)}`;
    })
    .join(" ");
}

/** Pure SVG WHO growth chart. No network and no charting library. */
export function WhoGrowthChart({
  curve,
  markers,
  title,
  xLabel,
  yLabel,
  legend,
  width = 520,
  height = 280,
}: Props) {
  const pad = { top: 28, right: 16, bottom: 42, left: 48 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const xs = curve.points.map((point) => point.x);
  const ys = curve.points.flatMap((point) => [
    point.sd3neg,
    point.sd3,
  ]);
  for (const marker of markers) {
    xs.push(marker.x);
    ys.push(marker.y);
  }

  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const yPad = (yMax - yMin) * 0.06 || 1;
  const xPad = (xMax - xMin) * 0.02 || 1;
  const domainX0 = xMin - xPad;
  const domainX1 = xMax + xPad;
  const domainY0 = Math.max(0, yMin - yPad);
  const domainY1 = yMax + yPad;

  const xScale = (x: number) =>
    pad.left + ((x - domainX0) / (domainX1 - domainX0)) * innerW;
  const yScale = (y: number) =>
    pad.top + (1 - (y - domainY0) / (domainY1 - domainY0)) * innerH;

  const xTicks = niceTicks(xMin, xMax, 6);
  const yTicks = niceTicks(domainY0, domainY1, 5);
  const history = markers.filter((marker) => !marker.current);
  const current = markers.find((marker) => marker.current) ?? markers.at(-1);

  return (
    <figure
      className="w-full overflow-x-auto"
      data-testid={`who-chart-${curve.indicator}`}
    >
      <figcaption className="mb-1 text-sm font-medium">{title}</figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
        className="h-auto w-full max-w-full bg-white"
      >
        <rect
          x={pad.left}
          y={pad.top}
          width={innerW}
          height={innerH}
          fill="#FAFAFA"
          stroke="#E5E7EB"
        />
        {yTicks.map((tick) => (
          <g key={`y-${tick}`}>
            <line
              x1={pad.left}
              x2={pad.left + innerW}
              y1={yScale(tick)}
              y2={yScale(tick)}
              stroke="#E5E7EB"
            />
            <text
              x={pad.left - 6}
              y={yScale(tick) + 3}
              textAnchor="end"
              fontSize="10"
              fill="#374151"
            >
              {tick}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <g key={`x-${tick}`}>
            <line
              x1={xScale(tick)}
              x2={xScale(tick)}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="#F3F4F6"
            />
            <text
              x={xScale(tick)}
              y={pad.top + innerH + 14}
              textAnchor="middle"
              fontSize="10"
              fill="#374151"
            >
              {tick}
            </text>
          </g>
        ))}
        {SERIES.map((series) => (
          <path
            key={series.key}
            d={pathFor(curve.points, series.key, xScale, yScale)}
            fill="none"
            stroke={series.stroke}
            strokeWidth={series.width}
          />
        ))}
        {history.length > 1 && (
          <polyline
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="1.5"
            points={history
              .map((marker) => `${xScale(marker.x)},${yScale(marker.y)}`)
              .join(" ")}
          />
        )}
        {history.map((marker, index) => (
          <circle
            key={`h-${index}`}
            cx={xScale(marker.x)}
            cy={yScale(marker.y)}
            r={3.5}
            fill="#93C5FD"
            stroke="#1D4ED8"
            strokeWidth="1"
          />
        ))}
        {current && (
          <g>
            <circle
              cx={xScale(current.x)}
              cy={yScale(current.y)}
              r={5.5}
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          </g>
        )}
        <text
          x={pad.left + innerW / 2}
          y={height - 8}
          textAnchor="middle"
          fontSize="11"
          fill="#111827"
        >
          {xLabel}
        </text>
        <text
          x={14}
          y={pad.top + innerH / 2}
          textAnchor="middle"
          fontSize="11"
          fill="#111827"
          transform={`rotate(-90 14 ${pad.top + innerH / 2})`}
        >
          {yLabel}
        </text>
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <li>
          <span className="mr-1 inline-block h-0.5 w-3 align-middle bg-[#991B1B]" />
          {legend.sd3}
        </li>
        <li>
          <span className="mr-1 inline-block h-0.5 w-3 align-middle bg-[#9A3412]" />
          {legend.sd2}
        </li>
        <li>
          <span className="mr-1 inline-block h-0.5 w-3 align-middle bg-[#7A4F01]" />
          {legend.sd1}
        </li>
        <li>
          <span className="mr-1 inline-block h-0.5 w-3 align-middle bg-[#1B5E20]" />
          {legend.median}
        </li>
        <li>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#1D4ED8] align-middle" />
          {legend.child}
        </li>
        {history.length > 0 && (
          <li>
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#93C5FD] align-middle" />
            {legend.history}
          </li>
        )}
      </ul>
    </figure>
  );
}
