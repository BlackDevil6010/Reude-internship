import React, { useState, useMemo } from 'react';
import { useCurrency } from '../hooks/useCurrency.js';
import { TrendingUp, PieChart, CheckCircle2, AlertTriangle, ArrowUpRight, Boxes } from 'lucide-react';

const CATEGORY_COLORS = [
  '#FF6A00', // REUDE signature orange
  '#0284c7', // Sky blue
  '#10b981', // Emerald green
  '#8b5cf6', // Violet
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#64748b'  // Slate
];

export default function AnalyticsCharts({ products = [], movements = [], onNavigate }) {
  const { format, currencyInfo } = useCurrency();
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [hoveredCategory, setHoveredCategory] = useState(null);

  // 1. Process Movements Data for Stock Activity Timeline
  const movementTimeline = useMemo(() => {
    if (!movements || movements.length === 0) return [];
    
    // Group movements by date
    const dateMap = {};
    movements.forEach(mov => {
      const d = mov.date || new Date().toISOString().split('T')[0];
      if (!dateMap[d]) {
        dateMap[d] = { date: d, inbound: 0, outbound: 0, count: 0 };
      }
      const qty = Math.abs(Number(mov.quantity) || 0);
      if (mov.type === 'IN') {
        dateMap[d].inbound += qty;
      } else {
        dateMap[d].outbound += qty;
      }
      dateMap[d].count += 1;
    });

    const sorted = Object.values(dateMap).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return sorted;
  }, [movements]);

  // Max activity volume for chart scaling
  const maxVolume = useMemo(() => {
    if (movementTimeline.length === 0) return 50;
    const max = Math.max(...movementTimeline.map(d => d.inbound + d.outbound));
    return max > 0 ? max * 1.15 : 50;
  }, [movementTimeline]);

  // 2. Process Category Inventory Valuation Distribution
  const categoryStats = useMemo(() => {
    if (!products || products.length === 0) return [];
    const catMap = {};
    let totalStockValue = 0;

    products.forEach(p => {
      const cat = p.category || 'General';
      const stock = Number(p.stock || 0);
      const price = Number(p.price || 0);
      const val = stock * price;
      totalStockValue += val;

      if (!catMap[cat]) {
        catMap[cat] = { name: cat, value: 0, units: 0, skus: 0 };
      }
      catMap[cat].value += val;
      catMap[cat].units += stock;
      catMap[cat].skus += 1;
    });

    const entries = Object.values(catMap).map((c, i) => ({
      ...c,
      color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      percent: totalStockValue > 0 ? (c.value / totalStockValue) * 100 : 0
    }));

    return entries.sort((a, b) => b.value - a.value);
  }, [products]);

  // 3. Stock Health Summary
  const stockHealth = useMemo(() => {
    const critical = products.filter(p => p.stock <= Math.floor(p.reorderLevel / 2));
    const warning = products.filter(p => p.stock > Math.floor(p.reorderLevel / 2) && p.stock <= p.reorderLevel);
    const healthy = products.filter(p => p.stock > p.reorderLevel);
    return { critical, warning, healthy, total: products.length };
  }, [products]);

  // SVG Area Chart coordinates
  const svgWidth = 640;
  const svgHeight = 220;
  const paddingX = 40;
  const paddingY = 30;

  const points = useMemo(() => {
    if (movementTimeline.length === 0) return [];
    if (movementTimeline.length === 1) {
      const x = svgWidth / 2;
      const totalVol = movementTimeline[0].inbound + movementTimeline[0].outbound;
      const y = svgHeight - paddingY - (totalVol / maxVolume) * (svgHeight - paddingY * 2);
      return [{ ...movementTimeline[0], x, y }];
    }

    return movementTimeline.map((item, idx) => {
      const x = paddingX + (idx / (movementTimeline.length - 1)) * (svgWidth - paddingX * 2);
      const totalVol = item.inbound + item.outbound;
      const y = svgHeight - paddingY - (totalVol / maxVolume) * (svgHeight - paddingY * 2);
      return { ...item, x, y };
    });
  }, [movementTimeline, maxVolume]);

  const pathD = useMemo(() => {
    if (points.length < 2) return '';
    return points.reduce((acc, pt, i) => {
      return i === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
    }, '');
  }, [points]);

  const areaD = useMemo(() => {
    if (points.length < 2) return '';
    const firstX = points[0].x;
    const lastX = points[points.length - 1].x;
    const baseY = svgHeight - paddingY;
    return `${pathD} L ${lastX},${baseY} L ${firstX},${baseY} Z`;
  }, [pathD, points]);

  return (
    <div className="space-y-6">
      {/* 2-Column Grid: Stock Activity & Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart 1: Stock Movement Volume Trend (Spans 2 columns) */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#FF6A00]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Stock Movement &amp; Activity Ledger
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Daily inventory transfers, dispatches, and restock volumes
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF6A00]" />
                <span className="text-slate-600 dark:text-slate-400">Total Activity Volume</span>
              </div>
            </div>
          </div>

          {/* SVG Area Chart */}
          <div className="mt-4 relative">
            {movementTimeline.length === 0 ? (
              <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-xs">
                <Boxes className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-2" />
                <p>No stock movement logs recorded yet.</p>
                <p className="text-[11px] text-slate-400 mt-1">Movements will display here as stock is adjusted.</p>
              </div>
            ) : (
              <div className="relative">
                <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
                  <defs>
                    <linearGradient id="inventoryGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF6A00" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#FF6A00" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = paddingY + ratio * (svgHeight - paddingY * 2);
                    const val = Math.round(maxVolume * (1 - ratio));
                    return (
                      <g key={idx}>
                        <line
                          x1={paddingX}
                          y1={y}
                          x2={svgWidth - paddingX}
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-100 dark:text-slate-800"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={paddingX - 8}
                          y={y + 3}
                          textAnchor="end"
                          className="text-[9px] fill-slate-400 font-mono"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {/* Filled Gradient Area */}
                  {areaD && (
                    <path
                      d={areaD}
                      fill="url(#inventoryGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Line Path */}
                  {pathD && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#FF6A00"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Interactive Points */}
                  {points.map((pt, idx) => (
                    <g key={idx}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        fill="#FF6A00"
                        stroke="#ffffff"
                        strokeWidth="2"
                        className="cursor-pointer transition-transform hover:scale-150"
                        onMouseEnter={() => setHoveredPoint(pt)}
                        onMouseLeave={() => setHoveredPoint(null)}
                      />
                    </g>
                  ))}
                </svg>

                {/* Hover Tooltip */}
                {hoveredPoint && (
                  <div
                    className="absolute bg-slate-900 text-white p-2.5 rounded-lg text-xs shadow-xl pointer-events-none z-20 border border-slate-700 font-sans"
                    style={{
                      left: `${(hoveredPoint.x / svgWidth) * 100}%`,
                      top: `${(hoveredPoint.y / svgHeight) * 100 - 45}%`,
                      transform: 'translate(-50%, -50%)'
                    }}
                  >
                    <p className="font-bold text-[#FF6A00]">{hoveredPoint.date}</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Inbound: <span className="text-emerald-400 font-mono">+{hoveredPoint.inbound} units</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Outbound: <span className="text-red-400 font-mono">-{hoveredPoint.outbound} units</span>
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Category Stock Value Distribution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Category Valuation Share
                </h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase">
                {categoryStats.length} Categories
              </span>
            </div>

            {/* Stacked Percentage Bar */}
            <div className="mt-4">
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                {categoryStats.map((cat, i) => (
                  <div
                    key={i}
                    style={{ width: `${cat.percent}%`, backgroundColor: cat.color }}
                    className="h-full transition-all hover:opacity-80 cursor-pointer"
                    title={`${cat.name}: ${cat.percent.toFixed(1)}% (${format(cat.value)})`}
                  />
                ))}
              </div>
            </div>

            {/* Legend List */}
            <div className="mt-4 space-y-2.5 max-h-[180px] overflow-y-auto pr-1">
              {categoryStats.map((cat, idx) => (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredCategory(cat.name)}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className={`flex items-center justify-between p-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    hoveredCategory === cat.name ? 'bg-slate-100 dark:bg-slate-800' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {cat.name}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {format(cat.value, { compact: true })}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-mono">
                      {cat.percent.toFixed(1)}% · {cat.skus} SKUs
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* Stock Health & Safety Levels Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Stock Health &amp; Inventory Threshold Distribution
            </h3>
          </div>
          <button
            onClick={() => onNavigate?.('inventory')}
            className="text-xs text-[#FF6A00] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>View Catalogue</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs">
          
          {/* Healthy Stock */}
          <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                Healthy Stock Level
              </p>
              <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-100 mt-1 tabular-nums">
                {stockHealth.healthy.length} <span className="text-xs font-normal">SKUs</span>
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                Above safety reorder thresholds
              </p>
            </div>
            <CheckCircle2 className="w-8 h-8 text-emerald-500 opacity-70" />
          </div>

          {/* Reorder Warning */}
          <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                Reorder Threshold Warning
              </p>
              <p className="text-2xl font-bold text-amber-900 dark:text-amber-100 mt-1 tabular-nums">
                {stockHealth.warning.length} <span className="text-xs font-normal">SKUs</span>
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                Near or at minimum reorder level
              </p>
            </div>
            <AlertTriangle className="w-8 h-8 text-amber-500 opacity-70" />
          </div>

          {/* Critical Low Stock */}
          <div className="p-4 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-red-800 dark:text-red-300 uppercase tracking-wider">
                Critical Low Stock
              </p>
              <p className="text-2xl font-bold text-red-900 dark:text-red-100 mt-1 tabular-nums">
                {stockHealth.critical.length} <span className="text-xs font-normal">SKUs</span>
              </p>
              <p className="text-[11px] text-red-700 dark:text-red-400 mt-0.5">
                Immediate restock action required
              </p>
            </div>
            <AlertTriangle className="w-8 h-8 text-red-500 opacity-70" />
          </div>

        </div>
      </div>
    </div>
  );
}
