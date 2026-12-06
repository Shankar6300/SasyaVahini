# 🌾 SasyaVahini (सस्यवाहिनी) — Project Progress & Completed Updates

> **Problem Statement ID:** 26033 (Ministry of Consumer Affairs, Food & Public Distribution - DoCA)  
> **Project Name:** SasyaVahini — Digital Agricultural Marketplace connecting Indian Farmers & FPOs directly with Consumers & Institutional Buyers  
> **Module Owner:** Member 3 (Ganga Satish — Buyer Portal & Agricultural Marketplace)  
> **Current Status:**  
> - Phase 1: Foundation, Architecture, Docker & Buyer Authentication — **COMPLETED**  
> - Phase 2: Buyer Profile, Address Management & Account Settings — **COMPLETED**  
> - Phase 3: Agricultural Marketplace, Product Discovery & FPO Integration — **COMPLETED**  
> - Phase 4: Supplier Comparison, Price Transparency & Total Landed Cost — **COMPLETED**  

---

## 📋 Table of Contents
1. [Executive Summary & Completed Phases at a Glance](#1-executive-summary--completed-phases-at-a-glance)
2. [Phase 1 Recap: Foundation & Authentication](#2-phase-1-recap-foundation--authentication)
3. [Phase 2: Buyer Profile, Addresses & Account Settings (In-Depth & Simple)](#3-phase-2-buyer-profile-addresses--account-settings-in-depth--simple)
   - [2.1 Business & Real-World Purpose](#21-business--real-world-purpose)
   - [2.2 Page 1: Buyer Profile Management (`/buyer/profile`)](#22-page-1-buyer-profile-management-buyerprofile)
   - [2.3 Page 2: Delivery Address Management (`/buyer/addresses`)](#23-page-2-delivery-address-management-buyeraddresses)
   - [2.4 Page 3: Account Security & Preferences (`/buyer/settings`)](#24-page-3-account-security--preferences-buyersettings)
   - [2.5 Backend Architecture & API Contracts (Phase 2)](#25-backend-architecture--api-contracts-phase-2)
4. [Phase 3: Agricultural Marketplace & Discovery (In-Depth & Simple)](#4-phase-3-agricultural-marketplace--discovery-in-depth--simple)
   - [3.1 Agricultural Context & The Core Problem Solved](#31-agricultural-context--the-core-problem-solved)
   - [3.2 Page 1: Marketplace Catalog (`/buyer/marketplace`)](#32-page-1-marketplace-catalog-buyermarketplace)
   - [3.3 Page 2: Produce Detail Page (`/buyer/marketplace/products/:productId`)](#33-page-2-produce-detail-page-buyermarketplaceproductsproductid)
   - [3.4 Page 3: Supplier & FPO Public Profile (`/buyer/marketplace/suppliers/:supplierId`)](#34-page-3-supplier--fpo-public-profile-buyermarketplacesupplierssupplierid)
   - [3.5 Key Agricultural Innovations & Components](#35-key-agricultural-innovations--components)
   - [3.6 Inventory Invariant & Seeding Engine](#36-inventory-invariant--seeding-engine)
   - [3.7 Backend Architecture & API Contracts (Phase 3)](#37-backend-architecture--api-contracts-phase-3)
5. [Phase 4: Supplier Comparison, Price Transparency & Total Landed Cost (In-Depth & Simple)](#5-phase-4-supplier-comparison-price-transparency--total-landed-cost-in-depth--simple)
   - [5.1 Agricultural Context & Why Total Landed Cost Matters](#51-agricultural-context--why-total-landed-cost-matters)
   - [5.2 Comparison Selection Tray & Management (`ComparisonSelectionBar` & `ProductCompareButton`)](#52-comparison-selection-tray--management-comparisonselectionbar--productcomparebutton)
   - [5.3 Dedicated Comparison Page (`/buyer/compare`)](#53-dedicated-comparison-page-buyercompare)
   - [5.4 Standard Unit Price Normalization (kg, Quintal, Metric Tonne)](#54-standard-unit-price-normalization-kg-quintal-metric-tonne)
   - [5.5 Quality Grade, Inspection & Freshness Comparison Matrix](#55-quality-grade-inspection--freshness-comparison-matrix)
   - [5.6 Interactive Total Landed Cost Calculator Widget & Mathematical Formula](#56-interactive-total-landed-cost-calculator-widget--mathematical-formula)
   - [5.7 Cross-Module Teammate Integrations in Phase 4](#57-cross-module-teammate-integrations-in-phase-4)
   - [5.8 Price Transparency, Audit Disclosures & Agmarknet 7-Day History](#58-price-transparency-audit-disclosures--agmarknet-7-day-history)
   - [5.9 Backend Architecture & API Contracts (Phase 4)](#59-backend-architecture--api-contracts-phase-4)
6. [Strict Scope Boundary & Security Rules](#6-strict-scope-boundary--security-rules)
7. [Complete Verification & Automated Test Results](#7-complete-verification--automated-test-results)
8. [Comprehensive Files & Components Summary](#8-comprehensive-files--components-summary)
9. [Viva / Presentation Speaking Script & Model Q&A](#9-viva--presentation-speaking-script--model-qa)
10. [Admin & Governance Portal (Isolated Container) — Every Tab & Every Button in Simple Words](#10-admin--governance-portal-isolated-container--every-tab--every-button-in-simple-words)
    - [10.1 How the Admin Portal Is Hidden & Isolated (`:8080` vs `:8081`)](#101-how-the-admin-portal-is-hidden--isolated-8080-vs-8081)
    - [10.2 Admin Sign-In Page (`/admin/login`)](#102-admin-sign-in-page-adminlogin)
    - [10.3 Shared Sidebar, Top Bar & Sign Out Controls (`AdminLayout`)](#103-shared-sidebar-top-bar--sign-out-controls-adminlayout)
    - [10.4 Tab 1: System Security & Access Management (`/admin`)](#104-tab-1-system-security--access-management-admin)
    - [10.5 Tab 2: Onboarding & KYC Verification (`/admin/users`)](#105-tab-2-onboarding--kyc-verification-adminusers)
    - [10.6 Tab 3: Fleet & Driver Eligibility (`/admin/fleet`)](#106-tab-3-fleet--driver-eligibility-adminfleet)
    - [10.7 Tab 4: Payment & Escrow Resolution (`/admin/disputes`)](#107-tab-4-payment--escrow-resolution-admindisputes)
    - [10.8 Admin Portal API & Files Reference](#108-admin-portal-api--files-reference)

---

## 1. Executive Summary & Completed Phases at a Glance

SasyaVahini is built to bridge the gap between rural Indian agriculture (smallholder farmers aggregated through Farmer Producer Organizations) and urban procurement (individual households as well as restaurants, food processors, and wholesale retailers).

| Phase | Module / Capability | Status | Key Highlights |
| :--- | :--- | :---: | :--- |
| **Phase 1** | **Foundation & Buyer Onboarding** | ✅ **COMPLETED** | Docker compose, PostgreSQL 15 via Prisma, JWT security, Dual-mode registration (Consumer vs Business), Forgot/Reset password. |
| **Phase 2** | **Buyer Profile & Account Workspace** | ✅ **COMPLETED** | Sourcing preferences, GSTIN validation, Multi-address management with default selector, Notification settings, Password security engine. |
| **Phase 3** | **Marketplace Discovery & FPO Integration** | ✅ **COMPLETED** | Dynamic categories, multi-param search & filtering, live APMC Mandi savings badges, stock inventory tracking, detailed crop specifications, verified supplier profiles. |
| **Phase 4** | **Supplier Comparison & Total Landed Cost** | ✅ **COMPLETED** | Multi-supplier comparison (2–4 lots), unit price normalization (kg/qtl/tonne), interactive Total Landed Cost calculator, Two-Tier Logistics integration, Agmarknet history. |
| **Phase 5** | **Procurement Cart, Orders & Escrow** | ⏳ *Next Phase* | Batch checkout, digital order contracting, two-tier logistics dispatch trigger, escrow payout release. |

---

## 2. Phase 1 Recap: Foundation & Authentication

In Phase 1, we established the full-stack baseline:
1. **Containerized Multi-Service Architecture:** Dockerized PostgreSQL 15, Node.js/Express REST backend, and React 18/Vite frontend with hot-reload.
2. **Relational Database Model:** Prisma ORM schema featuring users, produce batches, order status transitions, logistics milestones, and multi-role access control (`FARMER`, `FPO`, `BUYER`, `LOGISTICS`, `ADMIN`).
3. **Buyer Onboarding Pages:**
   - Dual-mode registration: Individual Consumers sign up with name, email, and phone; Commercial Business Buyers provide Organization Name, Business Category, and verified GSTIN.
   - Interactive password complexity checklist (8+ chars, uppercase, digit).
   - Secure login with JWT access tokens and HTTP-only refresh tokens.
   - Self-service Forgot Password and Reset Password token workflows.

---

## 3. Phase 2: Buyer Profile, Addresses & Account Settings (In-Depth & Simple)

### 2.1 Business & Real-World Purpose
In Indian agricultural procurement, buyers have diverse operational needs:
- An **Individual Consumer** orders produce for household consumption and needs simple residential delivery addresses and delivery SMS updates.
- A **Business Buyer** (e.g., a hotel chain in Pune or a food processing unit in Nashik) requires legal tax compliance (**GSTIN**), specific sourcing regions, target procurement volumes, and multiple commercial warehouse delivery addresses.

Phase 2 built the entire authenticated buyer management workspace to satisfy both user types seamlessly.

---

### 2.2 Page 1: Buyer Profile Management (`/buyer/profile`)

#### 💡 In Simple Words:
> *"This page is your digital ID card and procurement preference center. You can update your contact details, enter your company name and GST number if you're a business, and specify which crops and farming states you want to procure from."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/profile` (embedded dynamically in `BuyerDashboard.jsx`).
* **Component:** `frontend/src/pages/buyer/BuyerProfilePage.jsx`.
* **Features:**
  1. **Personal Information Section:**
     - Editable **Full Name**, **Email Address** (read-only for identity safety), and **10-digit Phone Number**.
  2. **Role & Verification Badges:**
     - Displays `BUYER` role badge and account status (`VERIFIED BUYER` vs `PENDING KYC`).
  3. **Context-Aware Business Information (For B2B Buyers):**
     - **Organization Name:** Legal business entity name.
     - **Business Type Selector:** Restaurant, Hotel, Wholesaler, Supermarket, Food Processor, or Exporter.
     - **GSTIN Field:** Validates Indian GST number syntax (15-character alphanumeric, e.g. `27AAPFU0939F1ZV`).
  4. **Agricultural Sourcing Preferences:**
     - **Preferred Crop Categories:** Vegetables, Fruits, Grains, Pulses, Spices.
     - **Preferred Sourcing Regions:** Target states (e.g. Maharashtra, Madhya Pradesh, Gujarat).
     - **Procurement Capacity:** Typical monthly procurement lot size (e.g., 500 kg to 10,000 kg).
* **API Endpoints:**
  - `GET /api/buyer/profile`: Retrieves profile details and business records.
  - `PATCH /api/buyer/profile`: Validates inputs with Zod schemas and saves updates atomically to PostgreSQL.

---

### 2.3 Page 2: Delivery Address Management (`/buyer/addresses`)

#### 💡 In Simple Words:
> *"This page is your address book. You can save multiple delivery locations (like your home, central warehouse, or branch store), label them, and choose which one is the default destination for logistics trucks."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/addresses`.
* **Component:** `frontend/src/pages/buyer/BuyerAddressesPage.jsx`.
* **Features:**
  1. **Multi-Address Cards:**
     - Displays Recipient Name, Address Lines 1 & 2, City, District, State, Pincode, and Contact Phone.
     - **Tag Types:** `HOME`, `BUSINESS`, `WAREHOUSE`, `BILLING`.
     - **Default Address Pill:** Visual indicator marking the default delivery destination.
  2. **Add / Edit Modal Dialog:**
     - Interactive modal with Indian PIN code auto-formatting, district selection, and unloading delivery instructions (e.g. *"Enter Gate 3, ramp unloading dock #2"*).
  3. **Actions:** Set as Default, Edit, and Delete address with confirmation protection.
* **API Endpoints:**
  - `GET /api/buyer/addresses`: Lists all addresses for the logged-in buyer.
  - `POST /api/buyer/addresses`: Creates and validates a new address record.
  - `PATCH /api/buyer/addresses/:id`: Updates an existing address.
  - `DELETE /api/buyer/addresses/:id`: Removes an address record.
  - `PATCH /api/buyer/addresses/:id/default`: Atomically updates default flag across addresses in a database transaction.

---

### 2.4 Page 3: Account Security & Preferences (`/buyer/settings`)

#### 💡 In Simple Words:
> *"This page controls your privacy, notifications, and security. You can change your password, choose your preferred language (English, Hindi, Marathi), and toggle WhatsApp or SMS order alerts."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/settings`.
* **Component:** `frontend/src/pages/buyer/BuyerSettingsPage.jsx`.
* **Features:**
  1. **Notification Preferences:** Toggles for WhatsApp Procurement Alerts, SMS Out-for-Delivery Pings, Email Invoices, and Mandi Price Surge Alerts.
  2. **Regional Interface Localization:** Select preferred interface language (`English`, `हिंदी`, `मराठी`).
  3. **Security & Password Change:** Verifies old password using `bcrypt.compare`, validates new password strength, and issues new security audit logs.
* **API Endpoints:**
  - `GET /api/buyer/settings`: Fetches current preference flags.
  - `PATCH /api/buyer/settings`: Updates notification flags and localization preferences.
  - `POST /api/buyer/change-password`: Verifies current password hash and persists updated bcrypt hash.

---

### 2.5 Backend Architecture & API Contracts (Phase 2)
All Phase 2 endpoints are protected by `authenticate` (validating JWT signature and expiry) and `requireRole('BUYER')`:
- Data access strictly scoped: Buyers can **only** read and modify their own records (`where: { buyerId: req.user.buyerProfile.id }`).
- Input validation: All payloads pass through Zod schemas (`updateBuyerProfileSchema`, `addressSchema`, `changePasswordSchema`) producing standardized `422 VALIDATION_ERROR` responses on malformed input.

---

## 4. Phase 3: Agricultural Marketplace & Discovery (In-Depth & Simple)

### 3.1 Agricultural Context & The Core Problem Solved
Smallholder farmers in India typically sell to village aggregators or middleman brokers at 30% to 50% below terminal mandi rates. Meanwhile, commercial buyers pay inflated prices due to multiple layers of transportation, brokerage fees, and wastage.

Phase 3 built the **Live Agricultural Produce Marketplace** where buyers can discover fresh harvest lots aggregated directly by verified **Farmer Producer Organizations (FPOs)** and registered farmers.

---

### 3.2 Page 1: Marketplace Catalog (`/buyer/marketplace`)

#### 💡 In Simple Words:
> *"The main shopping catalog for farm produce. You can see tomatoes, onions, wheat, and turmeric listed directly by farming cooperatives, search by crop name or district, filter by organic certification, and see how much money you save compared to the government mandi price."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/marketplace`.
* **Component:** `frontend/src/pages/buyer/marketplace/MarketplacePage.jsx`.
* **Features:**
  1. **Interactive Hero Section:** Summarizes platform metrics (12 verified listings, average 14.5% below APMC Mandi benchmark rates, integrated cold chain logistics).
  2. **Search with Typeahead Autocomplete:** Debounced search querying crop names, districts, villages, and FPO names.
  3. **Dynamic Category Navigation:** Filter pills with live lot counts across `Vegetables`, `Fruits`, `Grains`, `Pulses`, and `Spices`.
  4. **Multi-Parameter Filter Sidebar:**
     - Quality Grade (`Grade A`, `Grade B`, `Grade C`, `Organic Premium`).
     - Dual-slider Price Range (₹0 to ₹500/kg).
     - Organic Certified toggle checkbox.
     - Stock Availability filter (`All Lots`, `In Stock >100kg`, `Low Stock <100kg`).
  5. **Sorting Selector:** Sort by `Recently Listed`, `Price: Low to High`, `Price: High to Low`, `Available Quantity: High to Low`, and `Freshness / Harvest Date`.
  6. **Responsive Product Grid:** Renders responsive produce cards with image fallback placeholders and skeleton loading pulses.

---

### 3.3 Page 2: Produce Detail Page (`/buyer/marketplace/products/:productId`)

#### 💡 In Simple Words:
> *"The complete specification sheet for a specific farm lot. It tells you the exact farm where it was grown, harvest date, how many days fresh it is, APMC mandi rate comparison, storage instructions, and the verified credentials of the farmer or FPO."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/marketplace/products/:productId`.
* **Component:** `frontend/src/pages/buyer/marketplace/ProductDetailPage.jsx`.
* **Features:**
  1. **Produce Gallery & Badges:** Crop visual with fallback placeholder, quality grade pill, and freshness index badge (`6d Fresh`).
  2. **APMC Mandi Rate Benchmark:** Shows direct farm gate price side-by-side with official APMC mandi benchmark (e.g. ₹18/kg vs Mandi ₹26/kg $\rightarrow$ Save 30.8%).
  3. **Batch Inventory Availability:** Shows currently available kg vs total lot harvest size with visual progress meter.
  4. **Agricultural Lot Specifications Table:** Scientific crop variety, quality grade, organic certification status, harvest date, expected shelf life, and storage conditions.
  5. **Supplier Provenance Card:** Farmer name, Aadhaar verification badge, FPO collective name, and district origin with a direct link to the supplier profile.
  6. **Related Produce Lots:** Horizontal carousel of other lots within the same category.

---

### 3.4 Page 3: Supplier & FPO Public Profile (`/buyer/marketplace/suppliers/:supplierId`)

#### 💡 In Simple Words:
> *"The public resume of a farming cooperative or individual farmer. It proves their legal authenticity (government registration number, member farmer count, verified certificates) and shows all the crops they currently have available."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/marketplace/suppliers/:supplierId`.
* **Component:** `frontend/src/pages/buyer/marketplace/SupplierProfilePage.jsx`.
* **Features:**
  1. **Supplier Hero Card:** FPO cooperative legal name (e.g. *Pune Sahakari Krishi Producer Company*), registration number (`MH-FPC-2023-001`), official district and state.
  2. **Trust & Governance Metrics:**
     - Cooperative member count (35 farmer members pooled).
     - Verified Registration Certificate badge.
     - Sourcing hub location pin.
  3. **Active Produce Inventory Catalog:** Grid of all active agricultural lots aggregated under this FPO collective.
  4. **Farmer Privacy Protection:** Strict anti-disintermediation compliance ensuring private phone numbers and personal Aadhaar records are protected while verifying trust credentials.

---

### 3.5 Key Agricultural Innovations & Components
1. **ProductCard (`ProductCard.jsx`):** Compact agricultural card displaying crop name, village/district origin, FPO attribution, APMC benchmark savings badge, stock ratio indicator bar, and direct CTA.
2. **Freshness Index Calculator:** Automatically calculates days elapsed since harvest (`Date.now() - harvestDate`) to provide buyers with accurate perishable shelf-life information.
3. **Mandi Benchmark Savings Engine:** Compares farm-gate asking prices against Agmarknet regional mandi benchmarks, highlighting true cost advantages.

---

### 3.6 Inventory Invariant & Seeding Engine
* **Mathematical Invariant:**
  $$\text{availableQtyKg} = \max(0, \text{totalQuantityKg} - \text{reservedQty} - \text{soldQty})$$
  Ensures that inventory is never oversold or double-booked.
* **Authoritative Seed Database (`seed.js`):**
  Seeds 12 authentic agricultural lots into PostgreSQL across Maharashtra corridors:
  - *Grade A Tomatoes* (Manchar village, Pune)
  - *Nashik Red Onions (Lots A, B, and C)*
  - *Salem Turmeric Fingers* (Walwa, Sangli)
  - *Tur Dal / Pigeon Pea* (Ausa, Latur)
  - *Sharbati Golden Wheat* (Ashta, Sehore), etc.

---

### 3.7 Backend Architecture & API Contracts (Phase 3)
* `GET /api/marketplace/categories`: Groups active listings by category and computes live item counts and starting prices.
* `GET /api/marketplace/products`: Comprehensive multi-parameter search, filtering, and sorting endpoint supporting pagination.
* `GET /api/marketplace/products/:id`: Retrieves lot details, mandi savings benchmarks, and related produce lots.
* `GET /api/marketplace/suppliers/:supplierId`: Fetches public FPO/farmer trust credentials.
* `GET /api/marketplace/suppliers/:supplierId/products`: Lists all active lots belonging to a specific supplier.
* `GET /api/marketplace/search/suggestions`: Fast typeahead autocomplete for crops and districts.

---

## 5. Phase 4: Supplier Comparison, Price Transparency & Total Landed Cost (In-Depth & Simple)

### 5.1 Agricultural Context & Why Total Landed Cost Matters

#### 💡 In Simple Words:
> *"When buying 500 kg of onions, the cheapest farm price isn't always the best deal! If Farm A sells at ₹18/kg but is 150 km away with high truck freight, while Farm B sells at ₹20/kg just 15 km away, Farm B might actually be cheaper overall. Phase 4 gives buyers an interactive calculator and side-by-side comparison matrix showing the real **Total Landed Cost** (Produce Price + Two-Tier Delivery Truck Freight + Handling + Platform Fee) so buyers make smart, transparent procurement decisions."*

#### 🔍 Detailed Technical Context:
In agricultural B2B and institutional procurement, listed farm-gate prices represent only a fraction of total procurement expenditures. A procurement manager must evaluate:
1. **Landed Logistics Freight:** Heavy perishable commodities require specialized transport (e.g. 2.5T refrigerated trucks, tempos). Freight costs scale directly with distance and vehicle type.
2. **Handling & Consolidation Fees:** Labor costs for loading, sorting, and aggregation at rural FPO centers.
3. **Quality & Grade Discrepancies:** Grade A export quality vs Grade B standard commercial grade.
4. **Minimum Order Quantities (MOQs):** Distinguishing retail consumer quantities ($5\text{ kg}$) from commercial freight thresholds ($50\text{--}100\text{ kg}$).
5. **Statutory Tax Exemption:** Clear verification that raw unprocessed agricultural produce is 0% GST exempt under Indian Tax Codes.

Phase 4 built the complete **Multi-Supplier Comparison & Total Landed Cost Engine** to solve these challenges.

---

### 5.2 Comparison Selection Tray & Management (`ComparisonSelectionBar` & `ProductCompareButton`)

#### 💡 In Simple Words:
> *"Whenever you browse produce cards or open a crop detail page, you will see a 'Compare' button. Clicking it adds that crop to a floating comparison bar at the bottom of your screen. You can select 2 to 4 crops to compare side-by-side, remove them, or clear them anytime."*

#### 🔍 Detailed Technical Breakdown:
* **Components:**
  - [`ProductCompareButton.jsx`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/frontend/src/components/buyer/comparison/ProductCompareButton.jsx): Compact toggle for product cards and prominent button for detail pages.
  - [`ComparisonSelectionBar.jsx`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/frontend/src/components/buyer/comparison/ComparisonSelectionBar.jsx): Sticky floating tray at the bottom of the buyer viewport.
  - [`CompareContext.jsx`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/frontend/src/context/CompareContext.jsx): Global React state provider wrapped in `main.jsx`.
* **Rules & Invariants:**
  1. **Strict 2–4 Limit:** Requires at least 2 listings to compare; caps maximum selection at 4 listings to prevent unusable UI overflow.
  2. **Duplicate Prevention:** Toggling an already-selected lot removes it cleanly without duplicate keys.
  3. **Cross-Navigation Persistence:** Selection state synchronizes with `sessionStorage` (`sasyavahini_buyer_compare_v1`), preserving selections when navigating between tabs.
  4. **Commodity Warning:** Automatically detects if a buyer selects different produce commodities (e.g. *Tomato* vs *Onion*) and issues an advisory toast notification.

---

### 5.3 Dedicated Comparison Page (`/buyer/compare`)

#### 💡 In Simple Words:
> *"The dedicated side-by-side comparison screen. It puts 2 to 4 chosen farm lots next to each other in a clean grid, compares their unit prices, quality grades, stock availability, and road distance, and lets you enter a quantity to see the exact total cost breakdown."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/compare` (also reachable via URL params: `/buyer/compare?items=id1,id2`).
* **Component:** [`frontend/src/pages/buyer/comparison/ComparisonPage.jsx`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/frontend/src/pages/buyer/comparison/ComparisonPage.jsx).
* **Navigation Integration:** Directly integrated into `BuyerDashboard.jsx` top navigation tabs with an active item count badge (`Compare Produce (N)`).
* **Persona Switching:** Top toggle switches between **Consumer (B2C) Mode** and **Wholesale (B2B) Mode**, updating display emphasis between retail packaging vs bulk MOQs.
* **Commodity Comparability Banner:**
  - **Identical Commodity:** Green badge: *"Direct side-by-side comparison across verified [Crop] suppliers."*
  - **Different Commodities/Varieties:** Amber warning banner explaining that price differences reflect differing crop characteristics.

---

### 5.4 Standard Unit Price Normalization (kg, Quintal, Metric Tonne)

#### 💡 In Simple Words:
> *"Wholesale buyers buy in quintals or tonnes, while household consumers buy in kilograms. This feature automatically converts every listed price into standard Indian agricultural units so you can compare rates accurately."*

#### 🔍 Detailed Technical Breakdown:
To eliminate confusion across different packaging formats, the backend normalizes all listing prices into standard metrics:
- **Price per Kilogram ($1\text{ kg}$):** Original base listing rate (e.g. ₹$20/\text{kg}$).
- **Price per Quintal ($100\text{ kg}$):** $\text{askingPricePerKg} \times 100$ (e.g. ₹$2,000/\text{qtl}$).
- **Price per Metric Tonne ($1,000\text{ kg}$):** $\text{askingPricePerKg} \times 1,000$ (e.g. ₹$20,000/\text{t}$).
- **APMC Mandi Benchmark:** Compares each supplier's rate against the current official Agmarknet terminal rate, showing direct farm savings percentages.

---

### 5.5 Quality Grade, Inspection & Freshness Comparison Matrix

#### 💡 In Simple Words:
> *"Not all produce is equal. Here you can see Grade A vs Grade B, whether it is organic certified, how many days ago it was harvested, what crates it is packed in, and whether the platform verified the farm inspection."*

#### 🔍 Detailed Technical Breakdown:
* **Quality Grade:** `Grade A` (Premium export/retail), `Grade B` (Standard commercial), `Grade C` (Processing), `Organic Premium`.
* **Platform Inspection Status:** Differentiates *"Platform Verified Inspection"* (FPO certificate or Aadhaar KYC verified) from *"Farmer Declared"*.
* **Harvest Freshness Index:** Dynamic counter showing days since harvest.
* **Packaging & Storage Specifications:**
  - Vegetables / Fruits: Ventilated food-grade crates with cold-chain recommendation ($10\text{--}14^\circ\text{C}$).
  - Grains / Pulses: Moisture-resistant aerated jute gunny bags with ambient dry storage.

---

### 5.6 Interactive Total Landed Cost Calculator Widget & Mathematical Formula

#### 💡 In Simple Words:
> *"Type in how many kilograms you want to buy (e.g., 100 kg or 500 kg), and the calculator instantly computes the exact bill for each supplier: product cost + delivery truck freight + ₹0.50/kg handling fee + 2% platform fee. It also checks if the supplier actually has enough stock to fulfill your order!"*

#### 🔍 Mathematical Formula & Auditable Components:
$$\text{Total Landed Cost} = \text{Product Cost} + \text{Two-Tier Delivery Cost} + \text{Handling Fee} + \text{Platform Fee} - \text{Bulk Incentive}$$

Where:
1. **$\text{Product Cost} = \text{askingPricePerKg} \times \text{quantityKg}$**
2. **$\text{Two-Tier Delivery Cost}$:** Calculated using Shanmukhananda's vehicle fleet specifications and road distance:
   $$\text{Delivery Cost} = \text{Base Fare} + (\text{Road Km} \times \text{Vehicle Per-Km Rate})$$
   - Payload $\le 1,500\text{ kg} \rightarrow$ **Tempo** ($\text{Base Fare: } ₹500, \text{Rate: } ₹18/\text{km}$)
   - Payload $1,501\text{ to } 3,000\text{ kg} \rightarrow$ **Mini-Truck** ($\text{Base Fare: } ₹800, \text{Rate: } ₹24/\text{km}$)
   - Payload $> 3,000\text{ kg} \rightarrow$ **Truck** ($\text{Base Fare: } ₹1,500, \text{Rate: } ₹32/\text{km}$)
   - Local district deliveries ($\le 10\text{ km}$): Flat 50% base fare discount.
3. **$\text{Handling & Aggregation Fee} = ₹0.50/\text{kg} \times \text{quantityKg}$** (from `logistics.config.js`).
4. **$\text{Platform Facilitation Fee} = \text{Product Cost} \times 2\%$** (from `logistics.config.js`).
5. **$\text{Taxes} = ₹0.00$** (Raw agricultural produce is 0% GST exempt under GST Notification No. 2/2017-Central Tax).
6. **$\text{Bulk Volume Incentive} = \text{Product Cost} \times 3\%$** for bulk orders $\ge 1,000\text{ kg}$.

#### 📊 Live Fulfillment Invariants:
- **`CAN_FULFILL` (Green Badge):** Supplier inventory has sufficient available stock ($\text{availableQtyKg} \ge \text{quantityKg}$) and meets MOQ.
- **`INSUFFICIENT_STOCK` (Red Badge):** Displays exact shortfall: $-\text{shortfallKg} = \text{quantityKg} - \text{availableQtyKg}$.
- **`BELOW_MINIMUM_ORDER` (Amber Badge):** Requested quantity is below supplier MOQ threshold.

---

### 5.7 Cross-Module Teammate Integrations in Phase 4

| Teammate / Module | How it Integrates into Phase 4 Buyer Comparison |
| :--- | :--- |
| **Member 2: Shankar Narayana Reddy** (`feature/farmer-fpo`) | Supplies authoritative crop lots from the PostgreSQL `ProduceListing` table, FPO legal entity names, smallholder member counts, and verified farmer credentials. |
| **Member 4: Shanmukhananda Reddy** (`feature/logistic`) | Supplies Two-Tier Logistics fleet tiers (Tempo, Mini-Truck, Truck), per-km vehicle rates from [`logistics.config.js`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/backend/src/config/logistics.config.js), and road distance estimation using `estimatedRoadKm()` from [`utils/geo.js`](file:///C:/Users/ganga/OneDrive/Desktop/capstone-fpo/SasyaVahini/backend/src/utils/geo.js). |
| **Member 5: Gowtham Reddy** (`feature/demand-forecasting`) | Supplies regional Agmarknet terminal Mandi modal benchmark rates and savings percentages against terminal markets. |

---

### 5.8 Price Transparency, Audit Disclosures & Agmarknet 7-Day History

#### 💡 In Simple Words:
> *"We don't show fake discounts or invented prices. Everything is backed by government APMC mandi data, official GST rules, and true distance-based transport costs. If historical data exists for a crop, we show the real 7-day price trend."*

#### 🔍 Detailed Technical Breakdown:
- **Audit Disclosures Card:** Transparently explains the four pillars of SasyaVahini pricing (Direct Farm Gate Price, Two-Tier Logistics formula, Handling Fee, and 0% GST tax exemption).
- **Objective Highlights:** Labels individual objective metrics (*Lowest Product Price*, *Lowest Landed Cost*, *Highest Available Stock*, *Lowest Delivery Distance*) rather than an arbitrary "Best Supplier" label.
- **7-Day Agmarknet Price Trajectory:** For crops with historical data (e.g. *Tomato*, *Onion*), calls `GET /api/marketplace/compare/price-history` to render a 7-day terminal mandi modal rate trend table. Strictly omits fake data if no records exist.

---

### 5.9 Backend Architecture & API Contracts (Phase 4)

#### 1. `GET /api/marketplace/compare` (and `/api/buyer/compare`)
* **Query Parameters:** `ids=id1,id2,id3`, `sampleQuantityKg=100`, `buyerType=INDIVIDUAL|BUSINESS`, `destLat`, `destLng`.
* **Validation:** Rejects requests with fewer than 2 IDs or more than 4 IDs with structured `422 VALIDATION_ERROR`.
* **Response Payload:** Returns commodity comparability status, normalized unit prices (kg, qtl, tonne), quality grades, freshness, supplier provenance, and estimated logistics delivery charges.

#### 2. `POST /api/marketplace/compare/calculate` (and `/api/buyer/compare/calculate`)
* **Request Body:** `{ listingIds: string[], quantityKg: number, destLat?: number, destLng?: number, buyerType?: string }`.
* **Validation:** Validates array length ($2\text{--}4$) and quantity ($1\text{ to }50,000\text{ kg}$).
* **Response Payload:** Returns detailed cost breakdown (product cost, delivery cost, handling fee, platform fee, taxes, bulk discount, total landed cost, and effective rate per kg) and fulfillment capability flags for every supplier.

#### 3. `GET /api/marketplace/compare/price-history` (and `/api/buyer/compare/price-history`)
* **Query Parameters:** `crop=Tomato`.
* **Response Payload:** Returns 7-day Agmarknet corridor modal price points or transparent notice if historical records are pending.

---

## 6. Strict Scope Boundary & Security Rules

To ensure clean architecture and avoid premature implementation of future phases:
- ❌ **No Shopping Cart / Checkout:** Preserved existing navigation placeholders without premature order contracting.
- ❌ **No Payments / Escrow Gateway:** Payment gateway and escrow release triggers strictly belong to Phase 5.
- ❌ **No Changes to Teammate Portals:** Zero modifications to `/farmer`, `/fpo`, `/logistics`, or `/admin`. All cross-module communication operates through shared database entities and service interfaces.
- 🔒 **Security & Validation:** All comparison requests are validated server-side. The backend never trusts client-supplied financial totals or logistics rates.

---

## 7. Complete Verification & Automated Test Results

### 🧪 Frontend Vitest Test Suite (`npm test`)
```
 RUN  v1.6.1 /app/frontend

 ✓ src/test/listingHelpers.test.js  (4 tests)
 ✓ src/test/voiceFormParser.test.js  (7 tests)
 ✓ src/test/components.test.jsx  (4 tests)
 ✓ src/test/buyerAuth.test.jsx  (3 tests)
 ✓ src/test/buyerPhase2.test.jsx  (7 tests)
 ✓ src/test/MarketplacePhase3.test.jsx  (4 tests)
 ✓ src/test/BuyerComparisonPhase4.test.jsx  (4 tests)

 Test Files  7 passed (7)
      Tests  33 passed (33) (100% SUCCESS RATE)
   Duration  5.43s
```

### 📦 Frontend Production Build (`vite build`)
```
vite v5.4.21 building for production...
✓ 1670 modules transformed.
dist/index.html                     0.74 kB │ gzip:   0.43 kB
dist/assets/index-6pzUAH-a.css    140.89 kB │ gzip:  28.74 kB
dist/assets/index-CrFk8RRe.js   1,112.83 kB │ gzip: 308.65 kB
✓ built in 27.71s with 0 errors.
```

### ⚙️ Backend Jest Test Suite (`npx jest --runInBand --forceExit`)
```
PASS tests/logistics.unit.test.js
PASS tests/auth.test.js
PASS tests/buyerPhase2.test.js
PASS tests/farmerFpoPortal.test.js
PASS tests/two-tier-logistics.test.js
PASS tests/buyerMarketplacePhase3.test.js
PASS tests/marketplace.test.js
PASS tests/farmerFpoBusinessRules.test.js

Test Suites: 8 passed, 8 total
Tests:       103 passed, 103 total (100% SUCCESS RATE)
Snapshots:   0 total
Time:        13.035 s
```

---

## 8. Comprehensive Files & Components Summary

### Phase 4 Files Created:
| File Path | Description |
| :--- | :--- |
| `frontend/src/context/CompareContext.jsx` | Global React context for managing comparison selection (2–4 limit, sessionStorage, duplicate prevention). |
| `frontend/src/components/buyer/comparison/ComparisonSelectionBar.jsx` | Sticky floating comparison bar with crop chips, counter, "Compare Now", and "Clear" actions. |
| `frontend/src/components/buyer/comparison/ProductCompareButton.jsx` | Reusable compare toggle button with compact and standard variants. |
| `frontend/src/pages/buyer/comparison/ComparisonPage.jsx` | Complete comparison dashboard with side-by-side specs, Total Landed Cost calculator, and audit disclosures. |
| `frontend/src/test/BuyerComparisonPhase4.test.jsx` | Vitest suite testing comparison selection, button toggles, floating tray, and comparison page. |

### Phase 4 Files Modified (Buyer Module Only):
| File Path | Description |
| :--- | :--- |
| `backend/src/controllers/marketplace.controller.js` | Implemented `getComparisonData`, `calculateLandedCost`, and `getPriceHistory` with logistics and APMC integrations. |
| `backend/src/routes/marketplace.routes.js` | Registered comparison endpoints (`/compare`, `/compare/calculate`, `/compare/price-history`). |
| `backend/src/routes/buyer.routes.js` | Registered comparison endpoints under `/api/buyer/compare`. |
| `frontend/src/services/marketplaceApi.js` | Added client methods for `getComparisonData`, `calculateLandedCost`, and `getPriceHistory`. |
| `frontend/src/components/buyer/marketplace/ProductCard.jsx` | Embedded `ProductCompareButton` into produce card header badges. |
| `frontend/src/pages/buyer/marketplace/ProductDetailPage.jsx` | Embedded standard `ProductCompareButton` alongside produce specifications. |
| `frontend/src/pages/buyer/BuyerDashboard.jsx` | Integrated tab routing for `/buyer/compare`, top navigation pill, and floating `<ComparisonSelectionBar />`. |
| `frontend/src/main.jsx` | Mounted `<CompareProvider>` into global application root. |
| `frontend/src/styles/marketplace.css` | Added styling for comparison matrix, floating bar, and calculator cards. |

---

## 9. Viva / Presentation Speaking Script & Model Q&A

### 🎤 Presentation Speaking Script (2-Minute Summary)
> *"Respected evaluators, in **Phase 4**, we implemented the **Supplier Comparison, Price Transparency & Total Landed Cost Engine** based on Problem Statement ID 26033.*  
>  
> *A major flaw in agricultural procurement is that buyers focus solely on the listed farm-gate price without considering transportation freight and handling. In SasyaVahini, buyers can select 2 to 4 produce lots directly from the marketplace and compare them side-by-side.*  
>  
> *We introduced four key technical innovations:*  
> *1. **Standard Unit Price Normalization:** Converting farm rates automatically into Price per Kilogram, Price per Quintal ($100\text{ kg}$), and Price per Tonne ($1,000\text{ kg}$).*  
> *2. **Interactive Total Landed Cost Calculator:** An auditable calculator that accepts a procurement quantity (e.g., $100\text{ kg}$ or $500\text{ kg}$) and computes: Produce Cost + Two-Tier Road Freight (calculated via Shanmukhananda's vehicle fleet rates and road distance) + Handling Fee (₹0.50/kg) + Platform Fee (2%) with verified 0% GST exemption.*  
> *3. **Live Fulfillment Invariant Validation:** Checking real-time inventory to verify whether a supplier can fulfill the requested quantity, flagging stock shortfalls or MOQ violations.*  
> *4. **Objective Sourcing Highlights:** Objectively highlighting lowest product price, lowest landed cost, and highest stock without biased or fabricated 'Best Supplier' labels.*  
>  
> *All 103 backend tests and 33 frontend tests are passing with a 100% success rate, and Vite compiles cleanly with zero errors."*

---

### ❓ Model Q&A for Evaluators

#### Q1: Why is Total Landed Cost calculation superior to standard marketplace price comparison?
**Answer:**  
*"Agricultural commodities are bulky and perishable. A farm selling onions at ₹18/kg that is 200 km away will incur significantly higher road freight charges than an FPO selling at ₹20/kg located 15 km away. Our Total Landed Cost calculator integrates with Member 4's Two-Tier Logistics engine to compute the true delivered cost per kilogram, ensuring buyers make economically sound decisions."*

#### Q2: How does your comparison engine normalize prices across different units?
**Answer:**  
*"The database stores produce rates in standard ₹/kg. The backend normalizes this into commercial agricultural metrics: Price/kg $\times 100$ for Price per Quintal, and $\times 1,000$ for Price per Metric Tonne. This allows both household consumers buying in kilograms and institutional wholesalers buying in quintals or tonnes to evaluate pricing in their preferred trading unit."*

#### Q3: How do you handle commodity differences when a buyer selects different produce types?
**Answer:**  
*"The comparison engine parses crop names and categories server-side. If the buyer selects identical crops (e.g. all tomatoes), it displays a green 'Identical Commodity' badge. If varieties differ or if different categories are selected (e.g. tomatoes vs onions), the system presents an amber transparency banner warning the buyer that price and quality metrics reflect distinct commodity characteristics."*

#### Q4: Why are taxes calculated as ₹0 in the landed cost breakdown?
**Answer:**  
*"Under Indian tax regulations (GST Notification No. 2/2017-Central Tax), fresh, unprocessed agricultural produce is exempt from GST (0% tax rate). Rather than omitting tax information or inventing percentages, our calculator explicitly discloses the ₹0 tax line and cites the legal statutory exemption for complete financial transparency."*

---
*Maintained by Member 3 (Buyer & Marketplace Module) — SasyaVahini Team.*

---

## 10. Admin & Governance Portal (Isolated Container) — Every Tab & Every Button in Simple Words

The Admin Portal is built so that **only authorized `ADMIN` accounts** can open it, and it focuses strictly on **4 core governance responsibilities**:
1. **System Security & Access Management** (managing admin accounts, checking platform health, viewing financial override records)
2. **Onboarding & KYC Verification** (approving or blocking Farmers, FPOs, Buyers, and Logistics operators)
3. **Fleet & Driver Eligibility** (checking commercial vehicle permits and active driving licences)
4. **Payment & Escrow Resolution** (holding buyer money in escrow until delivery and resolving quality or weight disputes)

---

### 10.1 How the Admin Portal Is Hidden & Isolated (`:8080` vs `:8081`)

#### 💡 In Simple Words:
> *"Regular users (Farmers, FPOs, Buyers, and Drivers) visit the main website on port `8080` and cannot see or open any Admin page. Only administrators open the separate Admin Portal on port `8081`."*

| Docker Service / Port | What It Serves | Admin Access Rule |
| :--- | :--- | :--- |
| **`frontend` (`http://localhost:8080`)** | Public SasyaVahini app (`VITE_APP_MODE=public`) | Admin routes are excluded from the build, and Nginx returns **`404`** for `/admin*` and `/api/admin/*`. |
| **`admin` (`http://localhost:8081`)** | Dedicated Admin Portal (`frontend/admin.html` + `AdminApp.jsx`) | Allows only `role === 'ADMIN'`, proxies only `/api/admin/`, `/api/auth/`, and `/api/health`, and returns **`404`** on other `/api/` paths. |
| **Fresh Database Setup (`ensureAdmin.js`)** | Default `Admin` account bootstrap | Creates one active `Admin` account (`admin@demo.sasyavahini.in` by default) with clean empty data unless `SEED_DEMO_DATA=true`. |

---

### 10.2 Admin Sign-In Page (`/admin/login`)

#### 💡 In Simple Words:
> *"The locked front door for the Admin Portal. Only an account with the `ADMIN` role can enter."*

* **Inputs:**
  * **`Administrator Email`**: Type the admin email ID.
  * **`Password`**: Type the admin password.
* **Button:**
  * **`Sign In to Admin Console`**: Checks email/password format and calls `/api/auth/login`. If a Farmer, FPO, Buyer, or Logistics user tries to log in here, it immediately logs them out and blocks entry with an access-denied message. Only an `ACTIVE` `ADMIN` is taken into `/admin`.

---

### 10.3 Shared Sidebar, Top Bar & Sign Out Controls (`AdminLayout`)

#### 💡 In Simple Words:
> *"The outer frame shown on every Admin screen: it lets you switch between the 4 Admin tabs, confirms PostgreSQL is connected, and lets you sign out."*

* **Mobile Menu Toggle Button (☰ / `X` icon, shown on small screens):** Opens or closes the left sidebar menu.
* **Sidebar Green Pill (`Platform Status: Operational`):** Live status badge for the administration portal.
* **Left Sidebar — The 4 Main Module Tabs:**
  1. **`System Security & Access`** (`/admin`) — *"Admin roles, platform health & overrides"*
  2. **`Onboarding & KYC Verification`** (`/admin/users`) — *"Review Farmers, FPOs, Buyers & Logistics"*
  3. **`Fleet & Driver Eligibility`** (`/admin/fleet`) — *"Commercial permits & active licences"*
  4. **`Payment & Escrow Resolution`** (`/admin/disputes`) — *"Held funds & quality/weight disputes"*
* **Top Context Header Bar (desktop):** Displays `Portal / <Current Page Name>`, a green **`PostgreSQL Connected`** indicator, the `ADMIN` badge + current admin's name (e.g., `Admin`), and a **`Sign Out`** button.
* **Bottom Sidebar User Card:** Displays `Authenticated Role`, `ADMIN` badge, current admin name and email, and a **`Sign Out`** button that clears your session and returns to `/admin/login`.

---

### 10.4 Tab 1: System Security & Access Management (`/admin`)

#### 💡 In Simple Words:
> *"The control room for admins. Here you see if the database is healthy, add or disable other admin accounts, jump straight to pending queues, and review every financial override or security change."*

#### Header Buttons:
* **`Add Admin Role`**: Opens the **`Create New Administrator Role`** popup modal to add another admin account.
  * *Popup Fields:* `Full Name *`, `Email Address *`, `Phone Number *`, `Designation` (default `Governance Officer`), `Initial Password *` (minimum 8 characters).
  * *Popup Buttons:* **`X`** (top-right close), **`Cancel`**, and **`Create Admin Account`** (saves the new `ADMIN` user + `AdminProfile` and logs it to `AuditLog`).
* **`Refresh`**: Reloads platform health, admin list, and audit records from the backend.

#### 4 Top Overview Cards:
* **`Platform Health`** *(info card)*: Shows whether PostgreSQL is `Operational` (`CONNECTED`) or needs attention (`Check DB`), database response latency in ms, and backend uptime in seconds.
* **`Onboarding & KYC Queue`** *(clickable card)*: Shows pending KYC accounts vs total registered partners; clicking opens **`Onboarding & KYC Verification`** (`/admin/users`).
* **`Fleet & Driver Eligibility`** *(clickable card)*: Shows combined pending vehicles + pending drivers count; clicking opens **`Fleet & Driver Eligibility`** (`/admin/fleet`).
* **`Payment & Escrow Resolution`** *(clickable card)*: Shows count of open disputes and total money currently held in escrow; clicking opens **`Payment & Escrow Resolution`** (`/admin/disputes`).

#### Administrator Accounts & Role Access Table:
Shows every `ADMIN` account (`Administrator`, `Email & Phone`, `Department / Designation`, `Status` badge `ACTIVE` or `SUSPENDED`, and `Access Control`):
* **`Current Session`** *(label on your own row)*: Replaces action buttons on your own logged-in row (and the backend also blocks self-suspension).
* **`Revoke Access`** *(red button on other `ACTIVE` admin rows)*: Suspends that admin account so they cannot sign in, and records `USER_SUSPENDED` in `AuditLog`.
* **`Restore Access`** *(green button on `SUSPENDED` admin rows)*: Re-activates that admin account, and records `USER_APPROVED` in `AuditLog`.

#### Financial Overrides & Security Audit Record Table:
Shows an audit trail of escrow settlements, manual overrides, KYC approvals, fleet checks, and admin role changes:
* **Filter Tabs:**
  * **`All Events`**: Shows all audit records.
  * **`Financial Overrides & Escrow`**: Shows only payment releases, escrow overrides, and order/dispute events.
  * **`Security & Roles`**: Shows registrations, approvals, suspensions, vehicle/driver checks, and admin changes.
* **Search Box (`Search actor or entity ID...`)**: Filters log rows by admin name, email, or entity ID.
* **`CSV` Button**: Downloads the displayed audit log rows as a `.csv` spreadsheet (`admin-financial-overrides-YYYY-MM-DD.csv`).
* **`View` Button** *(on each log row)*: Opens the **`Override & Security Event Details`** popup displaying the full JSON event record, with **`X`** and **`Close`** buttons.

---

### 10.5 Tab 2: Onboarding & KYC Verification (`/admin/users`)

#### 💡 In Simple Words:
> *"The identity verification desk. Before Farmers, FPOs, Buyers, or Transport Operators trade on SasyaVahini, you check their real documents here and either approve them or suspend fake accounts."*

#### Header Button:
* **`Refresh Directory`**: Reloads all stakeholder users and counts from PostgreSQL (`ADMIN` accounts do not appear in this user table).

#### 4 Clickable Summary Cards:
* **`Total Entities`**: Total registered Farmers, FPOs, Buyers, and Logistics operators.
* **`Onboarding Queue`** *(click to toggle filter)*: Filters to accounts that are pending or still have unverified KYC documents; click again to clear.
* **`Verified & Active`** *(click to toggle filter)*: Filters to `ACTIVE` trade-authorized accounts; click again to clear.
* **`Suspended Accounts`** *(click to toggle filter)*: Filters to `SUSPENDED` accounts blocked from operations; click again to clear.

#### Role Tabs, Search & Status Filters:
* **Role Filter Tabs:** **`All Roles`**, **`FARMER`**, **`FPO`**, **`BUYER`**, **`LOGISTICS`**.
* **Search Box (`Search by name, email, phone, GSTIN...`)**: Type text and press Enter to search by name, email, or phone.
* **Status Sub-Strip Buttons:** **`Any Status`**, **`Unverified / Onboarding Queue`**, **`PENDING VERIFICATION`**, **`ACTIVE`**, **`SUSPENDED`**.

#### Per-Row Action Buttons (`DoCA Actions` Column):
* **`Inspect`**: Opens the **`Statutory KYC & Identity Inspection`** popup showing base contact/account info plus role-specific proof:
  * **Farmer:** Land size (acres), Aadhaar verification status, bank payout verification, location, crops grown.
  * **FPO:** Society name, Registration No. / CIN, attached farmer member count, registration certificate KYC status, headquarters address.
  * **Buyer:** Organization name, buyer category, GSTIN, delivery hub address.
  * **Logistics:** Carrier company, partner sub-role, commercial transport licence, authorized service districts.
* **`Approve`** *(shown when user is not `ACTIVE` or profile KYC is unverified)*: Opens the confirmation popup to approve the account.
* **`Suspend`** *(shown when user is not `SUSPENDED`)*: Opens the confirmation popup to suspend the account (for Buyers, this blocks checkout).

#### Popup Modal Buttons:
* **Inside `Statutory KYC & Identity Inspection`:** **`✕`** (close), **`Close Inspection`**, **`Suspend Account`** (if not suspended), **`Approve KYC & Activate`** (if pending/unverified).
* **Inside Confirmation Popup (`Approve User KYC & Grant Access` / `Suspend Platform Access`):** Optional **`Administrator Audit Remarks`** text box, **`Cancel`**, and **`Confirm Approval`** or **`Confirm Suspension`** (updates `User` + role profile verification flags atomically and logs to `AuditLog`).

---

### 10.6 Tab 3: Fleet & Driver Eligibility (`/admin/fleet`)

#### 💡 In Simple Words:
> *"The transport safety desk. Before a truck or driver is allowed to carry fresh produce, you verify that the vehicle has valid RTO permits/insurance/fitness papers and the driver holds an active commercial licence."*

#### Header Button:
* **`Refresh Queue`**: Reloads pending vehicles, pending drivers, and the full fleet roster.

#### 4 Metric Cards:
* **`Pending Vehicles`** *(clickable)*: Switches to the **`Commercial Vehicles Queue`** tab.
* **`Pending Drivers`** *(clickable)*: Switches to the **`Driver & Carrier KYC`** tab.
* **`Verified Fleet`**: Count of commercial vehicles approved for logistics dispatch.
* **`Transport Enterprises`** *(clickable)*: Switches to the **`All Registered Operators`** tab.

#### 3 Main Tabs & Search:
* **Search Box (`Search reg #, model, carrier, DL...`)**: Instantly filters pending vehicles and pending drivers as you type.
* **Tab 1 — `Commercial Vehicles Queue (N)`:** Lists trucks/tempos waiting for permit & certificate checks.
  * **`Inspect`**: Opens the **`Commercial Vehicle Technical Inspection`** popup with vehicle specs (make/model, payload, fuel, refrigeration/cold-chain status, assigned driver) and uploaded certificates (showing **`View Certificate`** link when a file URL exists), plus **`✕`**, **`Close`**, and **`Approve Vehicle & Documents`**.
  * **`Approve`**: Approves the vehicle immediately (marks `rcVerified`, `insuranceVerified`, `fitnessVerified`, `permitVerified`, `pucVerified`, and `taxVerified` as `true` and logs to `AuditLog`).
  * **`Reject`**: Opens the **`Reject Compliance Request`** popup asking why the vehicle failed inspection.
* **Tab 2 — `Driver & Carrier KYC (N)`:** Lists transport companies and drivers waiting for licence verification (`Driving Licence No.`, permitted vehicle classes, service districts, bank/IFSC details).
  * **`Approve`**: Approves the driver licence & KYC (`driverVerified = true`, `licenseVerified = true`, sets linked `User` to `ACTIVE`, logs to `AuditLog`).
  * **`Reject`**: Opens the **`Reject Compliance Request`** popup to record the rejection reason.
* **Tab 3 — `All Registered Operators`:** Read-only directory showing every registered transport company, its verification badge, and cards for each attached vehicle.

#### Rejection Popup (`Reject Compliance Request`):
* **`Audit Rejection Remarks *`** text area *(required)*.
* **`Cancel`** and **`Confirm Rejection`** *(disabled until remarks are entered; marks vehicle/driver `REJECTED`, suspends linked user when rejecting a driver, and writes an audit log)*.

---

### 10.7 Tab 4: Payment & Escrow Resolution (`/admin/disputes`)

#### 💡 In Simple Words:
> *"The payment vault and dispute court. Buyer payments stay locked in escrow until delivery is confirmed. If produce arrives spoiled or short in weight, you review the evidence and decide whether to pay the seller, refund the buyer, or split the amount fairly."*

#### Header Button:
* **`Refresh Ledger`**: Reloads escrow summary totals, held funds, disputes, and settled records.

#### 4 KPI Cards:
* **`Funds Held in Escrow`** *(clickable)*: Shows total `₹` currently locked in escrow; switches filter to **`Held Escrow Funds`**.
* **`Open Quality/Weight Disputes`** *(clickable)*: Shows count of open disputes; switches filter to **`Open Disputes`**.
* **`Released to Suppliers`** *(clickable)*: Shows total `₹` released (`RELEASED`); switches filter to **`Resolved Settlements`**.
* **`Refunded to Buyers`**: Shows total `₹` refunded (`REFUNDED`).

#### 4 Filter Tabs & Search:
* **`Open Disputes (N)`**: Shows orders or tickets currently in `OPEN` / `DISPUTED` status.
* **`Held Escrow Funds (N)`**: Shows orders whose payment is in `ESCROW_HELD` or `DISPUTED`.
* **`Resolved Settlements`**: Shows completed releases, refunds, and split settlements.
* **`All Escrow Records`**: Shows all escrow orders and dispute tickets together.
* **Search Box (`Search order #, ticket #, buyer...`)**: Filters visible rows as you type.

#### Per-Row Action Button:
* **`Resolve Dispute`** *(red button on disputed items)* / **`Inspect Escrow`** *(on held or settled items)*: Opens the **`Escrow & Dispute Dossier`** popup showing:
  * Escrow amount and status badge (`UNFUNDED`, `ESCROW_HELD`, `PICKUP_RELEASED`, `DISPUTED`, `RELEASED`, `REFUNDED`).
  * **Buyer & Quality / Weight Claim** card (buyer name, dispute reason, contracted weight in kg, claim notes).
  * **Supplier, Delivery & Escrow Ref** card (supplier, carrier/vehicle number, escrow reference, and Delivered Grade Assessment if recorded).
  * **If Settled:** Shows read-only settled verdict, escrow state, and remarks.
  * **If Disputed or Held in Escrow — Resolution & Financial Override Form:**
    * **3 Verdict Option Cards (click one):**
      1. **`Pro-Rata Split`**: Reveals a **`5%`–`95%` slider** (steps of `5%`) that calculates the exact **`Buyer Refund ₹`** and **`Seller Payout ₹`** split live.
      2. **`Release 100% to Seller`**: Marks the order `SETTLED` and releases escrow to the seller.
      3. **`Refund 100% to Buyer`**: Marks the order `CANCELLED` and refunds escrow to the buyer.
    * **`Escrow Override (Optional)` Dropdown:** Choose `Auto-transition per verdict`, `Force RELEASED (Pay Seller)`, `Force REFUNDED (Pay Buyer)`, or `Keep ESCROW_HELD`.
    * **`Financial Override / Dispute Remarks` Box:** Optional explanation stored in the dispute record, `OrderStatusEvent`, and `AuditLog`.
    * **Form Buttons:** **`✕`** (top-right close), **`Cancel`**, and **`Execute Escrow Resolution`** (updates order, payment escrow state, dispute ticket, order status event, and writes a financial override record to `AuditLog`).

---

### 10.8 Admin Portal API & Files Reference

| Component / File | Purpose |
| :--- | :--- |
| `backend/src/routes/admin.routes.js` | Registers only the 12 routes for the 4 Admin modules behind `authenticate` + `requireRole('ADMIN')`. |
| `backend/src/controllers/admin.controller.js` | Implements PostgreSQL/Prisma logic for Security/Health/Roles, Onboarding/KYC, Fleet/Driver Eligibility, Escrow/Disputes, and `AuditLog` tracking. |
| `frontend/src/AdminApp.jsx` & `frontend/admin.html` | Isolated Admin SPA entry and route tree (`/admin/login`, `/admin`, `/admin/users`, `/admin/fleet`, `/admin/disputes`). |
| `frontend/src/pages/admin/AdminLayout.jsx` | 4-tab sidebar navigation, PostgreSQL connection indicator, and Sign Out frame. |
| `frontend/src/pages/admin/AdminSecurityPage.jsx` | Tab 1 UI (Platform Health, Admin role creation/revoke/restore, Financial Overrides & Security log + CSV export). |
| `frontend/src/pages/admin/AdminUsersPage.jsx` | Tab 2 UI (KYC directory, role/status filters, inspection & approve/suspend modals). |
| `frontend/src/pages/admin/AdminFleetPage.jsx` | Tab 3 UI (Vehicles queue, Driver KYC, All Operators roster, document inspect & reject modals). |
| `frontend/src/pages/admin/AdminDisputesPage.jsx` | Tab 4 UI (Escrow KPIs, filters, Pro-Rata Split slider, escrow override & dispute settlement form). |
| `frontend/src/services/adminApi.js` | Frontend API client methods wired strictly to the 4 Admin modules. |
| `admin/Dockerfile` & `admin/nginx.conf` | Dedicated Docker image and Nginx config serving the isolated Admin Portal on port `8081`. |
