// REUDE Technologies - 100% Real-Time Dynamic Inventory System
// ZERO sample data. All records are created dynamically in real-time by the user.

const PURGE_FLAG_KEY = 'reude_realtime_dynamic_only_v4';

export const purgeAllSampleData = () => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (localStorage.getItem(PURGE_FLAG_KEY) !== 'true') {
        localStorage.removeItem('reude_erp_products');
        localStorage.removeItem('reude_erp_categories');
        localStorage.removeItem('reude_erp_projects');
        localStorage.removeItem('reude_erp_invoices');
        localStorage.removeItem('reude_erp_history');
        localStorage.removeItem('reude_erp_inventory');
        localStorage.removeItem('reude_real_data_v1');
        localStorage.removeItem('reude_real_data_v3');
        localStorage.removeItem('reude_fresh_clean_v2');
        localStorage.removeItem('reude_products');
        localStorage.removeItem('reude_inventory_items');
        localStorage.setItem(PURGE_FLAG_KEY, 'true');
      }
    }
  } catch (e) {
    console.error('Error during real-time purge:', e);
  }
};

// Execute purge immediately
purgeAllSampleData();

export const initialProducts = [];
export const initialInventoryMovements = [];

export const loadStoredData = () => {
  purgeAllSampleData();
  try {
    const rawProducts = localStorage.getItem('reude_erp_products');
    const rawInventory = localStorage.getItem('reude_erp_inventory');
    const products = rawProducts ? JSON.parse(rawProducts) : [];
    const inventory = rawInventory ? JSON.parse(rawInventory) : [];
    return { products, inventory };
  } catch (err) {
    return { products: [], inventory: [] };
  }
};

export const resetStoredData = () => {
  try {
    localStorage.removeItem('reude_erp_products');
    localStorage.removeItem('reude_erp_categories');
    localStorage.removeItem('reude_erp_projects');
    localStorage.removeItem('reude_erp_invoices');
    localStorage.removeItem('reude_erp_history');
    localStorage.removeItem('reude_erp_inventory');
  } catch (err) {
    console.error('Error clearing data:', err);
  }
};
