import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import RequestOrderModal from '@/components/buyer/orders/RequestOrderModal';
import OrderDiscussionRoom from '@/components/buyer/orders/OrderDiscussionRoom';
import OrderRequestsPage from '@/pages/buyer/orders/OrderRequestsPage';
import directOrderApi from '@/services/directOrderApi';
import marketplaceApi from '@/services/marketplaceApi';
import { buyerApi } from '@/services/buyerApi';

vi.mock('@/services/directOrderApi', () => ({
  default: {
    createOrderRequest: vi.fn(),
    getOrderRequests: vi.fn(),
    getOrderRequestById: vi.fn(),
    cancelOrderRequest: vi.fn(),
    getOrderMessages: vi.fn(),
    sendOrderMessage: vi.fn(),
    getOrderTerms: vi.fn(),
    proposeOrderTerms: vi.fn(),
    confirmOrderAgreement: vi.fn(),
  },
}));

vi.mock('@/services/marketplaceApi', () => ({
  default: {
    getProductById: vi.fn(),
  },
}));

vi.mock('@/services/buyerApi', () => {
  const mockBuyerApi = {
    getAddresses: vi.fn(),
    createAddress: vi.fn(),
  };
  return {
    buyerApi: mockBuyerApi,
    default: mockBuyerApi,
  };
});

const SAMPLE_LISTING = {
  id: 'seed-listing-tomato-001',
  cropName: 'Tomato',
  category: 'Vegetables',
  unit: 'kg',
  assumedGrade: 'GRADE_A',
  gradeAPrice: 24,
  gradeBPrice: 21.6,
  gradeCPrice: 19.2,
  totalQuantityKg: 2000,
  availableQtyKg: 1900,
  village: 'Manchar',
  district: 'Pune',
  state: 'Maharashtra',
  fpo: { id: 'fpo-1', fpoName: 'Pune Sahakari Krishi Producer Company' },
};

