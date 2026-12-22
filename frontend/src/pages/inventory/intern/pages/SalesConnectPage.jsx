import React, { useEffect, useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  reserveStock,
  releaseStock,
  fulfillReservedStock
} from '../redux/slices/productsSlice.js';
import { addMovement } from '../redux/slices/inventory.js';
import { logActivity } from '../redux/slices/historySlice.js';
import {
  fetchSalesFulfillmentQueue,
  fulfillSalesOrderOnServer,
  addSalesOrder,
  updateSalesOrderStatus,
  deleteSalesOrder,
  addSalesForecast,
  updateSalesForecastStatus,
  deleteSalesForecast,
  addPurchaseRequest,
  addTeamMessage,
  postTeamHubMessage
} from '../redux/slices/planningSlice.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { getProductAvailable, getProductOnHand, getProductReserved } from '../utils/stockPlanning.js';
import TeamMessageBoard from '../components/TeamMessageBoard.jsx';
import {
  ShoppingCart,
  TrendingUp,
  Plus,
  Lock,
  Unlock,
  Truck,
  XCircle,
  Trash2,
  Send,
  AlertTriangle,
  CheckCircle2,
  Layers,
  ArrowRight,
  Calendar,
  Sparkles,
  X
} from 'lucide-react';

const STATUS_BADGE = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  RESERVED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  ACTIVE: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  CONVERTED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
};

