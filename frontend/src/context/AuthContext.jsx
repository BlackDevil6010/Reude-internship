import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { tokenStorage } from '../api/axios';

const AuthContext = createContext(null);

export const DEPARTMENT_CODES = {
  SALES_MARKETING: 'SALES_MARKETING',
  FINANCE: 'FINANCE',
  PROJECTS: 'PROJECTS',
  INVENTORY: 'INVENTORY',
};

export const PORTAL_PATHS = {
  ADMIN: '/admin/overview',
  SALES: '/sales',
  FINANCE: '/finance',
  PROJECTS: '/projects',
  INVENTORY: '/inventory',
};

function extractUserDepartments(user) {
  if (!user) return [];
  const depts = new Set();

  if (typeof user.department_code === 'string' && user.department_code) {
    depts.add(user.department_code.toUpperCase());
  }
  if (typeof user.department === 'string' && user.department) {
    depts.add(user.department.toUpperCase());
  } else if (user.department?.code) {
    depts.add(String(user.department.code).toUpperCase());
  }

  if (Array.isArray(user.departments)) {
    user.departments.forEach((d) => {
      if (typeof d === 'string') depts.add(d.toUpperCase());
      else if (d?.code) depts.add(String(d.code).toUpperCase());
      else if (d?.department?.code) depts.add(String(d.department.code).toUpperCase());
    });
  }

  if (Array.isArray(user.memberships)) {
    user.memberships.forEach((m) => {
      if (m?.is_active === false) return;
      if (m?.department_code) depts.add(String(m.department_code).toUpperCase());
      if (m?.department?.code) depts.add(String(m.department.code).toUpperCase());
    });
  }

  return Array.from(depts);
}

function extractUserRoles(user) {
  if (!user) return [];
  const roles = new Set();

  if (user.is_super_admin) roles.add('SUPER_ADMIN');
  if (typeof user.role === 'string' && user.role) roles.add(user.role.toUpperCase());
  if (user.role?.code) roles.add(String(user.role.code).toUpperCase());
  if (user.role?.name) roles.add(String(user.role.name).toUpperCase());

  if (Array.isArray(user.roles)) {
    user.roles.forEach((r) => {
      if (typeof r === 'string') roles.add(r.toUpperCase());
      else if (r?.code) roles.add(String(r.code).toUpperCase());
      else if (r?.name) roles.add(String(r.name).toUpperCase());
    });
  }

  if (Array.isArray(user.departments)) {
    user.departments.forEach((d) => {
      if (d?.role) roles.add(String(d.role).toUpperCase());
    });
  }

  return Array.from(roles);
}

export function getDefaultPortalPath(user) {
  if (!user) return '/login';
  if (user.must_change_password) return '/change-password';
  const roles = extractUserRoles(user);
  if (user.is_super_admin || roles.includes('SUPER_ADMIN')) {
    return PORTAL_PATHS.ADMIN;
  }

  const depts = extractUserDepartments(user);
  if (depts.includes(DEPARTMENT_CODES.SALES_MARKETING)) return PORTAL_PATHS.SALES;
  if (depts.includes(DEPARTMENT_CODES.FINANCE)) return PORTAL_PATHS.FINANCE;
  if (depts.includes(DEPARTMENT_CODES.PROJECTS)) return PORTAL_PATHS.PROJECTS;
  if (depts.includes(DEPARTMENT_CODES.INVENTORY)) return PORTAL_PATHS.INVENTORY;

  return '/unauthorized';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.getUser());
  const [isLoading, setIsLoading] = useState(() => Boolean(tokenStorage.getAccessToken()));

  const clearSession = useCallback(() => {
    tokenStorage.clearAll();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setIsLoading(false);
      return null;
    }

    try {
      const response = await api.get('/auth/me/');
      const userData = response.data?.user || response.data;
      tokenStorage.setUser(userData);
      setUser(userData);
      return userData;
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        clearSession();
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleForcedLogout = () => {
      clearSession();
    };
    window.addEventListener('reude:auth-logout', handleForcedLogout);
    return () => window.removeEventListener('reude:auth-logout', handleForcedLogout);
  }, [clearSession]);

  const login = useCallback(async ({ email, password }) => {
    const response = await api.post('/auth/login/', { email, password });
    const data = response.data || {};
    const access = data.access || data.tokens?.access;
    const refresh = data.refresh || data.tokens?.refresh;

    if (!access) {
      throw { message: 'Authentication response missing access token.' };
    }

    tokenStorage.setTokens({ access, refresh });

    let userData = data.user;
    if (!userData) {
      const meResponse = await api.get('/auth/me/');
      userData = meResponse.data?.user || meResponse.data;
    }

    tokenStorage.setUser(userData);
    setUser(userData);

    return {
      user: userData,
      redirectPath: getDefaultPortalPath(userData),
    };
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefreshToken();
    try {
      if (refresh) {
        await api.post('/auth/logout/', { refresh });
      }
    } catch {
      // Proceed with local logout even if server blacklist call fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const userDepartments = useMemo(() => extractUserDepartments(user), [user]);
  const userRoles = useMemo(() => extractUserRoles(user), [user]);
  const isSuperAdmin = useMemo(
    () => Boolean(user?.is_super_admin || userRoles.includes('SUPER_ADMIN')),
    [user, userRoles]
  );

  const hasDepartment = useCallback(
    (deptCode) => {
      if (!user) return false;
      if (isSuperAdmin) return true;
      if (!deptCode) return true;
      return userDepartments.includes(String(deptCode).toUpperCase());
    },
    [user, isSuperAdmin, userDepartments]
  );

  const canEditDepartment = useCallback(
    (deptCode) => {
      if (!user || !deptCode) return false;
      return userDepartments.includes(String(deptCode).toUpperCase());
    },
    [user, userDepartments]
  );

  const hasRole = useCallback(
    (allowedRoles) => {
      if (!user) return false;
      if (isSuperAdmin) return true;
      if (!allowedRoles || allowedRoles.length === 0) return true;
      return allowedRoles.some((r) => userRoles.includes(String(r).toUpperCase()));
    },
    [user, isSuperAdmin, userRoles]
  );

  const canAccessPortal = useCallback(
    ({ superAdminOnly = false, departments = [], roles = [] } = {}) => {
      if (!user) return false;
      if (isSuperAdmin) return true;
      if (superAdminOnly) return false;

      const deptOk =
        departments.length === 0 ||
        departments.some((d) => userDepartments.includes(String(d).toUpperCase()));
      const roleOk =
        roles.length === 0 ||
        roles.some((r) => userRoles.includes(String(r).toUpperCase()));

      return deptOk && roleOk;
    },
    [user, isSuperAdmin, userDepartments, userRoles]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user && tokenStorage.getAccessToken()),
      isLoading,
      isSuperAdmin,
      mustChangePassword: Boolean(user?.must_change_password),
      userDepartments,
      userRoles,
      login,
      logout,
      refreshUser,
      hasDepartment,
      canEditDepartment,
      hasRole,
      canAccessPortal,
      defaultPortalPath: getDefaultPortalPath(user),
    }),
    [
      user,
      isLoading,
      isSuperAdmin,
      userDepartments,
      userRoles,
      login,
      logout,
      refreshUser,
      hasDepartment,
      canEditDepartment,
      hasRole,
      canAccessPortal,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
