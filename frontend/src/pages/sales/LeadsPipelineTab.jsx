import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import {
  formatCurrency,
  formatDate,
  getStatusVariant,
  unwrapList,
} from './salesUtils';

const LEAD_STATUSES = ['NEW', 'QUALIFIED', 'CONVERTED', 'LOST'];
const OPP_STAGES = [
  'PROSPECTING',
  'QUALIFICATION',
  'PROPOSAL',
  'NEGOTIATION',
  'WON',
  'LOST',
];

const EMPTY_LEAD = {
  full_name: '',
  email: '',
  phone: '',
  company: '',
  source: 'Direct',
  campaign: '',
  status: 'NEW',
  notes: '',
};

const EMPTY_OPP = {
  title: '',
  customer: '',
  lead: '',
  stage: 'PROSPECTING',
  value: '',
  probability: '20',
  expected_close: '',
  notes: '',
};

export default function LeadsPipelineTab({ refreshKey, onDataChanged }) {
  const [subTab, setSubTab] = useState('leads');
  const [leads, setLeads] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Lead Modal
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [leadForm, setLeadForm] = useState(EMPTY_LEAD);

  // Convert Modal
  const [convertLead, setConvertLead] = useState(null);
  const [convertForm, setConvertForm] = useState({
    opportunity_title: '',
    estimated_value: '',
    expected_close: '',
  });

  // Opportunity Modal
  const [oppModalOpen, setOppModalOpen] = useState(false);
  const [editingOpp, setEditingOpp] = useState(null);
  const [oppForm, setOppForm] = useState(EMPTY_OPP);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const [leadRes, oppRes, custRes, campRes] = await Promise.allSettled([
      api.get('/sales/leads/'),
      api.get('/sales/opportunities/'),
      api.get('/sales/customers/'),
      api.get('/marketing/campaigns/'),
    ]);

    if (leadRes.status === 'fulfilled') setLeads(unwrapList(leadRes.value.data));
    else setError(leadRes.reason?.response?.data?.detail || 'Unable to load leads.');

    if (oppRes.status === 'fulfilled') setOpportunities(unwrapList(oppRes.value.data));
    if (custRes.status === 'fulfilled') setCustomers(unwrapList(custRes.value.data));
    if (campRes.status === 'fulfilled') setCampaigns(unwrapList(campRes.value.data));

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter && l.status !== statusFilter) return false;
      if (!q) return true;
      return [l.full_name, l.email, l.company, l.source].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [leads, search, statusFilter]);

  const filteredOpps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (statusFilter && o.stage !== statusFilter) return false;
      if (!q) return true;
      return [o.title, o.customer_name, o.stage].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [opportunities, search, statusFilter]);

  // Lead CRUD
  const openCreateLead = () => {
    setEditingLead(null);
    setLeadForm(EMPTY_LEAD);
    setFormError('');
    setLeadModalOpen(true);
  };

  const openEditLead = (lead) => {
    setEditingLead(lead);
    setLeadForm({
      full_name: lead.full_name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      company: lead.company || '',
      source: lead.source || 'Direct',
      campaign: lead.campaign || '',
      status: lead.status || 'NEW',
      notes: lead.notes || '',
    });
    setFormError('');
    setLeadModalOpen(true);
  };

  const handleSaveLead = async (e) => {
    e.preventDefault();
    if (!leadForm.full_name.trim() || !leadForm.email.trim()) {
      setFormError('Full name and email are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        full_name: leadForm.full_name.trim(),
        email: leadForm.email.trim(),
        phone: leadForm.phone.trim(),
        company: leadForm.company.trim(),
        source: leadForm.source.trim() || 'Direct',
        campaign: leadForm.campaign || null,
        status: leadForm.status,
        notes: leadForm.notes.trim(),
      };
      if (editingLead) {
        await api.patch(`/sales/leads/${editingLead.id}/`, payload);
        setNotice(`Lead "${payload.full_name}" updated.`);
      } else {
        await api.post('/sales/leads/', payload);
        setNotice(`Lead "${payload.full_name}" created.`);
      }
      setLeadModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(
        err?.response?.data?.detail || err?.message || 'Failed to save lead.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLead = async (lead) => {
    if (!window.confirm(`Delete lead "${lead.full_name}"?`)) return;
    try {
      await api.delete(`/sales/leads/${lead.id}/`);
      setNotice(`Lead "${lead.full_name}" deleted.`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Unable to delete lead.');
    }
  };

  // Convert Lead
  const openConvertModal = (lead) => {
    setConvertLead(lead);
    setConvertForm({
      opportunity_title: `${lead.company || lead.full_name} Deal`,
      estimated_value: '',
      expected_close: '',
    });
    setFormError('');
  };

  const handleConvertSubmit = async (e) => {
    e.preventDefault();
    if (!convertLead) return;
    setSaving(true);
    setFormError('');
    try {
      await api.post(`/sales/leads/${convertLead.id}/convert/`, {
        opportunity_title: convertForm.opportunity_title.trim(),
        estimated_value: convertForm.estimated_value || '0.00',
        expected_close: convertForm.expected_close || null,
      });
      setNotice(`Lead "${convertLead.full_name}" converted to Customer & Opportunity.`);
      setConvertLead(null);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(
        err?.response?.data?.detail || err?.message || 'Failed to convert lead.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Opportunity CRUD
  const openCreateOpp = () => {
    setEditingOpp(null);
    setOppForm(EMPTY_OPP);
    setFormError('');
    setOppModalOpen(true);
  };

  const openEditOpp = (opp) => {
    setEditingOpp(opp);
    setOppForm({
      title: opp.title || '',
      customer: opp.customer || '',
      lead: opp.lead || '',
      stage: opp.stage || 'PROSPECTING',
      value: opp.value ?? '',
      probability: String(opp.probability ?? 20),
      expected_close: opp.expected_close ? String(opp.expected_close).slice(0, 10) : '',
      notes: opp.notes || '',
    });
    setFormError('');
    setOppModalOpen(true);
  };

  const handleSaveOpp = async (e) => {
    e.preventDefault();
    if (!oppForm.title.trim() || !oppForm.customer) {
      setFormError('Title and Customer are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: oppForm.title.trim(),
        customer: oppForm.customer,
        lead: oppForm.lead || null,
        stage: oppForm.stage,
        value: Number(oppForm.value || 0),
        probability: Number(oppForm.probability || 0),
        expected_close: oppForm.expected_close || null,
        notes: oppForm.notes.trim(),
      };
      if (editingOpp) {
        await api.patch(`/sales/opportunities/${editingOpp.id}/`, payload);
        setNotice(`Opportunity "${payload.title}" updated.`);
      } else {
        await api.post('/sales/opportunities/', payload);
        setNotice(`Opportunity "${payload.title}" created.`);
      }
      setOppModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(
        err?.response?.data?.detail || err?.message || 'Failed to save opportunity.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOpp = async (opp) => {
    if (!window.confirm(`Delete opportunity "${opp.title}"?`)) return;
    try {
      await api.delete(`/sales/opportunities/${opp.id}/`);
      setNotice(`Opportunity "${opp.title}" deleted.`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to delete opportunity.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Leads &amp; Pipeline</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Capture incoming leads, convert qualified prospects, and track pipeline deals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('leads');
              setStatusFilter('');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'leads'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Leads ({leads.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('opportunities');
              setStatusFilter('');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'opportunities'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Opportunities ({opportunities.length})
          </button>
          <button
            type="button"
            onClick={subTab === 'leads' ? openCreateLead : openCreateOpp}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'leads' ? 'Add Lead' : 'Add Opportunity'}
          </button>
        </div>
      </div>

      {error ? <ErrorAlert message={error} onDismiss={() => setError('')} /> : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === 'leads'
                ? 'Search leads by name, company, email...'
                : 'Search opportunities by title or customer...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
        >
          <option value="">
            {subTab === 'leads' ? 'All Lead Statuses' : 'All Pipeline Stages'}
          </option>
          {(subTab === 'leads' ? LEAD_STATUSES : OPP_STAGES).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Content */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner size="lg" label="Loading pipeline..." />
          </div>
        ) : subTab === 'leads' ? (
          filteredLeads.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={UserPlus}
                title="No matching leads"
                description="Add a new lead or adjust your search filters."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <th className="px-5 py-3">Lead</th>
                    <th className="px-5 py-3">Company</th>
                    <th className="px-5 py-3">Source / Campaign</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{lead.full_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {lead.email} {lead.phone ? `· ${lead.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{lead.company || '—'}</td>
                      <td className="px-5 py-3.5 text-slate-600">
                        <div>{lead.source || 'Direct'}</div>
                        {lead.campaign_name ? (
                          <div className="text-[11px] text-slate-400">{lead.campaign_name}</div>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          label={lead.status}
                          variant={getStatusVariant(lead.status)}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {lead.status !== 'CONVERTED' ? (
                            <button
                              type="button"
                              onClick={() => openConvertModal(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer mr-1"
                              title="Convert Lead to Customer & Opportunity"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              Convert
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEditLead(lead)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-reude-orange hover:bg-orange-50 cursor-pointer"
                            title="Edit lead"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete lead"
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
          )
        ) : filteredOpps.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={TrendingUp}
              title="No matching opportunities"
              description="Create an opportunity or convert a qualified lead."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="px-5 py-3">Opportunity</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Stage</th>
                  <th className="px-5 py-3">Value</th>
                  <th className="px-5 py-3">Probability</th>
                  <th className="px-5 py-3">Expected Close</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredOpps.map((opp) => (
                  <tr key={opp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{opp.title}</td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {opp.customer_name || 'Customer'}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge label={opp.stage} variant={getStatusVariant(opp.stage)} />
                    </td>
                    <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(opp.value)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{opp.probability}%</td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {formatDate(opp.expected_close)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditOpp(opp)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-reude-orange hover:bg-orange-50 cursor-pointer"
                          title="Edit opportunity"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOpp(opp)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete opportunity"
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

      {/* Lead Create/Edit Modal */}
      {leadModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingLead ? 'Edit Lead' : 'New Lead'}
              </h3>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLead} className="p-5 space-y-4">
              {formError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={leadForm.full_name}
                    onChange={(e) => setLeadForm({ ...leadForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={leadForm.email}
                    onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company</label>
                  <input
                    type="text"
                    value={leadForm.company}
                    onChange={(e) => setLeadForm({ ...leadForm, company: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Source</label>
                  <input
                    type="text"
                    value={leadForm.source}
                    onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={leadForm.status}
                    onChange={(e) => setLeadForm({ ...leadForm, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Campaign (Optional)
                </label>
                <select
                  value={leadForm.campaign}
                  onChange={(e) => setLeadForm({ ...leadForm, campaign: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                >
                  <option value="">No campaign</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.channel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={leadForm.notes}
                  onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeadModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingLead ? 'Save Changes' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Convert Lead Modal */}
      {convertLead ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Convert Lead: {convertLead.full_name}
              </h3>
              <button
                type="button"
                onClick={() => setConvertLead(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConvertSubmit} className="p-5 space-y-4">
              {formError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}
              <p className="text-xs text-slate-500">
                This will create a Customer account and an active Opportunity in your pipeline.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Opportunity Title
                </label>
                <input
                  type="text"
                  required
                  value={convertForm.opportunity_title}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, opportunity_title: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estimated Value (INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={convertForm.estimated_value}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, estimated_value: e.target.value })
                    }
                    placeholder="100000"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Close
                  </label>
                  <input
                    type="date"
                    value={convertForm.expected_close}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, expected_close: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertLead(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Converting...' : 'Convert Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Opportunity Create/Edit Modal */}
      {oppModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingOpp ? 'Edit Opportunity' : 'New Opportunity'}
              </h3>
              <button
                type="button"
                onClick={() => setOppModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOpp} className="p-5 space-y-4">
              {formError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={oppForm.title}
                    onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer *
                  </label>
                  <select
                    required
                    value={oppForm.customer}
                    onChange={(e) => setOppForm({ ...oppForm, customer: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  >
                    <option value="">Select customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stage</label>
                  <select
                    value={oppForm.stage}
                    onChange={(e) => setOppForm({ ...oppForm, stage: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  >
                    {OPP_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Value (INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={oppForm.value}
                    onChange={(e) => setOppForm({ ...oppForm, value: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Probability (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={oppForm.probability}
                    onChange={(e) => setOppForm({ ...oppForm, probability: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Close
                  </label>
                  <input
                    type="date"
                    value={oppForm.expected_close}
                    onChange={(e) =>
                      setOppForm({ ...oppForm, expected_close: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={oppForm.notes}
                  onChange={(e) => setOppForm({ ...oppForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOppModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingOpp ? 'Save Changes' : 'Create Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
