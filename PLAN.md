# Rutvik Infotech — Multi-Tenant Laptop & Hardware ERP Plan

> **Status:** Planning & Architecture Approved — Ready for Phase-by-Phase Implementation  
> **Target Platforms:** Mobile-First PWA (iOS & Android) + Desktop Web  
> **Stack:** Angular 22 + Angular Material (M3) + PWA | Node.js Core + Express + MySQL 8

---

## 1. Product Vision & Business Model

A **multi-tenant SaaS ERP** built specifically for **second-hand / refurbished laptop and computer hardware businesses**, designed so:
1. **Super Admin (Platform Owner)** can onboard and resell the software to multiple businesses (**Organizations**).
2. **Owner (Organization Admin)** manages their entire business: team, settings, stock, suppliers, customers/buyers, orders, quotations, billing, deliveries, payments, and earnings.
3. **Employee (Technician / QC / Packer)** gets a fast, mobile-first operational workspace to receive courier boxes, test/repair laptops, mark unrepairable pieces for supplier return, track ready stock, and pack/dispatch orders.

### Core Privacy & Security Rule (Multi-Tenancy)
- Every business record carries `organization_id`.
- Tenant isolation and role permissions are **strictly enforced on the Node.js API & MySQL queries**, never only on the frontend.
- **Price & Financial Privacy:** By default, Employees **do not see** Purchase Cost, Profit/Earnings, or Payment Ledgers. Owners see everything inside their organization (with optional configurable permission toggles per employee later).

### Naming & Data Storage Standards (Strict Rules)
- **MySQL Table Prefix:** Every database table uses the **`t_`** prefix (e.g., `t_organizations`, `t_users`, `t_laptop_units`).
- **Space-to-Underscore (`snake_case`):** All MySQL tables, columns, indexes, status/role keys, slugs, and backend filenames use `snake_case` (spaces replaced with `_`, no spaces anywhere).
- **Trim & Lowercase Storage:** All stored text inputs (names, emails, brand, model, serial numbers, box codes, city, courier names, notes, etc.) are sanitized on the backend via `trim()`, single-space collapsed, and converted to **lowercase** before saving in MySQL (excluding `password_hash`, tokens, and URLs). Machine identifiers/slugs also replace spaces with `_`. The Angular UI can format display labels cleanly (e.g., Title Case / Uppercase serial badges) while DB search and uniqueness remain 100% consistent.

---

## 2. User Roles & 3-Panel Architecture

### Panel A: Super Admin Panel (Platform Level)
- Create, edit, activate, or suspend **Organizations** (businesses).
- Configure organization defaults (Currency default `₹ INR`, max users/employees, plan status).
- Create and manage **Users inside any Organization** (create `OWNER` or `EMPLOYEE` accounts, reset passwords, toggle active status).
- View platform-level counts (total orgs, active users) without exposing private business financials unless explicitly supported via scoped admin tools.

### Panel B: Owner Panel (Business Level)
- **Organization Settings:** Business Name, Logo, Address, Phone, Currency (`₹` default, configurable), GST / Non-GST billing toggle, GSTIN, Invoice/Quotation prefixes.
- **User Management:** Add/enable/disable Employees inside their organization.
- **Full Inventory & Box Visibility:** Track every box coming in, model-wise stock counts, piece-by-piece status, and purchase costs.
- **Suppliers, Customers/Buyers, Orders, Quotations, Billing, Payments, Deliveries** (Phases 3–4).
- **Pricing & Earnings Dashboard** (Phase 5, once operational data is flowing cleanly).

### Panel C: Employee Panel (Mobile-First Operations)
- **Box Inward Check-in:** Open supplier boxes, verify what arrived vs. expected, flag missing/damaged items.
- **Testing & Repair Queue:** Track each laptop by **Serial Number** (no sticker printing required), log faults, repair notes, and move pieces to **Ready** or **Return**.
- **Quick Model Stock Finder:** Search `"Dell 5130"` and immediately see **Ready**, **In Testing/Repair**, and **Return Pending** counts + exact serial numbers.
- **Order Packing & Courier Updates** (Phase 3): Pick ready serials, pack box, enter courier/AWB, notify Owner directly from the app.

---

## 3. Mobile-First Angular Material PWA Guidelines (iOS & Android)

