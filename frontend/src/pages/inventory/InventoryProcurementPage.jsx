import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { formatCurrency, formatDate, getStatusVariant, unwrapList } from './inventoryUtils';

const INITIAL_SUPPLIER_FORM = {
  name: '',
  contact_name: '',
  contact_email: '',
  phone: '',
  address: '',
  payment_terms: 'Net 30',
  is_active: true,
};

export default function InventoryProcurementPage() {
  const location = useLocation();
  const isSuppliersRoute = location.pathname.includes('/suppliers');
  const [activeTab, setActiveTab] = useState(isSuppliersRoute ? 'suppliers' : 'purchase-requests');

  useEffect(() => {
    setActiveTab(location.pathname.includes('/suppliers') ? 'suppliers' : 'purchase-requests');
  }, [location.pathname]);

  const [suppliers, setSuppliers] = useState([]);
  const [purchaseRequests, setPurchaseRequests] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Supplier Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState(INITIAL_SUPPLIER_FORM);
  const [savingSupplier, setSavingSupplier] = useState(false);

  // PR Modal
  const [prModalOpen, setPrModalOpen] = useState(false);
  const [prForm, setPrForm] = useState({
    product: '',
    quantity: '10',
    estimated_cost: '0.00',
    justification: '',
  });
  const [savingPr, setSavingPr] = useState(false);

  // PO Modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier: '',
    purchase_request: '',
    expected_delivery: '',
    notes: '',
    items: [{ product: '', quantity: '10', unit_cost: '' }],
  });
  const [savingPo, setSavingPo] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');

    const [supRes, prRes, poRes, prodRes] = await Promise.allSettled([
      api.get('/procurement/suppliers/'),
      api.get('/procurement/purchase-requests/'),
      api.get('/procurement/purchase-orders/'),
      api.get('/inventory/products/'),
    ]);

    if (supRes.status === 'fulfilled') setSuppliers(unwrapList(supRes.value.data));
    if (prRes.status === 'fulfilled') setPurchaseRequests(unwrapList(prRes.value.data));
    if (poRes.status === 'fulfilled') setPurchaseOrders(unwrapList(poRes.value.data));
    if (prodRes.status === 'fulfilled') setProducts(unwrapList(prodRes.value.data));

    const anyOk =
      supRes.status === 'fulfilled' ||
      prRes.status === 'fulfilled' ||
      poRes.status === 'fulfilled';

    if (anyOk) {
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } else {
      setApiStatus('degraded');
      setError('Unable to load procurement data.');
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtered Lists
  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.contact_name || '').toLowerCase().includes(q) ||
        String(s.contact_email || '').toLowerCase().includes(q)
    );
  }, [suppliers, searchQuery]);

  const filteredPRs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseRequests.filter(
      (pr) =>
        !q ||
        String(pr.request_number || '').toLowerCase().includes(q) ||
        String(pr.product_name || '').toLowerCase().includes(q) ||
        String(pr.product_sku || '').toLowerCase().includes(q) ||
        String(pr.status || '').toLowerCase().includes(q)
    );
  }, [purchaseRequests, searchQuery]);

  const filteredPOs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter(
      (po) =>
        !q ||
        String(po.po_number || '').toLowerCase().includes(q) ||
        String(po.supplier_name || '').toLowerCase().includes(q) ||
        String(po.status || '').toLowerCase().includes(q)
    );
  }, [purchaseOrders, searchQuery]);

  // Supplier CRUD
  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupplierForm(INITIAL_SUPPLIER_FORM);
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (supplier) => {
    setEditingSupplier(supplier);
    setSupplierForm({
      name: supplier.name || '',
      contact_name: supplier.contact_name || '',
      contact_email: supplier.contact_email || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
      payment_terms: supplier.payment_terms || 'Net 30',
      is_active: supplier.is_active !== false,
    });
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      if (editingSupplier) {
        await api.patch(`/procurement/suppliers/${editingSupplier.id}/`, supplierForm);
        showToast(`Updated supplier ${supplierForm.name}.`);
      } else {
        await api.post('/procurement/suppliers/', supplierForm);
        showToast(`Created supplier ${supplierForm.name}.`);
      }
      setSupplierModalOpen(false);
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to save supplier.', 'error');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (supplier) => {
    if (!window.confirm(`Delete supplier "${supplier.name}"?`)) return;
    try {
      await api.delete(`/procurement/suppliers/${supplier.id}/`);
      showToast(`Deleted supplier ${supplier.name}.`);
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Cannot delete supplier (may have linked POs).', 'error');
    }
  };

  // Purchase Request Create
  const handleCreatePR = async (e) => {
    e.preventDefault();
    if (!prForm.product) return;
    setSavingPr(true);
    try {
      await api.post('/procurement/purchase-requests/', {
        product: prForm.product,
        quantity: Number(prForm.quantity || 1).toFixed(2),
        estimated_cost: Number(prForm.estimated_cost || 0).toFixed(2),
        justification: prForm.justification.trim(),
      });
      showToast('Purchase Request created.');
      setPrModalOpen(false);
      setPrForm({ product: '', quantity: '10', estimated_cost: '0.00', justification: '' });
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to create Purchase Request.', 'error');
    } finally {
      setSavingPr(false);
    }
  };

  // Purchase Order Create
  const openCreatePOFromPR = (pr = null) => {
    setPoForm({
      supplier: '',
      purchase_request: pr ? pr.id : '',
      expected_delivery: '',
      notes: pr ? `From ${pr.request_number}` : '',
      items: [
        {
          product: pr ? pr.product : '',
          quantity: pr ? String(pr.quantity) : '10',
          unit_cost: '',
        },
      ],
    });
    setPoModalOpen(true);
  };

  const handleCreatePO = async (e) => {
    e.preventDefault();
    if (!poForm.supplier) {
      showToast('Please select a supplier.', 'error');
      return;
    }
    const validItems = poForm.items.filter((it) => it.product && Number(it.quantity) > 0);
    if (validItems.length === 0) {
      showToast('Add at least one valid line item.', 'error');
      return;
    }

    setSavingPo(true);
    try {
      await api.post('/procurement/purchase-orders/', {
        supplier: poForm.supplier,
        purchase_request: poForm.purchase_request || null,
        expected_delivery: poForm.expected_delivery || null,
        notes: poForm.notes.trim(),
        items: validItems.map((it) => ({
          product: it.product,
          quantity: Number(it.quantity).toFixed(2),
          ...(it.unit_cost !== '' ? { unit_cost: Number(it.unit_cost).toFixed(2) } : {}),
        })),
      });
      showToast('Purchase Order created.');
      setPoModalOpen(false);
      setActiveTab('purchase-orders');
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to create Purchase Order.', 'error');
    } finally {
      setSavingPo(false);
    }
  };

  const handleUpdatePOStatus = async (po, newStatus) => {
    try {
      await api.patch(`/procurement/purchase-orders/${po.id}/`, { status: newStatus });
      showToast(`PO ${po.po_number} marked as ${newStatus}.`);
      await fetchData();
    } catch (err) {
      showToast(err?.message || 'Failed to update PO status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Suppliers & Procurement"
        subtitle="Manage vendor directory, purchase requests, and purchase orders"
        badgeLabel="INVENTORY"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchData}
        loading={loading}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Inventory Hub
          </Link>
          <button
            type="button"
            onClick={openCreateSupplier}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Supplier
          </button>
          <button
            type="button"
            onClick={() => setPrModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-reude-border bg-white text-reude-text hover:bg-reude-surface transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New PR
          </button>
          <button
            type="button"
            onClick={() => openCreatePOFromPR(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New PO
          </button>
        </div>
      </PortalHeader>

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Active Suppliers"
          value={suppliers.filter((s) => s.is_active).length}
          hint={`${suppliers.length} total vendors`}
          icon={Truck}
        />
        <StatCard
          label="Purchase Requests"
          value={purchaseRequests.length}
          hint={`${purchaseRequests.filter((p) => p.status === 'PENDING_APPROVAL').length} pending approval`}
          icon={ClipboardList}
        />
        <StatCard
          label="Purchase Orders"
          value={purchaseOrders.length}
          hint={`${purchaseOrders.filter((p) => p.status === 'ISSUED').length} issued`}
          icon={ShoppingBag}
        />
      </div>

      {/* Tabs & Search */}
      <div className="bg-white rounded-2xl border border-reude-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
            { id: 'purchase-requests', label: `Purchase Requests (${purchaseRequests.length})` },
            { id: 'purchase-orders', label: `Purchase Orders (${purchaseOrders.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-reude-brand text-white'
                  : 'bg-reude-surface/60 text-reude-text hover:bg-reude-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 text-reude-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-reude-border rounded-xl"
          />
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-2xl border border-reude-border overflow-hidden">
        {loading ? (
          <div className="p-10">
            <LoadingSpinner label="Loading procurement records..." />
          </div>
        ) : activeTab === 'suppliers' ? (
          filteredSuppliers.length === 0 ? (
            <EmptyState
              icon={Truck}
              title="No suppliers found"
              description="Add a vendor to start issuing purchase orders."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-reude-surface/60 border-b border-reude-border text-xs uppercase text-reude-muted">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Supplier</th>
                    <th className="text-left px-4 py-3 font-semibold">Contact</th>
                    <th className="text-left px-4 py-3 font-semibold">Phone</th>
                    <th className="text-left px-4 py-3 font-semibold">Terms</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-reude-border">
                  {filteredSuppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-reude-surface/40 transition">
                      <td className="px-4 py-3 font-semibold text-reude-text">{s.name}</td>
                      <td className="px-4 py-3">
                        <div className="text-reude-text">{s.contact_name || '—'}</div>
                        <div className="text-xs text-reude-muted">{s.contact_email || ''}</div>
                      </td>
                      <td className="px-4 py-3 text-reude-muted">{s.phone || '—'}</td>
                      <td className="px-4 py-3 text-reude-muted">{s.payment_terms || 'Net 30'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={s.is_active ? 'success' : 'neutral'}>
                          {s.is_active ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSupplier(s)}
                            className="p-1.5 rounded-lg text-reude-muted hover:text-reude-brand hover:bg-reude-surface"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSupplier(s)}
                            className="p-1.5 rounded-lg text-reude-muted hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'purchase-requests' ? (
          filteredPRs.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No purchase requests"
              description="Create a purchase request when stock falls below reorder level."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-reude-surface/60 border-b border-reude-border text-xs uppercase text-reude-muted">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Request #</th>
                    <th className="text-left px-4 py-3 font-semibold">Product</th>
                    <th className="text-right px-4 py-3 font-semibold">Qty</th>
                    <th className="text-right px-4 py-3 font-semibold">Est. Cost</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-left px-4 py-3 font-semibold">Requested By</th>
                    <th className="text-right px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-reude-border">
                  {filteredPRs.map((pr) => (
                    <tr key={pr.id} className="hover:bg-reude-surface/40 transition">
                      <td className="px-4 py-3 font-mono font-semibold text-reude-text">
                        {pr.request_number}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-reude-text">{pr.product_name}</div>
                        <div className="text-xs text-reude-muted font-mono">{pr.product_sku}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{Number(pr.quantity)}</td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrency(pr.estimated_cost)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={getStatusVariant(pr.status)}>{pr.status}</StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-xs text-reude-muted">
                        {pr.requested_by_email || 'System'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {pr.status !== 'ORDERED' && pr.status !== 'REJECTED' && (
                          <button
                            type="button"
                            onClick={() => openCreatePOFromPR(pr)}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-reude-surface text-reude-text hover:bg-reude-brand hover:text-white transition"
                          >
                            Convert to PO
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredPOs.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No purchase orders"
            description="Create a purchase order for an active supplier."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-reude-surface/60 border-b border-reude-border text-xs uppercase text-reude-muted">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">PO Number</th>
                  <th className="text-left px-4 py-3 font-semibold">Supplier</th>
                  <th className="text-left px-4 py-3 font-semibold">Items</th>
                  <th className="text-right px-4 py-3 font-semibold">Total Amount</th>
                  <th className="text-left px-4 py-3 font-semibold">Expected</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-reude-border">
                {filteredPOs.map((po) => (
                  <tr key={po.id} className="hover:bg-reude-surface/40 transition">
                    <td className="px-4 py-3 font-mono font-semibold text-reude-text">
                      {po.po_number}
                    </td>
                    <td className="px-4 py-3 font-medium text-reude-text">{po.supplier_name}</td>
                    <td className="px-4 py-3 text-xs text-reude-muted">
                      {(po.items || []).map((it) => `${it.product_sku} x${Number(it.quantity)}`).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-reude-text">
                      {formatCurrency(po.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-reude-muted">
                      {formatDate(po.expected_delivery)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={getStatusVariant(po.status)}>{po.status}</StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {po.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handleUpdatePOStatus(po, 'ISSUED')}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover"
                        >
                          Issue PO
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Supplier Modal */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">
                {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Supplier Name *
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Contact Name
                  </label>
                  <input
                    type="text"
                    value={supplierForm.contact_name}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contact_name: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={supplierForm.contact_email}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contact_email: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">Phone</label>
                  <input
                    type="text"
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Payment Terms
                  </label>
                  <input
                    type="text"
                    value={supplierForm.payment_terms}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, payment_terms: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">Address</label>
                <textarea
                  rows={2}
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-reude-border"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSupplier}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
                >
                  {savingSupplier ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PR Modal */}
      {prModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">New Purchase Request</h2>
              <button
                type="button"
                onClick={() => setPrModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePR} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Product *
                </label>
                <select
                  required
                  value={prForm.product}
                  onChange={(e) => setPrForm({ ...prForm, product: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={prForm.quantity}
                    onChange={(e) => setPrForm({ ...prForm, quantity: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Est. Cost ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prForm.estimated_cost}
                    onChange={(e) => setPrForm({ ...prForm, estimated_cost: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">
                  Justification
                </label>
                <textarea
                  rows={2}
                  value={prForm.justification}
                  onChange={(e) => setPrForm({ ...prForm, justification: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPrModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-reude-border"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPr}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
                >
                  {savingPr ? 'Submitting...' : 'Create PR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PO Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl border border-reude-border w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-reude-text">New Purchase Order</h2>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="p-1.5 rounded-lg text-reude-muted hover:bg-reude-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePO} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Supplier *
                  </label>
                  <select
                    required
                    value={poForm.supplier}
                    onChange={(e) => setPoForm({ ...poForm, supplier: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl bg-white"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-reude-muted mb-1">
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={poForm.expected_delivery}
                    onChange={(e) =>
                      setPoForm({ ...poForm, expected_delivery: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-reude-muted">Line Items</div>
                {poForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <select
                      required
                      value={item.product}
                      onChange={(e) => {
                        const next = [...poForm.items];
                        next[idx] = { ...next[idx], product: e.target.value };
                        setPoForm({ ...poForm, items: next });
                      }}
                      className="col-span-6 px-2.5 py-2 text-xs border border-reude-border rounded-xl bg-white"
                    >
                      <option value="">Product...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...poForm.items];
                        next[idx] = { ...next[idx], quantity: e.target.value };
                        setPoForm({ ...poForm, items: next });
                      }}
                      className="col-span-3 px-2.5 py-2 text-xs border border-reude-border rounded-xl"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Unit $"
                      value={item.unit_cost}
                      onChange={(e) => {
                        const next = [...poForm.items];
                        next[idx] = { ...next[idx], unit_cost: e.target.value };
                        setPoForm({ ...poForm, items: next });
                      }}
                      className="col-span-3 px-2.5 py-2 text-xs border border-reude-border rounded-xl"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-reude-muted mb-1">Notes</label>
                <input
                  type="text"
                  value={poForm.notes}
                  onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-reude-border rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPoModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold border border-reude-border"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPo}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-reude-brand text-white hover:bg-reude-brand-hover disabled:opacity-50"
                >
                  {savingPo ? 'Creating...' : 'Create PO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
