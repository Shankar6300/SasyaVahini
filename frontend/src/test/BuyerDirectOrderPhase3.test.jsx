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
});