- **UI Library:** Angular Material (Material 3 components, clean classic ERP density).
- **Responsive Shell:**
  - **Mobile (`< 768px`):** Top compact app bar + Sticky Search/Quick Action + **Bottom Navigation Bar** (4–5 tabs max per role) + card-based lists with 48px touch targets.
  - **Tablet / Desktop (`>= 768px`):** Persistent collapsible Side Navigation + dense Material Data Tables with filters.
- **iOS & Android PWA Polish:**
  - Safe-area padding (`env(safe-area-inset-bottom)` / `viewport-fit=cover`) for iPhone notch/home bar.
  - `apple-mobile-web-app-capable` meta tags and app icons in `manifest.webmanifest`.
  - Fast one-tap status chips and bottom-sheet actions for warehouse/repair floor speed.

---

## 4. Phased Build Roadmap ("Slow & Robust")

### Phase 1 — Multi-Tenant Backend + Auth + Super Admin & Admin/Owner Panel UI
**Goal:** Working Node.js + MySQL API, login system, Super Admin managing Organizations & Users, and Owner Settings + Responsive Mobile PWA Shell.

1. **Backend (`server/` — Node.js + MySQL)**
   - Initialize `server/` with clean modular structure (`mysql2/promise` pool, `dotenv`, `bcrypt`, `jsonwebtoken`, `cors`).
   - Database migrations/schema script for `t_organizations` and `t_users`.
   - Shared input sanitizer helper (`trim` + `lowercase` + `space_to_underscore` for codes/slugs).
   - Auth endpoints: `POST /api/auth/login`, `GET /api/auth/me`.
   - Super Admin endpoints:
     - `GET/POST/PATCH /api/admin/organizations`
     - `GET/POST/PATCH /api/admin/organizations/:orgId/users`
   - Owner Admin endpoints:
     - `GET/PATCH /api/org/settings`
     - `GET/POST/PATCH /api/org/users` (manage employees within own org)
2. **Frontend (`client/` — Angular Material PWA)**
   - Auth service, JWT interceptor, Role & Auth route guards (`SUPER_ADMIN`, `OWNER`, `EMPLOYEE`).
   - Responsive Layout Shell (Mobile Bottom Nav + Desktop Sidenav).
   - **Super Admin UI:** Organizations list/create/status toggle + Organization Detail $\rightarrow$ Users management (`OWNER` / `EMPLOYEE`).
   - **Owner Settings & Team UI:** Business config (`₹` currency, profile) + Employee management.

---

### Phase 2 — Complete Laptop Inventory Management Module (Priority Core)
**Goal:** End-to-end **Laptop-only** inventory tracking from **Box Inward $\rightarrow$ Testing $\rightarrow$ Repair / Return $\rightarrow$ Ready Stock**, usable seamlessly by both Employee and Owner, with instant model-wise search (e.g., `"Dell 5130"`).

1. **Suppliers & Inward Boxes (Courier Lots)**
   - Add/manage Suppliers (`name`, `phone`, `city`, `notes`).
   - Create **Inward Box / Shipment** (`box_code` e.g., `BOX-2026-001`, supplier, courier name, AWB, expected model breakdown, arrival status).
   - **Box Check-in Flow (Employee / Owner):**
     - Record actual laptops received inside the box (add pieces individually or quick-add batch with same Brand/Model/Specs and unique Serial Numbers).
     - Compare **Expected vs. Received** counts (track missing/short/damaged pieces).

2. **Piece-by-Piece Laptop Tracking (Serial Number Based — No Printing)**
   - Each laptop unit tracks:
     - `serial_number` (unique per organization)
     - `brand` (e.g., Dell, HP, Lenovo, Apple)
     - `model` (e.g., `Latitude 5130`, `EliteBook 840 G6`)
     - `cpu` / `generation` (e.g., `i5 8th Gen`)
     - `ram_gb`, `storage_type`, `storage_gb`, `screen_size`
     - `condition_grade` (`A`, `B`, `C`)
     - `box_id` (which inward box it arrived in)
     - `status` (strict pipeline below)
     - `issue_notes` / `repair_notes`
     - `purchase_cost` (**visible to Owner only**)
     - `tested_by`, `updated_at`
   - **Laptop Status Lifecycle:**
     ```
     RECEIVED (Box checked in)
        │
        ▼
     TESTING (On QC bench)
        ├──► READY (Tested OK -> Ready for Sale)
        ├──► IN_REPAIR (Issue logged -> Repairing)
        │       ├──► READY (Repaired & re-tested OK)
        │       └──► RETURN_PENDING (Not repairable -> Return to supplier)
        │               └──► RETURNED (Couriered back / settled with supplier)
        └──► RETURN_PENDING (Dead on arrival / wrong piece)
     ```
   - Every status change writes to `t_laptop_status_logs` (`old_status`, `new_status`, `changed_by`, `note`, `created_at`) so the Owner always sees full history.

