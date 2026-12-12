"use client";

interface ScoreRingProps {
  score: number;
  label: string;
  sublabel?: string;
  size?: number;
}

export function ScoreRing({ score, label, sublabel, size = 104 }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const strokeWidth = 5;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const palette =
    clamped >= 80
      ? {
          ring: "#d8ff00",
          arcClass: "score-ring-arc-good",
          text: "text-[#d8ff00]",
          sub: "text-[#d8ff00]",
          defaultSub: "OPTIMAL",
        }
      : clamped >= 55
        ? {
            ring: "#eab308",
            arcClass: "",
            text: "text-amber-400",
            sub: "text-amber-400",
            defaultSub: "MODERATE",
          }
        : {
            ring: "#ef4444",
            arcClass: "",
            text: "text-rose-400",
            sub: "text-rose-400",
            defaultSub: "NEEDS ATTENTION",
          };

  const center = size / 2;

  return (
    <div className="flex flex-col items-center text-center">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="-rotate-90">
          {/* Concentric radar rings */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="transparent"
            stroke="#2a2f35"
            strokeWidth={1}
            className="score-radar-ring"
          />
          <circle
            cx={center}
            cy={center}
            r={radius * 0.78}
            fill="transparent"
            stroke="#1e2227"
            strokeWidth={1}
            strokeDasharray="2 3"
            className="score-radar-ring-muted"
          />
          <circle
            cx={center}
            cy={center}
            r={radius * 0.56}
            fill="transparent"
            stroke="#1a1d22"
            strokeWidth={1}
            className="score-radar-ring-muted"
          />
          {/* Radar axis lines */}
          <line
            x1={center}
            y1={4}
            x2={center}
            y2={size - 4}
            stroke="#1d2126"
            strokeWidth={1}
            className="score-radar-axis"
          />
          <line
            x1={4}
            y1={center}
            x2={size - 4}
            y2={center}
            stroke="#1d2126"
            strokeWidth={1}
            className="score-radar-axis"
          />

          {/* Active telemetry arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="transparent"
            stroke={palette.ring}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="butt"
            className={`transition-all duration-700 ${palette.arcClass}`}
          />
        </svg>
        <span
          className={`score-ring-badge font-mono-tech absolute px-1.5 py-0.5 text-xl font-bold tracking-tight ${palette.text}`}
        >
          {clamped}%
        </span>
      </div>
      <span className="font-mono-tech mt-2 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
        {label} {"//"}
      </span>
      <span className={`font-mono-tech mt-0.5 text-[10px] font-semibold uppercase tracking-wider ${palette.sub}`}>
        {(sublabel ?? palette.defaultSub).toUpperCase()}
      </span>
    </div>
  );
}
