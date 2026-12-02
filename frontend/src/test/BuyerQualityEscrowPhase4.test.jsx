import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from '@/components/Toast';
import QualityPendingReviewSection from '@/components/buyer/orders/QualityPendingReviewSection';
import QualityReportReviewModal from '@/components/buyer/orders/QualityReportReviewModal';
import qualityEscrowApi from '@/services/qualityEscrowApi';

vi.mock('@/services/qualityEscrowApi', () => ({
  default: {
    getQualityReviewOrders: vi.fn(),
    getOrderQualityReport: vi.fn(),
    approveQualityAndInitEscrow: vi.fn(),
    verifyEscrowPayment: vi.fn(),
    sandboxAuthorizeEscrow: vi.fn(),
    getEscrowStatus: vi.fn(),
    raiseQualityDispute: vi.fn(),
    getDisputeStatus: vi.fn(),
  },
}));

const MOCK_REPORT_DATA = {
  id: 'qa-1',
  certificateCode: 'SV-QA-2026-F101',
  directOrderId: 'ord-4',
  isSuperseded: false,
  inspectedAt: '2026-12-01T10:00:00.000Z',
  readings: {
    moisturePercent: 9.5,
    foreignMatterPercent: 0.4,
    sizeUniformity: '94% uniform',
    visualDefects: 'None observed',
  },
  assignedGrade: 'GRADE_B',
  evidence: {
    photoUrls: ['https://cdn.example.com/lot-photo-1.jpg'],
  },
  inspector: {
    name: 'Dr. Deshmukh',
    role: 'APMC Certified Assayer',
    isVerified: true,
    verificationMessage: 'Authorized / Admin-Certified Quality Inspector',
  },
  gradeComparison: {
    assumedListingGrade: 'GRADE_A',
    negotiatedGrade: 'GRADE_A',
    negotiatedUnitPrice: 30,
    verifiedGrade: 'GRADE_B',
    gradeDiffers: true,
  },
  pricing: {
    canApprove: true,
    missingGradePrice: false,
    priceConflict: false,
    unit: 'kg',
    agreedQtyKg: 100,
    agreedQtyInUnit: 100,
    assumedListingGrade: 'GRADE_A',
    negotiatedGrade: 'GRADE_A',
    negotiatedUnitPrice: 30,
    verifiedGrade: 'GRADE_B',
    verifiedUnitPrice: 25,
    gradeDiffers: true,
    finalProduceAmount: 2500,
    platformFeePct: 2,
    platformFeeAmount: 50,
    finalPayableAmount: 2550,
  },
  orderSummary: {
    id: 'ord-4',
    requestNumber: 'SV-REQ-2026-PHASE4',
    cropName: 'Tomato',
    unit: 'kg',
    supplierName: 'Pune FPO',
    agreedQuantityKg: 100,
    agreedQuantityInUnit: 100,
    negotiatedGrade: 'GRADE_A',
    lockedUnitPrice: 30,
    agreementConfirmedAt: '2026-12-01T09:00:00.000Z',
    status: 'QUALITY_UNDER_REVIEW',
    escrowStatus: 'UNFUNDED',
  },
};

describe('Version 2 Phase 4: Quality Report Review, Escrow & Dispute UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays Quality Report Pending Review section and launches Review Quality Report modal', async () => {
    qualityEscrowApi.getQualityReviewOrders.mockResolvedValue({
      total: 1,
      orders: [
        {
          id: 'ord-4',
          requestNumber: 'SV-REQ-2026-PHASE4',
          cropName: 'Tomato',
          agreedQuantityKg: 100,
          supplierName: 'Pune FPO',
          phase4Stage: 'QUALITY_REPORT_AVAILABLE',
          escrowStatus: 'UNFUNDED',
          hasQualityReport: true,
          latestQualityAssay: {
            id: 'qa-1',
            certificateCode: 'SV-QA-2026-F101',
            assignedGrade: 'GRADE_B',
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        },
      ],
    });
    qualityEscrowApi.getOrderQualityReport.mockResolvedValue(MOCK_REPORT_DATA);

    render(
      <BrowserRouter>
        <ToastProvider>
          <QualityPendingReviewSection onOrderUpdated={vi.fn()} />
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Quality Report Pending Review & Escrow/i)).toBeInTheDocument();
      expect(screen.getByText('SV-QA-2026-F101')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Review Quality Report/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Farm-Gate Quality Report Review/i })).toBeInTheDocument();
      expect(screen.getByText(/Verified Grade Differs from Phase 3 Agreement/i)).toBeInTheDocument();
      expect(screen.getAllByText('₹2,550').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Admin Certified/i)).toBeInTheDocument();
    });
  });

  it('enforces explicit confirmation, funds escrow via sandbox verify, and supports quality dispute validation', async () => {
    qualityEscrowApi.getOrderQualityReport.mockResolvedValue(MOCK_REPORT_DATA);
    qualityEscrowApi.approveQualityAndInitEscrow.mockResolvedValue({
      transactionId: 'tx-escrow-1',
      checkoutRef: 'ESC-TEST-001',
      gatewayOrderId: 'order_sbox_1',
      amount: 2550,
      status: 'PENDING',
    });
    qualityEscrowApi.sandboxAuthorizeEscrow.mockResolvedValue({
      verified: true,
      escrowStatus: 'ESCROW_HELD',
      orderStatus: 'ESCROW_FUNDED',
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <QualityReportReviewModal isOpen onClose={vi.fn()} orderId="ord-4" onStatusUpdated={vi.fn()} />
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Accept Quality & Fund Escrow/i })).toBeDisabled();
    });

    // Check explicit confirmation box -> button enables
    fireEvent.click(screen.getByRole('checkbox'));
    const approveBtn = screen.getByRole('button', { name: /Accept Quality & Fund Escrow/i });
    expect(approveBtn).not.toBeDisabled();

    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Fund SasyaVahini Escrow/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Authorize & Secure ₹2,550 in Escrow/i }));

    await waitFor(() => {
      expect(qualityEscrowApi.sandboxAuthorizeEscrow).toHaveBeenCalledWith('ord-4', {
        transactionId: 'tx-escrow-1',
        action: 'SUCCESS',
      });
    });

    // Now test dispute flow validation
    qualityEscrowApi.raiseQualityDispute.mockResolvedValue({
      id: 'dsp-1',
      ticketNumber: 'SV-DSP-2026-XYZ',
      status: 'OPEN',
    });

    fireEvent.click(screen.getByRole('button', { name: /Reject Quality & Raise Dispute/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Reject Quality and Raise Dispute/i })).toBeInTheDocument();
    });

    // Short/empty description validation
    fireEvent.click(screen.getByRole('button', { name: /Submit Quality Dispute/i }));
    expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument();
    expect(qualityEscrowApi.raiseQualityDispute).not.toHaveBeenCalled();

    // Valid description submission
    fireEvent.change(screen.getByLabelText(/Description of Quality Issue/i), {
      target: { value: 'Grading mismatch: produce arrived bruised and overly moist.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Quality Dispute/i }));

    await waitFor(() => {
      expect(qualityEscrowApi.raiseQualityDispute).toHaveBeenCalledWith('ord-4', expect.objectContaining({
        qualityReportId: 'qa-1',
      }));
    });
  });
});
