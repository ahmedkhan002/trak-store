'use client';

import React, { useId, useState } from 'react';
import { formatPKR, FULFILLMENT_STATUSES, type FulfillmentStatus } from '@trak/shared';

interface TrendPoint {
  date: string;
  revenuePaisa: number;
  orders: number;
}

interface StatusPoint {
  status: FulfillmentStatus;
  count: number;
}

const STATUS_BAR_COLORS: Record<FulfillmentStatus, string> = {
  PENDING: '#A16207',
  CONFIRMED: '#4D7C0F',
  PACKED: '#65A30D',
  SHIPPED: '#0E0F12',
  DELIVERED: '#15803D',
  CANCELLED: '#B53816',
};

export function SalesTrendChart({ data }: { data: TrendPoint[] }) {
  const titleId = useId();
  const descId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(
    data.length > 0 ? data.length - 1 : null
  );

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center border border-dashed border-[#E2DFD7] text-xs text-[#575A63]">
        No revenue data recorded in this date range.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxRev = Math.max(100_000, ...data.map((d) => d.revenuePaisa));
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW / 2;

  const points = data.map((d, idx) => {
    const x = padL + (data.length > 1 ? idx * stepX : plotW / 2);
    const y = padT + plotH - (d.revenuePaisa / maxRev) * plotH;
    return { ...d, x, y };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const focused = activeIndex !== null ? points[activeIndex] ?? points[points.length - 1] : points[points.length - 1];
  const labelStride = Math.max(1, Math.ceil(points.length / 6));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs min-h-6">
        {focused ? (
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span className="px-2 py-0.5 bg-[#ECEAE4] text-[#0E0F12] font-semibold">
              {focused.date}
            </span>
            <span className="text-[#0E0F12] font-semibold">
              {formatPKR(focused.revenuePaisa)}
            </span>
            <span className="text-[#575A63]">
              {focused.orders} {focused.orders === 1 ? 'order' : 'orders'}
            </span>
          </div>
        ) : (
          <span className="text-[#575A63]">Hover or focus points to inspect daily figures</span>
        )}
        <span className="text-[11px] font-mono text-[#575A63] uppercase">
          Peak {formatPKR(maxRev)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="group"
        aria-labelledby={`${titleId} ${descId}`}
      >
        <title id={titleId}>Daily Revenue Trend</title>
        <desc id={descId}>
          Line and area chart displaying daily store revenue in PKR across {data.length} days.
        </desc>

        {/* Horizontal gridlines & Y-axis labels */}
        {yTicks.map((ratio) => {
          const y = padT + plotH - ratio * plotH;
          const valPaisa = Math.round(maxRev * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={ratio === 0 ? '#C9C4B8' : '#ECEAE4'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[#575A63] text-[10px] font-mono"
              >
                {valPaisa === 0 ? '0' : `${Math.round(valPaisa / 100000)}k`}
              </text>
            </g>
          );
        })}

        {/* Area & Line */}
        {areaPath && <path d={areaPath} fill="#C8F000" fillOpacity="0.22" />}
        {linePath && (
          <path d={linePath} fill="none" stroke="#0E0F12" strokeWidth="2.2" strokeLinejoin="round" />
        )}

        {/* Interactive nodes & X-axis labels */}
        {points.map((pt, idx) => {
          const isFocused = focused?.date === pt.date;
          const showLabel = idx % labelStride === 0 || idx === points.length - 1;
          return (
            <g key={pt.date}>
              {showLabel && (
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#575A63] text-[10px] font-mono"
                >
                  {pt.date.slice(5)}
                </text>
              )}
              {isFocused && (
                <line
                  x1={pt.x}
                  y1={padT}
                  x2={pt.x}
                  y2={padT + plotH}
                  stroke="#0E0F12"
                  strokeOpacity="0.25"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isFocused ? 5 : 3}
                fill={isFocused ? '#C8F000' : '#0E0F12'}
                stroke="#0E0F12"
                strokeWidth={isFocused ? 2 : 1}
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${pt.date}: ${formatPKR(pt.revenuePaisa)} across ${pt.orders} orders`}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onClick={() => setActiveIndex(idx)}
                className="cursor-pointer focus:outline-none"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OrderStatusBreakdownChart({ breakdown }: { breakdown: StatusPoint[] }) {
  const titleId = useId();
  const normalized = FULFILLMENT_STATUSES.map((status) => {
    const found = breakdown.find((b) => b.status === status);
    return { status, count: found?.count || 0 };
  });
  const total = normalized.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-4">
      <svg
        viewBox="0 0 400 22"
        className="w-full h-5 bg-[#ECEAE4] overflow-hidden"
        role="img"
        aria-labelledby={titleId}
      >
        <title id={titleId}>Order fulfillment status distribution</title>
        {total > 0 &&
          normalized.reduce<{ acc: number; nodes: React.ReactNode[] }>(
            (state, item) => {
              if (item.count === 0) return state;
              const w = (item.count / total) * 400;
              const node = (
                <rect
                  key={item.status}
                  x={state.acc}
                  y={0}
                  width={Math.max(2, w)}
                  height={22}
                  fill={STATUS_BAR_COLORS[item.status]}
                />
              );
              return { acc: state.acc + w, nodes: [...state.nodes, node] };
            },
            { acc: 0, nodes: [] }
          ).nodes}
      </svg>

      <div className="divide-y divide-[#ECEAE4] border border-[#E2DFD7]">
        {normalized.map((item) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <div
              key={item.status}
              className="px-3 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: STATUS_BAR_COLORS[item.status] }}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] font-medium text-[#0E0F12]">
                  {item.status}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono">
                <span className="font-semibold text-[#0E0F12]">{item.count}</span>
                <span className="text-[#575A63] w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
