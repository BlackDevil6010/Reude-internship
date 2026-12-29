import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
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
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  getStatusVariant,
  unwrapList,
} from './salesUtils';

const RECORD_STATUSES = ['PENDING', 'COMPLETED', 'CANCELLED'];

const EMPTY_FORM = {
  customer: '',
  sale_date: new Date().toISOString().slice(0, 10),
  amount: '',
  status: 'PENDING',
  description: '',
};

export default function SalesRecordsTab({ refreshKey, onDataChanged }) {
  const [records, setRecords] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [recRes, custRes] = await Promise.allSettled([
      api.get('/sales/records/'),
      api.get('/sales/customers/'),
    ]);

    if (recRes.status === 'fulfilled') {
      setRecords(unwrapList(recRes.value.data));
    } else {
      setError(
        recRes.reason?.response?.data?.detail ||
          recRes.reason?.message ||
          'Unable to load sales records.'
      );
    }

    if (custRes.status === 'fulfilled') {
      setCustomers(unwrapList(custRes.value.data));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c.company_name])),
    [customers]
  );

  const stats = useMemo(() => {
    const pending = records.filter((r) => r.status === 'PENDING').length;
    const completedList = records.filter((r) => r.status === 'COMPLETED');
    const completedRevenue = completedList.reduce(
      (sum, r) => sum + Number(r.amount || 0),
      0
    );
    return {
      total: records.length,
      pending,
      completed: completedList.length,
      completedRevenue,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (!q) return true;
      const custName = r.customer_name || customerMap.get(r.customer) || '';
      return [custName, r.status, r.description, r.sale_date, String(r.amount)].some(
        (v) => String(v || '').toLowerCase().includes(q)
      );
    });
  }, [records, search, statusFilter, customerMap]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sale_date: new Date().toISOString().slice(0, 10),
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditing(record);
    setForm({
      customer: record.customer || '',
      sale_date: record.sale_date ? String(record.sale_date).slice(0, 10) : '',
      amount: record.amount ?? '',
      status: record.status || 'PENDING',
      description: record.description || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(form.amount);
    if (!form.customer || !form.sale_date || !Number.isFinite(amt) || amt <= 0) {
      setFormError('Select a customer, sale date, and an amount greater than 0.');
      return;
    }

    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const payload = {
        customer: form.customer,
        sale_date: form.sale_date,
        amount: amt,
        status: form.status,
        description: form.description.trim(),
      };
      if (editing) {
        await api.patch(`/sales/records/${editing.id}/`, payload);
        setNotice('Sales record updated.');
      } else {
        await api.post('/sales/records/', payload);
        setNotice('Sales record created.');
      }
      setModalOpen(false);
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      const data = err?.response?.data;
      const detail =
        data?.detail ||
        (data && typeof data === 'object' ? Object.values(data).flat().join(' ') : '') ||
        err?.message ||
        'Failed to save sales record.';
      setFormError(detail);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (record, newStatus) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/sales/records/${record.id}/`, { status: newStatus });
      setNotice(`Sale marked as ${newStatus}.`);
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to update sale status.'
      );
    }
  };

  const handleDelete = async (record) => {
    if (!window.confirm('Delete this sales record?')) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/sales/records/${record.id}/`);
      setNotice('Sales record deleted.');
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to delete sales record.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Records</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track, complete, and manage revenue transactions across customers.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark transition-colors shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Record Sale
        </button>
      </div>

      {error ? <ErrorAlert message={error} onDismiss={() => setError('')} /> : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Sales"
          value={String(stats.total)}
          subtitle="All recorded transactions"
          icon={Receipt}
          accentColor="info"
        />
        <StatCard
          title="Pending"
          value={String(stats.pending)}
          subtitle="Awaiting completion"
          icon={Clock}
          accentColor="warning"
        />
        <StatCard
          title="Completed"
          value={String(stats.completed)}
          subtitle="Completed transactions"
          icon={CheckCircle2}
          accentColor="success"
        />
        <StatCard
          title="Completed Revenue"
          value={formatCompactCurrency(stats.completedRevenue)}
          subtitle="Excludes pending & cancelled"
          icon={DollarSign}
          accentColor="orange"
        />
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer, date, amount, or description..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
          >
            <option value="">All Statuses</option>
            {RECORD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="text-xs font-semibold text-slate-500 px-2">
            {filteredRecords.length} of {records.length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner size="lg" label="Loading sales records..." />
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Receipt}
              title="No matching sales records"
              description="Try changing your filters or record a new sale."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Sale Date</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {r.customer_name || customerMap.get(r.customer) || 'Customer'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{formatDate(r.sale_date)}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(r.amount)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge label={r.status} variant={getStatusVariant(r.status)} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 max-w-xs truncate">
                      {r.description || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {r.status !== 'COMPLETED' ? (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(r, 'COMPLETED')}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                            title="Mark Completed"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                        {r.status !== 'CANCELLED' ? (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(r, 'CANCELLED')}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                            title="Mark Cancelled"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-reude-orange hover:bg-orange-50 transition-colors cursor-pointer"
                          title="Edit sale"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Delete sale"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editing ? 'Edit Sales Record' : 'Create Sales Record'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer *
                </label>
                <select
                  required
                  value={form.customer}
                  onChange={(e) => setForm({ ...form, customer: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                >
                  <option value="">Select a customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} ({c.contact_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sale Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.sale_date}
                    onChange={(e) => setForm({ ...form, sale_date: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (INR) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="25000.00"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  >
                    {RECORD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional notes about this sale..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Sale'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
