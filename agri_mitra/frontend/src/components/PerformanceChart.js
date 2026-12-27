import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { AlertCircle } from 'lucide-react';

const COLORS = {
  forest: '#4f8d4a',
  leaf: '#98c67a',
  pale: '#d7e8ce',
  orange: '#f59e0b',
  red: '#ef4444'
};

export default function PerformanceChart({ performance = null }) {
  if (!performance || Object.keys(performance).length === 0) {
    return (
      <div className="performance-chart-card performance-empty">
        <AlertCircle size={32} />
        <p>No performance data available</p>
        <span className="empty-hint">Performance metrics will appear once you have crop cycles and harvests</span>
      </div>
    );
  }

  const {
    overallScore,
    utilization,
    health,
    onTrack
  } = performance;

  const overallData = [
    { name: 'Score', value: overallScore || 0 },
    { name: 'Remaining', value: 100 - (overallScore || 0) }
  ];

  const subMetrics = [
    { label: 'Utilization', value: utilization || 0, color: COLORS.leaf },
    { label: 'Health', value: health || 0, color: COLORS.orange },
    { label: 'On Track', value: onTrack || 0, color: COLORS.forest }
  ];

  return (
    <div className="performance-chart-card">
      <div className="card-header">
        <span className="section-kicker">FARM PERFORMANCE</span>
        <h3>Overall Score</h3>
      </div>

      <div className="performance-layout">
        <div className="circular-chart">
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={overallData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={75}
                startAngle={90}
                endAngle={-270}
                dataKey="value"
              >
                <Cell fill={COLORS.forest} />
                <Cell fill={COLORS.pale} />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="chart-center">
            <span className="chart-score">{overallScore || 0}%</span>
            <span className="chart-label">Score</span>
          </div>
        </div>

        <div className="sub-metrics">
          {subMetrics.map((metric, index) => (
            <div key={index} className="sub-metric">
              <div className="sub-metric-header">
                <span className="sub-metric-label">{metric.label}</span>
                <span className="sub-metric-value">{metric.value}%</span>
              </div>
              <div className="sub-metric-bar">
                <div
                  className="sub-metric-fill"
                  style={{ width: `${metric.value}%`, backgroundColor: metric.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
