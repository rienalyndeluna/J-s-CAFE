import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const money = (amount) => `₱${Number(amount || 0).toLocaleString('en-PH')}`;

export default function SalesChart({ data, report = false }) {
  return <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 6, right: report ? 10 : 4, left: report ? -10 : -20, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="#f0eeea" />
      <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#99968f' }} dy={8} />
      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#aaa79f' }} tickFormatter={(value) => `${value / 1000}k`} />
      <Tooltip formatter={(value) => money(value)} cursor={{ fill: '#faf8f4' }} contentStyle={{ border: '1px solid #eeece8', borderRadius: 10, fontSize: 12 }} />
      <Bar dataKey="sales" fill={report ? '#d9b78c' : '#e3c9a7'} activeBar={{ fill: '#b67c43' }} radius={[5, 5, 0, 0]} maxBarSize={report ? 42 : 34} />
    </BarChart>
  </ResponsiveContainer>;
}
