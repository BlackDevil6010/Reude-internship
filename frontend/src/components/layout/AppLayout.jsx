import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  TrendingUp,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DEPARTMENT_CODES, useAuth } from '../../context/AuthContext';
import StatusBadge from '../common/StatusBadge';

const NAVIGATION_ITEMS = [
  {
    name: 'Company Overview',
    path: '/admin/overview',
    icon: LayoutDashboard,
    superAdminOnly: true,
  },
  {
    name: 'Employees & Interns',
    path: '/admin/team',
    icon: Users,
    superAdminOnly: true,
  },
  {
    name: 'Growth Intelligence',
    path: '/admin/intelligence',
    icon: Lightbulb,
    superAdminOnly: true,
  },
  {
    name: 'Sales & Marketing',
    path: '/sales',
    icon: TrendingUp,
    departments: [DEPARTMENT_CODES.SALES_MARKETING],
  },
  {
    name: 'Finance',
    path: '/finance',
    icon: Wallet,
    departments: [DEPARTMENT_CODES.FINANCE],
  },
  {
    name: 'Projects',
    path: '/projects',
    icon: FolderKanban,
    departments: [DEPARTMENT_CODES.PROJECTS],
  },
  {
    name: 'Inventory',
    path: '/inventory',
    icon: Package,
    departments: [DEPARTMENT_CODES.INVENTORY],
  },
  {
    name: 'Communications',
    path: '/communications',
    icon: MessageSquare,
    allUsers: true,
  },
];

const BREADCRUMB_LABELS = {
  admin: 'Admin',
  overview: 'Company Overview',
  team: 'Employees & Interns',
  intelligence: 'Growth Intelligence',
  sales: 'Sales & Marketing',
  'project-connect': 'Project Connect',
  finance: 'Finance Portal',
  projects: 'Project Management',
  inventory: 'Inventory Management',
  communications: 'Communications',
};