3. **Instant Model-Wise Stock Finder (Owner & Employee)**
   - Dedicated **Stock Summary & Search** screen:
     - Search by keyword (`Dell 5130`, `i5`, `8GB`, or exact `Serial Number`).
     - **Model Summary Cards / Table:** Groups laptops by `Brand + Model` (and spec variants) showing live counts at a glance:
       - **Ready** | **Testing** | **In Repair** | **Return Pending** | **Total Active**
     - Tap any model (e.g., `Dell 5130`) $\rightarrow$ opens all individual pieces with their **Serial Number**, **Specs**, **Box #**, and **Current Status** + one-tap status update.

---

### Phase 3 — Orders, Packing & Courier Dispatch Sync (Owner $\leftrightarrow$ Employee)
- Owner creates an **Order** and reserves **Ready** laptop serials (`READY` $\rightarrow$ `RESERVED`).
- Employee sees **Packing Queue** on mobile:
  - Order items & exact serial numbers to pick.
  - Mark `PACKED`, enter **Courier Partner + AWB Tracking Number**, mark `DISPATCHED` (`SOLD`).
- In-app status feed / activity alerts inform the Owner immediately when packing and courier dispatch are done.

---

### Phase 4 — Customers/Buyers, Quotations, Billing & Payments Ledger
- **Customer & Buyer Directory** (managed inside Owner Panel; no customer login):
  - Contact info, shop/company name, GSTIN, address, full purchase history with **linked Laptop Serial Numbers** (for warranty & support).
- **Quotations:** Build quick mobile/desktop quotes, export/share PDF or WhatsApp text, and 1-click **Convert to Order**.
- **Configurable Billing:** Supports **Non-GST Estimate/Bill** or **GST Invoice** (per Organization setting in `₹` or configured currency).
- **Payments & Delivery Tracking:** Record Cash / UPI / Bank payments (`Paid`, `Partial`, `Pending / Udhar`), track customer balance, and monitor delivery status (`Packed`, `Dispatched`, `Delivered`).

---

### Phase 5 — Hardware Stock (RAM/SSD) & Owner Earnings Dashboard
- Expand inventory to **Hardware / Parts** (`RAM`, `SSD`, `Chargers`, `Batteries`) with quantity-based SKU tracking and optional deduction when installed into a laptop during repair/upgrade.
- **Owner Pricing & Earnings Dashboard:** Purchase cost vs. repair/part cost vs. selling price, net profit per order/model, and supplier return refund tracking (built on top of clean Phase 1–4 data).

---

## 5. Planned MySQL Schema (Phases 1 & 2 Ready)

> All tenant tables include `organization_id` and foreign keys with `ON DELETE RESTRICT` / indexed lookups for fast mobile search.

### Core Multi-Tenant Tables (Phase 1)
1. **`t_organizations`**
   - `id` (BIGINT PK AI)
   - `name`, `slug` (UNIQUE, `snake_case`), `phone`, `email`, `address`
   - `currency_code` (VARCHAR(10), default `'inr'`), `currency_symbol` (VARCHAR(5), default `'₹'`)
   - `max_employees` (INT, default `10`)
   - `status` (`ENUM('active', 'suspended')`, default `'active'`)
   - `created_at`, `updated_at`

2. **`t_users`**
   - `id` (BIGINT PK AI)
   - `organization_id` (BIGINT NULL — `NULL` only for `super_admin`)
   - `full_name`, `email` (UNIQUE), `phone`, `password_hash`
   - `role` (`ENUM('super_admin', 'owner', 'employee')`)
   - `is_active` (BOOLEAN, default `TRUE`)
   - `created_at`, `updated_at`