export default function SalesConnectPage({ onNavigate }) {
  const dispatch = useDispatch();
  const { format } = useCurrency();

  const products = useSelector(state => state.products.items || []);
  const { salesOrders = [], salesForecasts = [] } = useSelector(state => state.planning || {});

  const [toast, setToast] = useState(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);
  const [search, setSearch] = useState('');

  const [orderForm, setOrderForm] = useState({
    customerRef: '',
    salesRep: 'Sales Team',
    productId: '',
    quantity: 1,
    priority: 'MEDIUM',
    dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    notes: ''
  });

  const [forecastForm, setForecastForm] = useState({
    customerSegment: '',
    productId: '',
    expectedQty: 10,
    expectedDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    confidence: 'HIGH',
    submittedBy: 'Sales Team',
    notes: ''
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    dispatch(fetchSalesFulfillmentQueue());
  }, [dispatch]);

  const findProduct = (idOrSku) =>
    products.find(p => p.id === idOrSku || String(p.sku || '').toUpperCase() === String(idOrSku || '').toUpperCase());

  const activeOrders = salesOrders.filter(o => o.status === 'PENDING' || o.status === 'RESERVED');
  const totalOrderUnits = activeOrders.reduce((s, o) => s + Number(o.quantity || 0), 0);
  const activeForecasts = salesForecasts.filter(f => f.status === 'ACTIVE');
  const totalForecastUnits = activeForecasts.reduce((s, f) => s + Number(f.expectedQty || 0), 0);
  const atpAvailableSkus = products.filter(p => getProductAvailable(p) > 0).length;

  const shortOrderCount = useMemo(() => {
    return activeOrders.filter(o => {
      if (o.status === 'RESERVED') return false;
      const p = findProduct(o.productId || o.sku);
      return !p || getProductAvailable(p) < o.quantity;
    }).length;
  }, [activeOrders, products]);

  const filteredCatalog = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter(p =>
      !q || p.id.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q)
    );
  }, [products, search]);

  const handleSubmitOrder = (e) => {
    e.preventDefault();
    const prod = findProduct(orderForm.productId);
    if (!prod) return showToast('Select a valid SKU.', 'error');
    const qty = Math.max(1, Number(orderForm.quantity) || 1);
    const avail = getProductAvailable(prod);

    dispatch(addSalesOrder({
      customerRef: orderForm.customerRef || 'Customer Order',
      salesRep: orderForm.salesRep || 'Sales Team',
      productId: prod.id,
      sku: prod.id,
      productName: prod.name,
      quantity: qty,
      priority: orderForm.priority,
      dueDate: orderForm.dueDate,
      notes: orderForm.notes
    }));

    // Notify Inventory team automatically via communication thread
    dispatch(addTeamMessage({
      channel: 'SALES',
      senderDept: 'SALES',
      senderName: orderForm.salesRep || 'Sales Team',
      sku: prod.id,
      priority: avail < qty ? 'HIGH' : orderForm.priority,
      subject: avail < qty
        ? `Urgent Stock Gap: Need ${qty} x ${prod.id} (${avail} ATP)`
        : `New Sales Demand: ${qty} x ${prod.id}`,
      body: `Customer "${orderForm.customerRef}" needs ${qty} ${prod.unit || 'units'} by ${orderForm.dueDate}. ${avail < qty ? `Currently short by ${qty - avail} units — please buy/restock!` : 'Stock looks available to reserve.'}${orderForm.notes ? `\nNote: ${orderForm.notes}` : ''}`
    }));

    dispatch(logActivity({
      type: 'SALES_DEMAND',
      action: 'Sales Demand Sent to Inventory',
      description: `${qty} ${prod.unit || 'units'} of ${prod.id} for ${orderForm.customerRef}`,
      entityType: 'SalesOrder',
      entityId: prod.id,
      badgeColor: 'blue'
    }));

    setShowOrderModal(false);
    setOrderForm(f => ({ ...f, customerRef: '', quantity: 1, notes: '' }));
    showToast(`Sent sales demand for ${prod.id} (x${qty}) & notified Inventory.`);
  };

  const handleSubmitForecast = (e) => {
    e.preventDefault();
    const prod = findProduct(forecastForm.productId);
    if (!prod) return showToast('Select a valid SKU.', 'error');
    const qty = Math.max(1, Number(forecastForm.expectedQty) || 1);

    dispatch(addSalesForecast({
      productId: prod.id,
      sku: prod.id,
      productName: prod.name,
      customerSegment: forecastForm.customerSegment || 'Pipeline Forecast',
      expectedQty: qty,
      expectedDate: forecastForm.expectedDate,
      confidence: forecastForm.confidence,
      submittedBy: forecastForm.submittedBy,
      notes: forecastForm.notes
    }));

    dispatch(addTeamMessage({
      channel: 'SALES',
      senderDept: 'SALES',
      senderName: forecastForm.submittedBy || 'Sales Team',
      sku: prod.id,
      priority: forecastForm.confidence === 'HIGH' ? 'HIGH' : 'MEDIUM',
      subject: `Demand Forecast Signal: ~${qty} x ${prod.id} expected ${forecastForm.expectedDate}`,
      body: `Segment: ${forecastForm.customerSegment || 'General'} · Confidence: ${forecastForm.confidence}. Early heads-up so Inventory can plan purchasing ahead of lead time.${forecastForm.notes ? `\n${forecastForm.notes}` : ''}`
    }));

    setShowForecastModal(false);
    setForecastForm(f => ({ ...f, customerSegment: '', expectedQty: 10, notes: '' }));
    showToast(`Shared demand forecast for ${prod.id} with Inventory.`);
  };

  const handleConvertForecastToBuy = (fc) => {
    const prod = findProduct(fc.productId || fc.sku);
    const estCost = Number(((prod?.cost || prod?.price || 0) * fc.expectedQty).toFixed(2));
    dispatch(addPurchaseRequest({
      productId: fc.productId,
      sku: fc.sku,
      productName: fc.productName,
      quantity: fc.expectedQty,
      estimatedCost: estCost,
      source: 'SALES_FORECAST',
      justification: `Pre-buy for Sales Forecast (${fc.customerSegment}, due ${fc.expectedDate}, confidence: ${fc.confidence}).`,
      requestedBy: 'Inventory (via Sales Forecast)'
    }));
    dispatch(updateSalesForecastStatus({ id: fc.id, status: 'CONVERTED' }));
    dispatch(addTeamMessage({
      channel: 'PROCUREMENT',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: fc.sku,
      priority: 'MEDIUM',
      subject: `Added Sales Forecast to Buy Plan: ${fc.expectedQty} x ${fc.sku}`,
      body: `Inventory raised a Purchase Request from forecast "${fc.customerSegment}" so stock arrives before ${fc.expectedDate}.`
    }));
    showToast(`Created Purchase Request for ${fc.expectedQty} x ${fc.sku}.`);
  };

  const handleReserve = (order) => {
    const prod = findProduct(order.productId || order.sku);
    if (!prod) return showToast('SKU not found.', 'error');
    const avail = getProductAvailable(prod);
    if (avail < order.quantity) {
      return showToast(`Only ${avail} available (${order.quantity} needed). Click "Buy Shortfall" to raise a PR.`, 'error');
    }
    dispatch(reserveStock({ productId: prod.id, quantity: order.quantity }));
    dispatch(updateSalesOrderStatus({ id: order.id, status: 'RESERVED' }));
    dispatch(addMovement({
      id: `MOV-${Date.now()}`,
      productId: prod.id,
      sku: prod.id,
      productName: prod.name,
      type: 'RESERVE',
      quantity: order.quantity,
      reason: 'Reserved for Sales Order',
      reference: order.orderNumber,
      timestamp: new Date().toISOString()
    }));
    dispatch(addTeamMessage({
      channel: 'SALES',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: prod.id,
      linkedRef: order.orderNumber,
      priority: 'LOW',
      subject: `Stock Reserved for ${order.orderNumber}`,
      body: `Locked ${order.quantity} units of ${prod.id} for "${order.customerRef}". Safe to confirm delivery date!`
    }));
    showToast(`Reserved ${order.quantity} x ${prod.id} and notified Sales.`);
  };

  const handleFulfill = async (order) => {
    const prod = findProduct(order.productId || order.sku);
    let fulfilledOnServer = false;

    if (order.fromBackend) {
      try {
        await dispatch(fulfillSalesOrderOnServer(order.id)).unwrap();
        fulfilledOnServer = true;
      } catch (err) {
        if (err?.status > 0) {
          return showToast(err.message || 'Unable to fulfill sales order on server.', 'error');
        }
        // Network error (offline): fall back to local fulfillment
      }
    }

    if (!fulfilledOnServer) {
      if (!prod) return showToast('SKU not found.', 'error');
      const onHand = getProductOnHand(prod);
      if (onHand < order.quantity) return showToast(`Insufficient on-hand stock (${onHand}).`, 'error');
      if (order.status === 'PENDING' && getProductAvailable(prod) < order.quantity) {
        return showToast(`Insufficient available stock (${getProductAvailable(prod)}).`, 'error');
      }
    }

    if (prod) {
      if (order.status === 'RESERVED') {
        dispatch(fulfillReservedStock({ productId: prod.id, quantity: order.quantity }));
      } else {
        dispatch(reserveStock({ productId: prod.id, quantity: order.quantity }));
        dispatch(fulfillReservedStock({ productId: prod.id, quantity: order.quantity }));
      }
      dispatch(addMovement({
        id: `MOV-${Date.now()}`,
        productId: prod.id,
        sku: prod.id,
        productName: prod.name,
        type: 'OUT',
        quantity: order.quantity,
        reason: 'Dispatched for Sales Order',
        reference: order.orderNumber,
        timestamp: new Date().toISOString()
      }));
    }

    if (!fulfilledOnServer) {
      dispatch(updateSalesOrderStatus({ id: order.id, status: 'FULFILLED' }));
    }

    const msgPayload = {
      channel: 'SALES',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: prod?.id || order.sku,
      linkedRef: order.orderNumber,
      priority: 'LOW',
      subject: `Dispatched ${order.orderNumber}`,
      body: `Fulfilled & shipped ${order.quantity} x ${prod?.id || order.sku} for "${order.customerRef}".`
    };
    dispatch(postTeamHubMessage(msgPayload)).unwrap().catch(() => {
      dispatch(addTeamMessage(msgPayload));
    });
    showToast(`Fulfilled ${order.orderNumber}!`);
  };

  const handleBuyShortfall = (order) => {
    const prod = findProduct(order.productId || order.sku);
    const avail = prod ? getProductAvailable(prod) : 0;
    const shortQty = Math.max(1, order.quantity - avail);
    dispatch(addPurchaseRequest({
      productId: order.productId,
      sku: order.sku,
      productName: order.productName,
      quantity: shortQty,
      estimatedCost: Number(((prod?.cost || prod?.price || 0) * shortQty).toFixed(2)),
      source: 'SALES_SHORTFALL',
      justification: `Shortfall for Sales Order ${order.orderNumber} (${order.customerRef}), due ${order.dueDate}.`,
      requestedBy: 'Inventory (Sales Demand)'
    }));
    dispatch(addTeamMessage({
      channel: 'PROCUREMENT',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: order.sku,
      linkedRef: order.orderNumber,
      priority: 'HIGH',
      subject: `Buying ${shortQty} x ${order.sku} for Sales Order ${order.orderNumber}`,
      body: `Raised Purchase Request to cover customer "${order.customerRef}" shortfall. Will notify Sales once goods arrive.`
    }));
    showToast(`Raised Purchase Request for ${shortQty} x ${order.sku}.`);
  };

  const handleCancel = (order) => {
    const prod = findProduct(order.productId || order.sku);
    if (order.status === 'RESERVED' && prod) {
      dispatch(releaseStock({ productId: prod.id, quantity: order.quantity }));
    }
    dispatch(updateSalesOrderStatus({ id: order.id, status: 'CANCELLED' }));
    showToast(`Cancelled ${order.orderNumber}.`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-red-600 text-white border-red-700' : 'bg-slate-900 text-white border-slate-700 dark:bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <ShoppingCart className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Sales Team Connect</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:border-blue-800">
              Demand &amp; ATP Feed
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-2xl">
            Sales shares live customer orders and early demand forecasts with Inventory. Inventory reserves available stock (ATP), buys shortfalls, and confirms dispatch dates right here.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('team-hub')}
            className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>3-Team Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowForecastModal(true)}
            className="px-3 py-2 text-xs font-semibold border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>+ Demand Forecast</span>
          </button>
          <button
            type="button"
            onClick={() => setShowOrderModal(true)}
            className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Send Sales Order</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Open Orders</div>
          <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">{activeOrders.length}</div>
          <div className="text-[11px] text-blue-600 mt-1">{totalOrderUnits} units demanded</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Shortfall Alerts</div>
          <div className={`text-2xl font-bold font-mono mt-1 ${shortOrderCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{shortOrderCount}</div>
          <div className="text-[11px] text-slate-500 mt-1">Orders needing purchase</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Forecast Signals</div>
          <div className="text-2xl font-bold font-mono mt-1 text-indigo-600">{totalForecastUnits}</div>
          <div className="text-[11px] text-slate-500 mt-1">{activeForecasts.length} upcoming pipeline items</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">ATP Ready SKUs</div>
          <div className="text-2xl font-bold font-mono mt-1 text-emerald-600">{atpAvailableSkus}</div>
          <div className="text-[11px] text-slate-500 mt-1">of {products.length} catalog SKUs</div>
        </div>
      </div>

      {/* Main Split: Orders + Forecasts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Sales Fulfillment Queue (2 cols) */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Sales Demand &amp; Fulfillment Queue</h2>
              <p className="text-[11px] text-slate-400">Reserve ATP stock, trigger buying for shortfalls, or dispatch fulfilled orders</p>
            </div>
            <span className="text-xs font-mono text-slate-400">{salesOrders.length} total</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Order / Customer</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3 text-right">Qty / ATP</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {salesOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No sales demand orders yet. Click <strong>"Send Sales Order"</strong> to inform Inventory.
                    </td>
                  </tr>
                ) : (
                  salesOrders.map(order => {
                    const prod = findProduct(order.productId || order.sku);
                    const avail = prod ? getProductAvailable(prod) : 0;
                    const short = order.status === 'PENDING' && avail < order.quantity;
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">{order.orderNumber}</div>
                          <div className="text-[11px] text-slate-500">{order.customerRef} · {order.salesRep}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold">{order.sku}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">{order.productName}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          <div className="font-bold">{order.quantity} req</div>
                          <div className={`text-[10px] ${short ? 'text-red-600 font-bold' : 'text-emerald-600'}`}>
                            {avail} ATP {short ? `(short ${order.quantity - avail})` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{order.dueDate}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[order.status]}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          {order.status === 'PENDING' && !short && (
                            <button type="button" onClick={() => handleReserve(order)} className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Lock className="w-3 h-3" /> Reserve
                            </button>
                          )}
                          {short && (
                            <button type="button" onClick={() => handleBuyShortfall(order)} className="px-2 py-1 rounded-lg bg-orange-50 text-[#FF6A00] hover:bg-orange-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Send className="w-3 h-3" /> Buy Shortfall
                            </button>
                          )}
                          {(order.status === 'PENDING' || order.status === 'RESERVED') && (
                            <>
                              <button type="button" onClick={() => handleFulfill(order)} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                                <Truck className="w-3 h-3" /> Fulfill
                              </button>
                              <button type="button" onClick={() => handleCancel(order)} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer" title="Cancel">
                                {order.status === 'RESERVED' ? <Unlock className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                              </button>
                            </>
                          )}
                          {(order.status === 'FULFILLED' || order.status === 'CANCELLED') && (
                            <button type="button" onClick={() => dispatch(deleteSalesOrder(order.id))} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Early Demand Forecasts (1 col) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-indigo-500" />
                Upcoming Demand Forecasts
              </h2>
              <p className="text-[11px] text-slate-400">Tell Inventory early before customer POs arrive</p>
            </div>
          </div>
          <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[380px]">
            {salesForecasts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No forecasts shared yet. Use <strong>"+ Demand Forecast"</strong> to pre-alert Inventory.
              </p>
            ) : (
              salesForecasts.map(fc => (
                <div key={fc.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">{fc.sku} · ~{fc.expectedQty} units</div>
                      <div className="text-[11px] text-slate-500">{fc.customerSegment}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[fc.status]}`}>
                      {fc.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> {fc.expectedDate}</span>
                    <span>Confidence: <strong>{fc.confidence}</strong></span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {fc.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => handleConvertForecastToBuy(fc)}
                        className="px-2.5 py-1 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Send to Buy Plan (PR)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dispatch(deleteSalesForecast(fc.id))}
                      className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ATP Catalog Check (Minimal RBAC View) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#FF6A00]" />
              Sales Catalog — Available-to-Promise (ATP) Check
            </h2>
            <p className="text-[11px] text-slate-400">
              Safe Sales view matching <code className="font-mono">/api/inventory/catalog-options/</code> (hides purchase cost &amp; supplier details)
            </p>
          </div>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter SKU or name..."
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 sm:w-52"
          />
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-64 overflow-y-auto">
          {filteredCatalog.map(p => {
            const avail = getProductAvailable(p);
            const reserved = getProductReserved(p);
            return (
              <div key={p.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-bold text-slate-900 dark:text-white truncate">{p.id}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                      avail > Number(p.reorderLevel || 5)
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : avail > 0
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    }`}>
                      {avail > Number(p.reorderLevel || 5) ? 'ATP Ready' : avail > 0 ? 'Low ATP' : 'Backorder'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{p.name}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono">
                  <span className="font-semibold">{format(p.price || 0)}</span>
                  <span className="text-slate-500">{reserved > 0 ? `${reserved} res` : 'Open'}</span>
                </div>
              </div>
            );
          })}
          {filteredCatalog.length === 0 && (
            <p className="text-xs text-slate-400 col-span-full text-center py-4">No matching catalog SKUs.</p>
          )}
        </div>
      </div>

      {/* Live Sales <-> Inventory Communication Thread */}
      <TeamMessageBoard
        channelFilter="SALES"
        defaultSenderDept="SALES"
        title="Sales ↔ Inventory Communication"
        subtitle="Ask for restock ETAs, flag urgent customer deals, and confirm reservations"
        compact
      />

      {/* Modal: Send Sales Order */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" /> Send Sales Order to Inventory
              </h3>
              <button type="button" onClick={() => setShowOrderModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitOrder} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer / Deal Name *</label>
                  <input required value={orderForm.customerRef} onChange={e => setOrderForm({ ...orderForm, customerRef: e.target.value })} placeholder="e.g. Bharat Dynamics" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sales Rep</label>
                  <input value={orderForm.salesRep} onChange={e => setOrderForm({ ...orderForm, salesRep: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Product SKU *</label>
                <select required value={orderForm.productId} onChange={e => setOrderForm({ ...orderForm, productId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">Choose SKU...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.id} — {p.name} (ATP: {getProductAvailable(p)})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Qty *</label>
                  <input type="number" min="1" required value={orderForm.quantity} onChange={e => setOrderForm({ ...orderForm, quantity: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Priority</label>
                  <select value={orderForm.priority} onChange={e => setOrderForm({ ...orderForm, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Required By</label>
                  <input type="date" value={orderForm.dueDate} onChange={e => setOrderForm({ ...orderForm, dueDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Notes for Inventory</label>
                <textarea rows={2} value={orderForm.notes} onChange={e => setOrderForm({ ...orderForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOrderModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer">Send &amp; Notify Inventory</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Share Demand Forecast */}
      {showForecastModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" /> Share Early Demand Forecast
              </h3>
              <button type="button" onClick={() => setShowForecastModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitForecast} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Customer / Pipeline Segment *</label>
                <input required value={forecastForm.customerSegment} onChange={e => setForecastForm({ ...forecastForm, customerSegment: e.target.value })} placeholder="e.g. Q1 Defence Tender" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Product SKU *</label>
                <select required value={forecastForm.productId} onChange={e => setForecastForm({ ...forecastForm, productId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">Choose SKU...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.id} — {p.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Expected Qty</label>
                  <input type="number" min="1" required value={forecastForm.expectedQty} onChange={e => setForecastForm({ ...forecastForm, expectedQty: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Confidence</label>
                  <select value={forecastForm.confidence} onChange={e => setForecastForm({ ...forecastForm, confidence: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Date</label>
                  <input type="date" value={forecastForm.expectedDate} onChange={e => setForecastForm({ ...forecastForm, expectedDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <textarea rows={2} value={forecastForm.notes} onChange={e => setForecastForm({ ...forecastForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowForecastModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">Share Forecast</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
