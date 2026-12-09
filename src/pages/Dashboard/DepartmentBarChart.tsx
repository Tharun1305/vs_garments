import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface DeptChartDatum {
  dept: string;
  present: number;
  absentOrLeave: number;
}

interface DepartmentBarChartProps {
  data: DeptChartDatum[];
  theme: "light" | "dark";
  presentLabel: string;
  absentLabel: string;
}

function splitAxisLabel(label: string, maxChars = 11): string[] {
  const words = label.trim().split(/\s+/);
  if (words.length <= 1) {
    return label.length > 14 ? [`${label.slice(0, 12)}…`] : [label];
  }
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > 2) {
    return [lines[0], `${lines[1].slice(0, maxChars - 1)}…`];
  }
  return lines;
}

interface CustomTickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string };
  fill: string;
}

const WrappedAxisTick: React.FC<CustomTickProps> = ({
  x = 0,
  y = 0,
  payload,
  fill,
}) => {
  const lines = splitAxisLabel(String(payload?.value ?? ""));
  const nx = Number(x);
  const ny = Number(y);
  return (
    <g transform={`translate(${nx},${ny})`}>
      <text
        x={0}
        y={0}
        dy={12}
        textAnchor="middle"
        fill={fill}
        fontSize={11}
        fontFamily="inherit"
      >
        {lines.map((line, idx) => (
          <tspan key={idx} x={0} dy={idx === 0 ? 0 : 13}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

export const DepartmentBarChart: React.FC<DepartmentBarChartProps> = React.memo(
  ({ data, theme, presentLabel, absentLabel }) => {
    const axisColor = theme === "dark" ? "#A0A0A0" : "#777777";
    return (
      <div className="h-[300px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 10, right: 12, left: -2, bottom: 4 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke={theme === "dark" ? "#333333" : "#EAEAEA"}
            />
            <XAxis
              dataKey="dept"
              axisLine={false}
              tickLine={false}
              interval={0}
              height={46}
              tick={(tickProps) => (
                <WrappedAxisTick
                  x={tickProps.x}
                  y={tickProps.y}
                  payload={tickProps.payload}
                  fill={axisColor}
                />
              )}
            />
            <YAxis
              tick={{
                fill: axisColor,
                fontSize: 12,
                fontFamily: "inherit",
              }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip
              cursor={false}
              isAnimationActive={false}
              contentStyle={{
                backgroundColor: theme === "dark" ? "#222222" : "#FFFFFF",
                borderColor: theme === "dark" ? "#333333" : "#EAEAEA",
                borderRadius: "8px",
                color: theme === "dark" ? "#F5F5F5" : "#222222",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
            <Bar
              dataKey="present"
              name={presentLabel}
              fill="#3478F6"
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
              isAnimationActive={false}
            />
            <Bar
              dataKey="absentOrLeave"
              name={absentLabel}
              fill={theme === "dark" ? "#666666" : "#AAAAAA"}
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
);
DepartmentBarChart.displayName = "DepartmentBarChart";

export default DepartmentBarChart;
