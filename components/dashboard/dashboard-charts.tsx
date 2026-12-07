"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ChartValue = {
  name: string;
  count: number;
};

const COLORS = ["#183153", "#166534", "#d97706", "#dc2626", "#64748b", "#0e7490"];
const tooltipStyle = {
  backgroundColor: "#232326",
  border: "1px solid #3a3a3e",
  borderRadius: 10,
  color: "#eeeeef",
  fontSize: 12,
};

export function DashboardCharts({
  statusData,
  categoryData,
}: {
  statusData: ChartValue[];
  categoryData: ChartValue[];
}) {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Projects by status</h2>
        {statusData.every((item) => item.count === 0) ? (
          <p className="mt-8 text-sm text-slate-500">No project records yet.</p>
        ) : (
          <div className="mt-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData.filter((item) => item.count > 0)}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={94}
                  paddingAngle={3}
                >
                  {statusData
                    .filter((item) => item.count > 0)
                    .map((item, index) => (
                      <Cell key={item.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#eeeeef" }} />
                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ color: "#a4a4aa", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Projects by category</h2>
        {categoryData.length === 0 ? (
          <p className="mt-8 text-sm text-slate-500">No project records yet.</p>
        ) : (
          <div className="mt-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 12, bottom: 4, left: 8 }}
              >
                <CartesianGrid stroke="#333337" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: "#8f8f96", fontSize: 11 }} axisLine={{ stroke: "#424247" }} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={140}
                  tick={{ fill: "#a7a7ad", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#eeeeef" }} />
                <Bar dataKey="count" name="Projects" fill="#20a879" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
