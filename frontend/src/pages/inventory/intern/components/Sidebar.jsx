import React from 'react';
import { useSelector } from 'react-redux';
import ReudeLogo from './ReudeLogo.jsx';
import {
  LayoutDashboard,
  Package,
  TrendingUp,
  ShoppingCart,
  FolderKanban,
  Users,
  Layers,
  Receipt,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  X,
  ExternalLink
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Package, badgeKey: 'products' },
  { id: 'planning', label: 'Stock Reports', icon: TrendingUp },
  { id: 'categories', label: 'Categories', icon: Layers },
  { id: 'invoices', label: 'Invoices', icon: Receipt, badgeKey: 'invoices' }
];

const CONNECT_ITEMS = [
  { id: 'sales-connect', label: 'Sales Team', icon: ShoppingCart, badgeKey: 'sales' },
  { id: 'project-connect', label: 'Project Team', icon: FolderKanban, badgeKey: 'projects' },
  { id: 'team-hub', label: '3-Team Hub', icon: Users, badgeKey: 'messages' }
];

const SYSTEM_ITEMS = [
  { id: 'history', label: 'Audit Log', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function Sidebar({
  activeSection,
  onNavigate,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile
}) {
  const products = useSelector(state => state.products.items || []);
  const categories = useSelector(state => state.products.categories || []);
  const invoices = useSelector(state => state.invoices.items || []);
  const salesOrders = useSelector(state => state.planning?.salesOrders || []);
  const projectRequests = useSelector(state => state.planning?.projectRequests || []);
  const teamMessages = useSelector(state => state.planning?.teamMessages || []);
  const lowStockCount = products.filter(p => Number(p.stock || p.quantity) <= Number(p.reorderLevel)).length;
  const pendingInvoicesCount = invoices.filter(inv => inv.status === 'Pending').length;
  const activeSalesCount = salesOrders.filter(o => o.status === 'PENDING' || o.status === 'RESERVED').length;
  const activeProjectCount = projectRequests.filter(r => r.status === 'PENDING' || r.status === 'RESERVED').length;
  const openMessagesCount = teamMessages.filter(m => m.status === 'OPEN').length;
  const activeDemandCount = activeSalesCount + activeProjectCount;

  const getBadge = (key) => {
    if (key === 'products') return products.length > 0 ? products.length : null;
    if (key === 'demand') return activeDemandCount > 0 ? `${activeDemandCount} req` : null;
    if (key === 'sales') return activeSalesCount > 0 ? activeSalesCount : null;
    if (key === 'projects') return activeProjectCount > 0 ? activeProjectCount : null;
    if (key === 'messages') return openMessagesCount > 0 ? openMessagesCount : null;
    if (key === 'categories') return categories.length > 0 ? categories.length : null;
    if (key === 'invoices') return pendingInvoicesCount > 0 ? `${pendingInvoicesCount} due` : (invoices.length > 0 ? invoices.length : null);
    return null;
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-colors select-none">
      
      {/* Sidebar Header: 100% Authentic REUDE Logo */}
      <div className={`h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800 ${isCollapsed ? 'justify-center px-2' : ''}`}>
        <div
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2 cursor-pointer overflow-hidden py-1"
          title="REUDE Technologies"
        >
          <ReudeLogo isIconOnly={isCollapsed} size={isCollapsed ? 'small' : 'default'} />
        </div>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close Sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {[
          { heading: 'Inventory', items: NAV_ITEMS },
          { heading: 'Team Connect', items: CONNECT_ITEMS },
          { heading: 'System', items: SYSTEM_ITEMS }
        ].map((group) => (
          <div key={group.heading} className="space-y-1">
            {!isCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">
                {group.heading}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const badge = getBadge(item.badgeKey);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer group ${
                    isActive
                      ? 'bg-[#FF6A00] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  } ${isCollapsed ? 'justify-center px-2' : ''}`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200'
                  }`} />

                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between min-w-0">
                      <span className="truncate">{item.label}</span>
                      {badge !== null && (
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : item.badgeKey === 'messages'
                              ? 'bg-orange-100 dark:bg-orange-950/80 text-[#FF6A00]'
                              : item.badgeKey === 'invoices' && pendingInvoicesCount > 0
                              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar Footer: System Status */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        {!isCollapsed ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Real-Time Engine</span>
              </span>
              <a
                href="https://reude.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-[#FF6A00] flex items-center gap-1"
                title="Visit Official reude.in Website"
              >
                <span>reude.in</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Collapse Sidebar</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-full flex items-center justify-center p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Expand Sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 z-30 ${
          isCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="fixed top-0 bottom-0 left-0 w-inherit">
          {navContent}
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="md:hidden fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Mobile Slide-Over Drawer */}
      <div
        className={`md:hidden fixed top-0 bottom-0 left-0 z-50 w-72 max-w-[85vw] transform transition-transform duration-200 ease-in-out ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {navContent}
      </div>
    </>
  );
}
