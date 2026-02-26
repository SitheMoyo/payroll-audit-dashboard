'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Target,
  CheckCircle2,
  CalendarDays,
  FileText,
  Users,
  Clock,
  Upload,
  Download,
  FileSpreadsheet,
  BarChart3,
  TrendingUp,
  MapPin,
  Filter,
  Search,
} from 'lucide-react';

// ───────── Types ─────────
interface District {
  id: string;
  name: string;
  team: string;
  target: number;
  target2: number;
  today: number;
  weekly: number;
  monthly: number;
}

interface DailyTotal {
  entry_date: string;
  total: number;
  district_count: number;
}

interface UploadDate {
  entry_date: string;
  district_count: number;
  total: number;
}

// ───────── Chart.js Dynamic Import ─────────
let ChartModule: any = null;
async function loadChartJS() {
  if (ChartModule) return ChartModule;
  const mod = await import('chart.js/auto');
  ChartModule = mod.default || mod.Chart || mod;
  return ChartModule;
}

// ───────── Main Page ─────────
export default function Dashboard() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [dailyTotals, setDailyTotals] = useState<DailyTotal[]>([]);
  const [uploadDates, setUploadDates] = useState<UploadDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadDate, setUploadDate] = useState(new Date().toISOString().split('T')[0]);
  const [banner, setBanner] = useState<string | null>(null);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ───────── Filters ─────────
  const [filterDistrict, setFilterDistrict] = useState('all');
  const [filterPeriod, setFilterPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [searchQuery, setSearchQuery] = useState('');

  // Chart refs
  const distChartRef = useRef<HTMLCanvasElement>(null);
  const donutRef = useRef<HTMLCanvasElement>(null);
  const dailyChartRef = useRef<HTMLCanvasElement>(null);
  const chartInstances = useRef<Record<string, any>>({});

  // ───────── Fetch Data ─────────
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/dashboard?view=dashboard');
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setDistricts(
        (data.districts || []).map((d: any) => ({
          ...d,
          target: Number(d.target), target2: Number(d.target2),
          today: Number(d.today), weekly: Number(d.weekly), monthly: Number(d.monthly),
        }))
      );
      setDailyTotals(
        (data.dailyTotals || []).map((d: any) => ({
          ...d, total: Number(d.total), district_count: Number(d.district_count),
        }))
      );
      setUploadDates(
        (data.uploadDates || []).map((d: any) => ({
          ...d, total: Number(d.total), district_count: Number(d.district_count),
        }))
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/init').then(() => fetchData());
  }, [fetchData]);

  // ───────── Filtered Data ─────────
  const filteredDistricts = districts.filter(d => {
    if (filterDistrict !== 'all' && d.id !== filterDistrict) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return d.name.toLowerCase().includes(q) || d.team.toLowerCase().includes(q);
    }
    return true;
  });

  // Unique districts for dropdown
  const districtOptions = districts.map(d => ({ id: d.id, name: d.name }));

  // Period-based total
  const getPeriodTotal = (d: District) => filterPeriod === 'monthly' ? d.monthly : d.weekly;
  const periodLabel = filterPeriod === 'monthly' ? 'Monthly' : 'Weekly';

  // ───────── Charts ─────────
  useEffect(() => {
    if (filteredDistricts.length === 0) return;
    let cancelled = false;
    loadChartJS().then((Chart) => {
      if (cancelled) return;

      // Bar Chart
      if (distChartRef.current) {
        if (chartInstances.current.dist) chartInstances.current.dist.destroy();
        chartInstances.current.dist = new Chart(distChartRef.current, {
          type: 'bar',
          data: {
            labels: filteredDistricts.map(d => d.name.replace(' District', '')),
            datasets: [
              { label: 'Target', data: filteredDistricts.map(d => d.target), backgroundColor: '#93c5fd', borderRadius: 6, barPercentage: 0.5 },
              { label: 'Target 2', data: filteredDistricts.map(d => d.target2), backgroundColor: '#c4b5fd', borderRadius: 6, barPercentage: 0.5 },
              { label: `${periodLabel} Actual`, data: filteredDistricts.map(d => getPeriodTotal(d)), backgroundColor: '#2563eb', borderRadius: 6, barPercentage: 0.5 },
            ],
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' as const, labels: { usePointStyle: true, padding: 16, font: { size: 12 } } } },
            scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 45 } } },
          },
        });
      }

      // Donut
      if (donutRef.current) {
        if (chartInstances.current.donut) chartInstances.current.donut.destroy();
        const tt = filteredDistricts.reduce((s, d) => s + d.target, 0);
        const tw = filteredDistricts.reduce((s, d) => s + getPeriodTotal(d), 0);
        const pct = tt > 0 ? Math.round((tw / tt) * 100) : 0;
        chartInstances.current.donut = new Chart(donutRef.current, {
          type: 'doughnut',
          data: {
            labels: ['Completed', 'Remaining'],
            datasets: [{ data: [pct, 100 - pct], backgroundColor: ['#2563eb', '#e2e8f0'], borderWidth: 0, cutout: '78%' }],
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } } },
        });
      }

      // Daily Line Chart
      if (dailyChartRef.current && dailyTotals.length > 0) {
        if (chartInstances.current.daily) chartInstances.current.daily.destroy();
        const tt = districts.reduce((s, d) => s + d.target, 0);
        const avgTarget = tt > 0 ? Math.round(tt / 5) : 0;
        chartInstances.current.daily = new Chart(dailyChartRef.current, {
          type: 'line',
          data: {
            labels: dailyTotals.map(d => {
              const dt = new Date(d.entry_date);
              return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
            }),
            datasets: [
              { label: 'Daily Target', data: dailyTotals.map(() => avgTarget), borderColor: '#94a3b8', borderDash: [6, 4], borderWidth: 2, pointRadius: 0, fill: false },
              { label: 'Actual', data: dailyTotals.map(d => d.total), borderColor: '#2563eb', borderWidth: 2.5, pointBackgroundColor: '#2563eb', pointRadius: 5, fill: true, backgroundColor: 'rgba(37,99,235,.08)', tension: 0.3 },
            ],
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' as const, labels: { usePointStyle: true, padding: 16 } } },
            scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } },
          },
        });
      }
    });
    return () => { cancelled = true; };
  }, [filteredDistricts, dailyTotals, filterPeriod]);

  // ───────── Upload ─────────
  const handleUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('date', uploadDate);
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setBanner(`✅ ${data.message}`);
      setShowUploadModal(false);
      await fetchData();
      setTimeout(() => setBanner(null), 5000);
    } catch (err: any) { setError(err.message); }
    finally { setUploading(false); }
  };

  // ───────── Sorting ─────────
  const handleSort = (col: string) => {
    if (sortCol === col) setSortAsc(!sortAsc);
    else { setSortCol(col); setSortAsc(true); }
  };

  const sortedDistricts = [...filteredDistricts].sort((a, b) => {
    if (!sortCol) return 0;
    let va: any, vb: any;
    switch (sortCol) {
      case 'team': va = a.team; vb = b.team; break;
      case 'district': va = a.name; vb = b.name; break;
      case 'target': va = a.target; vb = b.target; break;
      case 'target2': va = a.target2 || a.target; vb = b.target2 || b.target; break;
      case 'today': va = a.today; vb = b.today; break;
      case 'weekly': va = a.weekly; vb = b.weekly; break;
      case 'monthly': va = a.monthly; vb = b.monthly; break;
      case 'pct': va = a.target > 0 ? getPeriodTotal(a) / a.target : 0; vb = b.target > 0 ? getPeriodTotal(b) / b.target : 0; break;
      case 'pct2': va = (a.target2 || a.target) > 0 ? getPeriodTotal(a) / (a.target2 || a.target) : 0; vb = (b.target2 || b.target) > 0 ? getPeriodTotal(b) / (b.target2 || b.target) : 0; break;
      default: return 0;
    }
    if (typeof va === 'string') return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    return sortAsc ? va - vb : vb - va;
  });

  // ───────── KPIs ─────────
  const totalTarget = filteredDistricts.reduce((s, d) => s + d.target, 0);
  const totalTarget2 = filteredDistricts.reduce((s, d) => s + (d.target2 || d.target), 0);
  const totalPeriod = filteredDistricts.reduce((s, d) => s + getPeriodTotal(d), 0);
  const totalToday = filteredDistricts.reduce((s, d) => s + d.today, 0);
  const pctTarget = totalTarget > 0 ? Math.round((totalPeriod / totalTarget) * 100) : 0;
  const pctTarget2 = totalTarget2 > 0 ? Math.round((totalPeriod / totalTarget2) * 100) : 0;
  const pending = totalTarget - totalPeriod;

  // ───────── Export ─────────
  const exportCSV = () => {
    const headers = ['Team No', 'District', 'Target', 'Target 2', 'Today', 'Weekly Total', 'Monthly Total', '% (Target)', '% (Target 2)', 'Status'];
    const rows = filteredDistricts.map(d => {
      const t2 = d.target2 || d.target;
      const p = d.target > 0 ? Math.round((getPeriodTotal(d) / d.target) * 100) : 0;
      const p2 = t2 > 0 ? Math.round((getPeriodTotal(d) / t2) * 100) : 0;
      const st = p >= 85 ? 'On Track' : p >= 70 ? 'At Risk' : 'Behind';
      return [d.team, d.name, d.target, t2, d.today, d.weekly, d.monthly, p + '%', p2 + '%', st];
    });
    const csv = headers.join(',') + '\n' + rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'payroll_audit_report.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="dashboard">
      {banner && <div className="success-banner">{banner}</div>}

      {/* ───── Header ───── */}
      <header className="header">
        <div>
          <h1 className="header-title">
            <BarChart3 size={22} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 8, color: '#2563eb' }} />
            Payroll Audit Dashboard
          </h1>
          <p className="header-subtitle">{todayStr} • Real-time monitoring</p>
        </div>
        <div className="header-actions">
          <button onClick={() => window.print()} className="btn"><Download size={15} /> PDF</button>
          <button onClick={exportCSV} className="btn"><FileSpreadsheet size={15} /> Excel</button>
          <button onClick={() => setShowUploadModal(true)} className="btn btn-danger"><Upload size={15} /> Upload Data</button>
        </div>
      </header>

      {error && (
        <div className="error-banner">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: '#991b1b', fontWeight: 700, cursor: 'pointer', fontSize: '1.1rem' }}>✕</button>
        </div>
      )}

      {loading && districts.length === 0 && (
        <div className="loading-container"><div className="loading-spinner"></div><span style={{ color: '#64748b' }}>Loading dashboard data...</span></div>
      )}

      {/* ───── Filters Bar ───── */}
      <div className="filter-bar">
        <div className="filter-group">
          <Filter size={16} />
          <span className="filter-label">Filters:</span>

          {/* Period Toggle */}
          <div className="toggle-group">
            <button className={`toggle-btn ${filterPeriod === 'weekly' ? 'active' : ''}`} onClick={() => setFilterPeriod('weekly')}>
              <CalendarDays size={14} /> Weekly
            </button>
            <button className={`toggle-btn ${filterPeriod === 'monthly' ? 'active' : ''}`} onClick={() => setFilterPeriod('monthly')}>
              <CalendarDays size={14} /> Monthly
            </button>
          </div>

          {/* District Filter */}
          <div className="select-wrapper">
            <MapPin size={14} />
            <select value={filterDistrict} onChange={e => setFilterDistrict(e.target.value)} className="filter-select">
              <option value="all">All Districts</option>
              {districtOptions.map(d => (
                <option key={d.id} value={d.id}>{d.name.replace(' District', '')}</option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="search-wrapper">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search district or team..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>
        </div>

        {filterDistrict !== 'all' || searchQuery ? (
          <button className="btn-clear" onClick={() => { setFilterDistrict('all'); setSearchQuery(''); }}>
            Clear filters
          </button>
        ) : null}
      </div>

      {/* ───── KPI Cards ───── */}
      <section className="kpi-row">
        {[
          { label: `${periodLabel} Target`, value: totalTarget.toLocaleString(), icon: <Target size={22} strokeWidth={2.5} />, iconColor: '#16a34a' },
          { label: `${periodLabel} Total`, value: totalPeriod.toLocaleString(), icon: <CheckCircle2 size={22} strokeWidth={2.5} />, iconColor: '#0d9488', sub: `↑ ${pctTarget}% of target` },
          { label: 'Monthly Total', value: filteredDistricts.reduce((s, d) => s + d.monthly, 0).toLocaleString(), icon: <CalendarDays size={22} strokeWidth={2.5} />, iconColor: '#4f46e5' },
          { label: "Today's Records", value: totalToday.toLocaleString(), icon: <FileText size={22} strokeWidth={2.5} />, iconColor: '#2563eb' },
          { label: 'Districts', value: filteredDistricts.length.toString(), icon: <Users size={22} strokeWidth={2.5} />, iconColor: '#7c3aed' },
          { label: 'Remaining', value: pending.toLocaleString(), icon: <Clock size={22} strokeWidth={2.5} />, iconColor: pending > 0 ? '#ea580c' : '#16a34a' },
        ].map((kpi, i) => (
          <div key={i} className="kpi-card">
            <div className="kpi-icon-circle" style={{ background: `${kpi.iconColor}15`, color: kpi.iconColor }}>
              {kpi.icon}
            </div>
            <span className="kpi-value">{kpi.value}</span>
            <span className="kpi-label">{kpi.label}</span>
            {kpi.sub && <span className="kpi-sub">{kpi.sub}</span>}
          </div>
        ))}
      </section>

      {/* ───── Charts ───── */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-title-row">
            <h2 className="card-title" style={{ margin: 0 }}>
              <BarChart3 size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6, color: '#2563eb' }} />
              District Performance: Target vs Actual
            </h2>
            <span className="badge-pill">{periodLabel} view</span>
          </div>
          <div className="chart-container"><canvas ref={distChartRef}></canvas></div>
        </div>
        <div className="card donut-card">
          <div className="donut-wrapper" style={{ width: '100%' }}>
            <canvas ref={donutRef}></canvas>
            <div className="donut-center">
              <span className="donut-pct">{pctTarget}%</span>
              <span className="donut-label">{periodLabel} Completion</span>
            </div>
          </div>
          <div className="donut-sub">vs Target 2: <strong>{pctTarget2}%</strong></div>
        </div>
      </div>

      {/* ───── Daily Progress + Upload Log ───── */}
      <div className="daily-grid">
        <div className="card">
          <div className="card-title-row">
            <h2 className="card-title" style={{ margin: 0 }}>
              <TrendingUp size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6, color: '#2563eb' }} />
              Daily Progress Tracking
            </h2>
            <span className="badge-pill">Real upload data</span>
          </div>
          {dailyTotals.length > 0 ? (
            <div className="chart-container-sm"><canvas ref={dailyChartRef}></canvas></div>
          ) : (
            <div className="empty-state"><div className="empty-icon"><BarChart3 size={40} /></div><p>No daily data yet. Upload your first CSV.</p></div>
          )}
        </div>
        <div className="card">
          <h2 className="card-title">
            <CalendarDays size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6, color: '#2563eb' }} />
            Daily Upload Log
          </h2>
          {uploadDates.length > 0 ? (
            <div className="daily-log">
              {uploadDates.map((d, i) => {
                const dt = new Date(d.entry_date);
                return (
                  <div key={i} className="log-item">
                    <div>
                      <div className="log-date">{dt.toLocaleDateString('en-US', { weekday: 'short' })}, {dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
                      <div className="log-sub">{d.district_count} districts</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="log-total">{Number(d.total).toLocaleString()}</div>
                      <div className="log-total-label">records</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state"><div className="empty-icon"><Upload size={40} /></div><p style={{ fontSize: '.85rem' }}>No uploads yet</p></div>
          )}
        </div>
      </div>

      {/* ───── Heatmap ───── */}
      {filteredDistricts.length > 0 && (
        <div style={{ padding: '0 32px 24px' }}>
          <div className="card">
            <h2 className="card-title">Completion Heatmap ({periodLabel})</h2>
            <div className="heatmap-grid" style={{ padding: 0 }}>
              {filteredDistricts.map(d => {
                const pct = d.target > 0 ? Math.round((getPeriodTotal(d) / d.target) * 100) : 0;
                const color = pct >= 85 ? '#22c55e' : pct >= 70 ? '#f59e0b' : '#ef4444';
                return (
                  <div key={d.id} className="heatmap-row">
                    <span className="heatmap-label">{d.name.replace(' District', '')}</span>
                    <div className="heatmap-bar-bg">
                      <div className="heatmap-bar-fill" style={{ width: `${Math.min(pct, 100)}%`, background: color }}>{pct}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ───── Table ───── */}
      {filteredDistricts.length > 0 && (
        <div className="table-section">
          <div className="card">
            <div className="table-header">
              <h2 className="card-title" style={{ margin: 0 }}>District Performance Details</h2>
              <span className="table-count">Showing {filteredDistricts.length} of {districts.length} districts • {periodLabel} view</span>
            </div>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    {[
                      { col: 'team', label: 'Team' }, { col: 'district', label: 'District' },
                      { col: 'target', label: 'Target' }, { col: 'target2', label: 'Target 2' },
                      { col: 'today', label: 'Today' }, { col: 'weekly', label: 'Weekly' },
                      { col: 'monthly', label: 'Monthly' },
                      { col: 'pct', label: '% (Target)' }, { col: 'pct2', label: '% (Target 2)' },
                      { col: 'status', label: 'Status' },
                    ].map(h => (
                      <th key={h.col} onClick={() => h.col !== 'status' && handleSort(h.col)}>
                        {h.label} {sortCol === h.col ? (sortAsc ? '↑' : '↓') : h.col !== 'status' ? '⇅' : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedDistricts.map(d => {
                    const t2 = d.target2 || d.target;
                    const pct = d.target > 0 ? Math.round((getPeriodTotal(d) / d.target) * 100) : 0;
                    const pct2 = t2 > 0 ? Math.round((getPeriodTotal(d) / t2) * 100) : 0;
                    const statusClass = pct >= 85 ? 'status-on-track' : pct >= 70 ? 'status-at-risk' : 'status-behind';
                    const statusLabel = pct >= 85 ? 'On Track' : pct >= 70 ? 'At Risk' : 'Behind';
                    return (
                      <tr key={d.id}>
                        <td className="td-bold">{d.team}</td>
                        <td>{d.name}</td>
                        <td>{d.target.toLocaleString()}</td>
                        <td>{t2.toLocaleString()}</td>
                        <td className="td-highlight">{d.today.toLocaleString()}</td>
                        <td className="td-bold">{d.weekly.toLocaleString()}</td>
                        <td className="td-bold">{d.monthly.toLocaleString()}</td>
                        <td>{pct}%</td>
                        <td>{pct2}%</td>
                        <td><span className={`status-badge ${statusClass}`}>{statusLabel}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───── Upload Modal ───── */}
      {showUploadModal && (
        <div className="modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2><Upload size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 8 }} /> Upload Daily Data</h2>
              <button className="modal-close" onClick={() => setShowUploadModal(false)}>&times;</button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '.85rem', fontWeight: 500, color: '#64748b', marginBottom: 8 }}>
                  <CalendarDays size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} /> Upload Date
                </label>
                <input type="date" value={uploadDate} onChange={e => setUploadDate(e.target.value)} className="date-input" />
                <p style={{ fontSize: '.75rem', color: '#94a3b8', marginTop: 4 }}>Select the date this data belongs to</p>
              </div>
              <div
                className="drop-zone"
                onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('over'); }}
                onDragLeave={e => { e.preventDefault(); e.currentTarget.classList.remove('over'); }}
                onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('over'); if (e.dataTransfer.files[0]) handleUpload(e.dataTransfer.files[0]); }}
              >
                <div style={{ fontSize: '2.5rem', marginBottom: 4 }}><Upload size={40} color="#94a3b8" /></div>
                <p>Drag & drop your CSV file here</p>
                <span>or</span>
                <label style={{ display: 'block', marginTop: 8 }}>
                  <span className="browse-btn">Browse Files</span>
                  <input type="file" accept=".csv" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) handleUpload(e.target.files[0]); }} />
                </label>
              </div>
              {uploading && <div className="uploading-indicator"><div className="spinner"></div>Uploading...</div>}
              <div className="csv-hint">
                <p className="csv-hint-title">Expected CSV format:</p>
                <code>District,Team,Target,Target 2,Today</code>
                <code>Chitipa,6,8000,8500,650</code>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
