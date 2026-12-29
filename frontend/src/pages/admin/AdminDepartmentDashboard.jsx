import SalesOverviewTab from '../sales/SalesOverviewTab';
import OverviewTab from '../projects/OverviewTab';
import InventoryDashboardPage from '../inventory/InventoryDashboardPage';
import { FinanceDashboardPage } from '../finance';
import { PortalHeader } from '../../components/common';
import { useAuth } from '../../context/AuthContext';

export default function AdminDepartmentDashboard({ department }) {
  const { user } = useAuth();

  if (department === 'sales') {
    return (
      <div className="space-y-6">
        <PortalHeader
          title="Sales & Marketing Dashboard"
          subtitle={`Read-only executive oversight — ${user?.email || ''}`}
          badgeLabel="SALES_MARKETING"
          apiStatus="online"
        />
        <SalesOverviewTab readOnly />
      </div>
    );
  }

  if (department === 'projects') {
    return (
      <div className="space-y-6">
        <PortalHeader
          title="Project Management Dashboard"
          subtitle={`Read-only executive oversight — ${user?.email || ''}`}
          badgeLabel="PROJECTS"
          apiStatus="online"
        />
        <OverviewTab readOnly />
      </div>
    );
  }

  if (department === 'inventory') {
    return <InventoryDashboardPage readOnly />;
  }

  return <FinanceDashboardPage />;
}
