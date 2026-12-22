import React, { useEffect, useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  reserveStock,
  releaseStock,
  fulfillReservedStock,
  deductStockForProject
} from '../redux/slices/productsSlice.js';
import { addMovement } from '../redux/slices/inventory.js';
import { logActivity } from '../redux/slices/historySlice.js';
import {
  fetchProjectRequests,
  reserveProjectRequestOnServer,
  issueProjectRequestOnServer,
  addProjectRequest,
  updateProjectRequestStatus,
  deleteProjectRequest,
  addPurchaseRequest,
  addTeamMessage,
  postTeamHubMessage
} from '../redux/slices/planningSlice.js';
import { getProductAvailable, getProductOnHand } from '../utils/stockPlanning.js';
import TeamMessageBoard from '../components/TeamMessageBoard.jsx';
import {
  FolderKanban,
  Plus,
  Lock,
  Unlock,
  Package,
  Send,
  XCircle,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  X,
  ShoppingBag
} from 'lucide-react';

const STATUS_BADGE = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  RESERVED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  ISSUED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
};

export default function ProjectConnectPage({ onNavigate }) {
  const dispatch = useDispatch();
  const products = useSelector(state => state.products.items || []);
  const { projectRequests = [] } = useSelector(state => state.planning || {});

  const [toast, setToast] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [form, setForm] = useState({
    projectCode: 'PRJ-',
    projectName: '',
    projectManager: 'Project Lead',
    productId: '',
    quantity: 1,
    priority: 'MEDIUM',
    neededBy: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    notes: ''
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    dispatch(fetchProjectRequests());
  }, [dispatch]);

  const findProduct = (idOrSku) =>
    products.find(p => p.id === idOrSku || String(p.sku || '').toUpperCase() === String(idOrSku || '').toUpperCase());

  const projectsSummary = useMemo(() => {
    const map = new Map();
    projectRequests.forEach(r => {
      if (!map.has(r.projectCode)) {
        map.set(r.projectCode, {
          code: r.projectCode,
          name: r.projectName,
          manager: r.projectManager,
          totalUnits: 0,
          pendingUnits: 0,
          reservedUnits: 0,
          issuedUnits: 0,
          count: 0
        });
      }
      const p = map.get(r.projectCode);
      p.count += 1;
      if (r.status !== 'CANCELLED') p.totalUnits += Number(r.quantity || 0);
      if (r.status === 'PENDING') p.pendingUnits += Number(r.quantity || 0);
      if (r.status === 'RESERVED') p.reservedUnits += Number(r.quantity || 0);
      if (r.status === 'ISSUED') p.issuedUnits += Number(r.quantity || 0);
    });
    return Array.from(map.values());
  }, [projectRequests]);

  const activeReqs = projectRequests.filter(r => r.status === 'PENDING' || r.status === 'RESERVED');
  const needToBuyReqs = useMemo(() => {
    return activeReqs.filter(r => {
      if (r.status === 'RESERVED') return false;
      const p = findProduct(r.productId || r.sku);
      return !p || getProductAvailable(p) < r.quantity;
    });
  }, [activeReqs, products]);

  const filteredRequests = useMemo(() => {
    if (projectFilter === 'ALL') return projectRequests;
    return projectRequests.filter(r => r.projectCode === projectFilter);
  }, [projectRequests, projectFilter]);

  const selectedProduct = findProduct(form.productId);
  const selectedAvail = selectedProduct ? getProductAvailable(selectedProduct) : 0;
  const previewShortfall = selectedProduct ? Math.max(0, Number(form.quantity || 0) - selectedAvail) : 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    const prod = findProduct(form.productId);
    if (!prod) return showToast('Select a valid material SKU.', 'error');
    const qty = Math.max(1, Number(form.quantity) || 1);
    const avail = getProductAvailable(prod);
    const code = form.projectCode.trim().toUpperCase();

    dispatch(addProjectRequest({
      projectCode: code,
      projectName: form.projectName || code,
      projectManager: form.projectManager || 'Project Lead',
      productId: prod.id,
      sku: prod.id,
      productName: prod.name,
      quantity: qty,
      priority: form.priority,
      neededBy: form.neededBy,
      notes: form.notes
    }));

    dispatch(addTeamMessage({
      channel: 'PROJECTS',
      senderDept: 'PROJECTS',
      senderName: form.projectManager || 'Project Lead',
      sku: prod.id,
      linkedRef: code,
      priority: avail < qty ? 'HIGH' : form.priority,
      subject: avail < qty
        ? `Buy Needed for ${code}: ${qty} x ${prod.id} (short ${qty - avail})`
        : `Project Material Request (${code}): ${qty} x ${prod.id}`,
      body: `Project "${form.projectName || code}" needs ${qty} ${prod.unit || 'units'} of ${prod.name} by ${form.neededBy}. ${avail < qty ? `Available stock is only ${avail} — Inventory please purchase ${qty - avail}+ units!` : 'Available in stock — ready to reserve.'}${form.notes ? `\nNote: ${form.notes}` : ''}`
    }));

    dispatch(logActivity({
      type: 'PROJECT_DEMAND',
      action: 'Project Material Request Sent',
      description: `${code} requested ${qty} ${prod.unit || 'units'} of ${prod.id}`,
      entityType: 'ProjectRequest',
      entityId: code,
      badgeColor: 'purple'
    }));

    setShowModal(false);
    setForm(f => ({ ...f, projectName: '', quantity: 1, notes: '' }));
    showToast(`Sent material request for ${code} & notified Inventory.`);
  };

  const handleReserve = async (req) => {
    const prod = findProduct(req.productId || req.sku);
    let reservedOnServer = false;

    if (req.fromBackend) {
      try {
        await dispatch(reserveProjectRequestOnServer(req.id)).unwrap();
        reservedOnServer = true;
      } catch (err) {
        if (err?.status > 0) {
          return showToast(err.message || 'Unable to reserve project materials.', 'error');
        }
        // Offline fallback below
      }
    }

    if (!reservedOnServer) {
      if (!prod) return showToast('SKU not found.', 'error');
      const avail = getProductAvailable(prod);
      if (avail < req.quantity) return showToast(`Only ${avail} available. Click "Send to Buy" to create a PR.`, 'error');
      dispatch(updateProjectRequestStatus({ id: req.id, status: 'RESERVED' }));
    }

    if (prod) {
      dispatch(reserveStock({ productId: prod.id, quantity: req.quantity }));
      dispatch(addMovement({
        id: `MOV-${Date.now()}`,
        productId: prod.id,
        sku: prod.id,
        productName: prod.name,
        type: 'RESERVE',
        quantity: req.quantity,
        reason: `Reserved for Project ${req.projectCode}`,
        reference: req.requestNumber,
        timestamp: new Date().toISOString()
      }));
    }

    const msgPayload = {
      channel: 'PROJECTS',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: prod?.id || req.sku,
      linkedRef: req.projectCode,
      priority: 'LOW',
      subject: `Reserved ${req.quantity} x ${prod?.id || req.sku} for ${req.projectCode}`,
      body: `Materials for ${req.requestNumber} are locked in Inventory and ready for issue when your milestone begins.`
    };
    dispatch(postTeamHubMessage(msgPayload)).unwrap().catch(() => {
      dispatch(addTeamMessage(msgPayload));
    });
    showToast(`Reserved ${req.quantity} x ${prod?.id || req.sku} for ${req.projectCode}.`);
  };

  const handleSendToBuy = (req) => {
    const prod = findProduct(req.productId || req.sku);
    const avail = prod ? getProductAvailable(prod) : 0;
    const buyQty = Math.max(1, req.quantity - avail);
    dispatch(addPurchaseRequest({
      productId: req.productId,
      sku: req.sku,
      productName: req.productName,
      quantity: buyQty,
      estimatedCost: Number(((prod?.cost || prod?.price || 0) * buyQty).toFixed(2)),
      source: 'PROJECT_BOM',
      justification: `Required to buy for Project ${req.projectCode} (${req.projectName}), needed by ${req.neededBy}.`,
      requestedBy: `Inventory (for ${req.projectCode})`
    }));
    dispatch(addTeamMessage({
      channel: 'PROCUREMENT',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: req.sku,
      linkedRef: req.projectCode,
      priority: 'HIGH',
      subject: `Added ${req.projectCode} Need to Buy Plan: ${buyQty} x ${req.sku}`,
      body: `Inventory raised a Purchase Request for ${buyQty} units to fulfill ${req.requestNumber} before ${req.neededBy}.`
    }));
    showToast(`Sent ${buyQty} x ${req.sku} to Buy Plan (Purchase Request).`);
  };

  const handleIssue = async (req) => {
    const prod = findProduct(req.productId || req.sku);
    let issuedOnServer = false;

    if (req.fromBackend) {
      try {
        await dispatch(issueProjectRequestOnServer(req.id)).unwrap();
        issuedOnServer = true;
      } catch (err) {
        if (err?.status > 0) {
          return showToast(err.message || 'Unable to issue project materials.', 'error');
        }
        // Offline fallback below
      }
    }

    if (!issuedOnServer) {
      if (!prod) return showToast('SKU not found.', 'error');
      if (getProductOnHand(prod) < req.quantity) return showToast(`Insufficient on-hand stock (${getProductOnHand(prod)}).`, 'error');
      if (req.status === 'PENDING' && getProductAvailable(prod) < req.quantity) {
        return showToast(`Insufficient available stock (${getProductAvailable(prod)}).`, 'error');
      }
      dispatch(updateProjectRequestStatus({ id: req.id, status: 'ISSUED' }));
    }

    if (prod) {
      if (req.status === 'RESERVED') {
        dispatch(fulfillReservedStock({ productId: prod.id, quantity: req.quantity }));
      } else {
        dispatch(deductStockForProject([{ productId: prod.id, quantity: req.quantity }]));
      }
      dispatch(addMovement({
        id: `MOV-${Date.now()}`,
        productId: prod.id,
        sku: prod.id,
        productName: prod.name,
        type: 'OUT',
        quantity: req.quantity,
        reason: `Issued to Project ${req.projectCode}`,
        reference: req.requestNumber,
        timestamp: new Date().toISOString()
      }));
    }

    const msgPayload = {
      channel: 'PROJECTS',
      senderDept: 'INVENTORY',
      senderName: 'Inventory Lead',
      sku: prod?.id || req.sku,
      linkedRef: req.projectCode,
      priority: 'LOW',
      subject: `Issued ${req.quantity} x ${prod?.id || req.sku} to ${req.projectCode}`,
      body: `Materials from ${req.requestNumber} have been handed over to ${req.projectManager}.`
    };
    dispatch(postTeamHubMessage(msgPayload)).unwrap().catch(() => {
      dispatch(addTeamMessage(msgPayload));
    });
    showToast(`Issued ${req.quantity} x ${prod?.id || req.sku} to ${req.projectCode}.`);
  };

  const handleCancel = (req) => {
    const prod = findProduct(req.productId || req.sku);
    if (req.status === 'RESERVED' && prod) {
      dispatch(releaseStock({ productId: prod.id, quantity: req.quantity }));
    }
    dispatch(updateProjectRequestStatus({ id: req.id, status: 'CANCELLED' }));
    showToast(`Cancelled ${req.requestNumber}.`);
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
            <span className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600">
              <FolderKanban className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Project Team Connect</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/60 dark:border-purple-800">
              BOM &amp; Buy Requests
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-2xl">
            Projects list what materials are needed for builds and milestones. Inventory automatically detects whether items can be reserved now or need to be bought first.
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
            onClick={() => setShowModal(true)}
            className="px-4 py-2 text-xs font-semibold bg-[#FF6A00] hover:bg-[#e55f00] text-white rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Request Material / Buy</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Active Projects</div>
          <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">{projectsSummary.length}</div>
          <div className="text-[11px] text-purple-600 mt-1">Connected to Inventory</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Open Material Reqs</div>
          <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">{activeReqs.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Pending + Reserved</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Need to Buy</div>
          <div className={`text-2xl font-bold font-mono mt-1 ${needToBuyReqs.length > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{needToBuyReqs.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Short of available stock</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase text-slate-400">Issued Units</div>
          <div className="text-2xl font-bold font-mono mt-1 text-emerald-600">
            {projectRequests.filter(r => r.status === 'ISSUED').reduce((s, r) => s + Number(r.quantity || 0), 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Delivered to project teams</div>
        </div>
      </div>

      {/* Project Readiness Cards */}
      {projectsSummary.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projectsSummary.map(proj => {
            const pct = proj.totalUnits > 0 ? Math.round(((proj.reservedUnits + proj.issuedUnits) / proj.totalUnits) * 100) : 0;
            return (
              <div
                key={proj.code}
                onClick={() => setProjectFilter(projectFilter === proj.code ? 'ALL' : proj.code)}
                className={`p-4 rounded-2xl border bg-white dark:bg-slate-900 shadow-xs cursor-pointer transition-all ${
                  projectFilter === proj.code
                    ? 'border-[#FF6A00] ring-2 ring-[#FF6A00]/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-purple-400'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{proj.code}</span>
                  <span className="text-[10px] font-bold text-emerald-600">{pct}% Ready</span>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">{proj.name}</div>
                <div className="text-[11px] text-slate-400">Lead: {proj.manager}</div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-3">
                  <div className="h-full bg-gradient-to-r from-[#FF6A00] to-emerald-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center gap-3 mt-2 text-[11px] font-mono text-slate-500">
                  <span className="text-amber-600">Pend: {proj.pendingUnits}</span>
                  <span className="text-blue-600">Res: {proj.reservedUnits}</span>
                  <span className="text-emerald-600">Issued: {proj.issuedUnits}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Material Requests Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Project Material &amp; Buying List</h2>
            <p className="text-[11px] text-slate-400">Reserve in-stock materials immediately, or send shortages straight into Inventory's Buy Plan (PR)</p>
          </div>
          {projectFilter !== 'ALL' && (
            <button type="button" onClick={() => setProjectFilter('ALL')} className="text-xs text-[#FF6A00] font-semibold hover:underline cursor-pointer">
              Clear filter ({projectFilter})
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Request # / Project</th>
                <th className="px-4 py-3">Material SKU</th>
                <th className="px-4 py-3 text-right">Qty / Stock</th>
                <th className="px-4 py-3">Needed By</th>
                <th className="px-4 py-3">Readiness</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No project material requests yet. Click <strong>"Request Material / Buy"</strong> to tell Inventory what you need.
                  </td>
                </tr>
              ) : (
                filteredRequests.map(req => {
                  const prod = findProduct(req.productId || req.sku);
                  const avail = prod ? getProductAvailable(prod) : 0;
                  const short = req.status === 'PENDING' && avail < req.quantity;
                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{req.requestNumber}</div>
                        <div className="text-[11px] text-purple-600 font-semibold">{req.projectCode} · <span className="text-slate-500 font-normal">{req.projectName}</span></div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold">{req.sku}</div>
                        <div className="text-[11px] text-slate-400">{req.productName}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        <div className="font-bold">{req.quantity} req</div>
                        <div className={`text-[10px] ${short ? 'text-red-600 font-bold' : 'text-emerald-600'}`}>{avail} avail</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{req.neededBy}</td>
                      <td className="px-4 py-3">
                        {req.status === 'ISSUED' || req.status === 'RESERVED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">Ready</span>
                        ) : short ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 inline-flex items-center gap-1">
                            <ShoppingBag className="w-3 h-3" /> Buy {req.quantity - avail}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">In Stock</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[req.status]}`}>{req.status}</span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        {req.status === 'PENDING' && !short && (
                          <button type="button" onClick={() => handleReserve(req)} className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <Lock className="w-3 h-3" /> Reserve
                          </button>
                        )}
                        {short && (
                          <button type="button" onClick={() => handleSendToBuy(req)} className="px-2 py-1 rounded-lg bg-orange-50 text-[#FF6A00] hover:bg-orange-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <Send className="w-3 h-3" /> Send to Buy
                          </button>
                        )}
                        {(req.status === 'PENDING' || req.status === 'RESERVED') && (
                          <>
                            <button type="button" onClick={() => handleIssue(req)} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Package className="w-3 h-3" /> Issue
                            </button>
                            <button type="button" onClick={() => handleCancel(req)} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer" title="Cancel">
                              {req.status === 'RESERVED' ? <Unlock className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            </button>
                          </>
                        )}
                        {(req.status === 'ISSUED' || req.status === 'CANCELLED') && (
                          <button type="button" onClick={() => dispatch(deleteProjectRequest(req.id))} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer">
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

      {/* Live Projects <-> Inventory Communication Thread */}
      <TeamMessageBoard
        channelFilter="PROJECTS"
        defaultSenderDept="PROJECTS"
        title="Projects ↔ Inventory Communication"
        subtitle="Discuss BOM specs, buying priorities, vendor lead times, and handover schedules"
        compact
      />

      {/* Modal: Request Material / Buy */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-purple-600" /> Send Project Material / Buy Request
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Project Code *</label>
                  <input required value={form.projectCode} onChange={e => setForm({ ...form, projectCode: e.target.value })} placeholder="PRJ-THRUST-01" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Project Manager</label>
                  <input value={form.projectManager} onChange={e => setForm({ ...form, projectManager: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Project Name *</label>
                <input required value={form.projectName} onChange={e => setForm({ ...form, projectName: e.target.value })} placeholder="e.g. Propulsion Bench Assembly" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Material SKU *</label>
                <select required value={form.productId} onChange={e => setForm({ ...form, productId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">Choose SKU...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.id} — {p.name} (Avail: {getProductAvailable(p)})</option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-2 ${
                  previewShortfall > 0
                    ? 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                }`}>
                  {previewShortfall > 0 ? (
                    <><ShoppingBag className="w-4 h-4 shrink-0" /> Inventory will need to buy {previewShortfall} extra unit(s) ({selectedAvail} currently available).</>
                  ) : (
                    <><CheckCircle2 className="w-4 h-4 shrink-0" /> Enough stock ({selectedAvail} available) — Inventory can reserve immediately.</>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Qty Needed *</label>
                  <input type="number" min="1" required value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Priority</label>
                  <select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Needed By</label>
                  <input type="date" value={form.neededBy} onChange={e => setForm({ ...form, neededBy: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Specification / Milestone Notes</label>
                <textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold cursor-pointer">Submit &amp; Notify Inventory</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
