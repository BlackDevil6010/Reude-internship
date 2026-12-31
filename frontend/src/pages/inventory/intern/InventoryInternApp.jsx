import React, { useState, useEffect, useCallback } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import { store } from './redux/store.js';
import { ThemeProvider } from './context/ThemeContext.jsx';
import {
  fetchProducts,
  fetchCategories,
  fetchDashboardSummary,
} from './redux/slices/productsSlice.js';
import { fetchMovements } from './redux/slices/inventory.js';
import { fetchInvoices } from './redux/slices/invoicesSlice.js';
import { fetchHistory } from './redux/slices/historySlice.js';
import { fetchSettings } from './redux/slices/settingsSlice.js';
import { syncPlanningFromServer } from './redux/slices/planningSlice.js';

// Core UI Layout Components
import Sidebar from './components/Sidebar.jsx';
import TopHeader from './components/TopHeader.jsx';
import MinimalFooter from './components/MinimalFooter.jsx';

// Dedicated Module Pages
import DashboardPage from './pages/DashboardPage.jsx';
import InventoryItemsPage from './pages/InventoryItemsPage.jsx';
import StockPlanningPage from './pages/StockPlanningPage.jsx';
import SalesConnectPage from './pages/SalesConnectPage.jsx';
import ProjectConnectPage from './pages/ProjectConnectPage.jsx';
import TeamHubPage from './pages/TeamHubPage.jsx';
import CategoriesPage from './pages/CategoriesPage.jsx';
import InvoicesPage from './pages/InvoicesPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

// Quick Modals
import AddProductModal from './components/AddProductModal.jsx';
import CreateInvoiceModal from './components/CreateInvoiceModal.jsx';

const VALID_SECTIONS = [
  'dashboard',
  'inventory',
  'planning',
  'sales-connect',
  'project-connect',
  'team-hub',
  'categories',
  'invoices',
  'history',
  'settings'
];

function mapLegacySection(sectionId) {
  let target = (sectionId || '').toLowerCase();
  if (target === 'overview' || target === '') target = 'dashboard';
  if (target === 'items' || target === 'products') target = 'inventory';
  if (target === 'ledger' || target === 'movements') target = 'history';
  if (target === 'demand' || target === 'daily' || target === 'weekly' || target === 'projects') target = 'planning';
  if (target === 'alerts' || target === 'reports') target = 'dashboard';
  if (target === 'suppliers' || target === 'procurement') target = 'planning';
  return VALID_SECTIONS.includes(target) ? target : 'dashboard';
}

function InventoryInternContent() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeSection, setActiveSection] = useState('dashboard');
  const [historyStack, setHistoryStack] = useState(['dashboard']);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [isQuickAddProductOpen, setIsQuickAddProductOpen] = useState(false);
  const [isQuickCreateInvoiceOpen, setIsQuickCreateInvoiceOpen] = useState(false);

  useEffect(() => {
    dispatch(fetchProducts());
    dispatch(fetchCategories());
    dispatch(fetchDashboardSummary());
    dispatch(fetchMovements());
    dispatch(fetchInvoices());
    dispatch(fetchHistory());
    dispatch(fetchSettings());
    dispatch(syncPlanningFromServer());
  }, [dispatch]);

  const handleNavigate = useCallback((sectionId) => {
    const target = mapLegacySection(sectionId);
    setIsMobileSidebarOpen(false);
    if (target === activeSection) return;

    setActiveSection(target);
    setHistoryStack(prev => {
      const truncated = prev.slice(0, historyIndex + 1);
      return [...truncated, target];
    });
    setHistoryIndex(prev => prev + 1);

    try {
      window.location.hash = target;
    } catch {
      // Ignore in restricted environments
    }
  }, [activeSection, historyIndex]);

  // Sync section from URL subpath (/inventory/<section>) or hash (#<section>)
  useEffect(() => {
    const parseLocation = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (hash) {
        setActiveSection(mapLegacySection(hash));
        return;
      }
      const subPath = location.pathname.replace(/^\/inventory\/?/, '').split('/')[0];
      if (subPath) {
        setActiveSection(mapLegacySection(subPath));
      }
    };

    parseLocation();
    window.addEventListener('hashchange', parseLocation);
    return () => window.removeEventListener('hashchange', parseLocation);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] flex font-sans text-slate-800 dark:text-slate-100 transition-colors">
      {/* 1. Responsive Left Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(prev => !prev)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* 2. Main Application Flow (Header + Content + Footer) */}
      <div className="flex-1 flex flex-col min-w-0 transition-all">
        <TopHeader
          activeSection={activeSection}
          onNavigate={handleNavigate}
          onOpenMobile={() => setIsMobileSidebarOpen(true)}
          onQuickAddProduct={() => setIsQuickAddProductOpen(true)}
          onQuickCreateInvoice={() => setIsQuickCreateInvoiceOpen(true)}
          onChangePassword={() => navigate('/change-password')}
        />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 transition-all duration-150">
          {activeSection === 'dashboard' && (
            <DashboardPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'inventory' && (
            <InventoryItemsPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'planning' && (
            <StockPlanningPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'sales-connect' && (
            <SalesConnectPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'project-connect' && (
            <ProjectConnectPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'team-hub' && (
            <TeamHubPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'categories' && (
            <CategoriesPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'invoices' && (
            <InvoicesPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'history' && (
            <HistoryPage onNavigate={handleNavigate} />
          )}
          {activeSection === 'settings' && (
            <SettingsPage onNavigate={handleNavigate} />
          )}
        </main>

        <MinimalFooter />
      </div>

      {/* Quick Global Action Modals */}
      {isQuickAddProductOpen && (
        <AddProductModal
          isOpen={isQuickAddProductOpen}
          onClose={() => setIsQuickAddProductOpen(false)}
        />
      )}

      {isQuickCreateInvoiceOpen && (
        <CreateInvoiceModal
          isOpen={isQuickCreateInvoiceOpen}
          onClose={() => setIsQuickCreateInvoiceOpen(false)}
        />
      )}
    </div>
  );
}

export default function InventoryInternApp() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <InventoryInternContent />
      </ThemeProvider>
    </Provider>
  );
}
