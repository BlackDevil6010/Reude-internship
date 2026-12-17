# REUDE TECHNOLOGIES — Unified Company Operating System

**System Architecture & Technical Specification**

> **Brand Identity:** REUDE TECHNOLOGIES (`#FF6F03` Primary Orange, `#E65A00` Dark Orange, `#FFF3E8` Light Orange, `#1F2937` Charcoal, `#F3F4F6` Light Background)  
> **Company Logo:** `docs/logo.png` (mirrored to `frontend/public/logo.png` for the SPA shell and login view)

---

## 1. System Architecture

REUDE TECHNOLOGIES operates on a **Unified Company Operating System (OS)**: a single-tenant enterprise platform consolidating all core business functions into **one React Single-Page Application (SPA)** with **5 role-gated portals**, backed by a **modular Django REST Framework (DRF)** monolith, **PostgreSQL 16**, and **JWT authentication**.

### 1.1 Architectural Overview

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 18 + Vite + Tailwind CSS)"]
        direction TB
        AuthUI["Login & Password Recovery"]
        Shell["AppLayout Shell (Sidebar, Breadcrumbs, Notifications)"]
        subgraph Portals["5 Role-Gated Portals"]
            P1["Super Admin Portal (/admin)"]
            P2["Sales & Marketing Portal (/sales)"]
            P3["Finance Portal (/finance)"]
            P4["Project Management Portal (/projects)"]
            P5["Inventory & Procurement Portal (/inventory)"]
        end
        AuthUI --> Shell
        Shell --> Portals
    end

    subgraph API["Backend API (Django 5 + Django REST Framework)"]
        direction TB
        Gateway["URL Router + OpenAPI (/api/docs/)"]
        Security["JWT Auth (SimpleJWT) + RBAC Guards + Audit Middleware"]
        subgraph CoreApps["Core & Governance Apps"]
            A1["accounts & authentication"]
            A2["departments & employees"]
            A3["administration & audit_logs"]
            A4["approvals & notifications"]
            A5["analytics & reports"]
        end
        subgraph DomainApps["Departmental Domain Apps"]
            D1["sales & marketing"]
            D2["finance"]
            D3["projects"]
            D4["inventory & procurement"]
        end
        Gateway --> Security
        Security --> CoreApps
        Security --> DomainApps
    end

    subgraph Data["Data & Infrastructure"]
        PG[("PostgreSQL 16 (Primary DB)")]
        Logs["Structured Audit & App Logs"]
    end

    Client -- "HTTPS / REST JSON + Bearer JWT" --> Gateway
    CoreApps --> PG
    DomainApps --> PG
    Security --> Logs
