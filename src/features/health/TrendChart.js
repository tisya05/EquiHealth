import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { colors, fonts, scale } from '../../theme';
import { TARGETS, rangeStart } from './readings';

const DAY = 86400000;
const toMs = (iso) => Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1'));
// Blue vs a lighter orange (different lightness, both >= 3:1 on white); the
// second series is also dashed so it never depends on color alone.
export const SERIES_COLORS = { primary: colors.blue, secondary: '#D97706' };

// Line chart of readings over a week or month, time-scaled on the x axis,
// with the guideline target shaded. `summary` is read by screen readers.
export default function TrendChart({ kind, list, range, now = new Date(), language = 'en', summary }) {
  const [width, setWidth] = useState(0);
  const height = scale(200);
  const left = scale(34);
  const right = scale(10);
  const top = scale(10);
  const bottom = scale(26);
  const plotW = Math.max(0, width - left - right);
  const plotH = height - top - bottom;

  const start = rangeStart(range, now).getTime();
  const end = new Date(now).setHours(23, 59, 59, 999);
  const series =
    kind === 'bp'
      ? [
          { key: 'systolic', color: SERIES_COLORS.primary },
          { key: 'diastolic', color: SERIES_COLORS.secondary, dashed: true }
        ]
      : [{ key: kind === 'glucose' ? 'glucose_mgdl' : 'ldl', color: SERIES_COLORS.primary }];

  const values = list.flatMap((r) => series.map((s) => Number(r[s.key])).filter(Number.isFinite));
  const base = kind === 'bp' ? [60, 160] : kind === 'glucose' ? [60, 200] : [40, 200];
  const lo = Math.min(base[0], ...values.map((v) => v - 10));
  const hi = Math.max(base[1], ...values.map((v) => v + 10));
  const X = (t) => left + ((t - start) / (end - start)) * plotW;
  const Y = (v) => top + plotH - ((v - lo) / (hi - lo)) * plotH;

  // Target band + dashed target lines
  let band = null;
  const targetLines = [];
  if (kind === 'bp') {
    band = [lo, TARGETS.bp.systolic];
    targetLines.push(TARGETS.bp.systolic, TARGETS.bp.diastolic);
  } else if (kind === 'glucose') {
    band = [TARGETS.glucose.fastingLow, TARGETS.glucose.fastingHigh];
    targetLines.push(TARGETS.glucose.fastingLow, TARGETS.glucose.fastingHigh);
  } else {
    band = [lo, TARGETS.cholesterol.ldl];
    targetLines.push(TARGETS.cholesterol.ldl);
  }

  // X labels: each day for a week, ~5 dates for a month
  const locale = language === 'hi' ? 'hi-IN' : 'en-US';
  const ticks = [];
  if (range === 'week') {
    for (let i = 0; i < 7; i++) {
      const d = new Date(start + i * DAY + DAY / 2);
      ticks.push({ x: X(d.getTime()), label: d.toLocaleDateString(locale, { weekday: 'short' }) });
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const d = new Date(start + i * 7 * DAY + DAY / 2);
      ticks.push({ x: X(d.getTime()), label: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }) });
    }
  }
  const r = range === 'week' ? scale(5) : scale(3.5);

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      style={{ height }}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Rect x={left} y={Y(band[1])} width={plotW} height={Math.max(0, Y(band[0]) - Y(band[1]))} fill={colors.greenSoft} />
          {targetLines.map((v) => (
            <React.Fragment key={v}>
              <Line x1={left} x2={left + plotW} y1={Y(v)} y2={Y(v)} stroke={colors.green} strokeDasharray="5 5" strokeWidth={1.5} />
              <SvgText x={left - 6} y={Y(v) + 4} fontSize={scale(12)} fill={colors.textMuted} textAnchor="end" fontFamily={fonts.medium}>
                {v}
              </SvgText>
            </React.Fragment>
          ))}
          <Line x1={left} x2={left + plotW} y1={top + plotH} y2={top + plotH} stroke={colors.border} strokeWidth={1} />
          {series.map((s) => {
            const pts = list
              .map((rd) => ({ x: X(toMs(rd.measured_at)), y: Y(Number(rd[s.key])) }))
              .filter((p) => Number.isFinite(p.y));
            return (
              <React.Fragment key={s.key}>
                {pts.length > 1 ? (
                  <Polyline
                    points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s.dashed ? '8 5' : undefined}
                  />
                ) : null}
                {pts.map((p, i) => (
                  <Circle key={i} cx={p.x} cy={p.y} r={r} fill={s.color} stroke={colors.background} strokeWidth={1.5} />
                ))}
              </React.Fragment>
            );
          })}
          {ticks.map((tk, i) => (
            <SvgText key={i} x={tk.x} y={height - 6} fontSize={scale(12)} fill={colors.textMuted} textAnchor="middle" fontFamily={fonts.medium}>
              {tk.label}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
