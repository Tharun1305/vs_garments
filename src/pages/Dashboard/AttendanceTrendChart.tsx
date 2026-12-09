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

export interface AttendanceChartDatum {
  label: string;
  present: number;
  absentOrLeave: number;
}

interface AttendanceTrendChartProps {
  data: AttendanceChartDatum[];
  theme: "light" | "dark";
  presentLabel: string;
  absentLabel: string;
}

export const AttendanceTrendChart: React.FC<AttendanceTrendChartProps> = React.memo(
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
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={{
                fill: axisColor,
                fontSize: 12,
                fontFamily: "inherit",
              }}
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
AttendanceTrendChart.displayName = "AttendanceTrendChart";

export default AttendanceTrendChart;
