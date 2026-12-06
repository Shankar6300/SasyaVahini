# Phase 7: Order Management and Logistics Implementation

## Executive Summary
Phase 7 extends SasyaVahini with a robust, enterprise-grade **Order Management and Logistics System**. It seamlessly links verified payments from Phase 6 into confirmed orders, partitions multi-supplier checkouts into autonomous farm/FPO fulfilment groups, maintains immutable item/price/address historical snapshots, executes atomic inventory commitments, and provides real-time milestone tracking with digital OTP delivery verification.

---

## 1. Architecture Overview
- **Payment-to-Order Pipeline:** Cryptographic HMAC signature verification in Phase 6 acts as the authoritative trigger. Unverified or pending payments cannot generate orders.
- **Idempotency Guarantee:** DB unique constraints on `paymentTransactionId` and transaction-level idempotency checks guarantee zero duplicate orders or inventory deductions upon repeated webhooks or client refreshes.
- **Multi-Supplier Fulfilment Decomposition:** When a buyer purchases produce from multiple farmers/FPOs in a single checkout, the backend creates one parent `Order` linked to multiple independent `SupplierOrder` (fulfilment groups), enabling parallel supplier processing.
- **Logistics Milestone Architecture:** Connects each order with a `Shipment` record and audit trail of `ShipmentMilestoneEvent` objects. Pure milestone-based tracking without simulated GPS telemetry.
- **Digital Delivery Handover:** Generates a cryptographically secure 6-digit OTP that the buyer provides to the logistics driver upon quality inspection.

---

## 2. Order Status Lifecycle State Machine
Supported order-level statuses:
- `CONFIRMED`: Verified payment captured; items snapshot and inventory committed.
- `PROCESSING`: Suppliers actively preparing and packing produce lots.
- `PARTIALLY_FULFILLED`: One or more supplier groups dispatched; others pending.
- `READY_FOR_DISPATCH`: All supplier groups packed and staged at origin hubs.
- `PICKED_UP`: Logistics partner collected produce from farm gate / FPO hub.
- `IN_TRANSIT` / `SHIPPED`: Consignment in transit along agricultural corridors.
- `OUT_FOR_DELIVERY`: Vehicle dispatched in buyer's local delivery sector.
- `DELIVERED` / `DELIVERY_VERIFIED`: Produce handover completed and confirmed via 6-digit OTP.
- `CANCELLATION_REQUESTED`: Buyer requested cancellation prior to dispatch.
- `CANCELLED`: Order cancelled; listing inventory atomically restored.
- `DELIVERY_FAILED`: Consignment delivery attempted and rejected.

---

## 3. Database Models Added & Extended

### Extended Models:
- **`Order`:** Added optional `requirementId`, unique `paymentTransactionId`, unique `invoiceId`, `priceBreakdownJson`, `deliveryAddressJson`, `buyerType`, `subtotal`, `deliveryFee`, `platformFee`, and relations to `OrderItem`, `SupplierOrder`, `CancellationRequest`.
- **`Shipment`:** Linked via 1-to-1 cascade relation with `Order`.
- **`PaymentTransaction` & `Invoice`:** Added bidirectional relations to `Order`.
- **`ProduceListing`, `FarmerProfile`, `FPOProfile`:** Added relations to `OrderItem` and `SupplierOrder`.

### New Models:
- **`OrderItem`:** Immutable snapshot of purchased produce (`productName`, `cropCategory`, `qualityGrade`, `unitPrice`, `quantityKg`, `totalPrice`, `imageUrl`, supplier details, pickup coordinates).
- **`SupplierOrder`:** Multi-supplier fulfilment group (`orderId`, `supplierType: FARMER | FPO`, `farmerId`, `fpoId`, `status: PENDING | ACCEPTED | PROCESSING | PACKED | READY_FOR_PICKUP | DISPATCHED | COMPLETED | CANCELLED`, `subtotal`, `totalQuantityKg`).
- **`CancellationRequest`:** Buyer cancellation tracking (`orderId`, `buyerId`, `reason`, `status: REQUESTED | APPROVED | REJECTED`, `refundStatus`, `refundAmount`).

---

## 4. REST API Contract

### Buyer Endpoints (`/api/buyer/orders`)
- `GET /api/buyer/orders`: List authenticated buyer's orders with pagination, status filter, and keyword search.
- `GET /api/buyer/orders/:id`: Full order details including immutable items snapshot, supplier fulfilment groups, and invoice link.
- `POST /api/buyer/orders/:id/cancel`: Cancel order (allowed in `CONFIRMED` or `PROCESSING` status) and restore stock.
- `GET /api/buyer/orders/:id/tracking`: Live milestone tracking events for the consignment.

### Supplier Endpoints (`/api/supplier/orders`)
- `GET /api/supplier/orders`: List assigned supplier fulfillment batches.
- `PATCH /api/supplier/orders/:id/status`: Update supplier fulfillment status (`PACKED`, `READY_FOR_PICKUP`, `DISPATCHED`).

### Admin & Logistics Endpoints (`/api/admin/`)
- `GET /api/admin/orders`: Oversight of all platform orders.
- `POST /api/admin/orders/:id/assign-logistics`: Assign fleet vehicle and carrier to shipment.
- `POST /api/admin/shipments/:id/milestones`: Record verifiable transit milestone.
- `POST /api/admin/shipments/:id/confirm-delivery`: Verify delivery completion via OTP.

---

## 5. Automated Verification
The test suite `backend/tests/buyerOrderLogisticsPhase7.test.js` covers 11 integration test scenarios (100% passing):
- Rejection of unverified payments.
- Order creation from verified payment.
- Idempotency on duplicate calls.
- Multi-supplier group decomposition.
- Atomic stock inventory deduction and restoration.
- Role-based isolation (403 Forbidden for cross-buyer access).
- Milestone progression and cancellation prevention in transit.
- Order cancellation and inventory rollback.