export default function AppLayout({ children }) {
  const { user, isSuperAdmin, userDepartments, canAccessPortal, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await api.get('/notifications/');
      const items = Array.isArray(res.data)
        ? res.data
        : res.data?.results || res.data?.notifications || [];
      setNotifications(items);
      if (typeof res.data?.unread_count === 'number') {
        setUnreadCount(res.data.unread_count);
      } else {
        setUnreadCount(items.filter((n) => !n.is_read && !n.read).length);
      }
    } catch {
      // Keep existing state if notifications API is unreachable
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const visibleNavItems = NAVIGATION_ITEMS.filter(
    (item) =>
      item.allUsers ||
      canAccessPortal({
        superAdminOnly: item.superAdminOnly,
        departments: item.departments || [],
      })
  );

  const pathSegments = location.pathname.split('/').filter(Boolean);
  const breadcrumbs = pathSegments.map((segment, index) => ({
    label:
      BREADCRUMB_LABELS[segment] ||
      segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' '),
    path: `/${pathSegments.slice(0, index + 1).join('/')}`,
    isLast: index === pathSegments.length - 1,
  }));

  const displayName =
    user?.full_name ||
    [user?.first_name, user?.last_name].filter(Boolean).join(' ') ||
    user?.email ||
    'REUDE User';

  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const markOneRead = async (notifId) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, is_read: true, read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await api.post(`/notifications/${notifId}/read/`);
    } catch {
      fetchNotifications();
    }
  };

  const markAllRead = async () => {
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, is_read: true, read: true }))
    );
    setUnreadCount(0);
    try {
      await api.post('/notifications/mark-all-read/');
    } catch {
      // Fallback: mark individual unread items if bulk endpoint differs
      const unread = notifications.filter((n) => !n.is_read && !n.read);
      await Promise.allSettled(
        unread.map((n) => api.post(`/notifications/${n.id}/read/`))
      );
    }
  };

  const isDepartmentRoute = ['/sales', '/finance', '/projects', '/inventory'].some(
    (prefix) =>
      location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
  );
  const showOversightBanner = isSuperAdmin && isDepartmentRoute;

  const adminNavItems = visibleNavItems.filter((item) => item.superAdminOnly);
  const deptNavItems = visibleNavItems.filter(
    (item) => !item.superAdminOnly && !item.allUsers
  );
  const sharedNavItems = visibleNavItems.filter((item) => item.allUsers);

  const renderNavItem = (item, isMobile) => {
    const Icon = item.icon;
    const isGroupActive =
      location.pathname === item.path ||
      location.pathname.startsWith(`${item.path}/`);
    return (
      <div key={item.path} className="space-y-1">
        <NavLink
          to={item.path}
          end={Boolean(item.children)}
          title={sidebarCollapsed && !isMobile ? item.name : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              isActive || (item.children && isGroupActive && location.pathname === item.path)
                ? 'bg-reude-orange text-white shadow-sm'
                : isGroupActive
                  ? 'bg-gray-700/80 text-white'
                  : 'text-gray-300 hover:bg-gray-700/70 hover:text-white'
            }`
          }
        >
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {(!sidebarCollapsed || isMobile) && (
            <span className="flex-1 truncate">{item.name}</span>
          )}
          {(!sidebarCollapsed || isMobile) && item.badge ? (
            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-black/25 text-white">
              {item.badge}
            </span>
          ) : null}
        </NavLink>

        {(!sidebarCollapsed || isMobile) && item.children && isGroupActive ? (
          <div className="ml-8 space-y-0.5 border-l border-gray-700 pl-3">
            {item.children.map((sub) => (
              <NavLink
                key={sub.path}
                to={sub.path}
                end
                className={({ isActive }) =>
                  `block px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-reude-orange bg-black/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-700/50'
                  }`
                }
              >
                {sub.name}
              </NavLink>
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex h-full flex-col bg-reude-charcoal text-white">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between gap-2 px-3 bg-white border-b border-gray-200">
        <Link
          to={visibleNavItems[0]?.path || '/'}
          className={`flex items-center min-w-0 ${
            sidebarCollapsed && !isMobile ? 'justify-center flex-1' : 'flex-1'
          }`}
        >
          <img
            src="/logo.png"
            alt="REUDE TECHNOLOGIES"
            className={
              sidebarCollapsed && !isMobile
                ? 'h-8 w-8 object-contain'
                : 'h-9 w-auto max-w-[165px] object-contain'
            }
          />
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-reude-charcoal shrink-0"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-reude-charcoal shrink-0"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {adminNavItems.length > 0 ? (
          <div className="space-y-1">
            {(!sidebarCollapsed || isMobile) && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-reude-orange">
                Admin Management
              </p>
            )}
            {adminNavItems.map((item) => renderNavItem(item, isMobile))}
          </div>
        ) : null}

        {deptNavItems.length > 0 ? (
          <div className="space-y-1">
            {(!sidebarCollapsed || isMobile) && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                {isSuperAdmin ? 'Department Oversight (Read-Only)' : 'Portals'}
              </p>
            )}
            {deptNavItems.map((item) => renderNavItem(item, isMobile))}
          </div>
        ) : null}

        {sharedNavItems.length > 0 ? (
          <div className="space-y-1 pt-2 border-t border-gray-700/60">
            {(!sidebarCollapsed || isMobile) && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Workspace
              </p>
            )}
            {sharedNavItems.map((item) => renderNavItem(item, isMobile))}
          </div>
        ) : null}
      </nav>

      {/* Sidebar Footer */}
      {(!sidebarCollapsed || isMobile) && (
        <div className="p-4 border-t border-gray-700/70 text-xs text-gray-400">
          <p className="font-semibold text-gray-200 truncate">Reude Technologies</p>
          <p className="mt-0.5 text-[11px] text-gray-400">Enterprise Portal</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-reude-bg">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-xs flex-1 flex flex-col z-10">
            <SidebarContent isMobile />
          </div>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white/95 backdrop-blur border-b border-gray-200/90 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Dynamic Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-gray-400 hidden sm:inline">
                Reude Technologies
              </span>
              {breadcrumbs.map((crumb) => (
                <div key={crumb.path} className="flex items-center gap-2 min-w-0">
                  <span className="text-gray-300 hidden sm:inline">/</span>
                  {crumb.isLast ? (
                    <span className="font-semibold text-reude-charcoal truncate">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      to={crumb.path}
                      className="text-gray-500 hover:text-reude-orange truncate"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </div>
              ))}
            </nav>
          </div>

          {/* Right Controls: Notifications & Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notificationsOpen;
                  setNotificationsOpen(next);
                  if (next) fetchNotifications();
                }}
                className="relative p-2 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-reude-charcoal transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-reude-orange text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </button>

              {notificationsOpen ? (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-40">
                  <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between">
                    <span className="text-sm font-semibold text-reude-charcoal">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-medium text-reude-orange hover:text-reude-orange-dark"
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                    {notifLoading && notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-gray-400">
                        Loading notifications...
                      </p>
                    ) : notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-gray-400">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => {
                        const isRead = Boolean(n.is_read ?? n.read);
                        const body = n.message || n.detail || n.body || '';
                        const timestamp = n.created_at
                          ? new Date(n.created_at).toLocaleString()
                          : n.time || '';
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => !isRead && markOneRead(n.id)}
                            className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-gray-50 ${
                              isRead ? 'bg-white' : 'bg-reude-orange-light/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium text-reude-charcoal truncate">
                                {n.title || 'Notification'}
                              </p>
                              {!isRead ? (
                                <span className="h-2 w-2 rounded-full bg-reude-orange shrink-0" />
                              ) : null}
                            </div>
                            {body ? (
                              <p className="mt-0.5 text-xs text-gray-600 line-clamp-2">
                                {body}
                              </p>
                            ) : null}
                            {timestamp ? (
                              <p className="mt-1 text-[11px] text-gray-400">
                                {timestamp}
                              </p>
                            ) : null}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* User Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="h-8 w-8 rounded-full bg-reude-orange text-white flex items-center justify-center text-xs font-bold">
                  {initials || <User className="h-4 w-4" />}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-reude-charcoal leading-tight">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-gray-500 leading-tight">
                    {isSuperAdmin
                      ? 'Admin'
                      : userDepartments.join(', ') || 'Team Member'}
                  </p>
                </div>
              </button>

              {profileOpen ? (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-40">
                  <div className="px-4 py-3 border-b border-gray-100">
                    <p className="text-sm font-semibold text-reude-charcoal truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                    {user?.employee_code || user?.job_title ? (
                      <p className="text-[11px] text-gray-500 mt-1">
                        {[user.employee_code, user.job_title].filter(Boolean).join(' • ')}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {isSuperAdmin ? (
                        <StatusBadge label="Super Admin" variant="brand" />
                      ) : (
                        (user?.departments || []).map((d) => (
                          <StatusBadge
                            key={d.code || d}
                            label={d.role_name ? `${d.name || d.code} (${d.role_name})` : (d.code || d)}
                            variant="info"
                          />
                        ))
                      )}
                    </div>
                  </div>
                  <Link
                    to="/change-password"
                    onClick={() => setProfileOpen(false)}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <User className="h-4 w-4" />
                    Change Password
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-reude-error hover:bg-red-50 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {showOversightBanner ? (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900">
              <div className="flex items-center gap-2.5">
                <Eye className="h-4 w-4 text-reude-warning shrink-0" />
                <span>
                  <strong className="font-semibold">Oversight Mode (Read-Only):</strong>{' '}
                  Admin can monitor department operations but cannot create, edit, or delete department records.
                </span>
              </div>
              <StatusBadge label="Read-Only" variant="warning" />
            </div>
          ) : null}
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