```

### 1.2 Core Architectural Principles

1. **Single Unified SPA, Five Role-Gated Portals:**
   - All employees authenticate through a single entry point (`/login`).
   - Based on the authenticated user's `is_super_admin` flag, `Role`, and `DepartmentMembership`, the `ProtectedRoute` and `AppLayout` dynamically render only the authorized portal navigation and routes.
   - Direct URL navigation to an unauthorized portal redirects immediately to `/unauthorized`.
2. **Modular Django Monolith with Strict App Boundaries:**
   - Domain logic is partitioned into 16 focused Django apps (`accounts`, `authentication`, `employees`, `departments`, `administration`, `sales`, `marketing`, `finance`, `projects`, `inventory`, `procurement`, `notifications`, `approvals`, `analytics`, `reports`, `audit_logs`).
   - Cross-department interactions occur through explicit service/workflow boundaries (e.g., `ApprovalRequest`, `StockTransaction`, `Invoice` generation) rather than ad-hoc cross-app model mutations.
3. **Zero-Trust Super Admin Isolation:**
   - The Super Admin / Owner account (`is_super_admin=True`) can **only** be provisioned via the CLI management command `python manage.py init_super_admin`.
   - Public registration endpoints are disabled or strictly forbidden from setting `is_super_admin` or assigning administrative roles.
   - Every `/api/admin/*` endpoint enforces `IsSuperAdmin`, returning `403 Forbidden` to all non-owner users.
4. **Stateless JWT with Rotation & Blacklisting:**
   - `djangorestframework-simplejwt` issues short-lived access tokens (30 min) and rotating refresh tokens (7 days) with automatic blacklisting on refresh/logout.
   - The frontend Axios interceptor transparently refreshes expired access tokens on `401 Unauthorized` and queues concurrent requests.
5. **Comprehensive Auditability:**
   - Sensitive authentication events, role/permission mutations, employee provisioning, financial approvals, and admin overrides are recorded in immutable `AuditLog` records with actor, IP address, user agent, target entity, and before/after state.

---

## 2. User Role & Permission Matrix

### 2.1 Role Hierarchy

| Role Tier | Role Code | Scope | Description |
| :--- | :--- | :--- | :--- |
| **Owner** | `SUPER_ADMIN` | Company-Wide | Full access to all 5 portals, employee provisioning, role/permission management, company-wide BI, and audit logs. |
| **Department Manager** | `DEPT_MANAGER` | Assigned Department | Full CRUD within their assigned department (`SALES_MARKETING`, `FINANCE`, `PROJECTS`, `INVENTORY`), departmental approvals, team assignment, and department reports. |
| **Department Employee** | `DEPT_EMPLOYEE` | Assigned Department | Operational CRUD on assigned records within their department; cannot approve high-value workflows or manage department settings/users. |

### 2.2 Module Permission Matrix

Legend: **F** = Full CRUD + Manage, **A** = Approve / Reject, **C/R/U** = Create / Read / Update (own or dept), **R** = Read-Only (scoped), **—** = No Access (`403 Forbidden`).

| Module / Capability | Super Admin | Sales Mgr | Sales Emp | Finance Mgr | Finance Emp | Project Mgr | Project Emp | Inventory Mgr | Inventory Emp |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Admin Portal (`/api/admin/*`)** | F | — | — | — | — | — | — | — | — |
| **Departments & Employees** | F | R (dept) | R (self) | R (dept) | R (self) | R (dept) | R (self) | R (dept) | R (self) |
| **Audit Logs (`/api/audit-logs/*`)** | R | — | — | — | — | — | — | — | — |
| **Leads, Customers, Opportunities** | F | F | C/R/U | — | — | — | — | — | — |
| **Campaigns (Marketing)** | F | F | C/R/U | — | — | — | — | — | — |
| **Sales Orders** | F | F + A | C/R/U | R | R | — | — | R (fulfill) | R (fulfill) |
| **Invoices & Transactions** | F | R (own) | R (own) | F + A | C/R/U | — | — | — | — |
| **Expenses & Budgets** | F + A | — | — | F + A | C/R/U | R (proj) | — | R (PO) | — |
| **Projects, Tasks, Milestones** | F | — | — | R (budget) | — | F | C/R/U (tasks) | — | — |
| **Products & Stock Levels** | F | R (catalog) | R (catalog) | R (valuation) | — | R (materials) | — | F | C/R/U |
| **Suppliers & Procurement (PR/PO)** | F + A | — | — | A (budget) | R (PO) | — | — | F | C/R |
| **Cross-Dept Approvals** | F + A | A (sales) | C (submit) | A (finance) | R | A (project) | C (submit) | A (inv) | C (submit) |
| **Company BI & Recommendations** | F | R (dept) | R (dept) | R (dept) | R (dept) | R (dept) | R (dept) | R (dept) | R (dept) |
| **Notifications** | R/U (own) | R/U (own) | R/U (own) | R/U (own) | R/U (own) | R/U (own) | R/U (own) | R/U (own) | R/U (own) |

### 2.3 Cross-Department Read & Approval Rules

1. **Department Isolation:** Any API call by a non-Super-Admin user to a department they do not belong to (and without an explicit cross-department read rule) is rejected with `403 Forbidden`.
2. **Sales -> Inventory Read:** Sales & Marketing users have **read-only** access to active `Product` catalog and available stock quantities to validate `SalesOrderItem` availability. They cannot modify stock or supplier records.
3. **Sales -> Finance Trigger:** Confirming a `SalesOrder` automatically generates a draft/pending `Invoice` in Finance. Sales users can view invoice payment status for their orders but cannot record `FinancialTransaction` entries or edit `Budget` records.
4. **Inventory -> Approval -> Finance:** `PurchaseRequest` submissions from Inventory route through `ApprovalRequest`. Requests exceeding departmental thresholds require **Finance Manager** or **Super Admin** approval before converting into a `PurchaseOrder` and recording an `Expense`.
5. **Project -> Approval -> Finance:** Project budget increases and milestone expense claims create an `ApprovalRequest` linked to `Project` / `Milestone`, requiring **Project Manager** endorsement and **Finance Manager** (or **Super Admin**) final approval.

---

## 3. Database ER Diagram

The data layer uses **PostgreSQL 16** with UUID primary keys (`UUIDField`), `DecimalField` for all monetary and quantity values, explicit foreign key constraints, and indexed lookup columns. All 32 core models are modeled below.

```mermaid
erDiagram
    USER {
        uuid id PK
        string email UK
        string password_hash
        boolean is_super_admin
        boolean is_active
        boolean mfa_enabled
        datetime last_login
        datetime created_at
    }
    ROLE {
        uuid id PK
        string name UK
        string code UK
        text description
        boolean is_system_role
    }
    PERMISSION {
        uuid id PK
        string code UK
        string module
        string action
        string description
    }
    DEPARTMENT {
        uuid id PK
        string name UK
        string code UK
        jsonb settings
        boolean is_active
    }
    EMPLOYEE_PROFILE {
        uuid id PK
        uuid user_id FK
        string employee_code UK
        string first_name
        string last_name
        string phone
        string job_title
        date hire_date
        string status
    }
    DEPARTMENT_MEMBERSHIP {
        uuid id PK
        uuid employee_id FK
        uuid department_id FK
        uuid role_id FK
        boolean is_primary
        datetime joined_at
    }

    CUSTOMER {
        uuid id PK
        string company_name
        string contact_name
        string email
        string phone
        string status
        uuid account_manager_id FK
    }
    LEAD {
        uuid id PK
        string full_name
        string email
        string company
        string source
        string status
        uuid assigned_to_id FK
        uuid campaign_id FK
    }
    OPPORTUNITY {
        uuid id PK
        string title
        uuid customer_id FK
        uuid lead_id FK
        decimal estimated_value
        string stage
        int probability
        date expected_close_date
        uuid owner_id FK
    }
    CAMPAIGN {
        uuid id PK
        string name
        string channel
        decimal budget
        decimal spend
        date start_date
        date end_date
        string status
        uuid owner_id FK
    }
    SALES_ORDER {
        uuid id PK
        string order_number UK
        uuid customer_id FK
        uuid opportunity_id FK
        string status
        decimal subtotal
        decimal tax_amount
        decimal total_amount
        uuid created_by_id FK
        datetime ordered_at
    }
    SALES_ORDER_ITEM {
        uuid id PK
        uuid sales_order_id FK
        uuid product_id FK
        decimal quantity
        decimal unit_price
        decimal line_total
    }

    INVOICE {
        uuid id PK
        string invoice_number UK
        uuid sales_order_id FK
        uuid customer_id FK
        string status
        decimal total_amount
        decimal amount_paid
        date issue_date
        date due_date
    }
    FINANCIAL_TRANSACTION {
        uuid id PK
        string reference_no UK
        uuid invoice_id FK
        uuid expense_id FK
        string tx_type
        decimal amount
        string payment_method
        datetime transacted_at
        uuid recorded_by_id FK
    }
    EXPENSE {
        uuid id PK
        string expense_number UK
        uuid department_id FK
        uuid budget_id FK
        uuid purchase_order_id FK
        string category
        decimal amount
        string status
        uuid submitted_by_id FK
    }
    BUDGET {
        uuid id PK
        uuid department_id FK
        string fiscal_year
        string name
        decimal allocated_amount
        decimal spent_amount
        string status
    }

    PROJECT {
        uuid id PK
        string code UK
        string name
        uuid department_id FK
        uuid customer_id FK
        uuid manager_id FK
        decimal budget_limit
        string status
        date start_date
        date target_end_date
    }
    PROJECT_MEMBER {
        uuid id PK
        uuid project_id FK
        uuid employee_id FK
        string project_role
        datetime assigned_at
    }
    MILESTONE {
        uuid id PK
        uuid project_id FK
        string title
        date due_date
        string status
        decimal deliverable_value
    }
    TASK {
        uuid id PK
        uuid project_id FK
        uuid milestone_id FK
        uuid assigned_to_id FK
        string title
        string priority
        string status
        date due_date
    }

    PRODUCT_CATEGORY {
        uuid id PK
        string name UK
        uuid parent_id FK
        text description
    }
    PRODUCT {
        uuid id PK
        string sku UK
        string name
        uuid category_id FK
        decimal unit_cost
        decimal unit_price
        decimal stock_on_hand
        decimal reorder_level
        boolean is_active
    }
    SUPPLIER {
        uuid id PK
        string name
        string contact_email
        string phone
        string payment_terms
        boolean is_active
    }
    PURCHASE_REQUEST {
        uuid id PK
        string request_number UK
        uuid department_id FK
        uuid requested_by_id FK
        string status
        decimal estimated_total
        text justification
    }
    PURCHASE_ORDER {
        uuid id PK
        string po_number UK
        uuid purchase_request_id FK
        uuid supplier_id FK
        string status
        decimal total_amount
        date expected_delivery
    }
    GOODS_RECEIPT {
        uuid id PK
        string receipt_number UK
        uuid purchase_order_id FK
        uuid received_by_id FK
        datetime received_at
        text notes
    }
    STOCK_TRANSACTION {
        uuid id PK
        uuid product_id FK
        uuid goods_receipt_id FK
        uuid sales_order_id FK
        string tx_type
        decimal quantity_delta
        datetime created_at
        uuid performed_by_id FK
    }

    APPROVAL_REQUEST {
        uuid id PK
        string request_type
        string entity_type
        uuid entity_id
        uuid requester_id FK
        uuid target_department_id FK
        string status
        decimal amount
        datetime created_at
    }
    APPROVAL_ACTION {
        uuid id PK
        uuid approval_request_id FK
        uuid actor_id FK
        string decision
        text comment
        datetime acted_at
    }
    NOTIFICATION {
        uuid id PK
        uuid recipient_id FK
        string title
        text message
        string category
        boolean is_read
        datetime created_at
    }
    AUDIT_LOG {
        uuid id PK
        uuid actor_id FK
        string action
        string entity_type
        string entity_id
        jsonb changes
        string ip_address
        datetime created_at
    }
    RECOMMENDATION {
        uuid id PK
        uuid department_id FK
        string category
        string title
        text summary
        string severity
        boolean is_dismissed
        datetime generated_at
    }

    USER ||--o| EMPLOYEE_PROFILE : "has"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ AUDIT_LOG : "performs"
    EMPLOYEE_PROFILE ||--o{ DEPARTMENT_MEMBERSHIP : "belongs to"
    DEPARTMENT ||--o{ DEPARTMENT_MEMBERSHIP : "contains"
    ROLE ||--o{ DEPARTMENT_MEMBERSHIP : "assigns"
    ROLE }o--o{ PERMISSION : "grants"

    CAMPAIGN ||--o{ LEAD : "generates"
    CUSTOMER ||--o{ OPPORTUNITY : "has"
    LEAD ||--o| OPPORTUNITY : "converts to"
    CUSTOMER ||--o{ SALES_ORDER : "places"
    OPPORTUNITY ||--o| SALES_ORDER : "closes as"
    SALES_ORDER ||--|{ SALES_ORDER_ITEM : "contains"
    PRODUCT ||--o{ SALES_ORDER_ITEM : "ordered in"

    SALES_ORDER ||--o| INVOICE : "bills"
    CUSTOMER ||--o{ INVOICE : "billed to"
    INVOICE ||--o{ FINANCIAL_TRANSACTION : "settled by"
    EXPENSE ||--o{ FINANCIAL_TRANSACTION : "paid via"
    DEPARTMENT ||--o{ BUDGET : "allocated"
    BUDGET ||--o{ EXPENSE : "funds"
    PURCHASE_ORDER ||--o| EXPENSE : "incurs"

    DEPARTMENT ||--o{ PROJECT : "owns"
    CUSTOMER ||--o{ PROJECT : "sponsors"
    PROJECT ||--o{ PROJECT_MEMBER : "staffs"
    EMPLOYEE_PROFILE ||--o{ PROJECT_MEMBER : "assigned to"
    PROJECT ||--o{ MILESTONE : "tracks"
    PROJECT ||--o{ TASK : "contains"
    MILESTONE ||--o{ TASK : "groups"

    PRODUCT_CATEGORY ||--o{ PRODUCT : "classifies"
    PURCHASE_REQUEST ||--o| PURCHASE_ORDER : "converted to"
    SUPPLIER ||--o{ PURCHASE_ORDER : "fulfills"
    PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "received via"
    GOODS_RECEIPT ||--o{ STOCK_TRANSACTION : "records"
    SALES_ORDER ||--o{ STOCK_TRANSACTION : "deducts"
    PRODUCT ||--o{ STOCK_TRANSACTION : "moves"

    APPROVAL_REQUEST ||--o{ APPROVAL_ACTION : "logged by"
    DEPARTMENT ||--o{ RECOMMENDATION : "receives"
```

---

## 4. Department Workflow Diagram

The following flowchart illustrates the four primary cross-departmental operational and intelligence pipelines inside REUDE TECHNOLOGIES:

```mermaid
flowchart LR
    subgraph W1["1. Sales -> Inventory -> Finance (Order-to-Cash)"]
        S1["Lead & Opportunity Won"] --> S2["Create SalesOrder"]
        S2 --> S3["Check Product Stock Availability"]
        S3 -- "Sufficient Stock" --> S4["Reserve / Deduct StockTransaction"]
        S4 --> S5["Auto-Generate Finance Invoice"]
        S5 --> S6["Record FinancialTransaction (Payment)"]
    end

    subgraph W2["2. Inventory -> Approval -> Finance (Procure-to-Pay)"]
        I1["Stock Below Reorder Level"] --> I2["Create PurchaseRequest"]
        I2 --> I3["Submit ApprovalRequest"]
        I3 --> I4{"Finance / Super Admin Approval"}
        I4 -- "Approved" --> I5["Issue PurchaseOrder to Supplier"]
        I5 --> I6["Log GoodsReceipt & StockTransaction (+)"]
        I6 --> I7["Record Finance Expense & Payment"]
        I4 -- "Rejected" --> I8["Notify Requester & Close"]
    end

    subgraph W3["3. Project -> Approval -> Finance (Project Spend)"]
        P1["Project / Milestone Budget Need"] --> P2["Submit Expense / Budget ApprovalRequest"]
        P2 --> P3{"Project Mgr + Finance Approval"}
        P3 -- "Approved" --> P4["Update Department Budget & Expense"]
        P4 --> P5["Disburse FinancialTransaction"]
        P3 -- "Rejected" --> P6["Notify Project Manager"]
    end

    subgraph W4["4. Super Admin Business Intelligence"]
        BI1["Sales, Finance, Project & Inventory Metrics"] --> BI2["Analytics Engine & KPI Aggregation"]
        BI2 --> BI3["Generate Recommendations & Alerts"]
        BI2 --> BI4["Super Admin Executive Dashboard & Reports"]
        BI5["AuditLog Stream"] --> BI4
    end

    S6 -.-> BI1
    I7 -.-> BI1
    P5 -.-> BI1
```

---

## 5. Backend Folder Structure

The backend resides in `backend/` and follows a modular Django architecture with a clean separation between configuration, core identity/security, and domain apps.

```text
backend/
├── manage.py
├── requirements.txt
├── Dockerfile
├── config/
│   ├── __init__.py
│   ├── settings.py              # Env-driven config, Postgres primary + SQLite test/local fallback, SimpleJWT, DRF, Spectacular
│   ├── urls.py                  # Root URL routing (/api/auth/, /api/admin/, /api/sales/, ... + /api/docs/)
│   ├── wsgi.py
│   └── asgi.py
├── accounts/                    # Custom User (UUID pk, email login, is_super_admin), Role, Permission, permissions.py
│   ├── management/
│   │   └── commands/
│   │       └── init_super_admin.py
│   ├── migrations/
│   ├── admin.py
│   ├── models.py
│   ├── permissions.py           # IsSuperAdmin, IsDepartmentMember, HasModulePermission
│   ├── serializers.py
│   └── tests.py
├── authentication/              # JWT login, refresh, logout/blacklist, password reset, /me endpoint
│   ├── urls.py
│   ├── views.py
│   ├── serializers.py
│   └── tests.py
├── departments/                 # Department model (SALES_MARKETING, FINANCE, PROJECTS, INVENTORY), seed command
│   ├── management/
│   │   └── commands/
│   │       └── seed_departments.py
│   ├── models.py
│   ├── serializers.py
│   ├── urls.py
│   └── views.py
├── employees/                   # EmployeeProfile, DepartmentMembership, role assignment
├── administration/              # Super Admin-only endpoints (/api/admin/*): overview, provisioning, RBAC, settings
├── audit_logs/                  # AuditLog model, audit logging helper & middleware
├── sales/                       # Customer, Lead, Opportunity, SalesOrder, SalesOrderItem
├── marketing/                   # Campaign, lead attribution & ROI metrics
├── finance/                     # Invoice, FinancialTransaction, Expense, Budget
├── projects/                    # Project, ProjectMember, Milestone, Task
├── inventory/                   # ProductCategory, Product, StockTransaction
├── procurement/                 # Supplier, PurchaseRequest, PurchaseOrder, GoodsReceipt
├── approvals/                   # ApprovalRequest, ApprovalAction (cross-department workflow engine)
├── notifications/               # Notification model, unread counts, mark-as-read endpoints
├── analytics/                   # KPI aggregations, Recommendation engine
└── reports/                     # Exportable CSV/JSON operational and financial reports
```

---

## 6. Frontend Folder Structure

The frontend resides in `frontend/` and is built with **React (JavaScript)**, **Vite**, **Tailwind CSS**, **React Router**, **Axios**, **Recharts**, **Lucide React**, and **Context API**.

```text
frontend/
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js           # Custom REUDE theme (#FF6F03, #E65A00, #FFF3E8, #1F2937, #F3F4F6)
├── Dockerfile
├── public/
│   └── logo.png                 # Copied from docs/logo.png
└── src/
    ├── main.jsx
    ├── App.jsx                  # Router + AuthProvider
    ├── index.css                # Tailwind directives & base styles
    ├── api/
    │   └── axios.js             # Axios instance (VITE_API_URL), JWT interceptor, 401 refresh queue
    ├── context/
    │   └── AuthContext.jsx      # Auth state, login, logout, role & department helper methods
    ├── components/
    │   ├── auth/
    │   │   └── ProtectedRoute.jsx
    │   ├── layout/
    │   │   └── AppLayout.jsx    # Collapsible sidebar with logo, role-filtered nav, topbar, breadcrumbs, bell, profile
    │   └── common/
    │       ├── LoadingSpinner.jsx
    │       ├── StatusBadge.jsx
    │       ├── StatCard.jsx
    │       ├── EmptyState.jsx
    │       └── ErrorAlert.jsx
    ├── pages/
    │   ├── auth/
    │   │   ├── LoginPage.jsx
    │   │   └── ForgotPasswordPage.jsx
    │   ├── UnauthorizedPage.jsx
    │   ├── admin/
    │   │   └── AdminDashboardPage.jsx
    │   ├── sales/
    │   │   └── SalesDashboardPage.jsx
    │   ├── finance/
    │   │   └── FinanceDashboardPage.jsx
    │   ├── projects/
    │   │   └── ProjectsDashboardPage.jsx
    │   └── inventory/
    │       └── InventoryDashboardPage.jsx
    ├── routes/
    │   └── AppRoutes.jsx        # Centralized portal route definitions
    └── utils/
        └── formatters.js        # Currency, date, and status formatting helpers
```

---

## 7. Complete API Endpoint Plan

All endpoints are prefixed with `/api` and return JSON. OpenAPI / Swagger documentation is served at `/api/docs/` and `/api/schema/`.

### 7.1 Health & Documentation

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health/` | Service & database health check | `AllowAny` |
| `GET` | `/api/schema/` | OpenAPI 3.0 schema | `AllowAny` (or Staff in prod) |
| `GET` | `/api/docs/` | Swagger UI | `AllowAny` (or Staff in prod) |

### 7.2 Authentication (`/api/auth/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login/` | Authenticate with email + password, return JWT access & refresh | `AllowAny` |
| `POST` | `/api/auth/refresh/` | Rotate refresh token and issue new access token | `AllowAny` (valid refresh token) |
| `POST` | `/api/auth/logout/` | Blacklist refresh token | `IsAuthenticated` |
| `GET` | `/api/auth/me/` | Return current user profile, roles, and department memberships | `IsAuthenticated` |
| `POST` | `/api/auth/password-reset/` | Request password reset token | `AllowAny` |
| `POST` | `/api/auth/password-reset/confirm/` | Confirm password reset with token | `AllowAny` |

### 7.3 Super Admin & Administration (`/api/admin/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/overview/` | Company-wide executive summary & system health | `IsSuperAdmin` |
| `GET / POST` | `/api/admin/employees/` | List or provision new employee + user account | `IsSuperAdmin` |
| `GET / PATCH / DELETE` | `/api/admin/employees/{id}/` | Retrieve, update, or deactivate employee | `IsSuperAdmin` |
| `GET / POST` | `/api/admin/roles/` | List or create RBAC roles | `IsSuperAdmin` |
| `GET / PATCH` | `/api/admin/roles/{id}/` | Update role permissions | `IsSuperAdmin` |
| `GET` | `/api/admin/permissions/` | List all system permissions | `IsSuperAdmin` |
| `GET / PATCH` | `/api/admin/settings/` | View or update global OS settings | `IsSuperAdmin` |

### 7.4 Departments & Employees (`/api/departments/`, `/api/employees/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/departments/` | List active departments | `IsAuthenticated` |
| `GET / PATCH` | `/api/departments/{id}/` | View or update department settings | `IsSuperAdmin` or `DeptManager` (own dept) |
| `GET` | `/api/employees/` | List employees (scoped to own department unless Super Admin) | `IsAuthenticated` |
| `GET / PATCH` | `/api/employees/{id}/` | View or update employee profile | `IsSuperAdmin` or `Self` |

### 7.5 Sales & Marketing (`/api/sales/`, `/api/marketing/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET / POST` | `/api/sales/customers/` | List or create customers | `Sales & Marketing` or `IsSuperAdmin` |
| `GET / PATCH / DELETE` | `/api/sales/customers/{id}/` | Manage customer record | `Sales & Marketing` or `IsSuperAdmin` |
| `GET / POST` | `/api/sales/leads/` | List or create leads | `Sales & Marketing` or `IsSuperAdmin` |
| `POST` | `/api/sales/leads/{id}/convert/` | Convert lead to customer & opportunity | `Sales & Marketing` or `IsSuperAdmin` |
| `GET / POST` | `/api/sales/opportunities/` | List or create sales opportunities | `Sales & Marketing` or `IsSuperAdmin` |
| `GET / POST` | `/api/sales/orders/` | List or create sales orders | `Sales & Marketing` or `IsSuperAdmin` (Finance/Inv `R`) |
| `POST` | `/api/sales/orders/{id}/confirm/` | Confirm order, reserve stock, trigger Finance invoice | `Sales Manager` or `IsSuperAdmin` |
| `GET / POST` | `/api/marketing/campaigns/` | List or create marketing campaigns | `Sales & Marketing` or `IsSuperAdmin` |

### 7.6 Finance (`/api/finance/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET / POST` | `/api/finance/invoices/` | List or create invoices | `Finance` or `IsSuperAdmin` (Sales `R` own) |
| `POST` | `/api/finance/invoices/{id}/record-payment/` | Record payment & create `FinancialTransaction` | `Finance` or `IsSuperAdmin` |
| `GET / POST` | `/api/finance/transactions/` | List or record financial transactions | `Finance` or `IsSuperAdmin` |
| `GET / POST` | `/api/finance/expenses/` | List or submit expenses | `Finance` or `IsSuperAdmin` |
| `GET / POST` | `/api/finance/budgets/` | List or create department budgets | `Finance Manager` or `IsSuperAdmin` |

### 7.7 Projects (`/api/projects/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET / POST` | `/api/projects/` | List or create projects | `Projects` or `IsSuperAdmin` |
| `GET / PATCH / DELETE` | `/api/projects/{id}/` | Manage project details & budget limit | `Project Manager` or `IsSuperAdmin` |
| `GET / POST` | `/api/projects/{id}/members/` | Manage project team members | `Project Manager` or `IsSuperAdmin` |
| `GET / POST` | `/api/projects/{id}/milestones/` | List or create project milestones | `Projects` or `IsSuperAdmin` |
| `GET / POST` | `/api/projects/{id}/tasks/` | List or create tasks | `Projects` or `IsSuperAdmin` |
| `PATCH` | `/api/projects/tasks/{task_id}/` | Update task status/assignment | `Projects` (assigned/mgr) or `IsSuperAdmin` |

### 7.8 Inventory & Procurement (`/api/inventory/`, `/api/procurement/`)

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET / POST` | `/api/inventory/categories/` | List or create product categories | `Inventory` or `IsSuperAdmin` |
| `GET / POST` | `/api/inventory/products/` | List or create products | `Inventory` or `IsSuperAdmin` (Sales/Proj `R`) |
| `GET / POST` | `/api/inventory/stock-transactions/` | View stock ledger or adjust stock | `Inventory` or `IsSuperAdmin` |
| `GET / POST` | `/api/procurement/suppliers/` | List or manage suppliers | `Inventory` or `IsSuperAdmin` |
| `GET / POST` | `/api/procurement/purchase-requests/` | Create or list purchase requests | `Inventory` or `IsSuperAdmin` |
| `GET / POST` | `/api/procurement/purchase-orders/` | Create or list purchase orders | `Inventory` or `IsSuperAdmin` (Finance `R`) |
| `POST` | `/api/procurement/goods-receipts/` | Record goods receipt & increment stock | `Inventory` or `IsSuperAdmin` |

### 7.9 Cross-Cutting: Approvals, Notifications, Analytics, Reports & Audit Logs

| Method | Endpoint | Description | Auth / Permission |
| :--- | :--- | :--- | :--- |
| `GET / POST` | `/api/approvals/` | List pending approvals or submit new request | `IsAuthenticated` (scoped) |
| `POST` | `/api/approvals/{id}/act/` | Approve or reject an `ApprovalRequest` | `DeptManager` (target) or `IsSuperAdmin` |
| `GET` | `/api/notifications/` | List current user's notifications | `IsAuthenticated` |
| `POST` | `/api/notifications/{id}/read/` | Mark notification as read | `IsAuthenticated` (recipient) |
| `GET` | `/api/analytics/dashboard/` | Role-scoped KPIs and charts | `IsAuthenticated` (scoped) |
| `GET` | `/api/analytics/recommendations/` | AI/rule-based operational recommendations | `DeptManager` or `IsSuperAdmin` |
| `GET` | `/api/reports/{report_type}/` | Export structured operational/financial report | `DeptManager` or `IsSuperAdmin` |
| `GET` | `/api/audit-logs/` | Query immutable system audit trail | `IsSuperAdmin` |
