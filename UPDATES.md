# 🌾 SasyaVahini (सस्यवाहिनी) — Project Progress & Completed Updates

> **Problem Statement ID:** 26033 (Ministry of Consumer Affairs, Food & Public Distribution - DoCA)  
> **Project Name:** SasyaVahini — Digital Agricultural Marketplace connecting Indian Farmers & FPOs directly with Consumers & Institutional Buyers  
> **Module Owner:** Member 3 (Ganga Satish — Buyer Portal & Agricultural Marketplace)  
> **Current Status:**  
> - Phase 1: Foundation, Architecture, Docker & Buyer Authentication — **COMPLETED**  
> - Phase 2: Buyer Profile, Address Management & Account Settings — **COMPLETED**  
> - Phase 3: Agricultural Marketplace, Product Discovery & FPO Integration — **COMPLETED**  
> - Phase 4: Supplier Comparison, Price Transparency & Total Landed Cost — **COMPLETED**  
> - Phase 5: Shopping Cart, Stock Invariants & Checkout Preparation — **COMPLETED**  
> - Phase 6: Secure Payment Gateway Integration & Automated Tax Invoices — **COMPLETED**  
> - Phase 7: Order Management, Multi-Supplier Fulfilment & Two-Tier Logistics Tracking — **COMPLETED**  
> - **Buyer Portal Version 2 (Phase 1): Location-First Agricultural Marketplace — COMPLETED**  
> - **Buyer Portal Version 2 (Phase 2): Two-Listing Logistics-Aware Comparison Engine — COMPLETED**  
> - **Buyer Portal Version 2 (Phase 3): Direct Order Request, 15-Minute Soft Lock, Discussion Room & Final Agreement — COMPLETED**  
> - **Buyer Portal Version 2 (Phase 4): Quality Report Review, Buyer Approval, Escrow Funding & Dispute Initiation — COMPLETED**  
> - **Buyer Portal Version 2 (Phase 5): Pickup, Transit Tracking, Protected Delivery OTP & Order Completion — COMPLETED**  

---

