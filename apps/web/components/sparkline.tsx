"use client";

import { cn } from "@/lib/utils";

type SparklineProps = {
  data: number[];
  width?: number;
  height?: number;
  className?: string;
  strokeColor?: string;
  fillColor?: string;
  showDots?: boolean;
  highlightLast?: boolean;
};

export function Sparkline({
  data,
  width = 80,
  height = 24,
  className,
  strokeColor = "currentColor",
  fillColor,
  showDots = false,
  highlightLast = true,
}: SparklineProps) {
  if (data.length < 2) {
    return (
      <div
        className={cn("flex items-center justify-center text-muted-foreground text-xs", className)}
        style={{ width, height }}
      >
        -
      </div>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  
  const padding = 2;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;
  
  const points = data.map((value, index) => ({
    x: padding + (index / (data.length - 1)) * chartWidth,
    y: padding + chartHeight - ((value - min) / range) * chartHeight,
  }));

  const pathD = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");

  const fillPathD = fillColor
    ? `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${padding} ${height - padding} Z`
    : "";

  const lastPoint = points[points.length - 1];
  const isPositiveTrend = data[data.length - 1] > data[0];

  return (
    <svg
      width={width}
      height={height}
      className={cn("overflow-visible", className)}
      viewBox={`0 0 ${width} ${height}`}
    >
      {fillColor && (
        <path
          d={fillPathD}
          fill={fillColor}
          opacity={0.2}
        />
      )}
      <path
        d={pathD}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {showDots &&
        points.map((point, index) => (
          <circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={index === points.length - 1 ? 3 : 1.5}
            fill={strokeColor}
          />
        ))}
      {highlightLast && (
        <circle
          cx={lastPoint.x}
          cy={lastPoint.y}
          r={3}
          fill={isPositiveTrend ? "rgb(34, 197, 94)" : "rgb(239, 68, 68)"}
          stroke="white"
          strokeWidth={1}
        />
      )}
    </svg>
  );
}

type MiniBarChartProps = {
  data: number[];
  width?: number;
  height?: number;
  className?: string;
  barColor?: string;
  highlightLast?: boolean;
  showLabels?: boolean;
};

export function MiniBarChart({
  data,
  width = 80,
  height = 24,
  className,
  barColor = "currentColor",
  highlightLast = true,
  showLabels = false,
}: MiniBarChartProps) {
  if (data.length === 0) {
    return (
      <div
        className={cn("flex items-center justify-center text-muted-foreground text-xs", className)}
        style={{ width, height }}
      >
        -
      </div>
    );
  }

  const max = Math.max(...data, 1);
  const padding = 2;
  const gap = 2;
  const barWidth = (width - padding * 2 - gap * (data.length - 1)) / data.length;
  const chartHeight = height - padding * 2;

  return (
    <svg
      width={width}
      height={height}
      className={cn("overflow-visible", className)}
      viewBox={`0 0 ${width} ${height}`}
    >
      {data.map((value, index) => {
        const barHeight = Math.max(2, (value / max) * chartHeight);
        const x = padding + index * (barWidth + gap);
        const y = height - padding - barHeight;
        const isLast = index === data.length - 1;
        const hasValue = value > 0;

        return (
          <g key={index}>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              rx={1}
              fill={
                highlightLast && isLast && hasValue
                  ? "rgb(34, 197, 94)"
                  : hasValue
                  ? barColor
                  : "rgb(229, 231, 235)"
              }
              opacity={highlightLast && !isLast ? 0.5 : 1}
            />
            {showLabels && hasValue && (
              <text
                x={x + barWidth / 2}
                y={y - 2}
                textAnchor="middle"
                fontSize={8}
                fill="currentColor"
              >
                {value}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

type TrendIndicatorProps = {
  current: number;
  previous: number;
  showValue?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function TrendIndicator({
  current,
  previous,
  showValue = true,
  size = "md",
  className,
}: TrendIndicatorProps) {
  const diff = current - previous;
  const percentChange = previous !== 0 ? ((diff / previous) * 100) : 0;
  
  const isPositive = diff > 0;
  const isNeutral = diff === 0;

  const sizeClasses = {
    sm: "text-xs",
    md: "text-sm",
    lg: "text-base",
  };

  const iconSizes = {
    sm: 10,
    md: 12,
    lg: 14,
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-0.5 font-mono tabular-nums",
        sizeClasses[size],
        isPositive && "text-green-500",
        !isPositive && !isNeutral && "text-red-500",
        isNeutral && "text-muted-foreground",
        className
      )}
    >
      {!isNeutral && (
        <svg
          width={iconSizes[size]}
          height={iconSizes[size]}
          viewBox="0 0 12 12"
          fill="none"
          className={cn(!isPositive && "rotate-180")}
        >
          <path
            d="M6 2L10 7H2L6 2Z"
            fill="currentColor"
          />
        </svg>
      )}
      {showValue && (
        <span>
          {isPositive ? "+" : ""}
          {percentChange.toFixed(1)}%
        </span>
      )}
    </div>
  );
}
