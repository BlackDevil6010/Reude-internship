import { Link, useNavigate } from 'react-router-dom';
import { Building2, KeyRound, LogOut, ShieldCheck, User } from 'lucide-react';
import { StatusBadge } from '../../components/common';
import { useAuth } from '../../context/AuthContext';

export default function SalesSettingsTab() {
  const { user, userDepartments, isSuperAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const memberships = Array.isArray(user?.memberships)
    ? user.memberships
    : Array.isArray(user?.departments)
      ? user.departments
      : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Portal Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          View your Reude OS account profile, department memberships, and security options.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Profile Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-reude-orange flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Account Profile</h3>
              <p className="text-xs text-slate-500">Authenticated Reude OS user</p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Full Name</span>
              <span className="font-semibold text-slate-900">
                {user?.full_name ||
                  [user?.first_name, user?.last_name].filter(Boolean).join(' ') ||
                  '—'}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Email</span>
              <span className="font-semibold text-slate-900">{user?.email || '—'}</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Employee Code</span>
              <span className="font-semibold text-slate-900">
                {user?.employee_profile?.employee_code || user?.employee_code || '—'}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Job Title</span>
              <span className="font-semibold text-slate-900">
                {user?.employee_profile?.job_title || user?.job_title || 'Sales & Marketing'}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Account Status</span>
              <StatusBadge
                label={user?.is_active !== false ? 'Active' : 'Inactive'}
                variant={user?.is_active !== false ? 'success' : 'neutral'}
              />
            </div>
          </div>
        </div>

        {/* Department Memberships Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Department Memberships</h3>
              <p className="text-xs text-slate-500">Assigned portals and access roles</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {isSuperAdmin ? (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-reude-orange-dark">
                  Super Administrator (All Portals)
                </span>
                <StatusBadge label="SUPER_ADMIN" variant="brand" />
              </div>
            ) : null}

            {memberships.length > 0 ? (
              memberships.map((m, idx) => {
                const code =
                  typeof m === 'string'
                    ? m
                    : m.department_code || m.department?.code || m.code || 'DEPT';
                const role =
                  typeof m === 'object' ? m.role_code || m.role?.code || m.role : '';
                return (
                  <div
                    key={`${code}-${idx}`}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{code}</div>
                      {role ? (
                        <div className="text-[11px] text-slate-500">Role: {role}</div>
                      ) : null}
                    </div>
                    <StatusBadge label="Member" variant="success" />
                  </div>
                );
              })
            ) : userDepartments?.length > 0 ? (
              userDepartments.map((dept) => (
                <div
                  key={dept}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-slate-900">{dept}</span>
                  <StatusBadge label="Active" variant="success" />
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">No department memberships listed.</p>
            )}
          </div>
        </div>
      </div>

      {/* Security Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Security &amp; Session</h3>
            <p className="text-xs text-slate-500">
              Update your account password or sign out of your current session.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/change-password"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-reude-orange hover:text-reude-orange transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