describe('Version 2 Phase 3: Direct Order Request & Discussion Room UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    marketplaceApi.getProductById.mockResolvedValue({ product: SAMPLE_LISTING });
    buyerApi.getAddresses.mockResolvedValue([
      {
        id: 'addr-1',
        recipientName: 'FreshBasket Hub',
        addressLine1: 'Agro Logistics Park',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411028',
        isDefault: true,
      },
    ]);
  });

  it('renders RequestOrderModal, calculates estimated produce amount, validates quantity, and submits without collecting payment', async () => {
    directOrderApi.createOrderRequest.mockResolvedValue({
      order: {
        id: 'ord-req-1',
        requestNumber: 'SV-REQ-2026-AB12CD',
        cropName: 'Tomato',
        requestedQty: 150,
        unit: 'kg',
        proposedUnitPrice: 21.6,
        status: 'PENDING_FARMER_RESPONSE',
      },
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <RequestOrderModal
            isOpen
            onClose={vi.fn()}
            product={SAMPLE_LISTING}
            initialQuantity="100"
            initialGrade="GRADE_A"
          />
        </ToastProvider>
      </BrowserRouter>,
    );

    expect(screen.getByText(/Listing Information \(Read-Only\)/i)).toBeInTheDocument();
    expect(screen.getByText('₹2,400')).toBeInTheDocument();

    // Update qty to 150 and select Grade B (₹21.6/kg) -> 150 * 21.6 = ₹3,240
    fireEvent.change(screen.getByLabelText(/Required Quantity/i), { target: { value: '150' } });
    fireEvent.change(screen.getByLabelText(/Preferred Quality Grade/i), { target: { value: 'GRADE_B' } });
    expect(screen.getByText('₹3,240')).toBeInTheDocument();

    // Over-stock validation
    fireEvent.change(screen.getByLabelText(/Required Quantity/i), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Order Request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds available stock/i);
    expect(directOrderApi.createOrderRequest).not.toHaveBeenCalled();

    // Valid submit
    fireEvent.change(screen.getByLabelText(/Required Quantity/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Order Request/i }));

    await waitFor(() => {
      expect(directOrderApi.createOrderRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          listingId: 'seed-listing-tomato-001',
          quantity: 150,
          preferredGrade: 'GRADE_B',
        }),
      );
      expect(screen.getByText(/Order Request Submitted \(SV-REQ-2026-AB12CD\)/i)).toBeInTheDocument();
    });
  });

  it('displays OrderRequestsPage with 15-min countdown, rejection reasons, and discussion entry point', async () => {
    const expiresAt = new Date(Date.now() + 12 * 60 * 1000).toISOString();
    directOrderApi.getOrderRequests.mockResolvedValue({
      serverTime: new Date().toISOString(),
      total: 2,
      orders: [
        {
          id: 'ord-acc-1',
          requestNumber: 'SV-REQ-2026-000111',
          cropName: 'Tomato',
          requestedQty: 200,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          proposedUnitPrice: 24,
          supplierName: 'Pune FPO',
          status: 'ACCEPTED',
          createdAt: new Date().toISOString(),
          reservation: { status: 'ACTIVE', expiresAt, remainingSeconds: 720 },
          negotiation: { latestTerms: { unitPrice: 24 } },
        },
        {
          id: 'ord-rej-2',
          requestNumber: 'SV-REQ-2026-000222',
          cropName: 'Onion',
          requestedQty: 50,
          unit: 'kg',
          preferredGrade: 'GRADE_B',
          proposedUnitPrice: 18,
          supplierName: 'Nashik Grower',
          status: 'REJECTED',
          rejectionReason: 'Below minimum truck dispatch volume',
          createdAt: new Date().toISOString(),
          reservation: { status: 'RELEASED' },
          negotiation: {},
        },
      ],
    });

    const onSelectOrder = vi.fn();
    render(
      <BrowserRouter>
        <ToastProvider>
          <OrderRequestsPage onSelectOrder={onSelectOrder} onBrowseMarketplace={vi.fn()} />
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SV-REQ-2026-000111')).toBeInTheDocument();
      expect(screen.getByText(/Rejection reason: Below minimum truck dispatch volume/i)).toBeInTheDocument();
      expect(screen.getByText(/Lock:\s*(11:5\d|12:00)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Open Discussion Room/i }));
    expect(onSelectOrder).toHaveBeenCalledWith('ord-acc-1');
  });

  it('renders OrderDiscussionRoom with farmer counterproposal diff, messaging, partial confirmation, mutual AGREEMENT_CONFIRMED, and expiry guard', async () => {
    const serverNow = new Date();
    const expiresAt = new Date(serverNow.getTime() + 600 * 1000).toISOString();

    directOrderApi.getOrderMessages.mockResolvedValue({
      serverTime: serverNow.toISOString(),
      order: {
        id: 'ord-disc-1',
        requestNumber: 'SV-REQ-2026-999001',
        cropName: 'Tomato',
        unit: 'kg',
        requestedQty: 100,
        preferredGrade: 'GRADE_A',
        proposedUnitPrice: 24,
        supplierName: 'Ramesh Kulkarni',
        buyer: { name: 'FreshBasket Supermarkets' },
        deliveryAddressText: 'Hadapsar, Pune',
        status: 'AWAITING_BUYER_CONFIRMATION',
        reservation: {
          status: 'ACTIVE',
          reservedQtyKg: 120,
          expiresAt,
          remainingSeconds: 600,
          isExpired: false,
        },
        negotiation: {
          termsVersion: 2,
          lastProposedBy: 'FARMER',
          previousTerms: { version: 1, grade: 'GRADE_A', unitPrice: 24, quantity: 100 },
          latestTerms: {
            version: 2,
            grade: 'GRADE_A',
            unitPrice: 22.5,
            quantity: 120,
            packaging: '25 kg crates',
            loadingArrangements: 'Farm gate loading included',
            pickupWindow: 'Tomorrow 8 AM',
            logisticsCoordination: 'Verified truck pickup',
          },
          isAgreedByBuyer: false,
          isAgreedByFarmer: true,
          farmerAgreedVersion: 2,
        },
      },
      messages: [
        {
          id: 'm1',
          senderName: 'Ramesh Kulkarni',
          senderRole: 'FARMER',
          message: 'Can offer ₹22.5/kg if you take 120 kg tomorrow 8 AM.',
          termsVersion: 2,
          createdAt: serverNow.toISOString(),
        },
      ],
    });

    directOrderApi.confirmOrderAgreement.mockResolvedValue({
      id: 'ord-disc-1',
      status: 'AGREEMENT_CONFIRMED',
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <OrderDiscussionRoom orderId="ord-disc-1" onBack={vi.fn()} onReturnMarketplace={vi.fn()} />
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Previous Terms \(v1\) vs Proposed \(v2\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Can offer ₹22.5\/kg/i)).toBeInTheDocument();
      expect(screen.getByText(/Confirmed \(v2\)/i)).toBeInTheDocument();
    });

    // Confirm final agreement (sends termsVersion: 2)
    fireEvent.click(screen.getByRole('button', { name: /Confirm Final Agreement \(v2\)/i }));
    await waitFor(() => {
      expect(directOrderApi.confirmOrderAgreement).toHaveBeenCalledWith('ord-disc-1', { termsVersion: 2 });
    });

    // Verify expired state blocks actions cleanly
    directOrderApi.getOrderMessages.mockResolvedValueOnce({
      serverTime: serverNow.toISOString(),
      order: {
        id: 'ord-disc-1',
        requestNumber: 'SV-REQ-2026-999001',
        cropName: 'Tomato',
        unit: 'kg',
        requestedQty: 100,
        preferredGrade: 'GRADE_A',
        proposedUnitPrice: 24,
        supplierName: 'Ramesh Kulkarni',
        buyer: { name: 'FreshBasket Supermarkets' },
        status: 'RESERVATION_EXPIRED',
        reservation: { status: 'EXPIRED', isExpired: true, remainingSeconds: 0 },
        negotiation: { termsVersion: 2, latestTerms: {} },
      },
      messages: [],
    });

    fireEvent.click(screen.getByRole('button', { name: /Refresh State/i }));
    await waitFor(() => {
      expect(screen.getByText(/15-Minute Soft Reservation Expired/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Confirm Final Agreement/i })).toBeDisabled();
    });
  });

  it('lists all saved addresses in Preferred Delivery Address dropdown and lets buyer add a new address instantly', async () => {
    const secondAddr = {
      id: 'addr-2',
      addressType: 'BUSINESS',
      recipientName: 'FreshBasket Cold Hub 2',
      contactNumber: '9876543210',
      addressLine1: 'Plot 18, APMC Market Yard',
      city: 'Nashik',
      state: 'Maharashtra',
      postalCode: '422001',
      isDefault: false,
    };

    buyerApi.getAddresses
      .mockResolvedValueOnce([
        {
          id: 'addr-1',
          addressType: 'BUSINESS',
          recipientName: 'FreshBasket Hub',
          addressLine1: 'Agro Logistics Park',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '411028',
          isDefault: true,
        },
        secondAddr,
      ])
      .mockResolvedValueOnce([
        {
          id: 'addr-1',
          addressType: 'BUSINESS',
          recipientName: 'FreshBasket Hub',
          addressLine1: 'Agro Logistics Park',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '411028',
          isDefault: true,
        },
        secondAddr,
        {
          id: 'addr-3',
          addressType: 'HOME',
          recipientName: 'Ganga Warehouse',
          contactNumber: '9123456789',
          addressLine1: 'Gate 4, Food Park',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          isDefault: false,
        },
      ]);

    buyerApi.createAddress.mockResolvedValueOnce({
      id: 'addr-3',
      addressType: 'HOME',
      recipientName: 'Ganga Warehouse',
      contactNumber: '9123456789',
      addressLine1: 'Gate 4, Food Park',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400001',
      isDefault: false,
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <RequestOrderModal isOpen onClose={vi.fn()} product={SAMPLE_LISTING} />
        </ToastProvider>
      </BrowserRouter>,
    );

    const addressSelect = await screen.findByLabelText(/Preferred Delivery Address/i);
    await waitFor(() => {
      expect(addressSelect.querySelectorAll('option').length).toBe(2);
    });
    expect(screen.getByRole('button', { name: /Saved Addresses \(2\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Address/i }));
    expect(screen.getByRole('dialog', { name: /Add New Address/i })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Rajesh Sharma/i), { target: { value: 'Ganga Warehouse' } });
    fireEvent.change(screen.getByPlaceholderText(/10-digit mobile number/i), { target: { value: '9123456789' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Shop 4B, APMC Market Road/i), { target: { value: 'Gate 4, Food Park' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Pune/i), { target: { value: 'Mumbai' } });
    fireEvent.change(screen.getByPlaceholderText(/6 digits/i), { target: { value: '400001' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Address/i }));

    await waitFor(() => {
      expect(buyerApi.createAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: 'Ganga Warehouse',
          city: 'Mumbai',
          postalCode: '400001',
        }),
      );
      expect(addressSelect.querySelectorAll('option').length).toBe(3);
      expect(addressSelect.value).toBe('addr-3');
    });
  });

  it('enforces minimum 1 lot (10 kg), clamps < 10 kg on blur, and hides "1 lot = 10 kg" text', async () => {
    render(
      <BrowserRouter>
        <ToastProvider>
          <RequestOrderModal isOpen onClose={vi.fn()} product={SAMPLE_LISTING} initialQuantity="10" />
        </ToastProvider>
      </BrowserRouter>,
    );

    const qtyInput = screen.getByLabelText(/Required Quantity/i);
    const decBtn = screen.getByRole('button', { name: /Decrease by 1 lot/i });
    const incBtn = screen.getByRole('button', { name: /Increase by 1 lot/i });

    expect(screen.getByText(/Min: 1 lot \(10 kg\)/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/1 lot = 10\s*kg/i);
    expect(qtyInput.value).toBe('10');
    expect(decBtn).toBeDisabled();

    // + 1 lot adds 10 kg -> 20 kg (2 lots)
    fireEvent.click(incBtn);
    expect(qtyInput.value).toBe('20');
    expect(screen.getByText(/2 lots \(20 kg\)/i)).toBeInTheDocument();
    expect(decBtn).not.toBeDisabled();

    // - 1 lot subtracts 10 kg -> 10 kg (1 lot)
    fireEvent.click(decBtn);
    expect(qtyInput.value).toBe('10');

    // Values below 10 kg show inline min error, disable submit, and clamp to 10 on blur
    fireEvent.change(qtyInput, { target: { value: '5' } });
    expect(screen.getByText(/Minimum order quantity is 1 lot \(10 kg\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit Order Request/i })).toBeDisabled();

    fireEvent.blur(qtyInput);
    expect(qtyInput.value).toBe('10');
    expect(screen.getByRole('button', { name: /Submit Order Request/i })).not.toBeDisabled();

    // Empty value also disables submit and clamps back to 10 on blur
    fireEvent.change(qtyInput, { target: { value: '' } });
    expect(screen.getByRole('button', { name: /Submit Order Request/i })).toBeDisabled();
    fireEvent.blur(qtyInput);
    expect(qtyInput.value).toBe('10');

    // Non-multiples of 10 kg are rejected
    fireEvent.change(qtyInput, { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Order Request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/multiples of 10 kg/i);
  });

  it('keeps only the 4 key filter tabs on OrderRequestsPage synced with real request data', async () => {
    directOrderApi.getOrderRequests.mockResolvedValue({
      serverTime: new Date().toISOString(),
      total: 3,
      orders: [
        {
          id: 'ord-1',
          requestNumber: 'SV-REQ-1',
          cropName: 'Tomato',
          requestedQty: 100,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          proposedUnitPrice: 24,
          supplierName: 'Pune FPO',
          status: 'PENDING_FARMER_RESPONSE',
          createdAt: new Date().toISOString(),
          reservation: { status: 'ACTIVE' },
          negotiation: {},
        },
        {
          id: 'ord-2',
          requestNumber: 'SV-REQ-2',
          cropName: 'Onion',
          requestedQty: 200,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          proposedUnitPrice: 22,
          supplierName: 'Nashik FPO',
          status: 'AWAITING_BUYER_CONFIRMATION',
          createdAt: new Date().toISOString(),
          reservation: { status: 'ACTIVE' },
          negotiation: {},
        },
        {
          id: 'ord-3',
          requestNumber: 'SV-REQ-3',
          cropName: 'Potato',
          requestedQty: 150,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          proposedUnitPrice: 18,
          supplierName: 'Indore FPO',
          status: 'QUALITY_REPORT_SUBMITTED',
          qualityReportId: 'qr-1',
          createdAt: new Date().toISOString(),
          reservation: {},
          negotiation: {},
        },
        {
          id: 'ord-4',
          requestNumber: 'SV-REQ-4',
          cropName: 'Cucumber',
          requestedQty: 100,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          proposedUnitPrice: 25,
          supplierName: 'Pune FPO',
          status: 'COMPLETED',
          qualityReportId: 'qr-2',
          escrowStatus: 'COMPLETED',
          createdAt: new Date().toISOString(),
          reservation: {},
          negotiation: {},
        },
      ],
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <OrderRequestsPage onSelectOrder={vi.fn()} onBrowseMarketplace={vi.fn()} />
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SV-REQ-1')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /All Requests\s*4/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pending Farmer\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Awaiting Buyer\s*1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quality Ready\s*1/i })).toBeInTheDocument();

    // Only the Phase 4 order (ord-3) should show "Review Quality Report", not the COMPLETED order (ord-4)
    expect(screen.getAllByRole('button', { name: /Review Quality Report/i })).toHaveLength(1);

    // Removed tabs must not exist
    expect(screen.queryByRole('button', { name: /^Accepted$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^In Discussion$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Driver Assigned$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Quality Report Pending Review & Escrow/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pickup, Transit Tracking & Delivery Confirmation/i)).not.toBeInTheDocument();

    // Filtering by Awaiting Buyer shows only SV-REQ-2
    fireEvent.click(screen.getByRole('button', { name: /Awaiting Buyer/i }));
    expect(screen.getByText('SV-REQ-2')).toBeInTheDocument();
    expect(screen.queryByText('SV-REQ-1')).not.toBeInTheDocument();
    expect(screen.queryByText('SV-REQ-3')).not.toBeInTheDocument();

    // Filtering by Quality Ready shows only SV-REQ-3
    fireEvent.click(screen.getByRole('button', { name: /Quality Ready/i }));
    expect(screen.getByText('SV-REQ-3')).toBeInTheDocument();
    expect(screen.queryByText('SV-REQ-2')).not.toBeInTheDocument();
  });
});
