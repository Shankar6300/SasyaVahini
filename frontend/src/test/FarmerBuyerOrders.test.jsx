import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '../i18n';
import api from '../services/api';
import FarmerBuyerOrdersSection from '../components/farmer/FarmerBuyerOrdersSection';
import OrderDiscussionModal from '../components/farmer/OrderDiscussionModal';
import ProduceListingModal from '../components/farmer/ProduceListingModal';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn()
  }
}));

describe('Farmer Portal Buyer v2 Workflow & Crash Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
    window.alert = vi.fn();
  });

  it('renders Buyer v2 PENDING_FARMER_RESPONSE order with null negotiatedGrade and null directOrderNumber without white-screen crash', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'cea9f055-13c9-483d-adf3-13c083e0c35a',
            requestNumber: 'SV-REQ-2026-A623EA',
            directOrderNumber: null,
            cropName: 'Tomato',
            unit: 'kg',
            quantityKg: 100,
            requestedQtyKg: 100,
            agreedPriceTotal: 2500,
            estimatedProduceAmount: 2500,
            proposedUnitPrice: 25,
            negotiatedGrade: null,
            preferredGrade: 'GRADE_A',
            hasLockedGrade: false,
            lockedUnitPrice: null,
            status: 'PENDING_FARMER_RESPONSE',
            escrowStatus: null,
            deliveryDispatchStatus: null,
            reservationStatus: 'ACTIVE',
            reservationExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            buyer: { id: 'b1', name: 'Ananya Retail', organizationName: 'Deccan Fresh Mart' }
          }
        ]
      }
    });

    render(<FarmerBuyerOrdersSection />);

    await waitFor(() => {
      expect(screen.getByText('SV-REQ-2026-A623EA')).toBeInTheDocument();
    });

    expect(screen.getByText(/PENDING FARMER RESPONSE/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Accept$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Reject$/i })).toBeInTheDocument();

    api.patch.mockResolvedValueOnce({ data: { data: { status: 'ACCEPTED' } } });
    api.get.mockResolvedValueOnce({ data: { data: [] } });
    fireEvent.click(screen.getByRole('button', { name: /^Accept$/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/farmer/direct-orders/cea9f055-13c9-483d-adf3-13c083e0c35a/respond',
        { action: 'ACCEPT' }
      );
    });
  });

  it('unlocks Request Delivery Partner button on ESCROW_FUNDED Buyer v2 orders', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'ord-escrow-1',
            requestNumber: 'SV-REQ-2026-FUNDED',
            directOrderNumber: 'DO-2026-FUNDED',
            cropName: 'Onion',
            unit: 'kg',
            quantityKg: 250,
            agreedPriceTotal: 7500,
            lockedTotalAmount: 7500,
            lockedUnitPrice: 30,
            negotiatedGrade: 'GRADE_A',
            hasLockedGrade: true,
            status: 'ESCROW_FUNDED',
            escrowStatus: 'ESCROW_HELD',
            deliveryDispatchStatus: 'NOT_REQUESTED',
            qualityReportId: 'qa-123',
            isAgreedByBuyer: true,
            isAgreedByFarmer: true,
            buyer: { id: 'b1', name: 'Metro Buyer', organizationName: 'Metro Mart' }
          }
        ]
      }
    });

    render(<FarmerBuyerOrdersSection />);

    await waitFor(() => {
      expect(screen.getByText('DO-2026-FUNDED')).toBeInTheDocument();
    });

    const dispatchBtn = screen.getByRole('button', { name: /Request Delivery Partner/i });
    expect(dispatchBtn).not.toBeDisabled();
  });

  it('renders SYSTEM timeline messages cleanly in OrderDiscussionModal', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: {
          orderId: 'ord-1',
          orderNumber: 'SV-REQ-2026-ROOM01',
          status: 'DISCUSSION_IN_PROGRESS',
          termsVersion: 1,
          latestTermsJson: { grade: 'GRADE_A', unitPrice: 30, quantity: 100, unit: 'kg' },
          isMutuallyAgreed: false,
          hasFarmerAgreed: false,
          hasBuyerAgreed: true,
          messages: [
            {
              id: 'm1',
              senderRole: 'SYSTEM',
              message: 'Order request initiated with 15-min stock lock.',
              createdAt: new Date().toISOString()
            }
          ]
        }
      }
    });

    render(
      <OrderDiscussionModal
        isOpen
        onClose={vi.fn()}
        order={{ id: 'ord-1', requestNumber: 'SV-REQ-2026-ROOM01', cropName: 'Tomato', quantityKg: 100, agreedPriceTotal: 3000 }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Order request initiated with 15-min stock lock/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Confirm Final Terms \(v1\)/i })).toBeInTheDocument();
  });

  it('renders 3-tier grade price inputs even in Quick Listing mode', async () => {
    api.get.mockResolvedValue({ data: { data: null } });

    render(<ProduceListingModal isOpen onClose={vi.fn()} onListingSaved={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/3-Tier Quality Grade Pricing/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Assumed Grade/i)).toBeInTheDocument();
  });
});
