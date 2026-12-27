import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  DollarSign,
  FileBarChart,
  Layers,
  PieChart,
  ShieldCheck,
  Sparkles,
  Sprout,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import api from '../../services/api';
import Loading from '../../components/Loading';
import EmptyState from '../../components/EmptyState';
import PageHero from '../../components/PageHero';
import BotanicalDecor from '../../components/BotanicalDecor';
import { useFarm } from '../../context/FarmContext';
import './Profit.css';

function inr(value) {
  if (value === null || value === undefined) return '—';
  return '₹' + Number(value).toLocaleString('en-IN');
}

export default function ProfitAnalytics() {
  const { activeFarm } = useFarm();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Per-crop-cycle report state
  const [cycles, setCycles] = useState([]);
  const [selectedCycle, setSelectedCycle] = useState('');
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/analytics/profit'),
      api.get('/crops/cycles').catch(() => ({ data: [] })),
    ])
      .then(([profitRes, cyclesRes]) => {
        setData(profitRes.data);
        setCycles(cyclesRes.data || []);
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedCycle) {
      setReport(null);
      return;
    }
    setReportLoading(true);
    api.get('/analytics/report', { params: { cycle_id: selectedCycle } })
      .then((r) => setReport(r.data))
      .catch(() => setReport(null))
      .finally(() => setReportLoading(false));
  }, [selectedCycle]);

  return (
    <div className="am-profit-page">
      {/* 1. Page Hero Banner */}
      <PageHero
        kicker="Farm Financial Intelligence"
        title="Income Planner & Profit Analytics"
        subtitle="Computed strictly from your authentic recorded crop sales, input expenses, and harvest yields."
        icon={Wallet}
        backgroundImage="https://images.unsplash.com/photo-1535320903710-d993d3d77d29?q=80&w=1400&auto=format&fit=crop"
        gradient="linear-gradient(135deg, rgba(7, 51, 30, 0.94) 0%, rgba(120, 53, 15, 0.88) 100%)"
        badges={[
          { label: data ? `Net Profit: ${inr(data.profit)}` : 'Live Telemetry', bg: 'rgba(245, 158, 11, 0.25)', color: '#fef3c7', icon: Sparkles },
          { label: activeFarm ? `${activeFarm.farm_name}` : 'Multi-Farm', bg: 'rgba(34, 197, 94, 0.2)', color: '#86efac' },
        ]}
      />

      {loading ? (
        <Loading label="Computing farm profit & ledger analytics..." subtitle="Aggregating harvest sales receipts, input bills, and operational expenses" />
      ) : !data ? (
        <EmptyState
          icon={Wallet}
          title="No Financial Records Logged"
          detail="Record your crop sales in the Mandi module and farm expenses to compute your seasonal net profit."
          actionLabel="View Mandi Market Prices"
          actionLink="/mandi"
        />
      ) : (
        <>
          {/* 2. 4-KPI Financial Grid */}
          <div className="am-fin-kpi-grid">
            {/* Revenue */}
            <div className="am-fin-card">
              <div className="am-fin-card-top">
                <span className="am-fin-label">Gross Revenue</span>
                <div className="am-fin-icon-wrap am-fin-icon-green">
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className="am-fin-amount text-green">{inr(data.revenue)}</div>
              <span className="am-fin-sub">From recorded crop market sales</span>
            </div>

            {/* Expenses */}
            <div className="am-fin-card">
              <div className="am-fin-card-top">
                <span className="am-fin-label">Total Expenses</span>
                <div className="am-fin-icon-wrap am-fin-icon-red">
                  <TrendingDown size={18} />
                </div>
              </div>
              <div className="am-fin-amount text-red">{inr(data.expenses)}</div>
              <span className="am-fin-sub">Seeds, fertilizer, fuel & labor</span>
            </div>

            {/* Net Profit */}
            <div className="am-fin-card is-profit">
              <BotanicalDecor size={100} opacity={0.12} color="#4ade80" style={{ right: '-15px', top: '-15px' }} />
              <div className="am-fin-card-top">
                <span className="am-fin-label">Net Farm Profit</span>
                <div className="am-fin-icon-wrap am-fin-icon-emerald">
                  <Sparkles size={18} />
                </div>
              </div>
              <div className="am-fin-amount">{inr(data.profit)}</div>
              <span className="am-fin-sub">Revenue minus all field expenses</span>
            </div>

            {/* Profit Per Acre */}
            <div className="am-fin-card">
              <div className="am-fin-card-top">
                <span className="am-fin-label">Profit / Acre</span>
                <div className="am-fin-icon-wrap am-fin-icon-gold">
                  <DollarSign size={18} />
                </div>
              </div>
              <div className="am-fin-amount">
                {data.profit_per_acre != null ? inr(data.profit_per_acre) : '—'}
              </div>
              <span className="am-fin-sub">Across {data.total_area_acres || 0} acres under cultivation</span>
            </div>
          </div>

          {/* 3. Financial Flow & Category Breakdown Panels */}
          <div className="am-fin-panel-grid">
            {/* Category Breakdown */}
            <div className="am-fin-panel">
              <div className="am-fin-panel-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#092d19' }}>
                    Expenses by Agronomic Category
                  </h3>
                  <span style={{ fontSize: '13px', color: '#556e60' }}>
                    Breakdown of farm inputs, irrigation, and field operations
                  </span>
                </div>
                <div style={{ background: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 700 }}>
                  <PieChart size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: '-1px' }} />
                  {data.expense_breakdown?.length || 0} Categories
                </div>
              </div>

              {(!data.expense_breakdown || data.expense_breakdown.length === 0) ? (
                <EmptyState
                  icon={Layers}
                  title="No Category Expenses Recorded"
                  detail="Log your purchase receipts for seeds, fertilizers, and equipment in the expense ledger."
                  compact={true}
                />
              ) : (
                <div className="am-expense-bar-list">
                  {data.expense_breakdown.map(({ category, amount }) => {
                    const pct = data.expenses ? Math.round((amount / data.expenses) * 100) : 0;
                    return (
                      <div key={category} className="am-expense-bar-item">
                        <div className="am-expense-bar-top">
                          <span>{category}</span>
                          <span>{inr(amount)} <small style={{ color: '#8c9c91', fontWeight: 500 }}>({pct}%)</small></span>
                        </div>
                        <div className="am-expense-bar-track">
                          <div
                            className="am-expense-bar-fill"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Equation Flow Bar */}
              <div className="am-fin-equation-bar">
                <div className="am-feq-item">
                  <span className="am-feq-label">Revenue</span>
                  <span className="am-feq-val is-rev">{inr(data.revenue)}</span>
                </div>
                <span className="am-feq-sign">−</span>
                <div className="am-feq-item">
                  <span className="am-feq-label">Expenses</span>
                  <span className="am-feq-val is-exp">{inr(data.expenses)}</span>
                </div>
                <span className="am-feq-sign">=</span>
                <div className="am-feq-item">
                  <span className="am-feq-label">Net Profit</span>
                  <span className="am-feq-val is-net">{inr(data.profit)}</span>
                </div>
              </div>
            </div>

            {/* Accounting Guide & Integrity Card */}
            <div className="am-fin-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#15803d' }}>
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#092d19' }}>
                      Financial Data Integrity
                    </h3>
                    <span style={{ fontSize: '12.5px', color: '#556e60' }}>Grounded in verifiable records</span>
                  </div>
                </div>

                <p style={{ fontSize: '13.5px', lineHeight: 1.55, color: '#334155', margin: '0 0 14px' }}>
                  Agri Mitra’s financial intelligence does not fabricate or guess farm numbers. Revenue is computed strictly from verified sales transactions, and expenses originate from input receipts you enter.
                </p>

                <div style={{ background: '#f8faf7', border: '1px solid #e2ebe0', borderRadius: '12px', padding: '14px', fontSize: '12.5px', color: '#556e60', lineHeight: 1.5 }}>
                  💡 <b>Farmer Tip:</b> Keep input costs updated for each crop cycle to see accurate yield-to-cash margins when listing in Mandi markets.
                </div>
              </div>

              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #edf2eb', display: 'flex', justifyContent: 'flex-end' }}>
                <a
                  href="/crop-monitor"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontWeight: 750, color: '#15803d', textDecoration: 'none' }}
                >
                  View Active Crop Cycles <ArrowRight size={13} />
                </a>
              </div>
            </div>
          </div>

          {/* 4. Per-Crop-Cycle Final Season Report */}
          <div className="am-crop-report-panel">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#092d19' }}>
                  Individual Crop Cycle Report
                </h3>
                <span style={{ fontSize: '13px', color: '#556e60' }}>
                  Select a crop cycle to review its lifecycle timeline, harvest output, and net earnings
                </span>
              </div>

              <select
                value={selectedCycle}
                onChange={(e) => setSelectedCycle(e.target.value)}
                style={{
                  background: '#f4f7f2',
                  border: '1.5px solid #c8d9c5',
                  borderRadius: '12px',
                  padding: '9px 16px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  color: '#092d19',
                  outline: 'none',
                  cursor: 'pointer',
                }}
                aria-label="Choose crop cycle for final season report"
              >
                <option value="">Choose a crop cycle…</option>
                {cycles.map((cycle) => (
                  <option key={cycle.id} value={cycle.id}>
                    {cycle.crop_name}{cycle.planting_date ? ` · ${cycle.planting_date}` : ''}{cycle.status ? ` · ${cycle.status}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {reportLoading ? (
              <Loading label="Building final season report..." subtitle="Aggregating harvest records, sale receipts, and yield metrics" />
            ) : report ? (
              <div>
                <div className="am-report-metrics-grid">
                  <div className="am-report-stat-tile">
                    <span className="am-report-stat-label">Crop Name</span>
                    <span className="am-report-stat-val">
                      <Sprout size={14} style={{ display: 'inline', color: '#15803d', marginRight: '4px' }} />
                      {report.crop_name}
                    </span>
                  </div>

                  <div className="am-report-stat-tile">
                    <span className="am-report-stat-label">Duration</span>
                    <span className="am-report-stat-val">{report.duration_days ?? '—'} days</span>
                  </div>

                  <div className="am-report-stat-tile">
                    <span className="am-report-stat-label">Total Expenses</span>
                    <span className="am-report-stat-val" style={{ color: '#dc2626' }}>{inr(report.total_expenses)}</span>
                  </div>

                  <div className="am-report-stat-tile">
                    <span className="am-report-stat-label">Harvest Yield</span>
                    <span className="am-report-stat-val">
                      {report.harvest_quantity ? `${report.harvest_quantity} ${report.harvest_unit || 'kg'}` : '—'}
                    </span>
                  </div>

                  <div className="am-report-stat-tile">
                    <span className="am-report-stat-label">Revenue</span>
                    <span className="am-report-stat-val" style={{ color: '#15803d' }}>{inr(report.revenue)}</span>
                  </div>

                  <div className="am-report-stat-tile is-accent">
                    <span className="am-report-stat-label">Net Profit</span>
                    <span className="am-report-stat-val" style={{ color: '#092d19' }}>{inr(report.net_profit)}</span>
                  </div>
                </div>

                {report.highest_price_per_unit != null && (
                  <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '12px', padding: '12px 16px', fontSize: '13px', color: '#92400e', marginBottom: '16px' }}>
                    📌 <b>Highest sale price observed:</b> {inr(report.highest_price_per_unit)} / unit
                    {report.highest_price_mandi ? ` at ${report.highest_price_mandi}` : ''}
                  </div>
                )}

                {report.observations?.length > 0 && (
                  <div style={{ background: '#f8faf7', border: '1px solid #e2ebe0', borderRadius: '14px', padding: '18px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: '#15803d', marginBottom: '10px' }}>
                      <Sparkles size={14} /> AI Agronomic Financial Observations
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '20px', color: '#334155', fontSize: '13.5px', lineHeight: 1.6 }}>
                      {report.observations.map((obs, i) => (
                        <li key={i}>{obs}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ padding: '36px 16px', textAlign: 'center', color: '#64748b' }}>
                <FileBarChart size={32} color="#15803d" style={{ marginBottom: '8px', opacity: 0.7 }} />
                <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#334155' }}>
                  Select an active or completed crop cycle above to generate a comprehensive season report.
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}