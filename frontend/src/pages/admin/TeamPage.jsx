import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldOff,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';

const DEPARTMENT_OPTIONS = [
  { code: 'SALES_MARKETING', label: 'Sales & Marketing', portal: '/sales' },
  { code: 'FINANCE', label: 'Finance', portal: '/finance' },
  { code: 'PROJECTS', label: 'Projects', portal: '/projects' },
  { code: 'INVENTORY', label: 'Inventory', portal: '/inventory' },
];

const DEFAULT_ROLES = [
  { code: 'DEPT_MANAGER', name: 'Department Manager' },
  { code: 'DEPT_EMPLOYEE', name: 'Department Employee' },
  { code: 'INTERN', name: 'Intern' },
];

export default function TeamPage() {
  const [employees, setEmployees] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetModalEmp, setResetModalEmp] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [editModalEmp, setEditModalEmp] = useState(null);
  const [editDeptRole, setEditDeptRole] = useState({ department_code: 'SALES_MARKETING', role_code: 'DEPT_EMPLOYEE' });
  const [activityModalEmp, setActivityModalEmp] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [formState, setFormState] = useState({
    email: '',
    first_name: '',
    last_name: '',
    employee_code: '',
    password: '',
    department_code: 'SALES_MARKETING',
    role_code: 'DEPT_EMPLOYEE',
    employment_type: 'EMPLOYEE',
    job_title: '',
  });

  const fetchTeam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [empRes, rolesRes] = await Promise.all([
        api.get('/admin/employees/'),
        api.get('/admin/roles/').catch(() => ({ data: [] })),
      ]);
      setEmployees(
        Array.isArray(empRes.data) ? empRes.data : empRes.data?.results || []
      );
      setRoles(
        Array.isArray(rolesRes.data) ? rolesRes.data : rolesRes.data?.results || []
      );
    } catch (err) {
      setError(err?.message || 'Failed to load team directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeam();
  }, [fetchTeam]);

  const openProvisionModal = (type) => {
    const isIntern = type === 'INTERN';
    const hasInternRole = roles.some((r) => r.code === 'INTERN');
    setError('');
    setSuccessMsg('');
    setFormState({
      email: '',
      first_name: '',
      last_name: '',
      employee_code: '',
      password: '',
      department_code: 'SALES_MARKETING',
      role_code: isIntern && hasInternRole ? 'INTERN' : 'DEPT_EMPLOYEE',
      employment_type: isIntern ? 'INTERN' : 'EMPLOYEE',
      job_title: isIntern ? 'Intern' : '',
    });
    setShowCreateModal(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/admin/employees/', formState);
      setShowCreateModal(false);
      setSuccessMsg(
        `${formState.employment_type === 'INTERN' ? 'Intern' : 'Employee'} account provisioned and assigned to ${formState.department_code}.`
      );
      fetchTeam();
    } catch (err) {
      setError(err?.message || 'Failed to provision account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (emp) => {
    setError('');
    setSuccessMsg('');
    const isActive =
      emp.is_active !== undefined
        ? Boolean(emp.is_active)
        : emp.employment_status === 'ACTIVE';
    const nextActive = !isActive;
    try {
      await api.patch(`/admin/employees/${emp.id}/`, {
        is_active: nextActive,
        employment_status: nextActive ? 'ACTIVE' : 'TERMINATED',
      });
      setSuccessMsg(`Account ${emp.email} ${nextActive ? 'activated' : 'deactivated'}.`);
      fetchTeam();
    } catch (err) {
      setError(err?.message || 'Failed to update account status.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetModalEmp) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/admin/employees/${resetModalEmp.id}/reset-password/`, {
        new_password: resetPasswordVal,
        must_change_password: true,
      });
      setSuccessMsg(`Temporary password reset for ${resetModalEmp.email}. User must change it on next login.`);
      setResetModalEmp(null);
      setResetPasswordVal('');
    } catch (err) {
      setError(err?.message || 'Failed to reset password.');
    }
  };

  const handleUpdateDeptRole = async (e) => {
    e.preventDefault();
    if (!editModalEmp) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.patch(`/admin/employees/${editModalEmp.id}/`, {
        department_code: editDeptRole.department_code,
        role_code: editDeptRole.role_code,
        replace_department: true,
      });
      setSuccessMsg(`Updated department & role for ${editModalEmp.email}.`);
      setEditModalEmp(null);
      fetchTeam();
    } catch (err) {
      setError(err?.message || 'Failed to update department/role.');
    }
  };

  const handleRevokeMembership = async (emp, deptCode) => {
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/admin/employees/${emp.id}/revoke-membership/`, {
        department_code: deptCode !== 'UNASSIGNED' ? deptCode : undefined,
      });
      setSuccessMsg(`Revoked department membership for ${emp.email}.`);
      fetchTeam();
    } catch (err) {
      setError(err?.message || 'Failed to revoke membership.');
    }
  };

  const handleViewActivity = async (emp) => {
    setActivityModalEmp(emp);
    setActivityLoading(true);
    setActivityLogs([]);
    try {
      const res = await api.get(`/admin/employees/${emp.id}/activity/`);
      setActivityLogs(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err?.message || 'Failed to load employee activity.');
    } finally {
      setActivityLoading(false);
    }
  };

  const availableRoles =
    roles.length > 0
      ? roles.filter((r) => r.code !== 'SUPER_ADMIN')
      : DEFAULT_ROLES;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange/40" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-reude-charcoal">
                Employees & Interns
              </h1>
              <StatusBadge label="Admin Only" variant="brand" />
              <StatusBadge label={`Total: ${employees.length}`} variant="info" showDot={false} />
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Provision Employees and Interns, assign department modules & roles, and manage account status
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => openProvisionModal('EMPLOYEE')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-sm transition-all"
            >
              <Plus className="h-4 w-4" />
              Add Employee
            </button>
            <button
              type="button"
              onClick={() => openProvisionModal('INTERN')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-reude-orange text-reude-orange hover:bg-reude-orange-light text-xs font-semibold transition-all"
            >
              <Plus className="h-4 w-4" />
              Add Intern
            </button>
            <button
              type="button"
              onClick={fetchTeam}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-reude-charcoal transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Isolation Info Banner */}
      <div className="flex items-start gap-3 bg-white rounded-xl border border-gray-200/90 p-4 shadow-sm">
        <div className="p-2 rounded-lg bg-reude-orange-light text-reude-orange shrink-0">
          <Lock className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-reude-charcoal">
            Department Module Isolation
          </p>
          <p className="text-xs text-gray-500">
            Each Employee or Intern is strictly scoped to their assigned department portal and Internal Communications.
          </p>
        </div>
      </div>

      {error ? (
        <ErrorAlert
          title="Team Management Error"
          message={error}
          onDismiss={() => setError('')}
        />
      ) : null}

      {successMsg ? (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-reude-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" label="Loading team members..." />
        </div>
      ) : employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Employees or Interns Provisioned"
          description="Use 'Add Employee' or 'Add Intern' above to create your first team account."
        />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Member</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {employees.map((emp) => {
                  const primary =
                    emp.memberships?.find((m) => m.is_primary) ||
                    emp.memberships?.[0];
                  const active =
                    emp.is_active !== undefined
                      ? Boolean(emp.is_active)
                      : emp.employment_status === 'ACTIVE';
                  const deptCode =
                    primary?.department_code || emp.department_code || 'UNASSIGNED';
                  const deptMeta = DEPARTMENT_OPTIONS.find((d) => d.code === deptCode);
                  const name =
                    emp.full_name ||
                    [emp.first_name, emp.last_name].filter(Boolean).join(' ') ||
                    emp.email;
                  return (
                    <tr key={emp.id} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-reude-charcoal">{name}</p>
                        <p className="text-xs text-gray-500">
                          {emp.email} • <span className="font-mono">{emp.employee_code}</span>
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={emp.employment_type === 'INTERN' ? 'Intern' : 'Employee'}
                          variant={emp.employment_type === 'INTERN' ? 'warning' : 'brand'}
                          showDot={false}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-0.5 items-start">
                          <StatusBadge label={deptCode} variant="info" />
                          {deptMeta ? (
                            <span className="text-[11px] text-gray-400">
                              {deptMeta.portal}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-700">
                        {primary?.role_name || emp.job_title || 'Member'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={active ? 'Active' : 'Inactive'}
                          variant={active ? 'success' : 'error'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditModalEmp(emp);
                              setEditDeptRole({
                                department_code: deptCode !== 'UNASSIGNED' ? deptCode : 'SALES_MARKETING',
                                role_code: primary?.role_code || 'DEPT_EMPLOYEE',
                              });
                            }}
                            title="Change Department / Role"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Dept/Role
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetModalEmp(emp);
                              setResetPasswordVal('');
                            }}
                            title="Reset Password"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-amber-700 hover:bg-amber-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset PW
                          </button>
                          {deptCode !== 'UNASSIGNED' ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeMembership(emp, deptCode)}
                              title="Revoke Department Membership"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-orange-700 hover:bg-orange-50"
                            >
                              <ShieldOff className="h-3.5 w-3.5" />
                              Revoke
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleViewActivity(emp)}
                            title="View Employee Activity"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-blue-700 hover:bg-blue-50"
                          >
                            <Activity className="h-3.5 w-3.5" />
                            Activity
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(emp)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                              active
                                ? 'text-reude-error hover:bg-red-50'
                                : 'text-reude-success hover:bg-green-50'
                            }`}
                          >
                            {active ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Employee / Add Intern Modal */}
      {showCreateModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-reude-charcoal">
                {formState.employment_type === 'INTERN'
                  ? 'Add Intern Account'
                  : 'Add Employee Account'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.first_name}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, first_name: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.last_name}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, last_name: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Code (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generated"
                    value={formState.employee_code}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, employee_code: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Job Title
                  </label>
                  <input
                    type="text"
                    value={formState.job_title}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, job_title: e.target.value }))
                    }
                    placeholder="e.g. Sales Analyst"
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={formState.email}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, email: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Temporary Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={formState.password}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, password: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Account Type
                  </label>
                  <select
                    value={formState.employment_type}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        employment_type: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="INTERN">Intern</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Department
                  </label>
                  <select
                    value={formState.department_code}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, department_code: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  >
                    {DEPARTMENT_OPTIONS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Role
                </label>
                <select
                  required
                  value={formState.role_code}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, role_code: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                >
                  {availableRoles.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold disabled:opacity-60"
                >
                  {submitting ? 'Provisioning...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Reset Password Modal */}
      {resetModalEmp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-reude-charcoal">Reset Password</h2>
              <button type="button" onClick={() => setResetModalEmp(null)} className="p-1 text-gray-400 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Set a temporary password for <strong>{resetModalEmp.email}</strong>. Active sessions will be revoked and they will be required to change it on next login.
            </p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <input
                type="password"
                required
                minLength={8}
                placeholder="New temporary password (min 8 chars)"
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetModalEmp(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-reude-orange text-white text-sm font-semibold">Reset Password</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Change Department / Role Modal */}
      {editModalEmp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-reude-charcoal">Change Department & Role</h2>
              <button type="button" onClick={() => setEditModalEmp(null)} className="p-1 text-gray-400 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Updating <strong>{editModalEmp.email}</strong>
            </p>
            <form onSubmit={handleUpdateDeptRole} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Department</label>
                <select
                  value={editDeptRole.department_code}
                  onChange={(e) => setEditDeptRole((s) => ({ ...s, department_code: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <option key={d.code} value={d.code}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Role</label>
                <select
                  value={editDeptRole.role_code}
                  onChange={(e) => setEditDeptRole((s) => ({ ...s, role_code: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  {availableRoles.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditModalEmp(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-reude-orange text-white text-sm font-semibold">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Employee Activity Modal */}
      {activityModalEmp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-2xl w-full p-6 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-reude-charcoal">
                Activity Log — {activityModalEmp.email}
              </h2>
              <button type="button" onClick={() => setActivityModalEmp(null)} className="p-1 text-gray-400 hover:bg-gray-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {activityLoading ? (
                <div className="py-10 flex justify-center"><LoadingSpinner size="md" /></div>
              ) : activityLogs.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No recent activity recorded for this employee.</p>
              ) : (
                <table className="min-w-full text-xs divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-gray-500">Action</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-500">Path</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-500">Status</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-500">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {activityLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-medium text-reude-charcoal">{log.action}</td>
                        <td className="px-3 py-2 text-gray-500">{log.path}</td>
                        <td className="px-3 py-2">{log.status_code}</td>
                        <td className="px-3 py-2 text-gray-500">{new Date(log.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
