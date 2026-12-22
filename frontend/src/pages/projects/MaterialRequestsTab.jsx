import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  PackageCheck,
  PackagePlus,
  Plus,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components/common';
import {
  ProjectModal,
  formatDate,
  formatDateTime,
  unwrapList,
} from './projectUtils';

const MATERIAL_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'RESERVED', label: 'Reserved' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const MATERIAL_STATUS_VARIANT = {
  PENDING: 'warning',
  RESERVED: 'info',
  ISSUED: 'success',
  CANCELLED: 'error',
};

const EMPTY_FORM = {
  project: '',
  selectedCatalogId: '',
  product_sku: '',
  product_name: '',
  quantity: '1',
  needed_by: '',
  notes: '',
};

export default function MaterialRequestsTab({ refreshKey, onDataChanged }) {
  const [requests, setRequests] = useState([]);
  const [projects, setProjects] = useState([]);
  const [catalogOptions, setCatalogOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [catalogWarning, setCatalogWarning] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    setCatalogWarning('');
    try {
      const [reqRes, projRes] = await Promise.all([
        api.get('/projects/material-requests/'),
        api.get('/projects/'),
      ]);
      setRequests(unwrapList(reqRes.data));
      setProjects(unwrapList(projRes.data));
    } catch (err) {
      setError(err?.message || 'Unable to load material requests.');
    }

    try {
      const catRes = await api.get('/inventory/catalog-options/');
      setCatalogOptions(unwrapList(catRes.data));
    } catch {
      setCatalogOptions([]);
      setCatalogWarning(
        'Inventory catalog options are currently unavailable. You can still enter a SKU and item name manually.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  const counts = useMemo(() => {
    return requests.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.status === 'PENDING') acc.pending += 1;
        if (r.status === 'RESERVED') acc.reserved += 1;
        if (r.status === 'ISSUED') acc.issued += 1;
        return acc;
      },
      { total: 0, pending: 0, reserved: 0, issued: 0 }
    );
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (projectFilter !== 'ALL' && String(r.project) !== String(projectFilter)) return false;
      if (!q) return true;
      return (
        String(r.request_number || '').toLowerCase().includes(q) ||
        String(r.product_sku || '').toLowerCase().includes(q) ||
        String(r.product_name || '').toLowerCase().includes(q) ||
        String(r.project_name || '').toLowerCase().includes(q) ||
        String(r.project_code || '').toLowerCase().includes(q)
      );
    });
  }, [requests, search, statusFilter, projectFilter]);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      project: projects[0]?.id ? String(projects[0].id) : '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleCatalogSelect = (catalogId) => {
    const option = catalogOptions.find((c) => String(c.id) === String(catalogId));
    if (!option) {
      setForm((prev) => ({
        ...prev,
        selectedCatalogId: '',
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      selectedCatalogId: String(option.id),
      product_sku: option.sku || '',
      product_name: option.name || '',
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.project) {
      setFormError('Please select a target project.');
      return;
    }
    if (!form.product_sku.trim() || !form.product_name.trim()) {
      setFormError('Please select a catalog SKU or enter SKU and product name.');
      return;
    }
    const qty = Number(form.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Quantity must be greater than zero.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      await api.post('/projects/material-requests/', {
        project: form.project,
        product_sku: form.product_sku.trim(),
        product_name: form.product_name.trim(),
        quantity: qty,
        needed_by: form.needed_by || null,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to submit material request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (reqItem) => {
    try {
      await api.patch(`/projects/material-requests/${reqItem.id}/`, {
        status: 'CANCELLED',
      });
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to cancel material request.');
    }
  };

  if (loading && requests.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading material requests..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Material Requests Notice" message={error} /> : null}
      {catalogWarning ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          {catalogWarning}
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Requests"
          value={counts.total}
          subtitle="All project material orders"
          icon={PackagePlus}
          accentColor="orange"
        />
        <StatCard
          title="Pending Review"
          value={counts.pending}
          subtitle="Awaiting inventory reservation"
          icon={Clock}
          accentColor="warning"
        />
        <StatCard
          title="Reserved"
          value={counts.reserved}
          subtitle="Allocated by Inventory"
          icon={PackageCheck}
          accentColor="info"
        />
        <StatCard
          title="Issued"
          value={counts.issued}
          subtitle="Dispatched to project team"
          icon={CheckCircle2}
          accentColor="success"
        />
      </div>

      {/* Controls */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search request #, SKU, item, project..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-reude-orange/25"
          >
            <option value="ALL">All Statuses</option>
            {MATERIAL_STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-reude-orange/25 max-w-[220px]"
          >
            <option value="ALL">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code ? `${p.code} — ${p.name}` : p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Material Request
        </button>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <ShieldCheck className="w-4 h-4 text-reude-orange shrink-0" />
        <span>
          SKU selection uses the scoped Inventory catalog (<code className="font-mono text-[11px]">/api/inventory/catalog-options/</code>) — confidential stock counts and unit costs remain hidden from Projects.
        </span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {filteredRequests.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={PackagePlus}
              title="No material requests found"
              description="Submit a material request to reserve or issue inventory items for a project."
              action={
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Request Material
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Request #</th>
                  <th className="px-4 py-3 text-left font-semibold">Project</th>
                  <th className="px-4 py-3 text-left font-semibold">SKU & Material</th>
                  <th className="px-4 py-3 text-right font-semibold">Qty</th>
                  <th className="px-4 py-3 text-left font-semibold">Needed By</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-left font-semibold">Requested By</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredRequests.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {item.request_number}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.project_name || '—'}</div>
                      {item.project_code ? (
                        <div className="text-[11px] font-mono text-slate-500">{item.project_code}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.product_name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{item.product_sku}</div>
                      {item.notes ? (
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          {item.notes}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {item.quantity}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatDate(item.needed_by)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={item.status}
                        variant={MATERIAL_STATUS_VARIANT[item.status] || 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div className="truncate max-w-[160px]">{item.requested_by_email || '—'}</div>
                      <div className="text-[11px] text-slate-400">{formatDateTime(item.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {item.status === 'PENDING' ? (
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Material Request Modal */}
      <ProjectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Project Material Request"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? <ErrorAlert title="Validation Error" message={formError} /> : null}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Project <span className="text-red-500">*</span>
            </label>
            <select
              value={form.project}
              onChange={(e) => setForm((prev) => ({ ...prev, project: e.target.value }))}
              required
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
            >
              <option value="">Select a project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} — ${p.name}` : p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pick SKU from Inventory Catalog
            </label>
            <select
              value={form.selectedCatalogId}
              onChange={(e) => handleCatalogSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
            >
              <option value="">-- Select catalog item (or enter manually below) --</option>
              {catalogOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.sku} — {opt.name} ({opt.is_available ? 'Available' : 'Out of Stock'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product SKU <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.product_sku}
                onChange={(e) => setForm((prev) => ({ ...prev, product_sku: e.target.value }))}
                placeholder="e.g. REU-MOD-01"
                required
                className="w-full px-3 py-2 text-xs font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.product_name}
                onChange={(e) => setForm((prev) => ({ ...prev, product_name: e.target.value }))}
                placeholder="e.g. Industrial Sensor Module"
                required
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.quantity}
                onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
                required
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Needed By
              </label>
              <input
                type="date"
                value={form.needed_by}
                onChange={(e) => setForm((prev) => ({ ...prev, needed_by: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notes / Site Instructions
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Specify delivery site, phase, or urgency..."
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-xs disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
