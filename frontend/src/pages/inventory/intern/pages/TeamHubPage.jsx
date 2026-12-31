import React, { useEffect, useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import * as productsActions from '../redux/slices/productsSlice.js';
import * as inventoryActions from '../redux/slices/inventory.js';
import { logActivity, fetchHistory } from '../redux/slices/historySlice.js';
import {
  fetchTeamHubMessages,
  fetchSalesFulfillmentQueue,
  fetchProjectRequests,
  fetchPurchaseRequests,
  fetchSalesForecasts,
  addPurchaseRequest,
  updatePurchaseRequestStatus,
  addTeamMessage,
  postTeamHubMessage
} from '../redux/slices/planningSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { computeDemandReport } from '../utils/stockPlanning.js';
import TeamMessageBoard from '../components/TeamMessageBoard.jsx';
import {
  Users,
  ShoppingCart,
  FolderKanban,
  Package,
  Truck,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  PackagePlus,
  Send
} from 'lucide-react';

const PR_BADGE = {
  PENDING_APPROVAL: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  APPROVED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  ORDERED: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  RECEIVED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  REJECTED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
};

export default function TeamHubPage({ onNavigate }) {
  const dispatch = useDispatch();
  const { format } = useCurrency();

  const products = useSelector(state => state.products.items || []);
  const movements = useSelector(state => state.inventory?.movements || []);
  const {
    salesOrders = [],
    salesForecasts = [],
    projectRequests = [],
    purchaseRequests = [],
    teamMessages = []
  } = useSelector(state => state.planning || {});

  const [toast, setToast] = useState(null);
  const [channelTab, setChannelTab] = useState('ALL');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    dispatch(fetchTeamHubMessages());
    dispatch(fetchSalesFulfillmentQueue());
    dispatch(fetchProjectRequests());
    dispatch(fetchPurchaseRequests());
    dispatch(fetchSalesForecasts());
  }, [dispatch]);

  const demand = useMemo(
    () => computeDemandReport(products, salesOrders, projectRequests, purchaseRequests, movements),
    [products, salesOrders, projectRequests, purchaseRequests, movements]
  );

  const openSalesOrders = salesOrders.filter(o => o.status === 'PENDING' || o.status === 'RESERVED');
  const openProjectReqs = projectRequests.filter(r => r.status === 'PENDING' || r.status === 'RESERVED');
  const openMessages = teamMessages.filter(m => m.status === 'OPEN').length;
  const activePRs = purchaseRequests.filter(pr => ['PENDING_APPROVAL', 'APPROVED', 'ORDERED'].includes(pr.status));
  const netBuyRows = demand.rows.filter(r => r.recommendedReorder > 0);

  // Real-world S&OP action: Receive Goods (GRN -> Stock IN + Notify Sales & Projects!)
  const handleReceiveGRN = (pr) => {
    const grnNumber = `GRN-${Date.now().toString().slice(-6)}`;
    if (typeof productsActions.adjustStock === 'function') {
      dispatch(productsActions.adjustStock({
        productId: pr.productId || pr.sku,
        delta: Number(pr.quantity),
        reason: `Goods Receipt ${grnNumber} (${pr.requestNumber})`
      }));
    }
    if (typeof inventoryActions.addMovement === 'function') {
      dispatch(inventoryActions.addMovement({
        id: `MOV-${Date.now()}`,
        productId: pr.productId || pr.sku,
        sku: pr.sku,
        productName: pr.productName,
        type: 'IN',
        quantity: Number(pr.quantity),
        reason: `GRN Received into Inventory (${pr.requestNumber})`,
        reference: grnNumber,
        timestamp: new Date().toISOString()
      }));
    }
    dispatch(updatePurchaseRequestStatus({ id: pr.id, status: 'RECEIVED', grnNumber }));
    dispatch(logActivity({
      type: 'IN',
      action: 'Goods Receipt Put into Inventory',
      description: `Received +${pr.quantity} units of ${pr.sku} via ${grnNumber} (${pr.requestNumber})`,
      entityType: 'GoodsReceipt',
      entityId: grnNumber,
      badgeColor: 'green'
    }));
    // Broadcast stock arrival to ALL 3 teams automatically!
    dispatch(postTeamHubMessage({
      channel: 'GENERAL',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: pr.sku,
      linkedRef: grnNumber,
      priority: 'MEDIUM',
      subject: `Stock Arrived (${grnNumber}): +${pr.quantity} x ${pr.sku}`,
      body: `Inventory received +${pr.quantity} units of ${pr.productName} from ${pr.requestNumber} and put them into stock. Sales & Project teams can now reserve/dispatch!`
    })).catch(() => {
      dispatch(addTeamMessage({
        channel: 'GENERAL',
        senderDept: 'INVENTORY',
        senderName: 'Inventory Lead',
        sku: pr.sku,
        linkedRef: grnNumber,
        priority: 'MEDIUM',
        subject: `Stock Arrived (${grnNumber}): +${pr.quantity} x ${pr.sku}`,
        body: `Inventory received +${pr.quantity} units of ${pr.productName} from ${pr.requestNumber} and put them into stock. Sales & Project teams can now reserve/dispatch!`
      }));
    });
    showToast(`Received +${pr.quantity} x ${pr.sku} into stock (${grnNumber}) & notified all teams!`);
  };

  const handleQuickBuy = async (row) => {
    const qty = Math.max(1, row.recommendedReorder || row.shortfall);
    try {
      await dispatch(addPurchaseRequest({
        productId: row.productId,
        sku: row.sku,
        productName: row.name,
        quantity: qty,
        estimatedCost: Number((qty * (row.unitCost || row.unitPrice || 0)).toFixed(2)),
        source: 'MRP_BUY_PLAN',
        justification: `3-Team MRP Buy Plan: Sales (${row.salesDemand}) + Projects (${row.projectDemand}) vs Available (${row.available}), Safety (${row.reorderLevel}).`,
        requestedBy: 'Inventory MRP'
      })).unwrap();

      dispatch(postTeamHubMessage({
        channel: 'PROCUREMENT',
        senderDept: 'INVENTORY',
        senderName: 'Inventory Lead',
        sku: row.sku,
        priority: row.urgency === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        subject: `MRP Buy Order Raised: ${qty} x ${row.sku}`,
        body: `Combined Sales (${row.salesDemand}) + Project (${row.projectDemand}) demand triggered a Purchase Request for ${qty} units.`
      })).catch(() => {
        dispatch(addTeamMessage({
          channel: 'PROCUREMENT',
          senderDept: 'INVENTORY',
          senderName: 'Inventory Lead',
          sku: row.sku,
          priority: row.urgency === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          subject: `MRP Buy Order Raised: ${qty} x ${row.sku}`,
          body: `Combined Sales (${row.salesDemand}) + Project (${row.projectDemand}) demand triggered a Purchase Request for ${qty} units.`
        }));
      });

      dispatch(fetchHistory());
      showToast(`Raised PR for ${qty} x ${row.sku}.`);
    } catch (err) {
      showToast(typeof err === 'string' ? err : err?.message || 'Failed to raise PR.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-slate-900 text-white border-slate-700 dark:bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
              <Users className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">3-Team Sync Hub (S&amp;OP + MRP)</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-50 text-[#FF6A00] border border-orange-200 dark:bg-orange-950/60 dark:border-orange-800">
              All 3 Teams Connected
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-3xl">
            How real-world industry teams coordinate: <strong>Sales</strong> feeds demand &amp; forecasts → <strong>Projects</strong> lists what must be bought → <strong>Inventory</strong> plans MRP, buys, receives goods (GRN → Stock IN), and notifies everyone automatically.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => onNavigate('sales-connect')} className="px-3 py-2 text-xs font-semibold rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer inline-flex items-center gap-1.5">
            <ShoppingCart className="w-3.5 h-3.5" /> Sales Connect
          </button>
          <button type="button" onClick={() => onNavigate('project-connect')} className="px-3 py-2 text-xs font-semibold rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 cursor-pointer inline-flex items-center gap-1.5">
            <FolderKanban className="w-3.5 h-3.5" /> Project Connect
          </button>
          <button type="button" onClick={() => onNavigate('planning')} className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            Daily &amp; Weekly Stock
          </button>
        </div>
      </div>

      {/* Industry 4-Step Workflow Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button type="button" onClick={() => onNavigate('sales-connect')} className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 transition-all cursor-pointer shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-blue-600">1. Sales Demand</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-bold font-mono mt-1">{openSalesOrders.length} orders · {salesForecasts.filter(f => f.status === 'ACTIVE').length} fc</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{demand.summary.totalSalesDemand} units demanded</div>
        </button>

        <button type="button" onClick={() => onNavigate('project-connect')} className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-400 transition-all cursor-pointer shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-purple-600">2. Project Needs</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-bold font-mono mt-1">{openProjectReqs.length} requests</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{demand.summary.totalProjectDemand} units needed</div>
        </button>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-[#FF6A00]">3. Inventory Buy Plan</span>
            <Package className="w-3.5 h-3.5 text-[#FF6A00]" />
          </div>
          <div className="text-xl font-bold font-mono mt-1">{netBuyRows.length} SKUs to buy</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{activePRs.length} active PR/POs in flight</div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-emerald-600">4. Open Team Threads</span>
            <Truck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-xl font-bold font-mono mt-1">{openMessages} open</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{teamMessages.length} total messages</div>
        </div>
      </div>

      {/* MRP Buy Recommendations + GRN Put-Into-Stock */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Net Buy Plan (MRP) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Combined MRP Buy List (What Inventory Should Buy)</h2>
            <p className="text-[11px] text-slate-400">Net to Buy = Sales + Projects + Safety Level − Available Stock − Incoming PR</p>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5 text-right">Sales</th>
                  <th className="px-4 py-2.5 text-right">Proj</th>
                  <th className="px-4 py-2.5 text-right">Avail</th>
                  <th className="px-4 py-2.5 text-right">Buy Qty</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {netBuyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center font-sans text-slate-400">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1" />
                      All Sales &amp; Project demands are covered by stock + incoming POs!
                    </td>
                  </tr>
                ) : (
                  netBuyRows.map(r => (
                    <tr key={r.sku} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-slate-900 dark:text-white">{r.sku}</div>
                        <div className="text-[10px] font-sans text-slate-400 truncate max-w-[140px]">{r.name}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-blue-600">{r.salesDemand}</td>
                      <td className="px-4 py-2.5 text-right text-purple-600">{r.projectDemand}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-600">{r.available}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#FF6A00]">{r.recommendedReorder}</td>
                      <td className="px-4 py-2.5 text-right font-sans">
                        <button type="button" onClick={() => handleQuickBuy(r)} className="px-2.5 py-1 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                          <Send className="w-3 h-3" /> Buy (PR)
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Buying Pipeline & Receive Goods (GRN -> Stock IN) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Buying Pipeline &amp; Goods Receipt (Put in Inventory)</h2>
            <p className="text-[11px] text-slate-400">Approve → Order → Receive GRN (auto-adds Stock IN &amp; notifies Sales + Projects)</p>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">PR # / SKU</th>
                  <th className="px-4 py-2.5 text-right">Qty / Cost</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Next Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchaseRequests.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No Purchase Requests yet. Raise one from the MRP Buy List, Sales Connect, or Project Connect.
                    </td>
                  </tr>
                ) : (
                  purchaseRequests.map(pr => (
                    <tr key={pr.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{pr.requestNumber} · {pr.sku}</div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[180px]">{pr.source} {pr.grnNumber ? `· ${pr.grnNumber}` : ''}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        <div className="font-bold">+{pr.quantity}</div>
                        <div className="text-[10px] text-slate-400">{format(pr.estimatedCost)}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${PR_BADGE[pr.status] || PR_BADGE.PENDING_APPROVAL}`}>
                          {pr.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {pr.status === 'PENDING_APPROVAL' && (
                          <button type="button" onClick={() => { dispatch(updatePurchaseRequestStatus({ id: pr.id, status: 'APPROVED' })); showToast(`Approved ${pr.requestNumber}.`); }} className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-semibold cursor-pointer">
                            Approve
                          </button>
                        )}
                        {pr.status === 'APPROVED' && (
                          <button type="button" onClick={() => { dispatch(updatePurchaseRequestStatus({ id: pr.id, status: 'ORDERED' })); showToast(`Marked ${pr.requestNumber} Ordered.`); }} className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-semibold cursor-pointer">
                            Mark Ordered
                          </button>
                        )}
                        {pr.status === 'ORDERED' && (
                          <button type="button" onClick={() => handleReceiveGRN(pr)} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <PackagePlus className="w-3 h-3" /> Receive GRN
                          </button>
                        )}
                        {pr.status === 'RECEIVED' && (
                          <span className="text-[10px] font-semibold text-emerald-600">In Stock ✓</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Unified 3-Team Communication Feed */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'ALL', label: 'All 3 Teams' },
            { id: 'SALES', label: 'Sales ↔ Inv' },
            { id: 'PROJECTS', label: 'Projects ↔ Inv' },
            { id: 'PROCUREMENT', label: 'Buying / PO' }
          ].map(ch => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setChannelTab(ch.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                channelTab === ch.id
                  ? 'bg-[#FF6A00] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>

        <TeamMessageBoard
          channelFilter={channelTab}
          defaultSenderDept="INVENTORY"
          title="Unified 3-Team Communication Feed"
          subtitle="Inventory, Sales, and Projects collaborate in one searchable thread with SKU & order links"
        />
      </div>
    </div>
  );
}
