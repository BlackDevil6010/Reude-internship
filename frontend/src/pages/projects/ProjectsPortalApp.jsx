import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  Flag,
  FolderKanban,
  GanttChartSquare,
  Handshake,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  PackagePlus,
  RefreshCw,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import AnalyticsTab from './AnalyticsTab';
import ClientRequestsTab from './ClientRequestsTab';
import MaterialRequestsTab from './MaterialRequestsTab';
import MilestonesTab from './MilestonesTab';
import OverviewTab from './OverviewTab';
import ProjectDetailView from './ProjectDetailView';
import ProjectsBoardTab from './ProjectsBoardTab';
import ReportsTab from './ReportsTab';
import RequirementsCommentsTab from './RequirementsCommentsTab';
import SalesConnectTab from './SalesConnectTab';
import TasksBoardTab from './TasksBoardTab';
import TeamWorkloadTab from './TeamWorkloadTab';
import TimelineGanttTab from './TimelineGanttTab';

const NAV_ITEMS = [
  { to: '/projects', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projects/requests', label: 'Requests', icon: Inbox },
  { to: '/projects/board', label: 'Projects', icon: FolderKanban },
  { to: '/projects/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/projects/requirements', label: 'Requirements', icon: ListChecks },
  { to: '/projects/workload', label: 'Team Workload', icon: Users },
  { to: '/projects/timeline', label: 'Timeline', icon: GanttChartSquare },
  { to: '/projects/milestones', label: 'Milestones', icon: Flag },
  { to: '/projects/material-requests', label: 'Material Requests', icon: PackagePlus },
  { to: '/projects/sales-connect', label: 'Sales Connect', icon: Handshake },
  { to: '/projects/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/projects/reports', label: 'Reports', icon: FileBarChart2 },
];

export default function ProjectsPortalApp() {
  const { user, isSuperAdmin, userDepartments, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncError, setSyncError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const checkHealth = useCallback(async () => {
    setApiStatus('checking');
    setSyncError('');
    try {
      await api.get('/projects/dashboard/');
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setApiStatus('degraded');
      setSyncError(err?.message || 'Unable to sync with Projects API.');
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleRefresh = () => {
    setRefreshKey((k) => k + 1);
    checkHealth();
  };

  const handleDataChanged = () => {
    setLastSyncedAt(new Date().toLocaleTimeString());
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const activeNav = useMemo(() => {
    if (location.pathname.startsWith('/projects/detail/')) {
      return { label: 'Project Details' };
    }
    const exact = NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    );
    return exact || NAV_ITEMS[0];
  }, [location.pathname]);

  const matchingNavItems = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(q));
  }, [globalSearch]);

  const roleLabel = isSuperAdmin
    ? 'Super Admin'
    : userDepartments?.[0] || 'PROJECTS';

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#0B1426] via-[#0F1B33] to-[#0B1426] text-slate-200 select-none">
      {/* Logo Header */}
      <div
        className={`h-16 flex items-center justify-between px-4 border-b border-white/10 ${
          sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          title="REUDE ProjectFlow"
        >
          {sidebarCollapsed && !isMobile ? (
            <img
              src="/assets/reude-icon.svg"
              alt="REUDE"
              className="h-8 w-8 object-contain"
            />
          ) : (
            <div className="flex flex-col">
              <img
                src="/assets/reude-logo-white.png"
                alt="REUDE Technologies"
                className="h-7 w-auto object-contain"
              />
              <span className="text-[10px] font-bold tracking-widest uppercase text-[#FF6F03] mt-0.5">
                ProjectFlow
              </span>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Projects portal navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {!sidebarCollapsed || isMobile ? (
          <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
        ) : null}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              title={sidebarCollapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#FF6F03] text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                } ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''}`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate">{item.label}</span>
              )}
            </NavLink>
          );
        })}

        <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
          {!sidebarCollapsed || isMobile ? (
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Platform
            </div>
          ) : null}
          <NavLink
            to="/communications"
            title={sidebarCollapsed && !isMobile ? 'Communications' : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-[#FF6F03] text-white shadow-md shadow-orange-500/20'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              } ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''}`
            }
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            {(!sidebarCollapsed || isMobile) && (
              <span className="truncate">Communications</span>
            )}
          </NavLink>
          {isSuperAdmin ? (
            <NavLink
              to="/admin/overview"
              title={sidebarCollapsed && !isMobile ? 'Back to Admin' : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#FF6F03] text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                } ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''}`
              }
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate">Back to Admin</span>
              )}
            </NavLink>
          ) : null}
        </div>
      </nav>

      {/* Sidebar Footer: API Status */}
      <div className="p-3 border-t border-white/10">
        {!sidebarCollapsed || isMobile ? (
          <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <span
                  className={`w-2 h-2 rounded-full ${
                    apiStatus === 'online'
                      ? 'bg-emerald-400'
                      : apiStatus === 'checking'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-red-400'
                  }`}
                />
                API {apiStatus === 'online' ? 'Connected' : apiStatus === 'checking' ? 'Syncing' : 'Degraded'}
              </span>
              <button
                type="button"
                onClick={handleRefresh}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                title="Refresh portal data"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            {lastSyncedAt ? (
              <div className="text-[10px] text-slate-400 mt-1">Synced {lastSyncedAt}</div>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleRefresh}
            className="w-full flex justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Refresh portal data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Dark-Navy Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-60'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10 shadow-2xl">
            <SidebarContent isMobile />
          </div>
        </div>
      ) : null}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Search / User / Logout Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open Projects navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 hidden sm:block">
                REUDE / Projects Portal
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          {/* Search + User + Logout */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="relative hidden sm:block w-56 lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                placeholder="Jump to section..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
              {searchFocused && matchingNavItems.length > 0 ? (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-30">
                  {matchingNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onMouseDown={() => {
                          navigate(item.to);
                          setGlobalSearch('');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-orange-50 hover:text-reude-orange text-left cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-orange-100 text-reude-orange flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div className="leading-tight text-left">
                <div className="text-xs font-semibold text-slate-900 truncate max-w-[150px]">
                  {user?.full_name || user?.email || 'Projects User'}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {roleLabel}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {syncError ? (
          <div className="mx-4 sm:mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            {syncError}
          </div>
        ) : null}

        {/* Active View */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <Routes>
            <Route index element={<OverviewTab refreshKey={refreshKey} />} />
            <Route
              path="requests"
              element={<ClientRequestsTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />}
            />
            <Route
              path="board"
              element={<ProjectsBoardTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />}
            />
            <Route
              path="tasks"
              element={<TasksBoardTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />}
            />
            <Route
              path="requirements"
              element={
                <RequirementsCommentsTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />
              }
            />
            <Route path="workload" element={<TeamWorkloadTab refreshKey={refreshKey} />} />
            <Route
              path="timeline"
              element={<TimelineGanttTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />}
            />
            <Route
              path="milestones"
              element={<MilestonesTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />}
            />
            <Route
              path="material-requests"
              element={
                <MaterialRequestsTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />
              }
            />
            <Route
              path="sales-connect"
              element={
                <SalesConnectTab refreshKey={refreshKey} onDataChanged={handleDataChanged} />
              }
            />
            <Route path="analytics" element={<AnalyticsTab refreshKey={refreshKey} />} />
            <Route path="reports" element={<ReportsTab refreshKey={refreshKey} />} />
            <Route path="detail/:id" element={<ProjectDetailView />} />
            <Route path="*" element={<Navigate to="/projects" replace />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