## 📋 Table of Contents
1. [Executive Summary & Completed Phases at a Glance](#1-executive-summary--completed-phases-at-a-glance)
2. [Phase 1 Recap: Foundation & Authentication](#2-phase-1-recap-foundation--authentication)
3. [Phase 2: Buyer Profile, Addresses & Account Settings (In-Depth & Simple)](#3-phase-2-buyer-profile-addresses--account-settings-in-depth--simple)
4. [Phase 3: Agricultural Marketplace & Discovery (In-Depth & Simple)](#4-phase-3-agricultural-marketplace--discovery-in-depth--simple)
5. [Phase 4: Supplier Comparison, Price Transparency & Total Landed Cost (In-Depth & Simple)](#5-phase-4-supplier-comparison-price-transparency--total-landed-cost-in-depth--simple)
6. [Phase 5: Shopping Cart, Stock Invariants & Checkout Preparation (In-Depth & Simple)](#6-phase-5-shopping-cart-stock-invariants--checkout-preparation-in-depth--simple)
7. [Phase 6: Secure Payment Gateway Integration & Automated Tax Invoices (In-Depth & Simple)](#7-phase-6-secure-payment-gateway-integration--automated-tax-invoices-in-depth--simple)
8. [Phase 7: Order Management, Multi-Supplier Fulfilment & Two-Tier Logistics Tracking (In-Depth & Simple)](#8-phase-7-order-management-multi-supplier-fulfilment--two-tier-logistics-tracking-in-depth--simple)
9. [Strict Scope Boundary & Enterprise Security Rules across All Phases](#9-strict-scope-boundary--enterprise-security-rules-across-all-phases)
10. [Complete Verification & Automated Test Results](#10-complete-verification--automated-test-results)
11. [Comprehensive Master Files & Components Summary](#11-comprehensive-master-files--components-summary)
12. [Viva / Presentation Speaking Script & Model Q&A (Phases 4, 5, 6, 7)](#12-viva--presentation-speaking-script--model-qa-phases-4-5-6-7)
13. [Buyer Portal Version 2 — Phase 1: Location-First Agricultural Marketplace (What Was Done & How to Check)](#13-buyer-portal-version-2--phase-1-location-first-agricultural-marketplace-what-was-done--how-to-check)
14. [Buyer Portal Version 2 — Phase 2: Two-Listing Logistics-Aware Comparison Engine (What Was Done & How to Check)](#14-buyer-portal-version-2--phase-2-two-listing-logistics-aware-comparison-engine-what-was-done--how-to-check)
15. [Buyer Portal Version 2 — Phase 3: Direct Order Request, 15-Minute Soft Lock, Discussion Room & Final Agreement (What Was Done & How to Check)](#15-buyer-portal-version-2--phase-3-direct-order-request-15-minute-soft-lock-discussion-room--final-agreement-what-was-done--how-to-check)
16. [Buyer Portal Version 2 — Phase 4: Farm-Gate Quality Report Review, Escrow Funding & Quality Dispute (What Was Done & How to Check)](#16-buyer-portal-version-2--phase-4-farm-gate-quality-report-review-escrow-funding--quality-dispute-what-was-done--how-to-check)
17. [Buyer Portal Version 2 — Phase 5: Pickup, Transit Tracking, Delivery OTP & Order Completion (What Was Done & How to Check)](#17-buyer-portal-version-2--phase-5-pickup-transit-tracking-delivery-otp--order-completion-what-was-done--how-to-check)

---

## 1. Executive Summary & Completed Phases at a Glance

SasyaVahini is built to bridge the gap between rural Indian agriculture (smallholder farmers aggregated through Farmer Producer Organizations) and urban procurement (individual households as well as restaurants, food processors, and wholesale retailers).

| Phase | Module / Capability | Status | Key Highlights |
| :--- | :--- | :---: | :--- |
| **Phase 1** | **Foundation & Buyer Onboarding** | ✅ **COMPLETED** | Docker compose, PostgreSQL 15 via Prisma, JWT security, Dual-mode registration (Consumer vs Business), Forgot/Reset password. |
| **Phase 2** | **Buyer Profile & Account Workspace** | ✅ **COMPLETED** | Sourcing preferences, GSTIN validation, Multi-address management with default selector, Notification settings, Password security engine. |
| **Phase 3** | **Marketplace Discovery & FPO Integration** | ✅ **COMPLETED** | Dynamic categories, multi-param search & filtering, live APMC Mandi savings badges, stock inventory tracking, detailed crop specifications, verified supplier profiles. |
| **Phase 4** | **Supplier Comparison & Total Landed Cost** | ✅ **COMPLETED** | Multi-supplier comparison (2–4 lots), unit price normalization (kg/qtl/tonne), interactive Total Landed Cost calculator, Two-Tier Logistics integration, Agmarknet history. |
| **Phase 5** | **Shopping Cart & Checkout Preparation** | ✅ **COMPLETED** | Supplier-wise item grouping, dynamic MOQ & stock invariant validation, delivery address linkage, auditable cost breakdown, checkout summary ledger review. |
| **Phase 6** | **Payment Gateway & Tax Invoices** | ✅ **COMPLETED** | Multi-payment selector (UPI, Cards, Net Banking, Escrow), cryptographic HMAC-SHA256 signature verification, authoritative server-side recalculation, pure Node.js vector PDF tax invoices (0% GST compliant). |
| **Phase 7** | **Order Lifecycle & Two-Tier Logistics** | ✅ **COMPLETED** | Payment-to-order pipeline, multi-supplier fulfillment decomposition (`SupplierOrder`), immutable item snapshots (`OrderItem`), atomic stock deduction/rollback, 6-digit OTP delivery verification, real-time milestone tracking. |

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

## 6. Phase 5: Shopping Cart, Stock Invariants & Checkout Preparation (In-Depth & Simple)

### 6.1 Agricultural Context & The Procurement Aggregation Challenge
In agricultural e-commerce, shopping carts cannot behave like standard retail carts. Agricultural procurement involves distinct operational challenges:
1. **Multi-Supplier Mixed Consignments:** A buyer often procures produce from multiple distinct farmers or FPO hubs in a single transaction (e.g., $500\text{ kg}$ Grade A Tomatoes from Nashik Krishi FPO and $200\text{ kg}$ Grade B Onions from Pune Organic FPO). These lots originate from different geographic coordinates and cannot be arbitrarily merged.
2. **Dynamic Minimum Order Quantities (MOQs):** Different buyers and produce categories have different minimum volume thresholds. Commercial business buyers purchase in commercial batches ($\ge 50\text{--}100\text{ kg}$), while individual consumers purchase in household lots ($5\text{--}10\text{ kg}$).
3. **Perishable Inventory Volatility:** Farm produce is perishable and harvested in limited batch sizes. Real-time available stock ($\text{availableQtyKg}$) must be strictly enforced before payment preparation.

Phase 5 built the complete **Shopping Cart, Stock Invariant Validation, and Checkout Preparation Engine** for SasyaVahini.

---

### 6.2 Component 1: Multi-Entry Add to Cart System (`AddToCartButton.jsx`)

#### 💡 In Simple Words:
> *"Whether you are looking at produce cards in the marketplace, browsing a supplier's profile, or reading a detailed crop inspection report, one clean button lets you add the crop to your cart. It automatically checks whether the farm actually has enough stock and sets the right minimum order quantity for your buyer type."*

#### 🔍 Detailed Technical Breakdown:
* **Component:** `frontend/src/components/buyer/cart/AddToCartButton.jsx`.
* **Placement:** Embedded in `ProductCard.jsx`, `ProductDetailPage.jsx`, and supplier inventory lists.
* **Intelligent MOQ Computation:**
  - Individual Consumers: Defaults to $5\text{ kg}$ (or $10\text{ kg}$ for grains/pulses).
  - Business Buyers: Defaults to $50\text{ kg}$ (or $100\text{ kg}$ for bulk lots $\ge 1,000\text{ kg}$).
* **Modes:** Compact variant (`+ Cart`) for dense grids; Full variant with quantity stepper and live order subtotal calculation for specification pages.
* **Safety Invariant:** Disables automatically with an *"Out of Stock"* badge when $\text{availableQtyKg} \le 0$, preventing impossible order attempts.

---

### 6.3 Component 2: Procurement Shopping Cart Page (`/buyer/cart` & `CartPage.jsx`)

#### 💡 In Simple Words:
> *"Your central order workbench. You can review all selected crops, increase or decrease quantities in farm-standard increments, see itemized subtotals, and clear your cart or proceed directly to checkout."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/cart` (accessible via sidebar, header badge, and `/buyer/cart`).
* **Component:** `frontend/src/pages/buyer/cart/CartPage.jsx`.
* **Features:**
  - Reactive cart state synchronized via `CartContext` and cached to `sessionStorage`.
  - Itemized quantity adjustment with optimistic UI updates and server-side debouncing.
  - Visual summary card indicating total procurement volume ($\text{kg}$), commodity subtotal, estimated logistics freight, and platform fee.
  - Zero-state handling: Clear empty cart illustration with a direct CTA to *"Browse Marketplace"*.

---

### 6.4 Component 3: Supplier-Wise Item Partitioning (`SupplierGroupedCart.jsx` & `CartItem.jsx`)

#### 💡 In Simple Words:
> *"Because crops come from different farms across Maharashtra and India, the cart groups your items by supplier. You see exactly which FPO or farmer is fulfilling which crop, their registered district, and their specific subtotal."*

#### 🔍 Detailed Technical Breakdown:
* **Components:** `frontend/src/components/buyer/cart/SupplierGroupedCart.jsx` and `CartItem.jsx`.
* **Partitioning Logic:** Automatically groups cart line items by `supplierId` (FPO legal entity or registered individual farmer).
* **Supplier Header Metadata:** Displays Supplier Legal Name, District/State, Registration Type (`FPO Collective` vs `Individual Farmer`), and Supplier Subtotal.
* **Line Item Metrics:** High-resolution crop image, Crop Name, Variety, Quality Grade badge (`GRADE A`, `GRADE B`, `ORGANIC`), Unit Rate (₹/kg), and total item cost.

---

### 6.5 Component 4: Dynamic Minimum Order Quantity (MOQ) & Real-Time Stock Validation

#### 💡 In Simple Words:
> *"The system guarantees you never accidentally order less than a farm's minimum packing size, and you can never order more than what is currently sitting in the farmer's cold storage or aggregation center."*

#### 🔍 Validation Invariants:
1. **MOQ Invariant:**
   $$\text{orderQtyKg} \ge \text{MOQ}$$
   Attempts to decrement below MOQ trigger a helpful alert and prompt for line item removal instead.
2. **Stock Ceiling Invariant:**
   $$\text{orderQtyKg} \le \text{availableQtyKg}$$
   If another buyer purchases stock while an item sits in the cart, the system flags the shortfall with an amber warning banner and auto-adjusts to the maximum available balance.

---

### 6.6 Component 5: Delivery Address Selection & Logistics Linking (`AddressSelector.jsx`)

#### 💡 In Simple Words:
> *"Pick which warehouse, grocery store, or home address the produce should be delivered to. The system pulls your saved addresses from Phase 2 and uses the destination coordinates to calculate true road freight."*

#### 🔍 Detailed Technical Breakdown:
* **Component:** `frontend/src/components/buyer/checkout/AddressSelector.jsx`.
* **Integration:** Reuses Phase 2 `BuyerAddress` records directly.
* **Address Cards:** Displays Recipient Name, Full Postal Address, Contact Number, and Tag (`WAREHOUSE`, `BUSINESS`, `HOME`, `BILLING`).
* **In-Line Creation:** Allows adding a new delivery destination on-the-fly without losing cart state.

---

### 6.7 Component 6: Transparent Landed Cost Breakdown & Checkout Review (`CheckoutPage.jsx` & `CheckoutSummary.jsx`)

#### 💡 In Simple Words:
> *"Before you pay a single rupee, you get a 100% transparent cost sheet: crop cost + road freight + handling fee + 2% platform fee, with a clear 0% GST statutory tax line. No hidden surcharges."*

#### 🔍 Financial Breakdown Components:
$$\text{Checkout Total} = \text{Produce Subtotal} + \text{Two-Tier Freight} + \text{Handling Fee} + \text{Platform Fee} - \text{Bulk Incentive}$$
* **Produce Subtotal:** Authoritative sum of $\text{unitPrice} \times \text{quantity}$ across all active cart items.
* **Two-Tier Road Freight:** Calculated via road distance to selected destination address using Member 4's fleet rules.
* **Handling & Sorting Fee:** ₹$0.50/\text{kg}$ for physical unloading and crate consolidation.
* **Platform Facilitation Fee:** $2\%$ platform maintenance charge.
* **Statutory Taxes:** ₹$0.00$ explicitly declared with statutory citation (*GST Notification No. 2/2017-Central Tax for unprocessed agricultural produce*).

---

### 6.8 Backend Architecture & API Contracts (Phase 5)

#### 1. `GET /api/buyer/cart`
* **Headers:** `Authorization: Bearer <jwt>`
* **Response Payload:** Returns active cart object, itemized listings, computed supplier groups, and aggregate subtotal.

#### 2. `POST /api/buyer/cart/add`
* **Request Body:** `{ listingId: string, quantityKg: number }`
* **Validation:** Checks listing existence, status (`ACTIVE`), available stock, and MOQ threshold.
* **Response Payload:** Returns updated cart with newly added or incremented line item.

#### 3. `PATCH /api/buyer/cart/items/:id`
* **Request Body:** `{ quantityKg: number }`
* **Validation:** Enforces $\text{quantityKg} \ge \text{MOQ}$ and $\le \text{availableQtyKg}$.

#### 4. `DELETE /api/buyer/cart/items/:id` & `DELETE /api/buyer/cart`
* **Behavior:** Removes single line item or purges entire cart atomically.

#### 5. `POST /api/buyer/cart/checkout-summary`
* **Request Body:** `{ addressId: string }`
* **Validation:** Verifies address belongs to authenticated buyer, recalculates server-side freight and totals.

---

## 7. Phase 6: Secure Payment Gateway Integration & Automated Tax Invoices (In-Depth & Simple)

### 7.1 Agricultural Payment Challenges & Escrow Mechanics in Indian Agri-Trade
Agricultural trade in India has historically suffered from payment defaults, post-harvest price renegotiations, and delayed settlement cycles (often 30–90 days in traditional mandis).
Phase 6 resolves this by integrating a **Secure Payment Processing and Automated Tax Invoicing System**:
- **Multi-Method Gateway:** Supports retail payments (UPI, Cards, Net Banking) as well as commercial B2B bank settlements (Escrow / NEFT / RTGS).
- **Zero-Trust Financial Architecture:** The backend never trusts client-submitted monetary values. All prices, weights, and delivery charges are recalculated authoritatively from the PostgreSQL database.
- **Cryptographic Signature Verification:** Enforces HMAC-SHA256 signature verification on every transaction.
- **Automated Tax Invoices:** Generates verifiable, pure Node.js vector PDF invoices compliant with Indian GST laws immediately upon successful payment verification.

---

### 7.2 Component 1: Multi-Channel Payment Method Selector (`PaymentMethodSelector.jsx`)

#### 💡 In Simple Words:
> *"Choose how you want to pay: scan an instant UPI QR code with Google Pay or PhonePe, enter your debit/credit card, use Net Banking across all Indian banks, or select Institutional Escrow for large commercial bulk consignments."*

#### 🔍 Detailed Technical Breakdown:
* **Component:** `frontend/src/components/buyer/payment/PaymentMethodSelector.jsx`.
* **Channels Supported:**
  1. `UPI`: Instant settlement via VPA / QR (Google Pay, PhonePe, Paytm, BHIM).
  2. `CARD`: Debit and Credit cards (Visa, MasterCard, RuPay) with 3D Secure OTP verification.
  3. `NETBANKING`: Instant account debit across 50+ Indian commercial banks.
  4. `ESCROW_NEFT`: Institutional B2B escrow hold — funds are safely locked in escrow and released only upon buyer delivery OTP handshake.
* **Security Badges:** 256-bit SSL encryption, RBI Payment Aggregator Guidelines compliant, zero card details stored on SasyaVahini servers.

---

### 7.3 Component 2: Secure Payment Gateway Modal & Checkout Orchestration (`PaymentModal.jsx`)

#### 💡 In Simple Words:
> *"A sleek, distraction-free checkout window that opens right when you click Pay. It securely connects to the payment gateway, shows you the exact order reference, and handles success or retry gracefully without crashing."*

#### 🔍 Detailed Technical Breakdown:
* **Component:** `frontend/src/components/buyer/payment/PaymentModal.jsx`.
* **Orchestration Workflow:**
  1. Calls `POST /api/buyer/payments/create-order` to register intent and receive a gateway order ID (`ORD-YYYY-XXXXXX` / `order_rcptid_...`).
  2. Mounts the payment gateway client interface (Razorpay SDK in live mode, Cryptographic Sandbox in development/test mode).
  3. Captures payment credentials and submits them for server-side verification.
  4. On verification failure, displays descriptive error reasons (insufficient funds, bank timeout, cancelled by user) with a one-click retry.

---

### 7.4 Cryptographic Verification Engine: HMAC-SHA256 Signature Verification (`paymentGateway.service.js`)

#### 💡 In Simple Words:
> *"To make sure no hacker can fake a successful payment by sending false data from their browser, our server generates a secret mathematical stamp using HMAC-SHA256 cryptography. If the gateway's stamp doesn't match our secret key, the transaction is rejected instantly."*

#### 🔍 Cryptographic Implementation:
```javascript
const generatedSignature = crypto
  .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'sandbox_secret_key')
  .update(`${orderId}|${paymentId}`)
  .digest('hex');

if (generatedSignature !== signature) {
  throw new AppError('Invalid cryptographic payment signature', 400, 'SIGNATURE_VERIFICATION_FAILED');
}
```
* **Security Invariant:** Even if an attacker intercepts the client network payload, they cannot forge the signature without knowledge of the server's private secret.

---

### 7.5 Server-Side Authoritative Price Recalculation (Zero Trust Financial Architecture)
* **The Vulnerability in Weak Systems:** Malicious clients altering the price payload (e.g., changing ₹10,000 to ₹10).
* **The SasyaVahini Defense:** The client only sends the `addressId` and target listing IDs. The backend re-queries the authoritative `ProduceListing` table, re-verifies active stock, recalculates delivery freight from road coordinates, computes handling fees, and charges the exact mathematically verified amount.

---

### 7.6 Webhook Processing & Replay Attack Defense (`WebhookEvent` Table)
* **Asynchronous Webhook Ingestion:** Payment gateways notify backends asynchronously via webhooks (`payment.captured`, `payment.failed`).
* **Replay Attack Defense:** Every incoming webhook event ID (`event.id`) is recorded in the PostgreSQL `WebhookEvent` table within an atomic database transaction. If an identical event ID is received again, it is acknowledged and discarded, guaranteeing zero duplicate ledger entries.

---

### 7.7 Pure Node.js Vector PDF Tax Invoice Generation (`invoice.service.js`)

#### 💡 In Simple Words:
> *"The moment your payment succeeds, the system automatically draws a professional legal tax invoice in pure vector PDF format. It lists your company name, GST number, the exact farm where the crops came from, the 0% GST government tax exemption notice, and an official verification stamp."*

#### 🔍 Key Engineering Highlights:
* **Zero External Binary Dependencies:** Engineered using a pure Node.js vector PDF generation engine. Does NOT require heavy headless Chrome, Puppeteer, or C++ binaries (`wkhtmltopdf`), ensuring fast, reliable execution inside lightweight Alpine Linux Docker containers.
* **Statutory Compliance (GST Rule 46):**
  - **Invoice Identifier:** Standardized serial format: `INV-YYYY-XXXXXX` (e.g. `INV-2026-B81D04`).
  - **HSN Codes:** Unprocessed agricultural produce classified under Chapter 07/08/10.
  - **0% GST Exemption Notice:** Explicitly cites *Government of India GST Notification No. 2/2017-Central Tax*.
  - **Audit Metadata:** Includes Transaction ID, Payment Method, Delivery Destination, and FPO Hub Details.

---

### 7.8 Page 1: Tax Invoices Archive & Direct Transaction Integration (`InvoicesPage.jsx`)

#### 💡 In Simple Words:
> *"Your digital filing cabinet for agricultural invoices. To keep the buyer navigation clean and eliminate duplication, official tax invoices can be downloaded directly from each transaction entry in the Transactions ledger or viewed through the dedicated archive."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/invoices` (and direct one-click PDF streaming from `/buyer/transactions`).
* **Component:** `frontend/src/pages/buyer/invoices/InvoicesPage.jsx`.
* **Features:** Search by invoice ID, filter by financial date range, view summary modals, and one-click direct PDF stream download via `/api/buyer/payments/invoices/:id/download`.
* **Navigation Streamlining:** Every transaction row in the Transaction History ledger includes an integrated "Invoice" download button, avoiding duplicate sidebar links and presenting a unified billing experience.

---

### 7.9 Page 2: Payment Transaction History Ledger (`/buyer/transactions` & `TransactionHistoryPage.jsx`)

#### 💡 In Simple Words:
> *"A complete bank-style passbook of every payment made on the platform. It shows successful transactions, pending escrow holds, and failed attempts with full cryptographic transaction hashes."*

#### 🔍 Detailed Technical Breakdown:
* **Route:** `/buyer/transactions`.
* **Component:** `frontend/src/pages/buyer/transactions/TransactionHistoryPage.jsx`.
* **Features:** Tabbed status filters (`ALL`, `SUCCESS`, `PENDING`, `FAILED`), transaction detail modal with gateway reference numbers, payment channel badges (`UPI`, `CARD`, `NETBANKING`, `ESCROW`), and link to corresponding tax invoice.

---

### 7.10 Backend Architecture & API Contracts (Phase 6)

#### 1. `POST /api/buyer/payments/create-order`
* **Request Body:** `{ addressId: string, paymentMethod: string, notes?: string }`
* **Response Payload:** Returns `orderId`, `amount` (in paise and rupees), `currency: "INR"`, `keyId`, and authoritative item breakdown.

#### 2. `POST /api/buyer/payments/verify`
* **Request Body:** `{ paymentId: string, orderId: string, signature: string, addressId: string }`
* **Response Payload:** Cryptographically verifies HMAC signature, creates `PaymentTransaction` record, generates vector PDF `Invoice`, and returns verification confirmation.

#### 3. `GET /api/buyer/payments/invoices` & `GET /api/buyer/payments/invoices/:id/download`
* **Response Payload:** Lists buyer invoices or streams vector PDF binary directly with `Content-Type: application/pdf`.

#### 4. `GET /api/buyer/payments/transactions`
* **Response Payload:** Returns paginated payment ledger entries with gateway reference IDs and verification status.

---

## 8. Phase 7: Order Management, Multi-Supplier Fulfilment & Two-Tier Logistics Tracking (In-Depth & Simple)

### 8.1 Agricultural Logistics Challenge: From Verified Payment to Farm Gate Dispatch
Once a payment is cryptographically verified in Phase 6, agricultural procurement enters its most critical phase: **physical fulfillment and cold-chain transport**.
Unlike manufactured goods sitting in a single fulfillment center:
- Farm lots originate across dispersed rural villages and FPO aggregation sheds.
- Produce must be harvested, graded, packed in food-grade crates, and loaded onto multi-stop transport vehicles.
- Buyers need real-time operational visibility into dispatch progress without relying on fake GPS simulations.
- Delivery must be verified physically using secure digital handshakes before releasing funds.

Phase 7 implements the end-to-end **Order Management, Multi-Supplier Fulfillment Partitioning, Lifecycle State Machine, and Two-Tier Logistics Tracking System**.

---

### 8.2 Database Architecture & Schema Innovations (`Order`, `OrderItem`, `SupplierOrder`, `Shipment`, `CancellationRequest`)

```
┌────────────────────────────────────────────────────────────────────────┐
│                          PaymentTransaction                            │
│                       (Verified HMAC-SHA256)                           │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ 1 : 1
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                                 Order                                  │
│   id, orderNumber (SV-ORD-YYYY-XXXXXX), status, totalAmount, subtotal, │
│   deliveryFee, platformFee, deliveryAddressJson, priceBreakdownJson    │
└───────────┬───────────────────────┬────────────────────────┬───────────┘
            │ 1 : N                 │ 1 : N                  │ 1 : 1
            ▼                       ▼                        ▼
┌───────────────────────┐ ┌──────────────────────┐ ┌────────────────────┐
│       OrderItem       │ │    SupplierOrder     │ │      Shipment      │
│ Immutable Snapshot of │ │ Multi-Supplier Group │ │ Vehicle, Driver,   │
│ Crop, Grade, Price,   │ │ (FPO or Farmer Hub   │ │ 6-Digit OTP,       │
│ Quantity, & Image     │ │  Fulfillment Batch)  │ │ Milestone Events   │
└───────────────────────┘ └──────────────────────┘ └────────────────────┘
```

#### 🛡️ Database Invariants:
1. **Immutable Item Snapshots (`OrderItem`):** Freezes crop name, variety, quality grade, asking price, and image URL at the moment of order placement. If a farmer edits their listing price tomorrow, past order records remain 100% historically unchanged.
2. **Multi-Supplier Partitioning (`SupplierOrder`):** Automatically splits multi-farm checkouts into autonomous fulfillment groups. Each supplier only manages their assigned batch.
3. **Logistics Container (`Shipment`):** Encapsulates carrier details, vehicle type (`Tempo`, `Mini-Truck`, `Truck`), driver contact, delivery destination coordinates, and a secure 6-digit verification OTP.

---

### 8.3 Multi-Supplier Order Decomposition (Partitioning Single Checkout into Autonomous Batches)

#### 💡 In Simple Words:
> *"If you buy tomatoes from Nashik FPO and onions from Pune FPO in one single cart, the system creates one parent order for your billing, but cleanly splits it into two independent supplier packages behind the scenes. Nashik FPO packs their tomatoes, Pune FPO packs their onions, and both merge into the logistics delivery stream."*

#### 🔍 Technical Execution:
When `createOrderFromPayment()` executes, the backend analyzes all line items:
- Groups items by `farmerId` or `fpoId`.
- Creates a `SupplierOrder` for each supplier collective with status `PENDING` $\to$ `ACCEPTED` $\to$ `PACKED` $\to$ `READY_FOR_PICKUP`.
- The parent `Order` status transitions to `CONFIRMED`, and automatically reflects `PARTIALLY_FULFILLED` or `READY_FOR_DISPATCH` as individual supplier batches progress.

---

### 8.4 Immutable Historical Snapshotting
* **The Problem:** In standard database designs, orders reference the `ProduceListing` table via foreign keys. If a farmer deletes or updates the listing, order history displays corrupted or missing information.
* **The SasyaVahini Solution:** `OrderItem` copies all listing attributes into immutable snapshot columns (`productName`, `cropCategory`, `qualityGrade`, `unitPrice`, `quantityKg`, `totalPrice`, `imageUrl`, `pickupLocation`). Additionally, the full shipping destination is serialized as an immutable JSON snapshot in `deliveryAddressJson`.

---

### 8.5 Atomic Inventory Commitments & Idempotent Order Creation
* **Atomic Deduction:**
  ```javascript
  await tx.produceListing.update({
    where: { id: item.listingId },
    data: {
      soldQty: { increment: item.quantityKg },
      availableQtyKg: { decrement: item.quantityKg },
    },
  });
  ```
* **Idempotency Guarantee:** The `Order` table enforces a `UNIQUE` constraint on `paymentTransactionId`. If a buyer refreshes their confirmation page or if a payment webhook fires multiple times, the service returns the existing confirmed order without re-deducting inventory or duplicating orders.

---

### 8.6 Order Status Lifecycle State Machine

```
[ PAYMENT VERIFIED ]
         │
         ▼
    CONFIRMED ──(Buyer Cancels Before Dispatch)──► CANCELLED (Inventory Restored)
         │
         ▼
    PROCESSING (FPOs/Farmers Sorting & Crating)
         │
         ▼
 READY_FOR_DISPATCH (Consolidated at Hubs)
         │
         ▼
     PICKED_UP (Fleet Vehicle Loaded)
         │
         ▼
    IN_TRANSIT (Corridor Highway Movement)
         │
         ▼
 OUT_FOR_DELIVERY (Local Sector Dispatch)
         │
         ▼
[ 6-Digit OTP Handshake ]
         │
         ▼
     DELIVERED (Payout Released to Farmers)
```

---

### 8.7 Verifiable Digital OTP Delivery Handover (6-Digit Cryptographic Handshake Code)

#### 💡 In Simple Words:
> *"When the delivery truck arrives at your warehouse or store, you inspect the vegetables. If the quality is approved, you give the driver a 6-digit secret code from your dashboard. The driver enters the code to confirm delivery. This guarantees drivers cannot claim they delivered goods when they didn't!"*

#### 🔍 Handshake Architecture:
1. Upon shipment creation, the backend generates a secure 6-digit verification code (`deliveryOtp`) stored in `Shipment`.
2. The OTP is visible **only** to the authenticated buyer on their order tracking interface.
3. Upon arrival, the logistics driver inspects the produce alongside the buyer and requests the OTP.
4. Entering the correct OTP triggers `POST /api/admin/shipments/:id/confirm-delivery`, transitioning the order to `DELIVERED` and releasing funds from escrow to the farmer collectives.

---

### 8.8 Order Cancellation & Inventory Restoration Workflow
* **Cancellation Window:** Buyers can self-cancel orders that are in `CONFIRMED` or `PROCESSING` status. Once an order is `PICKED_UP` or `IN_TRANSIT`, cancellation is disabled to protect farmers from transport spoilage.
* **Atomic Inventory Rollback:** When an order is cancelled, a PostgreSQL transaction atomically restores the committed volume:
  $$\text{soldQty} \leftarrow \text{soldQty} - \text{quantityKg}$$
  $$\text{availableQtyKg} \leftarrow \text{availableQtyKg} + \text{quantityKg}$$
  The listing immediately becomes available again for other buyers on the marketplace.

---

### 8.9 Frontend Pages & Interfaces

#### Page 1: Buyer Orders Workspace (`/buyer/orders` & `OrdersPage.jsx`)
* **Route:** `/buyer/orders` (and embedded in `BuyerDashboard.jsx`).
* **Features:**
  - Status tabs: `All Orders`, `Confirmed`, `Processing`, `Ready for Dispatch`, `In Transit`, `Delivered`, `Cancelled`.
  - Search by Order Number (`SV-ORD-...`), crop name, or supplier.
  - Multi-supplier preview cards showing item thumbnails, volume, total price, and quick action buttons.

#### Page 2: Itemized Order Detail Modal (`OrderDetailPage.jsx`)
* **Features:**
  - Complete order timeline and status badge.
  - Itemized produce table with quality grades, quantities, and unit rates.
  - Supplier fulfillment status breakdown for each independent farm batch.
  - Delivery address card with contact details.
  - Quick action to view and download the official tax invoice.
  - One-click order cancellation with reason submission (for eligible un-dispatched orders).

#### Page 3: Live Milestone Tracking View (`/buyer/tracking` & `OrderTrackingPage.jsx`)
* **Features:**
  - Multi-hop transit blueprint: Farm Collection $\to$ FPO Hub Aggregation $\to$ Road Corridor Transit $\to$ Terminal Buyer Delivery.
  - Active vehicle telemetry: Assigned fleet vehicle (e.g. *MH-12-QX-4012 Refrigerated 2.5T*), driver name, and carrier partner.
  - Delivery OTP display card with security instructions.

---

### 8.10 Backend Architecture & API Contracts (Phase 7)

#### 1. `GET /api/buyer/orders`
* **Query Parameters:** `page=1`, `limit=10`, `status=ALL|CONFIRMED|...`, `search=Tomato`
* **Response Payload:** Returns paginated list of buyer orders with nested items, supplier summaries, and shipment status.

#### 2. `GET /api/buyer/orders/:id`
* **Response Payload:** Returns full order object, immutable item snapshots, supplier fulfillment groups, linked invoice ID, and shipment details.

#### 3. `POST /api/buyer/orders/:id/cancel`
* **Request Body:** `{ reason: string }`
* **Validation:** Rejects cancellation if shipment is already dispatched.
* **Behavior:** Cancels order, records `CancellationRequest`, and atomically restores produce listing stock.

#### 4. `GET /api/buyer/orders/:id/tracking`
* **Response Payload:** Returns vehicle details, driver name, active milestone progression, and buyer's 6-digit delivery OTP.

---

## 9. Strict Scope Boundary & Enterprise Security Rules across All Phases

To maintain a clean modular architecture and prevent cross-boundary regression:

| Phase | Strict Scope Boundary Enforced | Security & Invariant Rules |
| :--- | :--- | :--- |
| **Phase 1** | Authentication, Onboarding & User Roles | Passwords hashed with bcrypt (salt rounds 10); JWT access tokens (15m expiry) + HTTP-only refresh tokens; Dual-mode buyer schema. |
| **Phase 2** | Profile, Address Management & Settings | Strict user isolation (`where: { buyerId }`); Indian GSTIN 15-character regex validation; Zod input sanitation. |
| **Phase 3** | Marketplace Discovery & Product Details | Server-side pagination & filtering; Read-only produce browsing; APMC Mandi benchmark calculations; No direct cart mutations. |
| **Phase 4** | Supplier Comparison & Total Landed Cost | Fixed 2–4 comparison ceiling; Standard unit price normalization; Zero fake data injection; Stateless Landed Cost calculation. |
| **Phase 5** | Shopping Cart & Checkout Preparation | Server-side MOQ and stock invariant enforcement; Supplier-wise item grouping; Strictly NO payment gateway integration in Phase 5. |
| **Phase 6** | Payments, Signatures & Tax Invoices | HMAC-SHA256 signature verification; Server-side authoritative price recalculation; Zero storage of card/CVV data; Webhook idempotency defense; Pure Node.js vector PDF generation. |
| **Phase 7** | Orders, Fulfillment & Logistics Tracking | Authoritative payment-to-order trigger (only verified payments create orders); Immutable item snapshotting; Multi-supplier partition decomposition; Atomic stock deduction/rollback; 6-digit OTP delivery handshake; Milestone-based tracking without simulated GPS telemetry. |

---

## 10. Complete Verification & Automated Test Results

### 🧪 Frontend Vitest Test Suite (`npm test -- --run`)
```
 RUN  v1.6.1 /app/frontend

 ✓ src/test/listingHelpers.test.js           (4 tests)
 ✓ src/test/voiceFormParser.test.js          (7 tests)
 ✓ src/test/components.test.jsx              (4 tests)
 ✓ src/test/buyerAuth.test.jsx               (3 tests)
 ✓ src/test/buyerPhase2.test.jsx             (7 tests)
 ✓ src/test/MarketplacePhase3.test.jsx       (4 tests)
 ✓ src/test/BuyerComparisonPhase4.test.jsx   (4 tests)
 ✓ src/test/BuyerCartCheckoutPhase5.test.jsx (8 tests)
 ✓ src/test/BuyerPaymentPhase6.test.jsx      (6 tests)

 Test Files  9 passed (9)
      Tests  47 passed (47) (100% SUCCESS RATE)
   Duration  7.48s
```

### ⚙️ Backend Jest Test Suites (`npm test`)

#### Phase 5, Phase 6 & Phase 7 Integration Suites:
```
PASS tests/buyerOrderLogisticsPhase7.test.js (11 tests passed)
PASS tests/buyerPaymentInvoicePhase6.test.js (13 tests passed)
PASS tests/buyerCartCheckoutPhase5.test.js   (12 tests passed)

Test Suites: 3 passed, 3 total
Tests:       36 passed, 36 total (100% SUCCESS RATE)
```

#### Complete Full-Stack Backend Baseline Suites:
```
PASS tests/logistics.unit.test.js
PASS tests/auth.test.js
PASS tests/buyerPhase2.test.js
PASS tests/farmerFpoPortal.test.js
PASS tests/two-tier-logistics.test.js
PASS tests/buyerMarketplacePhase3.test.js
PASS tests/marketplace.test.js
PASS tests/farmerFpoBusinessRules.test.js
PASS tests/buyerCartCheckoutPhase5.test.js
PASS tests/buyerPaymentInvoicePhase6.test.js
PASS tests/buyerOrderLogisticsPhase7.test.js

Total Backend Test Suites: 11 passed, 11 total
Total Backend Tests:       139 passed, 139 total (100% SUCCESS RATE)
```

---

## 11. Comprehensive Master Files & Components Summary

### Phase 4: Supplier Comparison & Total Landed Cost
| File Path | Description |
| :--- | :--- |
| `frontend/src/context/CompareContext.jsx` | Global React context for managing comparison selection (2–4 limit, sessionStorage, duplicate prevention). |
| `frontend/src/components/buyer/comparison/ComparisonSelectionBar.jsx` | Floating bottom comparison bar with crop chips, counter, "Compare Now", and "Clear" actions. |
| `frontend/src/components/buyer/comparison/ProductCompareButton.jsx` | Reusable compare toggle button with compact and standard variants. |
| `frontend/src/pages/buyer/comparison/ComparisonPage.jsx` | Complete comparison dashboard with side-by-side specs, Total Landed Cost calculator, and audit disclosures. |
| `frontend/src/test/BuyerComparisonPhase4.test.jsx` | Vitest suite testing comparison selection, button toggles, floating tray, and comparison page. |

### Phase 5: Shopping Cart & Checkout Preparation
| File Path | Description |
| :--- | :--- |
| `backend/src/controllers/cart.controller.js` | REST controller for cart operations, line item quantities, and checkout summary calculation. |
| `backend/src/routes/cart.routes.js` | Express route definitions for `/api/buyer/cart` endpoints. |
| `frontend/src/context/CartContext.jsx` | Global React cart state manager with optimistic UI updates and session persistence. |
| `frontend/src/components/buyer/cart/AddToCartButton.jsx` | Context-aware Add-to-Cart button with MOQ detection and stock validation. |
| `frontend/src/components/buyer/cart/CartItem.jsx` | Individual produce line item card with quantity stepper and subtotal re-computation. |
| `frontend/src/components/buyer/cart/SupplierGroupedCart.jsx` | Supplier-wise item grouping container displaying FPO/farmer details. |
| `frontend/src/components/buyer/checkout/AddressSelector.jsx` | Delivery destination selector pulling Phase 2 saved addresses. |
| `frontend/src/components/buyer/checkout/CheckoutSummary.jsx` | Auditable cost ledger and checkout preparation review component. |
| `frontend/src/pages/buyer/cart/CartPage.jsx` | Full procurement shopping cart page with empty state handling. |
| `frontend/src/pages/buyer/checkout/CheckoutPage.jsx` | Multi-step checkout preparation workflow page. |
| `frontend/src/test/BuyerCartCheckoutPhase5.test.jsx` | Vitest suite (8 tests) covering cart, MOQ, supplier groups, address selection, and checkout ledger. |
| `backend/tests/buyerCartCheckoutPhase5.test.js` | Jest suite (12 tests) verifying backend cart APIs, MOQ bounds, and stock invariants. |

### Phase 6: Secure Payment Gateway & Tax Invoices
| File Path | Description |
| :--- | :--- |
| `backend/src/services/paymentGateway.service.js` | Cryptographic HMAC-SHA256 signature verification service and gateway adapter. |
| `backend/src/services/invoice.service.js` | Pure Node.js vector PDF tax invoice generation service (0% GST compliant). |
| `backend/src/controllers/payment.controller.js` | Payment order creation, verification, invoice streaming, and webhook handler. |
| `backend/src/routes/payment.routes.js` | Express route definitions for `/api/buyer/payments` endpoints. |
| `frontend/src/components/buyer/payment/PaymentMethodSelector.jsx` | Multi-method payment selector (UPI, Cards, Net Banking, Escrow). |
| `frontend/src/components/buyer/payment/PaymentModal.jsx` | Interactive payment gateway modal overlay with error recovery. |
| `frontend/src/components/buyer/payment/PaymentResultView.jsx` | Verified payment confirmation view with transaction details. |
| `frontend/src/pages/buyer/invoices/InvoicesPage.jsx` | Tax invoices archive page with search, preview, and PDF download. |
| `frontend/src/pages/buyer/transactions/TransactionHistoryPage.jsx` | Payment transaction history ledger with HMAC audit traces. |
| `frontend/src/test/BuyerPaymentPhase6.test.jsx` | Vitest suite (6 tests) covering method selector, payment modal, invoice archive, and transaction ledger. |
| `backend/tests/buyerPaymentInvoicePhase6.test.js` | Jest suite (13 tests) verifying cryptographic verification, invoice generation, and PDF streaming. |

### Phase 7: Order Management & Two-Tier Logistics Tracking
| File Path | Description |
| :--- | :--- |
| `backend/src/services/order.service.js` | Core order fulfillment engine: multi-supplier decomposition, atomic stock deduction, OTP generation, and cancellation rollback. |
| `backend/src/controllers/order.controller.js` | REST controller for buyer order listings, item snapshots, live tracking, and cancellation. |
| `backend/src/routes/order.routes.js` | Express route definitions for `/api/buyer/orders` endpoints. |
| `frontend/src/services/orderApi.js` | Frontend API client for order queries, cancellation, and tracking. |
| `frontend/src/pages/buyer/orders/OrdersPage.jsx` | Full buyer order workspace with status filter tabs and search. |
| `frontend/src/pages/buyer/orders/OrderDetailPage.jsx` | Comprehensive order detail modal with itemized snapshots and supplier fulfillment cards. |
| `frontend/src/pages/buyer/orders/OrderTrackingPage.jsx` | Real-time multi-hop milestone tracking interface with 6-digit delivery OTP display. |
| `backend/tests/buyerOrderLogisticsPhase7.test.js` | Jest integration suite (11 tests) verifying payment-to-order pipeline, multi-supplier partition, idempotency, atomic stock deduction, and OTP delivery handshake. |

---

## 12. Viva / Presentation Speaking Script & Model Q&A (Phases 4, 5, 6, 7)

### 🎤 Master Presentation Script (3-Minute Walkthrough for Evaluators)
> *"Respected evaluators, in **SasyaVahini**, we have successfully designed, implemented, and verified **Phases 4 through 7** of the Buyer Dashboard & Agricultural Procurement System under Problem Statement ID 26033.*  
>  
> *In traditional agricultural markets, buyers face severe friction: non-transparent freight charges, fragmented suppliers, payment insecurity, and zero visibility into transit. Here is how our architecture solves this end-to-end:*  
>  
> *1. **Phase 4 (Supplier & Price Comparison):** Buyers select 2 to 4 farm lots and compare them side-by-side. We normalized prices into standard Indian agricultural units (₹/kg, ₹/Quintal, ₹/Tonne) and engineered an interactive **Total Landed Cost Calculator** that combines farm gate price + Two-Tier Road Freight (calculated via road distance and fleet payload) + ₹0.50/kg handling fee + 2% platform fee, with a statutory 0% GST exemption line.*  
>  
> *2. **Phase 5 (Shopping Cart & Checkout):** Our cart intelligently partitions items by supplier (FPO collective or farmer), dynamically calculates Minimum Order Quantities based on buyer type (household vs commercial), enforces real-time stock invariants, links saved delivery destinations, and presents an auditable checkout summary.*  
>  
> *3. **Phase 6 (Secure Payments & Tax Invoices):** We integrated a zero-trust financial pipeline. The backend recalculates all charges authoritatively to prevent client price tampering. Every transaction is verified using cryptographic **HMAC-SHA256 signatures**. Upon verified payment, the system generates a legal, pure Node.js vector PDF Tax Invoice adhering to GST Rule 46 with zero external binary dependencies.*  
>  
> *4. **Phase 7 (Order Management & Logistics Tracking):** Verified payments trigger atomic order creation. Multi-farm checkouts are decomposed into independent **SupplierOrder** batches so each FPO fulfills their respective produce. We freeze prices and crop details using immutable **OrderItem snapshots**, enforce atomic stock deductions with cancellation rollback, and secure the physical delivery handover using a **6-digit cryptographic OTP**.*  
>  
> *All 47 frontend tests and 139 backend tests are passing with a 100% success rate, running in a production-ready Docker containerized environment."*

---

### ❓ Model Q&A for Evaluators (Phases 4, 5, 6, 7)

#### Q1: Why is Total Landed Cost calculation superior to standard marketplace price comparison? (Phase 4)
**Answer:**  
*"Agricultural commodities are bulky and perishable. A farm selling onions at ₹18/kg that is 200 km away will incur significantly higher road freight charges than an FPO selling at ₹20/kg located 15 km away. Our Total Landed Cost calculator integrates with Member 4's Two-Tier Logistics engine to compute the true delivered cost per kilogram, ensuring buyers make economically sound decisions."*

#### Q2: How does your cart handle items originating from different farmers or FPOs? (Phase 5)
**Answer:**  
*"Unlike standard e-commerce carts that treat items homogenously, our cart partitions produce into distinct `SupplierGroupedCart` sections based on the supplier's legal entity ID. This preserves supplier identity, displays individual farm origin districts, enforces supplier-specific MOQs, and prepares the consignment for multi-supplier fulfillment in Phase 7."*

#### Q3: How do you prevent financial tampering during online payment processing? (Phase 6)
**Answer:**  
*"We implement a Zero-Trust Financial Architecture. The client never submits monetary amounts to the payment gateway. Instead, the backend re-queries the authoritative database, verifies available stock, calculates exact logistics freight from destination coordinates, computes handling fees, and creates the gateway order server-side. Additionally, every transaction is cryptographically verified using HMAC-SHA256 signatures before confirming payment."*

#### Q4: Why did you build the PDF invoice generator in pure Node.js vector format without external libraries? (Phase 6)
**Answer:**  
*"Traditional solutions like Puppeteer or wkhtmltopdf require heavy headless browsers or C++ OS binaries that inflate Docker image sizes by over 500 MB and frequently fail in Alpine Linux environments. Our pure Node.js vector PDF service compiles cleanly in milliseconds, has zero external binary dependencies, and produces 100% compliant tax invoices under Indian GST Rule 46."*

#### Q5: How does the system handle an order containing produce from multiple suppliers? (Phase 7)
**Answer:**  
*"The backend uses a Multi-Supplier Decomposition pattern. It generates one parent `Order` for the buyer's payment and invoice, but creates separate `SupplierOrder` records for each farmer or FPO. Each supplier accesses only their assigned fulfillment batch, packing and staging their produce independently while the buyer tracks the unified delivery."*

#### Q6: How does the OTP delivery handshake prevent false delivery claims? (Phase 7)
**Answer:**  
*"Upon shipment creation, the backend generates a cryptographically secure 6-digit OTP stored in the database and visible only to the buyer. When the transport vehicle arrives, the buyer inspects the agricultural produce for quality and freshness. Only if satisfied does the buyer provide the OTP to the driver. The driver enters the OTP to atomically transition the order to `DELIVERED`, which releases escrow funds to the farmers."*

#### Q7: What happens to inventory if an order is placed and then cancelled? (Phase 7)
**Answer:**  
*"Inventory commitment is fully atomic and transactional. When an order is confirmed, PostgreSQL transactions increment `soldQty` and decrement `availableQtyKg`. If an order is cancelled prior to vehicle dispatch, a database transaction automatically rolls back the committed quantity, restoring the produce immediately to the marketplace catalog."*

---

## 13. Buyer Portal Version 2 — Phase 1: Location-First Agricultural Marketplace (What Was Done & How to Check)

> **Summary:** We upgraded the Buyer Portal from a simple online shopping cart (like Amazon or Blinkit) into a **Real Agricultural Commodity Trading Marketplace** tailored for Indian farmers and buyers.

---

### Part A: What Did We Do in This New Version? (In Very Simple English)

1. **Made Delivery Location the Most Important Thing (Location-First):**
   - In real agriculture, you cannot buy crops without knowing how far the farm is. If a truck has to drive 300 km, the transport cost and spoilage will be too high.
   - We added a **Delivery Location Reference Bar** at the top of the marketplace.
   - The system checks your saved delivery addresses (or device GPS) and knows exactly where you want the food delivered.

2. **Nearest Farms Show Up First (Default Proximity Sorting):**
   - Instead of showing newest listings first, the marketplace now **automatically sorts farms from Nearest to Farthest**.
   - If a farm is 12 km away, it shows first. A farm 150 km away shows later.
   - Each card displays an exact distance badge (like `📍 Local Farm` or `📍 ~14 km`).

3. **Added 3-Tier Grade Pricing (Grade A, Grade B, Grade C):**
   - Crops are not factory products. When harvested, some tomatoes are big and perfect (Grade A), some are normal (Grade B), and some are small or for juice/paste (Grade C).
   - In Version 1, there was only one price. In Version 2, every card shows a **3-Tier Price Box**:
     - **Grade A Price:** e.g., ₹30/kg (Export / Premium Retail)
     - **Grade B Price:** e.g., ₹26/kg (Standard Market)
     - **Grade C Price:** e.g., ₹21/kg (Bulk Processing)
   - It also shows the farmer's **Assumed Grade** (the grade the farmer thinks it is, before the official quality check).

4. **Added Distance Radius Filter:**
   - Buyers can click:
     - `Within 25 km`
     - `Within 50 km`
     - `Within 100 km`
     - `Within 250 km`
   - Farms farther than this radius instantly disappear from the list.

5. **Added Admin-Verified Producer Filter & Green Badge:**
   - Buyers can check the box: **"Verified Suppliers Only"**.
   - It only shows farmers who verified their Aadhaar & Bank Account, or FPOs with verified Government Registration Certificates.
   - A green **Verified Badge** appears right next to their name.

6. **Added Minimum Quantity (Lot Size) Filter:**
   - Big buyers (like restaurants, wholesalers, or supermarkets) can filter for lots with `≥ 500 kg` or `≥ 1,000 kg`.

7. **Made "View Details" the Main Button (No Premature "Add to Cart"):**
   - In bulk farm trade, you do not randomly click "Buy Now" without inspecting the lot details.
   - The big green button is now **"View Details"**.
   - The old "Add to Cart" and "Compare" buttons are still there in small mode so nothing breaks, but they are not the main push.

8. **Upgraded the Commodity Detail Page:**
   - Clicking any produce takes you to a clean Agricultural Sourcing page.
   - Shows the farm's location vs. your delivery address with the distance.
   - Shows the 3-Tier Grade Pricing table.
   - Shows harvest date, available stock bar, and farmer/FPO verification.

9. **Updated Database & Verified Docker:**
   - Added `assumedGrade`, `gradeAPrice`, `gradeBPrice`, `gradeCPrice`, and `unit` to the database schema.
   - Added `latitude` and `longitude` to saved addresses.
   - All 5 Docker microservices (`postgres`, `backend`, `frontend`, `ml-service`, `routing-service`) are fully built and working.

---

### Part B: How to Check Everything in Your Buyer Portal (Step-by-Step Guide)

You can easily test every single change in your browser in 5 minutes. Here is the exact checklist:

#### Step 1: Start the Project and Open the Buyer Portal
1. Open your terminal and run:
   ```bash
   # Terminal 1 - Backend
   cd SasyaVahini/backend
   npm run dev

   # Terminal 2 - Frontend
   cd SasyaVahini/frontend
   npm run dev
   ```
2. Open your browser and go to: `http://localhost:5173/buyer/login` (or `http://localhost:8080` if using Docker).
3. Log in with your buyer account (or register as a new buyer).

---

#### Step 2: Check the Delivery Location Bar (At the Very Top)
1. Go to the **Marketplace** tab in the sidebar.
2. Look directly below the top green banner.
3. You will see a brand-new box:
   - **"Delivery Location Reference"**
4. It will show your active saved delivery address (e.g., `Pune, Maharashtra`).
5. **Click "Change Location"**:
   - A menu opens showing all your saved addresses.
   - Click another address, and the whole marketplace instantly refreshes!
   - You can also click **"Detect Device GPS"** to test your browser's live location.
   - You can click **"Add New Address"** to save a new delivery location.

---

#### Step 3: Check Nearest-to-Farthest Sorting
1. Look at the crop cards on the screen.
2. Look at the origin line with the pin icon on each card.
3. Notice the green distance pill:
   - Closest farms show: `📍 Local Farm` or `📍 ~14 km`.
   - Farther farms show: `📍 ~45 km` or `📍 ~120 km`.
4. The nearest farms are placed at the very top automatically!
5. In the top-right **"Sort By"** dropdown, notice that **"Nearest to Delivery Location (Default)"** is selected.

---

#### Step 4: Check 3-Tier Grade Pricing on Every Card
1. Look at any crop card (like Tomato or Onion).
2. Right in the middle, you will see a clean grey-and-white table:
   - **Grade A:** e.g., ₹24/kg (Premium / Export)
   - **Grade B:** e.g., ₹21.6/kg (Standard Market)
   - **Grade C:** e.g., ₹19.2/kg (Bulk Processing)
3. Notice the badge at the top: **"Assumed: Grade A"** (or Grade B). This shows what grade the farmer expects.

---

#### Step 5: Test the Distance Radius Filter (In the Left Sidebar)
1. In the left filter sidebar, find **"Distance Radius"**.
2. Click **"Within 25 km"**:
   - The page instantly hides all faraway farms and shows only farms within 25 km of your delivery address.
3. Click **"Within 50 km"** or **"Any Distance"** to reset it.

---

#### Step 6: Test the "Verified Suppliers Only" Checkbox
1. In the left filter sidebar, find **"Verified Suppliers Only"** with the green shield icon.
2. Check the box.
3. Notice that all remaining cards now have the green **"Verified"** shield badge (meaning their Aadhaar, Bank, or Government registration is checked).

---

#### Step 7: Test Assumed Grade and Quantity Filters
1. In the left sidebar, click **"Grade A"** under **"Assumed Grade"** to see only Grade A lots.
2. Under **"Minimum Quantity"**, click **"≥ 500 kg"** to filter out small backyard garden batches and see only bulk agricultural lots.

---

#### Step 8: Check the New Commodity Detail Page
1. On any card, click the prominent green button: **"View Details"**.
2. The new Commodity Sourcing page opens:
   - **At the top:** Big crop photo, freshness badge (e.g. `1d Fresh`), and assumed grade.
   - **In the middle:** The large **3-Tier Grade Pricing Grid** explaining that the final price locks upon physical inspection.
   - **In the left column:** A **"Proximity to Delivery Reference"** box showing the farm's location vs. your delivery address and the exact approximate distance.
   - **At the bottom:** An **"Agricultural Lot Specifications"** table showing crop category, organic status, harvest date, available batch weight, and KYC status.

---

#### Step 9: Verify Automated Tests Pass (Proof of Quality)
You can run the automated test suite anytime in your terminal to prove that all tests pass with 0 errors:
```bash
# Backend location-first & marketplace tests:
cd SasyaVahini/backend
npx jest tests/buyerLocationFirstMarketplacePhase1.test.js tests/buyerMarketplacePhase3.test.js

# Frontend marketplace & card component tests:
cd ../frontend
npm test -- --run
```

---

### 13.4 Why the Updates Were Not Showing Initially & How We Fixed It

If you previously ran the app and did not see the new updates, here is exactly why that happened and how it is now completely resolved:

1. **Top Navbar Link Routing (`Navbar.jsx`):**
   - In the main top navigation bar, clicking the **"Marketplace"** button was previously routing directly to `/buyer` (which stays on the dashboard overview tab) instead of `/buyer/marketplace`.
   - **Fix:** Updated the buyer navbar so clicking "Marketplace" navigates directly to `/buyer/marketplace`.

2. **Dashboard Overview Tab Inventory Display (`BuyerDashboard.jsx`):**
   - When a buyer logs in, the app lands on `/buyer` (Dashboard Overview). The overview previously displayed a separate legacy 3-card preview with only a single asking price and no location reference bar.
   - **Fix:** Enhanced the Overview tab to also display the **Location-First Delivery Reference Bar**, nearest farm distances (`📍 Local Farm` or `📍 ~14 km`), and the full **3-Tier Grade Pricing Grid** (Grade A, Grade B, Grade C) for all live farm inventory items! Now, whether you stay on the Overview tab or go to the full Marketplace, the new Version 2 components are immediately visible.

3. **Database Seed Data & Coordinates Backfilled:**
   - Seeded all 12 diverse agricultural commodity lots across Vegetables, Fruits, Grains, Pulses, and Spices into PostgreSQL.
   - Populated standard coordinates (`latitude: 18.5204`, `longitude: 73.8567`) for the buyer's default Pune delivery warehouse address so distance calculations immediately display actual road distances.
   - Backfilled explicit 3-tier grade prices (`gradeAPrice`, `gradeBPrice`, `gradeCPrice`) and `assumedGrade` on all database listings.

4. **Header Search Integration:**
   - When you type into the search bar at the top of the Buyer Dashboard and hit **Enter**, it now instantly redirects you to the filtered location marketplace.

5. **Optional Auth Middleware on Marketplace Catalog:**
   - Added `optionalAuthenticate` to `backend/src/routes/marketplace.routes.js` so logged-in buyers automatically have their delivery reference address resolved server-side without needing manual client query parameters.

---

## 14. Buyer Portal Version 2 — Phase 2: Two-Listing Logistics-Aware Comparison Engine (What Was Done & How to Check)

> **Summary:** In Version 2 Phase 2, we upgraded listing comparison into a strict **Two-Listing Logistics-Aware Procurement Comparison Engine** (`POST /api/buyer/listings/compare`). Instead of guessing transport costs or comparing up to 4 random cards with static numbers, buyers pick **exactly two** farm/FPO listings and see the **real delivered Total Landed Cost** calculated from live highway distance, verified trucks, real grade prices, platform fee, spoilage risk, and ML mandi price forecasts.

---

### Part A: What Did We Build in Phase 2? (In Very Simple English)

1. **Strict "Compare Exactly Two Listings" Rule (`1/2` and `2/2`):**
   - Every crop card and crop detail page has a **Compare** button (`ProductCompareButton.jsx`).
   - Selecting 1 crop opens the floating bottom tray (`ComparisonSelectionBar.jsx`) showing **`Compare Listings (1/2)`** with the button **disabled** until a second crop is chosen.
   - Selecting a 2nd crop updates it to **`Compare Listings (2/2)`** and turns on the green **`Compare Listings`** button.
   - Trying to click **Compare** on a **3rd listing** is blocked with a clear warning banner & toast: *"You can compare a maximum of 2 listings at a time. Please remove one of your current selections first."*
   - Choosing the same crop twice does not create duplicate slots.

2. **Side-by-Side Desktop Comparison Modal (`CompareListingsModal.jsx` + `/buyer/compare`):**
   - Clicking **Compare Listings** opens a clean two-column comparison screen (**Listing A** on the left, **Listing B** on the right).
   - Also works as a full page at `/buyer/compare?items=idA,idB`.
   - Fixed modal layering (`z-index: 1200`) and automatically hides the floating bottom tray while the modal is open so nothing blocks the **Comparison Summary** table.

3. **Real Highway Road Distance & Transit Time (Live OSRM Routing):**
   - Instead of straight-line estimates, the backend calls our routing service (`routing.service.js` / OSRM) between the farm/FPO GPS coordinates and your selected delivery address.
   - Shows the actual driving road distance (for example, `47.3 km`) and estimated travel duration (`41 mins`).
   - If farm coordinates are missing or the routing service cannot find a road route, it honestly displays **`Unavailable`** rather than making up a number.

4. **Real Admin-Verified Delivery Vehicle Selection:**
   - Queries the PostgreSQL `Vehicle` table strictly for trucks/tempos that are **`AVAILABLE`**, **`VERIFIED` by Admin**, have non-expired registration/documents, and have enough weight capacity (`capacityKg >= requestedQuantityKg`).
   - For example, at `100 kg` or `250 kg`, it picks verified vehicle **`MH-14-GH-1290 (Tempo, 1,500 kg)`**.
   - If you enter a huge quantity larger than any verified vehicle (for example `10,000 kg`), it honestly shows **`No suitable vehicle currently available`** instead of inventing a fake truck.

5. **Unit Conversion (`kg`, `quintal`, `tonne`) & Live Stock Shortfall Check:**
   - You can enter any quantity and switch units between **`kg`**, **`quintal (100 kg)`**, and **`tonne (1,000 kg)`** (plus quick buttons `50 kg`, `100 kg`, `250 kg`, `500 kg`).
   - If Listing A is priced per `kg` and Listing B is priced per `quintal`, the system converts everything to a common `kg` basis so comparisons stay apples-to-apples.
   - If you request more weight than a farmer has left in stock, a red **Insufficient Inventory** alert shows the exact shortfall in kg.

6. **Interactive 3-Tier Grade Pricing (Grade A / B / C) & Assumed Grade Notice:**
   - Each listing shows its **Grade A**, **Grade B**, and **Grade C** unit prices side-by-side without inventing missing tiers.
   - Shows the producer's **`Assumed Grade`** pill along with the reminder: *"Producer-declared assumed grade prior to physical dispatch quality assay. Final grade verified at dispatch assay."*
   - Clicking **`Use`** next to Grade A, Grade B, or Grade C inside either card immediately recalculates that listing's produce cost, platform fee, and Total Landed Cost.

7. **Live ML Fair-Price Guidance & Crop Spoilage Risk:**
   - **ML Fair-Price Guidance:** Calls our ML service (`ml-service:8000/recommend-price`) without echoing the farmer's own price, comparing it against independent Agmarknet mandi spot data to show **`Below Mandi Forecast`**, **`Fair / Near Mandi`**, or **`Above Mandi Forecast`** with a reference price band (e.g., `Ref: ₹18/kg (Band: ₹15.48–₹20.52)` for Tomato, `Ref: ₹33.6/kg (Band: ₹28.9–₹38.3)` for Potato).
   - **Crop Spoilage Risk:** Displays the route-based spoilage risk badge (`LOW RISK`, `MEDIUM`, or `ELEVATED`).

8. **Transparent Total Landed Cost Breakdown & Neutral Summary (No Fake `₹0`):**
   - Shows exact formula line items:
     - **Produce Cost** (`Unit Price × Quantity`)
     - **Estimated Logistics Cost (Freight)** (Admin rate card: base fare + ₹/km × exact road distance)
     - **Platform Fee (2%)**
     - **Total Landed Cost** & **Effective ₹/kg Landed**
   - Bottom **Comparison Summary** highlights which listing has the lower total landed cost and the exact savings difference (e.g., `Listing B has ₹306 lower estimated landed cost` at `100 kg`, or `₹765` at `250 kg`).
   - If routing, vehicle, price, or stock is missing for either listing, Total Landed Cost is clearly flagged **`Incomplete`** instead of substituting `₹0`.
   - **Strict Phase 2 Boundary:** There is **no "Order Request", "Place Order", or "Checkout" button** inside the comparison screen — buyers only evaluate here before moving to Phase 3 later.

9. **Docker & Service Connectivity Fixes:**
   - Fixed `docker-compose.yml` so the backend container always reaches `http://ml-service:8000` (fixing host `.env` `127.0.0.1:8000` override) and added `NODE_OPTIONS: "--no-network-family-autoselection"` so live OSRM road-routing requests succeed reliably inside Docker on Windows.
   - Verified 3 seeded Pune fleet vehicles via the Admin verification endpoint so live Docker comparisons match real verified transport vehicles.

---

### Part B: How to Verify Every Change Step-by-Step in the Website (Simple Checklist)

You can verify all Phase 2 comparison features live on your website in under 5 minutes:

#### Step 1: Open the Live Website and Log In
1. Make sure all 5 Docker containers are running (`docker ps` shows `frontend`, `backend`, `ml-service`, `routing-service`, `postgres` as **healthy**).
2. Open Chrome and go to: **`http://localhost:8080/buyer/login`**
3. Sign in with demo Buyer credentials:
   - **Email:** `buyer@demo.sasyavahini.in`
   - **Password:** `DemoPass1`
4. Click **Marketplace** in the sidebar (`http://localhost:8080/buyer/marketplace`).

---

#### Step 2: Test the Strict 2-Listing Limit (`1/2`, `2/2`, and 3rd Listing Block)
1. On the **1st crop card** (e.g., **Tomato**), click **`Compare`**:
   - A floating tray appears at the bottom saying **`Compare Listings (1/2)`**.
   - The green **`Compare Listings`** button is **disabled** because you need 2 listings.
2. On a **2nd crop card** (e.g., **Potato (Kufri Jyoti)**), click **`Compare`**:
   - The bottom tray updates to **`Compare Listings (2/2)`**.
   - The green **`Compare Listings`** button becomes **enabled**.
3. Now try clicking **`Compare`** on a **3rd crop card** (e.g., **Cauliflower**):
   - A yellow warning box appears immediately: *"You can compare a maximum of 2 listings at a time. Please remove one of your current selections first."*
   - Your selection safely stays at **2/2**.

---

#### Step 3: Open the Side-by-Side Comparison Modal
1. Click the green **`Compare Listings →`** button in the bottom tray.
2. Notice:
   - The floating bottom tray automatically hides so it never covers the summary table.
   - **Listing A (Tomato)** and **Listing B (Potato)** sit cleanly **side-by-side** in two columns.
3. Check these details on both cards (at default **`100 kg`**):
   - **Supplier & Availability:** Name, `Verified` badge, origin village/district, harvest date, available kg.
   - **Grade Pricing Table:** Grade A (`₹24/kg` vs `₹21/kg`), Grade B, Grade C + amber **`Assumed: GRADE A`** notice.
   - **Logistics, Routing & Guidance:**
     - Exact Road Distance: **`47.3 km`** (`Routing Service (HIGHWAY)`)
     - Nearest Available Vehicle: **`Tempo (1,500 kg) MH-14-GH-1290 · AVAILABLE · Admin VERIFIED`**
     - Estimated Transit Time: **`41 mins`**
     - Crop Spoilage Risk: **`LOW RISK`**
     - ML Fair-Price Guidance: **`Above Mandi Forecast`** (`Ref: ₹18/kg`) on Tomato vs **`Below Mandi Forecast`** (`Ref: ₹33.6/kg`) on Potato.
   - **Total Landed Cost Breakdown (`100 kg`):**
     - Tomato: Produce `₹2,400` + Freight `₹1,351.4 (Est.)` + Platform Fee (2%) `₹48` = **`₹3,799.4`** (`Est. ₹37.99/kg landed`).
     - Potato: Produce `₹2,100` + Freight `₹1,351.4 (Est.)` + Platform Fee (2%) `₹42` = **`₹3,493.4`** (`Est. ₹34.93/kg landed`).
   - **Bottom Comparison Summary:** Highlights **`Listing B has ₹306 lower estimated landed cost`**.

---

#### Step 4: Test Quantity Changes & Unit Switching (`kg` / `quintal` / `tonne`)
1. At the top of the modal, click quick button **`250 kg`** (or type `250` in the Quantity box).
2. Watch the numbers recalculate automatically:
   - Tomato becomes `₹6,000` produce + `₹1,351.4` freight + `₹120` fee = **`₹7,471.4`**.
   - Potato becomes `₹5,250` produce + `₹1,351.4` freight + `₹105` fee = **`₹6,706.4`**.
   - Summary updates to **`Listing B has ₹765 lower estimated landed cost`**.
3. Try changing the unit dropdown from **`kg`** to **`quintal (100 kg)`** with quantity `2` (`200 kg` equivalent):
   - Produce Cost updates to `₹24/kg × 200 kg = ₹4,800` (Tomato, Total `₹6,247.4`) and `₹21/kg × 200 kg = ₹4,200` (Potato, Total `₹5,635.4`).
   - Switch back to **`kg`** and **`100`**.

---

#### Step 5: Test Switching Grades (Grade A → Grade B or C)
1. On **Listing A (Tomato)**, click the **`Use`** button next to **Grade B** (`₹21.6/kg`).
2. Confirm Listing A's **Produce Cost** updates to `₹2,160`, **Platform Fee** to `₹43.2`, **Total Landed Cost** to `₹3,554.6`, and **Comparison Summary** updates to **`Listing B has ₹61.2 lower estimated landed cost`**.

---

#### Step 6: Test Insufficient Inventory, Automatic Vehicle Upgrade & Input Guardrail
1. Type **`1700`** in the Quantity box (unit `kg`) — this is within Tomato's `1,900 kg` stock, but exceeds Potato's `1,500 kg` stock and exceeds the `1,500 kg` Tempo's capacity:
   - **Automatic Truck Upgrade:** Notice **Nearest Available Vehicle** upgrades from `Tempo (1,500 kg)` to **`Mini-Truck (2,500 kg) MH-12-QX-4012 · AVAILABLE · Admin VERIFIED`** (with updated Freight `₹1,935.2`).
   - **Per-Card Stock Shortfall:** **Potato (Listing B)** displays `"Insufficient inventory: Requested 1700 kg exceeds available 1500 kg (Shortfall: 200 kg)."` and its **Total Landed Cost** cleanly marks **`Incomplete Estimate`** (`Incomplete` in summary table — no fake `₹0`).
2. Now type **`10000`** in the Quantity box (unit `kg`):
   - An instant client-side validation alert blocks the invalid request: *"Requested 10,000 kg exceeds the maximum available inventory across selected listings (1,900 kg). Reduce the quantity."*
   - (When larger listings above 5,000 kg are compared beyond verified fleet capacity, the backend also returns **`No suitable vehicle currently available`** and keeps Total Landed Cost as `Incomplete`.)
3. Change quantity back to **`100`** to restore complete numbers.

---

#### Step 7: Test Delivery Location Switching & Clean Exit
1. Use the **Active Delivery Location Reference** dropdown at the top of the modal to switch between saved delivery addresses (if you have multiple saved addresses under `/buyer/addresses`), and confirm road distance and freight recalculate.
2. Scroll to the bottom **Comparison Summary** and confirm there is **no "Place Order", "Order Request", or "Checkout" button** — only **`Remove Listing A`**, **`Remove Listing B`**, and **`Back to Marketplace`**.
3. Click **`Remove from Comparison`** or **`Back to Marketplace`** to verify clean return to the marketplace.

---

#### Step 8: Run Automated Verification Suites (Optional Terminal Check)
```bash
# Backend Phase 2 Comparison & All Buyer Integration Suites:
cd SasyaVahini/backend
npx jest tests/buyerLogisticsComparisonPhase2.test.js --runInBand --forceExit

# Frontend Unit & UI Tests:
cd ../frontend
npm test -- --run
```

---

## 15. Buyer Portal Version 2 — Phase 3: Direct Order Request, 15-Minute Soft Lock, Discussion Room & Final Agreement (What Was Done & How to Check)

> **Summary:** In Version 2 Phase 3, buyers can now send a formal **Direct Order Request** directly to a farmer/FPO from a listing card, listing detail page, or the Phase 2 comparison view. Submitting a request places an authoritative **15-minute soft inventory lock** on the requested stock, notifies the farmer, and unlocks an **Order Discussion Room** where both parties negotiate commercial and logistics terms and mutually confirm the final agreement before any quality assay or escrow payment.

---

### Part A: What Did We Build in Phase 3? (In Very Simple English)

1. **"Request Order" Entry Points Everywhere Buyers Decide (`RequestOrderModal.jsx`):**
   - Added a clear primary **`Request Order`** button on:
     - **Crop Detail Pages** (`/buyer/marketplace/products/:id`) as the main trading action above the old cart button.
     - **Marketplace Crop Cards** (`ProductCard.jsx`) next to View Details & Compare.
     - **Phase 2 Comparison Cards** (`CompareListingsModal.jsx`) pre-filling the compared quantity and selected grade (`Request Order (Listing A)` / `Request Order (Listing B)`).
   - Opens a structured form showing read-only listing specs (crop, farmer/FPO, listing ID, farm location, assumed grade, Grade A/B/C unit prices, available stock & unit) and lets the buyer enter required quantity, preferred grade, delivery address, pickup/delivery schedule preference, packaging requirements, loading expectations, and notes.
   - Displays **Estimated Produce Amount** (`Requested Quantity × Selected Grade Price`) clearly as a proposal — **no payment is collected in Phase 3**.

2. **Server-Authoritative 15-Minute Soft Inventory Lock (`directOrder.service.js` + PostgreSQL):**
   - When a buyer submits a request (`POST /api/buyer/order-requests`), PostgreSQL uses a transaction with a row-level lock (`SELECT ... FOR UPDATE`) on `ProduceListing` so two buyers racing for the same remaining stock cannot double-book or exceed `totalQuantityKg`.
   - Sets `reservationExpiresAt = serverTime + 15 minutes`, increments `ProduceListing.reservedQty`, and sends a notification to the Farmer user.
   - Prevents accidental double-submissions using `idempotencyKey`.
   - Automatically expires stale locks after 15 minutes (via both a 60-second background sweeper in `index.js` and lazy checks on every read/write), atomically releasing `reservedQty` back to `AVAILABLE` and disabling confirmation or chat for expired requests.

3. **Buyer Direct Order Requests Tracker (`/buyer/order-requests` & `OrderRequestsPage.jsx`):**
   - Added **Order Requests** (`V2 Direct`) in the Buyer Dashboard sidebar.
   - Filterable across all 9 real backend statuses: `Pending Farmer Response`, `Accepted`, `Discussion in Progress`, `Awaiting Buyer Confirmation`, `Awaiting Farmer Confirmation`, `Agreement Confirmed`, `Rejected`, `Cancelled`, and `Reservation Expired`.
   - Displays a live **server-synchronized MM:SS reservation countdown**, farmer rejection reasons (when rejected, releasing reserved stock immediately), and a **`Cancel`** button to manually release the lock anytime before mutual confirmation.

4. **Order-Scoped Discussion Room (`OrderDiscussionRoom.jsx`):**
   - Enabled after farmer acceptance (`GET/POST /api/buyer/order-requests/:id/messages`) with controlled 5-second polling and strict participant authorization (unrelated users receive `403`).
   - Persists messages (`OrderDiscussionMessage`) chronologically with sender name, role (`BUYER` / `FARMER` / `SYSTEM`), timestamp, anti-duplicate `clientMessageId`, and attached term snapshots.
   - Plain chat messages never silently overwrite or confirm final prices.

5. **Versioned Final Terms Negotiation & Dual Confirmation (`termsVersion` Contract):**
   - Buyer and farmer can propose revised terms (`POST /api/buyer/order-requests/:id/terms`: grade, unit price, quantity adjusting reserved stock atomically if needed, packaging, loading arrangements, pickup window, logistics coordination).
   - Displays **Previous Terms (vN-1) vs Proposed Terms (vN)** clearly whenever revised.
   - Revising terms automatically **increments `termsVersion` and resets both `isAgreedByBuyer` and `isAgreedByFarmer` to `false`** so neither party can accidentally confirm outdated terms.
   - Clicking **`Confirm Final Agreement`** (`POST /api/buyer/order-requests/:id/confirm`) requires matching `termsVersion`:
     - When only the Buyer confirms -> status stays **`Awaiting Farmer Confirmation`**.
     - Only when **both Buyer and Farmer confirm the exact same `termsVersion`** -> backend transitions to **`Agreement Confirmed`**, locks `negotiatedGrade`, `lockedUnitPrice`, `agreedQuantityKg`, and `lockedTotalAmount`, and preserves the audit log.
   - **Boundary Preserved:** Quality assay review, escrow payment funding, OTP pickup/delivery, and farmer UI/routes remain untouched for Phase 4 and team owners.

---

### Part B: How to Verify Phase 3 Step-by-Step in the Website

1. **Open Marketplace & Log In:**
   - Visit **`http://localhost:8080/buyer/login`** and log in with `buyer@demo.sasyavahini.in` / `DemoPass1`.
   - Go to **Marketplace** (`http://localhost:8080/buyer/marketplace`).
2. **Verify "Request Order" Entry Points:**
   - Check every **crop card** shows **`Request Order`**.
   - Click **`View Details`** on any crop (e.g. `Tomato`) -> confirm **`Request Order`** appears as the top green primary action button.
   - Compare 2 crops -> inside the comparison modal, confirm each column shows **`Request Order (Listing A)`** and **`Request Order (Listing B)`**.
3. **Submit a Direct Order Request & Check 15-Min Lock:**
   - Click **`Request Order`** on Tomato. Check Section **A (Read-Only Listing Information)** displays crop, FPO/farmer, listing ID, location, assumed grade, Grade A/B/C prices, and available stock (`1,900 kg`).
   - Enter quantity `100`, pick Grade `A` (`₹24/kg`), confirm **Estimated Produce Amount** shows `₹2,400` (with zero payment fields).
   - Try entering `5000` -> click **`Submit Order Request`** -> confirm red validation alert blocks over-stock submission.
   - Change back to `100` and click **`Submit Order Request`** -> confirm success screen (`SV-REQ-2026-...`, **15 mins active** soft reservation).
4. **Track & Manage on Order Requests Page (`/buyer/order-requests`):**
   - Click **`Track Request & Status`** (or **`Order Requests`** in the sidebar).
   - Confirm your new request shows status **`Pending Farmer Response`** with a live **`Lock: 14:xx`** countdown badge.
   - Open its detail view (`View Details`) -> verify Order Summary, initial terms v1 (`Packaging`, `Loading`, `Pickup Window`), discussion history notice ("Waiting for farmer acceptance before chatting"), and the **`Cancel Request`** button.
   - Click **`Cancel Request`** -> confirm status updates to **`Cancelled`** and reserved stock releases cleanly.
5. **Run Full Automated Backend & Frontend Verification (Tests Mutual Farmer+Buyer Flow):**
   ```bash
   # Backend Phase 3 integration suite (concurrent race, 15-min expiry, farmer accept/reject, terms v1->v2->v3, dual confirm, 403 guards):
   cd SasyaVahini/backend
   npx jest tests/buyerDirectOrderPhase3.test.js --runInBand --forceExit

   # Frontend Phase 3 UI + regression suite:
   cd ../frontend
   npm test -- --run
   ```

---

## 16. Buyer Portal Version 2 — Phase 4: Farm-Gate Quality Report Review, Escrow Funding & Quality Dispute (What Was Done & How to Check)

### What Changed in Simple English?
Once you and a farmer lock the final deal in **Phase 3**, the produce does **not** get paid for blindly. First, a field inspector or farmer checks the actual harvest quality right at the farm gate and submits a real **Quality Assay Report** (with moisture, foreign matter, defect notes, photos, certificate number, and a verified Grade A / Grade B / Grade C).

In **Phase 4**, as a **Buyer**, you now have a full quality-gate & escrow payment workflow before any delivery begins:

1. **"Quality Report Pending Review & Escrow" Section on Your Orders Pages**
   - Right at the top of both **My Orders** (`/buyer/orders`) and **Order Requests** (`/buyer/order-requests`), any confirmed deal awaiting inspection, ready for your quality check, funded in escrow, or under a quality dispute appears cleanly in one dedicated card panel.
   - Each card shows clear status badges: **Quality Report Pending**, **Quality Report Available**, **Quality Report Under Review**, **Escrow Payment Pending**, **Escrow Funded**, or **Dispute Raised**.
   - Every confirmed deal in **Order Requests** and **Order Discussion Room** also gets a **"Review Quality Report"** button as soon as an inspection report arrives.

2. **Full Farm-Gate Quality Inspection Screen (`Review Quality Report`)**
   - Clicking **Review Quality Report** opens a detailed verification screen showing:
     - **A. Order Information:** Order number (`REQ-...`), crop, quantity, supplier, delivery location, and timestamps.
     - **B. Authoritative Quality Assay Readings & 3-Way Grade Clarity:**
       - Clearly separates **Farmer Assumed Grade** vs **Phase 3 Negotiated Grade** vs **Final Verified Grade**.
       - If the lab/field inspection downgraded or changed the grade (for example, negotiated Grade A was checked as **Grade B**), a clear amber alert explains the change and recalculates using the real Grade B price tier from the database — never guessing prices.
       - Shows real measured values: **Moisture %**, **Foreign Matter %**, **Size Uniformity**, **Visual Defects**, **Certificate Code**, and timestamp.
     - **C. Inspection Photos & Lab Certificates:** Real uploaded inspection photos appear with click-to-zoom lightbox preview; missing optional lab certificate PDFs are clearly marked **"Not uploaded"**.
     - **D. Inspector Verification:** Shows **"Admin Certified"** when the inspector is officially verified, or an honest warning when verification is unavailable.
     - **E. Verified Escrow Price Summary:** Shows verified grade rate (`₹/kg`) × quantity + platform fee (from server config) = **Total Escrow Funding Amount**.

3. **Accept Quality & Fund Escrow (With Authoritative HMAC Security)**
   - Before paying, you must tick the confirmation checkbox stating you reviewed the certificate, verified grade, and final escrow total.
   - Clicking **"Accept Quality & Fund Escrow"** opens **"Fund SasyaVahini Escrow"** where you pick a channel (`SasyaVahini Escrow Account`, `UPI Institutional Transfer`, `NEFT / NetBanking`, or `Corporate Card`).
   - In Sandbox mode, you can test:
     - **"Simulate Bank Failure"** or **"Cancel Payment"** -> keeps your order safely **UNFUNDED** so you can retry or dispute instead.
     - **"Authorize & Secure ₹... in Escrow"** -> verifies the payment gateway HMAC signature on the backend and moves money into **`ESCROW_HELD`**.
   - **Important Safety Rule:** Your money is held safely by SasyaVahini (`ESCROW_HELD`) — farmer payouts and delivery release remain locked until later delivery confirmation.

4. **Reject Quality & Raise a Dispute**
   - If moisture, damage, foreign matter, or grade is unacceptable, click **"Reject Quality & Raise Dispute"** instead of paying.
   - Choose a dispute category (e.g., *Incorrect Assigned Grade*, *Moisture Level Concern*, *Visible Produce Damage*, etc.), describe what is wrong (minimum 10 characters), optionally attach evidence URLs, and submit.
   - This creates a real **Dispute Ticket (`DSP-...`)**, keeps Escrow **UNFUNDED**, moves the order to **Disputed**, and alerts Admin & Farmer immediately.

---

### How to Check Phase 4 on Your Buyer Portal Website

> **Important Note About Farmer Inspection Submission:** In this project split, submitting a farm-gate quality report belongs to the Farmer/Inspector module. Once a farmer/inspector submits a Quality Assay report for a confirmed order (or using our live verification script in Docker), you can test all steps below on `http://localhost:8080`.

#### Step 1: Open Order Requests or My Orders
1. Log in as the Demo Buyer (`buyer@demo.sasyavahini.in` / `DemoPass1`) at `http://localhost:8080`.
2. In the left sidebar, open **Order Requests** (`/buyer/order-requests`) or **My Orders** (`/buyer/orders`).
3. Look for the **"Quality Report Pending Review & Escrow"** panel at the top (or find your confirmed order card).
4. Once an inspection report has been submitted by the farmer/inspector, the badge turns **Quality Report Available** and shows the **"Review Quality Report"** button.

#### Step 2: Inspect Readings, Photos & Verified Grade Price
1. Click **"Review Quality Report"**.
2. Check Section **A. Order Information** and Section **B. Authoritative Quality Assay Readings**:
   - Look at **Farmer Assumed Grade**, **Phase 3 Negotiated**, and **Final Verified Grade**.
   - Check **Moisture %**, **Foreign Matter %**, **Size Uniformity**, **Visual Defects**, and **Certificate Code**.
3. Click any uploaded evidence thumbnail under **Inspection Photo & Certificate Evidence** to open the full-screen photo preview lightbox, then click anywhere on the dark backdrop to close it.
4. Check **Verified Escrow Price Summary** to confirm the verified grade unit price, subtotal, platform fee, and final escrow payable amount.

#### Step 3: Test Escrow Cancellation / Failure Safety
1. Tick the confirmation checkbox at the bottom, then click **"Accept Quality & Fund Escrow"**.
2. Inside **"Fund SasyaVahini Escrow"**, click **"Simulate Bank Failure"** or **"Cancel Payment"**.
3. Notice that the order does **not** falsely say Paid — Escrow stays **UNFUNDED**, and you can safely retry or raise a dispute.

#### Step 4: Secure Funds in Escrow (`ESCROW_HELD`)
1. Open **Review Quality Report** again, tick the confirmation checkbox, and click **"Accept Quality & Fund Escrow"**.
2. Pick **SasyaVahini Escrow Account** (or **UPI Institutional Transfer**) and click **"Authorize & Secure ₹... in Escrow"**.
3. After backend HMAC signature verification, you will see **"Payment Secured in Escrow"** with the transaction reference and the green **`ESCROW_HELD`** badge!
4. Close the modal and notice your order in **Order Requests** / **My Orders** now displays **Escrow Funded**.

#### Step 5: Test Reject Quality & Raise Dispute (On an Unfunded Inspected Order)
1. Open **Review Quality Report** on an inspected order whose escrow is not funded yet.
2. Click **"Reject Quality & Raise Dispute"**.
3. Try submitting with an empty description to verify validation blocks blank disputes.
4. Select a category (e.g., *Incorrect Assigned Grade*), write at least 10 characters explaining the defect, and submit.
5. Verify a `DSP-...` dispute ticket banner appears showing **`Escrow: UNFUNDED`** and status **`DISPUTED`**.

#### Step 6: Run Automated Phase 4 Backend & Frontend Verification Tests
```powershell
# Backend Phase 4 API + security + escrow integration suite:
cd SasyaVahini/backend
npx jest tests/buyerQualityEscrowPhase4.test.js --runInBand

# Frontend Phase 4 UI + full buyer regression suite:
cd ../frontend
npm test -- --run
```

---

## 17. Buyer Portal Version 2 — Phase 5: Pickup, Transit Tracking, Delivery OTP & Order Completion (What Was Done & How to Check)

### What Changed in Simple English?
Once your escrow payment is secured (`ESCROW_FUNDED` / `ESCROW_HELD`) in **Phase 4**, **Phase 5** handles everything from farm pickup until safe delivery at your warehouse and final settlement:

1. **"Pickup, Transit Tracking & Delivery Confirmation" Dashboard Section**
   - On **My Orders** (`/buyer/orders`) and **Order Requests** (`/buyer/order-requests`), all orders that finished Phase 4 automatically appear in a dedicated Phase 5 delivery list.
   - Each card shows Order ID, crop & verified grade, confirmed quantity & locked rate, escrow status, pickup hub → delivery address, assigned driver & vehicle plate (once assigned), ETA, and an **"Open Delivery & Tracking"** button.

2. **12-Step Delivery Status Timeline (`/buyer/deliveries/:id`)**
   - Inside the delivery details screen, **Delivery Status Timeline** tracks every milestone from backend data:
     1. Order confirmed → 2. Quality report approved → 3. Escrow funded → 4. Delivery partner requested → 5. Driver assigned → 6. Pickup scheduled → 7. Pickup completed → 8. Order in transit → 9. Reached delivery location → 10. Delivery OTP verified → 11. Order delivered → 12. Settlement completed.
   - Clearly highlights whether each step is **Completed**, **In Progress**, **Pending**, **Delayed**, **Failed**, **Cancelled**, or **Disputed**, with timestamps and update notes.
   - Buyers can never click a fake button to force `PICKED_UP` or `DELIVERED` — updates come strictly from Logistics/backend events.

3. **Delivery Partner, Vehicle Details & Honest Tracking Fallback**
   - Shows assigned driver name, **Verified** badge, vehicle type, and registration number cleanly — while protecting farmer phone numbers, restricted farm coordinates, and driver KYC documents.
   - Shows confirmed buyer delivery address, ETA, and real GPS telemetry if available; when GPS telemetry is not present, it honestly shows **"Live GPS tracking is unavailable"** instead of fake moving markers.

4. **Protected 4-Digit Delivery Confirmation OTP**
   - Displayed inside the **"Delivery Confirmation OTP"** card ONLY for the logged-in buyer who owns that order, ONLY after a verified driver is assigned, and ONLY while the OTP is active and unexpired.
   - Includes a Copy button and clear safety warning: **"Do not share this OTP before the produce has physically arrived and you have checked the delivery."**
   - **Pickup OTP** is never exposed to the Buyer Portal. Once the driver verifies the Delivery OTP in Logistics/backend, the OTP automatically switches to **`CONSUMED`** and can never be reused.

5. **Delivery Completion, Escrow Settlement & Delivery Issue Reporting**
   - After authoritative OTP delivery verification, the top banner updates to **"Your Order Has Been Delivered Successfully"** with delivered quantity, verified grade, timestamp, and an official receipt download button (only when an actual backend invoice exists).
   - **Escrow & Settlement Status** clearly displays `ESCROW_HELD`, `PICKUP_RELEASED`, `COMPLETED`, `DISPUTE_FROZEN`, or `REFUNDED` alongside Farmer and Driver payout states (never controlled from frontend).
   - Clicking **"Report Delivery Issue"** lets you report *Delivery Delayed*, *Wrong Quantity Delivered*, *Damaged Produce*, *Missing Produce*, *Delivery Not Received*, or *Other Delivery-Related Issue* via shared `DisputeTicket` workflow, protecting escrow under dispute safeguards.

---

### How to Check Phase 5 on Your Buyer Portal Website

> **Important Note About Farmer & Logistics Steps:** Requesting a delivery partner (Farmer Portal) and assigning a truck / updating transit milestones / entering your Delivery OTP (Logistics Portal) belong to partner modules. Once those backend events happen (or via our live Docker verification script), check every step on `http://localhost:8080`:

#### Step 1: Open the Delivery Dashboard
1. Log in as Demo Buyer (`buyer@demo.sasyavahini.in` / `DemoPass1`) at `http://localhost:8080`.
2. Open **My Orders** (`/buyer/orders`) or **Order Requests** (`/buyer/order-requests`).
3. Look for the **"Pickup, Transit Tracking & Delivery Confirmation"** section.
4. Click **"Open Delivery & Tracking"** on an active/delivered order.

#### Step 2: Check Timeline, Partner Details & Honest GPS Status
1. Inspect the **Delivery Status Timeline** (steps 1–12) showing Completed vs In Progress vs Pending steps with timestamps.
2. Check **Delivery Partner & Vehicle Details** for driver name, Verified badge, vehicle type & plate, and scheduled pickup time.
3. Under **Delivery Location & Tracking**, verify your confirmed delivery address and confirm it either displays real GPS pings or honestly says **"Live GPS tracking is unavailable"**.

#### Step 3: Check Protected 4-Digit Delivery OTP
1. Look at the **"Delivery Confirmation OTP"** card.
2. Before driver assignment, confirm OTP is hidden (`NOT_ELIGIBLE_YET`).
3. Once a driver is assigned / order is in transit, confirm the active **4-digit PIN**, click **Copy**, and read the physical-inspection warning banner.

#### Step 4: Check Completion Screen & Consumed OTP
1. After Logistics/backend verifies your 4-digit Delivery OTP:
   - Refresh or wait for auto-refresh.
   - Verify the green **"Your Order Has Been Delivered Successfully"** banner appears with delivery timestamp & quantity.
   - Verify the OTP card now shows the OTP is **verified and consumed** (`CONSUMED`, PIN hidden).
2. Check **Escrow & Settlement Status** showing `COMPLETED` after authoritative backend settlement.

#### Step 5: Test Reporting a Delivery Issue (On an Active Order)
1. Click **"Report Delivery Issue"**.
2. Try clicking **"Submit Delivery Issue"** with an empty or <10-character message to confirm validation blocks it.
3. Choose e.g. **Wrong Quantity Delivered**, write >=10 characters explaining the issue, and submit.
4. Confirm the **"Order Under Dispute Safeguard"** banner (`SV-DSP-...`) and `DISPUTE_FROZEN` escrow protection appear.

#### Step 6: Run Automated Phase 5 Tests
```powershell
# Backend Phase 5 delivery, OTP security, settlement & events suite:
cd SasyaVahini/backend
npx jest tests/buyerDeliveryPhase5.test.js --runInBand

# Frontend Phase 5 UI + full buyer regression suite:
cd ../frontend
npm test -- --run
```

---
*Maintained by Member 3 (Buyer & Marketplace Module) — SasyaVahini Team.*
