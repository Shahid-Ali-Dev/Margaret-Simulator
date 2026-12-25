// src/components/TrajectoryChart.tsx
"use client";

import type { StateSnapshot, WillingnessLevel } from "@/types/simulation";

interface TrajectoryChartProps {
  trajectory: StateSnapshot[];
}

const WILLINGNESS_DOT: Record<WillingnessLevel, string> = {
  reluctant: "bg-stone-300",
  hesitant: "bg-amber-400",
  open: "bg-teal-400",
  agreed: "bg-emerald-500",
};

export default function TrajectoryChart({ trajectory }: TrajectoryChartProps) {
  if (!trajectory || trajectory.length < 2) {
    return null;
  }

  const width = 560;
  const height = 176;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 14;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxIndex = Math.max(1, trajectory.length - 1);
  const xFor = (idx: number) => padLeft + (idx / maxIndex) * plotW;
  const yFor = (val: number) =>
    padTop + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;

  const trustPoints = trajectory
    .map((s, i) => `${xFor(i).toFixed(1)},${yFor(s.trust).toFixed(1)}`)
    .join(" ");
  const agitationPoints = trajectory
    .map((s, i) => `${xFor(i).toFixed(1)},${yFor(s.agitation).toFixed(1)}`)
    .join(" ");

  const trustArea = [
    `${xFor(0).toFixed(1)},${(padTop + plotH).toFixed(1)}`,
    ...trajectory.map(
      (s, i) => `${xFor(i).toFixed(1)},${yFor(s.trust).toFixed(1)}`
    ),
    `${xFor(maxIndex).toFixed(1)},${(padTop + plotH).toFixed(1)}`,
  ].join(" ");

  const first = trajectory[0];
  const last = trajectory[trajectory.length - 1];
  const trustDelta = last.trust - first.trust;
  const agitationDelta = last.agitation - first.agitation;

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900">
            Rapport &amp; Agitation Trajectory
          </h3>
          <p className="text-xs text-stone-500">
            How Margaret&apos;s internal state shifted across each turn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            Trust ({trustDelta >= 0 ? `+${trustDelta}` : trustDelta}%)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Agitation ({agitationDelta >= 0 ? `+${agitationDelta}` : agitationDelta}%)
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Trust and agitation trajectory across conversation turns"
          className="h-44 w-full min-w-[340px]"
        >
          <defs>
            <linearGradient id="trust-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D9488" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines */}
          {[0, 50, 100].map((val) => {
            const y = yFor(val);
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E7E5E4"
                  strokeDasharray={val === 50 ? "3 3" : undefined}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-stone-400 font-mono text-[10px]"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Trust Soft Area */}
          <polygon points={trustArea} fill="url(#trust-fill)" />

          {/* Agitation Line */}
          <polyline
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={agitationPoints}
          />

          {/* Trust Line */}
          <polyline
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={trustPoints}
          />

          {/* Data Points & X-Axis Labels */}
          {trajectory.map((snap, i) => {
            const x = xFor(i);
            const showLabel =
              trajectory.length <= 10 ||
              i === 0 ||
              i === maxIndex ||
              i % 2 === 0;
            return (
              <g key={snap.turn}>
                <circle
                  cx={x}
                  cy={yFor(snap.agitation)}
                  r="3.5"
                  fill="#F59E0B"
                  stroke="white"
                  strokeWidth="1.5"
                >
                  <title>
                    Turn {snap.turn}: Agitation {snap.agitation}% ({snap.willingness})
                  </title>
                </circle>
                <circle
                  cx={x}
                  cy={yFor(snap.trust)}
                  r="3.5"
                  fill="#0F766E"
                  stroke="white"
                  strokeWidth="1.5"
                >
                  <title>
                    Turn {snap.turn}: Trust {snap.trust}% ({snap.willingness})
                  </title>
                </circle>
                {showLabel && (
                  <text
                    x={x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-stone-400 font-mono text-[10px]"
                  >
                    {snap.turn === 0 ? "Start" : `T${snap.turn}`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Willingness Strip */}
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-[11px] text-stone-500">
        <span className="font-semibold text-stone-700">Willingness path:</span>
        {trajectory.map((snap, idx) => (
          <span key={snap.turn} className="inline-flex items-center gap-1">
            <span
              className={`h-2 w-2 rounded-full ${WILLINGNESS_DOT[snap.willingness]}`}
            />
            <span className="capitalize">{snap.willingness}</span>
            {idx < trajectory.length - 1 && (
              <span className="text-stone-300">→</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}