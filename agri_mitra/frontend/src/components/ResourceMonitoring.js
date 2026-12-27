import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend } from 'recharts';
import { PieChart as PieChartIcon, AlertCircle } from 'lucide-react';

const COLORS = ['#58b86d', '#4a90a4', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function ResourceMonitoring({ resources = null }) {
  if (!resources || !resources.data || resources.data.length === 0) {
    return (
      <div className="resource-monitoring resource-empty">
        <PieChartIcon size={32} />
        <p>No resource data available</p>
        <span className="empty-hint">Resource allocation will appear once you have expenses and activities</span>
      </div>
    );
  }

  const data = resources.data;

  return (
    <div className="resource-monitoring">
      <div className="card-header">
        <span className="section-kicker">RESOURCE ALLOCATION</span>
        <h3>Resource Monitoring</h3>
      </div>

      <div className="resource-chart">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={90}
              paddingAngle={2}
              dataKey="value"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Legend
              verticalAlign="bottom"
              height={36}
              iconType="circle"
              formatter={(value, entry) => (
                <span style={{ color: '#63766b', fontSize: '11px' }}>
                  {entry.name} ({value}%)
                </span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="resource-summary">
        <div className="summary-item">
          <span className="summary-label">Total Resources</span>
          <span className="summary-value">100%</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Active Categories</span>
          <span className="summary-value">{data.length}</span>
        </div>
      </div>
    </div>
  );
}