### Laptop Inventory Tables (Phase 2)
3. **`t_suppliers`**
   - `id`, `organization_id`, `name`, `phone`, `city`, `notes`, `is_active`, `created_at`

4. **`t_inward_boxes`**
   - `id`, `organization_id`, `supplier_id`
   - `box_code` (e.g., `box_001`), `courier_name`, `tracking_number`
   - `expected_total_qty`, `received_total_qty`
   - `status` (`ENUM('expected', 'checking', 'completed', 'discrepancy')`)
   - `received_at`, `checked_by_user_id`, `notes`, `created_at`

5. **`t_inward_box_expected_items`** *(what supplier promised inside the box)*
   - `id`, `organization_id`, `box_id`
   - `brand`, `model`, `specs_summary`, `expected_qty`, `received_qty`

6. **`t_laptop_units`** *(core piece-by-piece table)*
   - `id`, `organization_id`, `box_id` (NULL allowed if manually added old stock), `supplier_id`
   - `serial_number` (VARCHAR(100) — `UNIQUE(organization_id, serial_number)`)
   - `brand`, `model` (INDEXED with `organization_id` for instant `"dell 5130"` search)
   - `processor`, `ram_gb`, `storage_type`, `storage_gb`, `screen_size`, `condition_grade`
   - `status` (`ENUM('received', 'testing', 'in_repair', 'return_pending', 'returned', 'ready', 'reserved', 'packed', 'dispatched', 'sold')`)
   - `issue_notes`, `repair_notes`
   - `purchase_cost` (DECIMAL(12,2) NULL — **stripped from API responses for `employee` role**)
   - `tested_by_user_id`, `created_by_user_id`
   - `created_at`, `updated_at`

7. **`t_laptop_status_logs`** *(audit trail for Owner & Employee)*
   - `id`, `organization_id`, `laptop_unit_id`
   - `from_status`, `to_status`, `note`, `changed_by_user_id`, `created_at`

### Future Phase Tables (Phases 3–5, reserved in design)
- `t_customers` (`organization_id`, `name`, `company_name`, `phone`, `gstin`, `address`)
- `t_quotations` & `t_quotation_items`
- `t_orders` & `t_order_items` (linking `laptop_unit_id` + courier/AWB + packing user)
- `t_invoices` & `t_payments` (customer & supplier payment ledgers)
- `t_hardware_skus` & `t_hardware_stock_movements` (RAM/SSD)

---

## 6. Target Workspace Structure

```text
Rutvik-Infotech/
├── PLAN.md                     # This master roadmap
├── client/                     # Existing Angular 22 + Material + PWA app
│   └── src/app/
│       ├── core/               # AuthService, JwtInterceptor, Guards, TenantState
│       ├── shared/             # Mobile Shell, BottomNav, SearchBar, StatusChips
│       └── features/
│           ├── auth/           # Login
│           ├── super-admin/    # Organizations & Org Users management
│           ├── owner/          # Org Settings, Employee Management
│           └── inventory/      # Boxes, Laptop Check-in, QC/Repair, Model Finder
└── server/                     # Node.js Core + Express + MySQL2 API (Created in Phase 1)
    └── src/
        ├── config/             # db.js (mysql2 pool), env.js
        ├── middleware/         # auth.js, role_guard.js, tenant_guard.js
        ├── utils/              # sanitize.js (trim, lowercase, space_to_underscore)
        ├── database/           # schema.sql, seed.sql
        └── modules/            # auth, admin, organization, suppliers, boxes, laptops
```

---

## 7. Next Session Action Checklist (Day 1 Coding Kickoff)

1. Confirm MySQL connection details (local MySQL 8 instance / database name `rutvik_erp`).
2. Scaffold `server/` (Node.js + `mysql2` + `schema.sql` + initial Super Admin seed).
3. Implement Auth + Super Admin APIs + Owner Settings/Employee APIs.
4. Build Angular Material Mobile-First PWA Shell + Login + Super Admin Panel UI + Owner Settings/Users UI.
5. Verify on mobile viewport (iOS/Android PWA layout) before starting Phase 2 (Boxes & Laptop Inventory).
