import React from 'react';

interface RadarChartProps {
  metrics: {
    tactics: number;
    position: number;
    attack: number;
    endgame: number;
    risk: number;
  };
  color: string;
  label: string;
}

const AXES = [
  { key: 'tactics', label: 'Tactics' },
  { key: 'position', label: 'Position' },
  { key: 'attack', label: 'Attack' },
  { key: 'endgame', label: 'Endgame' },
  { key: 'risk', label: 'Risk' },
] as const;

export const RadarChart: React.FC<RadarChartProps> = ({ metrics, color, label }) => {
  const cx = 100;
  const cy = 96;
  const maxR = 62;

  const pointFor = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / AXES.length - Math.PI / 2;
    const r = (val / 100) * maxR;
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  };

  const dataPts = AXES.map((a, idx) => pointFor(idx, metrics[a.key]));
  const poly = dataPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox="0 0 200 185" className="w-full max-w-[230px] h-auto" role="img" aria-label={`${label} stat profile`}>
      {[25, 50, 75, 100].map((level) => {
        const ring = AXES.map((_, i) => {
          const p = pointFor(i, level);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={level}
            points={ring}
            fill="none"
            stroke="currentColor"
            className="text-slate-300 dark:text-white/10"
            strokeWidth="1"
          />
        );
      })}
      {AXES.map((a, i) => {
        const end = pointFor(i, 100);
        const lbl = pointFor(i, 122);
        return (
          <g key={a.key}>
            <line
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="currentColor"
              className="text-slate-300 dark:text-white/10"
              strokeWidth="1"
            />
            <text
              x={lbl.x}
              y={lbl.y + 3}
              textAnchor="middle"
              fontSize="10"
              className="fill-slate-600 dark:fill-slate-400 font-medium"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      <polygon points={poly} fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2" />
      {dataPts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill={color} />
      ))}
    </svg>
  );
};
