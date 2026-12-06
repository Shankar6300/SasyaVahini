import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DeliveryReadyOrdersSection from '@/components/buyer/orders/DeliveryReadyOrdersSection';
import DirectOrderDeliveryView from '@/components/buyer/orders/DirectOrderDeliveryView';
import TwoTierLogisticsPage from '@/pages/buyer/orders/TwoTierLogisticsPage';
import OrdersPage from '@/pages/buyer/orders/OrdersPage';
import OrderDetailPage from '@/pages/buyer/orders/OrderDetailPage';
import directDeliveryApi from '@/services/directDeliveryApi';
import orderApi from '@/services/orderApi';

vi.mock('@/services/directDeliveryApi', () => ({
  default: {
    getDeliveries: vi.fn(),
    getOrderDelivery: vi.fn(),
    getOrderTracking: vi.fn(),
    getDeliveryOtp: vi.fn(),
    getOrderSettlement: vi.fn(),
    raiseDeliveryIssue: vi.fn(),
    getDeliveryIssues: vi.fn(),
  },
}));

vi.mock('@/services/orderApi', () => ({
  default: {
    getOrders: vi.fn(),
    getOrderDetails: vi.fn(),
    downloadInvoicePdf: vi.fn(),
  },
}));

vi.mock('@/components/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

const BASE_DELIVERY = {
  id: 'ord-p5-1',
  requestNumber: 'SV-REQ-2026-P5TEST',
  status: 'IN_TRANSIT',
  phase4Cleared: true,
  deliveryCompleted: false,
  orderInfo: {
    orderId: 'ord-p5-1',
    requestNumber: 'SV-REQ-2026-P5TEST',
    cropName: 'Tomato',
    verifiedGrade: 'GRADE_A',
    confirmedQuantity: 100,
    deliveredQuantity: null,
    unit: 'kg',
    lockedUnitPrice: 24,
    totalProduceAmount: 2400,
    logisticsCharges: 350,
    platformFee: 48,
    totalPaidEscrow: 2798,
    escrowStatus: 'ESCROW_HELD',
    settlementStatus: 'PENDING',
    farmerPayoutStatus: 'PENDING',
    driverPayoutStatus: 'PENDING',
    createdAt: '2026-12-02T05:00:00.000Z',
  },
  deliveryInfo: {
    pickupLocation: { hubName: 'Pune Sahakari FPO Hub', district: 'Pune', state: 'Maharashtra' },
    buyerDeliveryAddress: 'Warehouse 4, Hadapsar, Pune',
    scheduledPickupWindow: '2026-12-02T07:00:00.000Z',
    estimatedDeliveryAt: '2026-12-02T11:30:00.000Z',
    lastUpdatedAt: '2026-12-02T08:15:00.000Z',
    statusNote: 'In transit along NH-60',
    deliveredAt: null,
    trackingNumber: null,
  },
  deliveryPartner: {
    assigned: true,
    driverName: 'Mahesh Pawar',
    driverVerified: true,
    vehicleType: 'Eicher 3T Carrier',
    vehicleNumber: 'MH-12-TR-7788',
    assignedStatus: 'IN_TRANSIT',
    scheduledPickupAt: '2026-12-02T07:00:00.000Z',
    estimatedDeliveryAt: '2026-12-02T11:30:00.000Z',
    estimatedTransitMinutes: 120,
    contactNote: 'Protected via platform dispatch relay',
  },
  otpEligibility: { eligibleForOtpDisplay: true, deliveryOtpStatus: 'ACTIVE' },
  receiptAvailable: false,
  receipt: null,
  milestones: [
    { step: 1, key: 'ORDER_CONFIRMED', title: 'Order confirmed', state: 'COMPLETED', timestamp: '2026-12-02T05:10:00.000Z', message: 'Confirmed' },
    { step: 2, key: 'QUALITY_APPROVED', title: 'Quality report approved', state: 'COMPLETED', timestamp: '2026-12-02T05:20:00.000Z', message: 'Approved' },
    { step: 3, key: 'ESCROW_FUNDED', title: 'Escrow funded', state: 'COMPLETED', timestamp: '2026-12-02T05:25:00.000Z', message: 'Funded' },
    { step: 4, key: 'DELIVERY_PARTNER_REQUESTED', title: 'Delivery partner requested', state: 'COMPLETED', timestamp: '2026-12-02T05:30:00.000Z', message: 'Requested' },
    { step: 5, key: 'DRIVER_ASSIGNED', title: 'Driver assigned', state: 'COMPLETED', timestamp: '2026-12-02T06:00:00.000Z', message: 'Assigned' },
    { step: 6, key: 'PICKUP_SCHEDULED', title: 'Pickup scheduled', state: 'COMPLETED', timestamp: '2026-12-02T06:15:00.000Z', message: 'Scheduled' },
    { step: 7, key: 'PICKED_UP', title: 'Pickup completed', state: 'COMPLETED', timestamp: '2026-12-02T07:10:00.000Z', message: 'Picked up' },
    { step: 8, key: 'IN_TRANSIT', title: 'Order in transit', state: 'IN_PROGRESS', timestamp: '2026-12-02T08:15:00.000Z', message: 'Moving on NH-60' },
    { step: 9, key: 'REACHED_DELIVERY_LOCATION', title: 'Reached delivery location', state: 'PENDING', timestamp: null, message: 'Awaiting arrival' },
    { step: 10, key: 'DELIVERY_OTP_VERIFIED', title: 'Delivery OTP verified', state: 'PENDING', timestamp: null, message: 'Awaiting OTP check' },
    { step: 11, key: 'DELIVERED', title: 'Order delivered', state: 'PENDING', timestamp: null, message: 'Pending delivery' },
    { step: 12, key: 'SETTLEMENT_COMPLETED', title: 'Settlement completed', state: 'PENDING', timestamp: null, message: 'Pending settlement' },
  ],
  eventsLog: [],
  deliveryIssues: [],
};

describe('Version 2 Phase 5: Pickup, Transit Tracking, Protected Delivery OTP & Settlement UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  test('renders DeliveryReadyOrdersSection with escrow-cleared order and navigates cleanly', async () => {
    directDeliveryApi.getDeliveries.mockResolvedValue({ total: 1, deliveries: [BASE_DELIVERY] });
    const onOpenDelivery = vi.fn();

    render(
      <MemoryRouter>
        <DeliveryReadyOrdersSection onOpenDelivery={onOpenDelivery} />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Pickup, Transit Tracking & Delivery Confirmation/i)).toBeTruthy();
    expect(screen.getByText(/SV-REQ-2026-P5TEST/)).toBeTruthy();
    expect(screen.getByText(/Delivery OTP Ready/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Open Delivery & Tracking/i }));
    expect(onOpenDelivery).toHaveBeenCalledWith('ord-p5-1');
  });

  test('renders DirectOrderDeliveryView with 12 milestones, protected 4-digit OTP, honest GPS unavailable state, and delivery issue validation', async () => {
    directDeliveryApi.getOrderDelivery.mockResolvedValue(BASE_DELIVERY);
    directDeliveryApi.getOrderTracking.mockResolvedValue({
      orderId: 'ord-p5-1',
      gpsAvailable: false,
      trackingMode: 'MILESTONE_ONLY',
      trackingMessage: 'Live GPS tracking is unavailable. Displaying authoritative milestone updates.',
      estimatedDeliveryAt: BASE_DELIVERY.deliveryInfo.estimatedDeliveryAt,
    });
    directDeliveryApi.getOrderSettlement.mockResolvedValue({
      escrowStatus: 'ESCROW_HELD',
      settlementStatus: 'PENDING',
      farmerPayoutStatus: 'PENDING',
      driverPayoutStatus: 'PENDING',
      escrowAmount: 2798,
      transactionRef: 'pay_tx_p5_99',
      settlementNote: 'Settlement pending delivery confirmation.',
      canReleaseFromFrontend: false,
    });
    directDeliveryApi.getDeliveryOtp.mockResolvedValue({
      available: true,
      otpState: 'ACTIVE',
      deliveryStatus: 'IN_TRANSIT',
      deliveryOtp: '7492',
      expiresAt: '2026-12-03T11:00:00.000Z',
    });
    directDeliveryApi.raiseDeliveryIssue.mockResolvedValue({
      id: 'dsp-1',
      ticketNumber: 'SV-DSP-2026-DEL1',
      category: 'DAMAGED_PRODUCE',
      status: 'OPEN',
    });

    render(
      <MemoryRouter>
        <DirectOrderDeliveryView orderId="ord-p5-1" onBack={vi.fn()} />
      </MemoryRouter>
    );

    // 1. Order info & partner
    expect(await screen.findByText(/Tomato · SV-REQ-2026-P5TEST/)).toBeTruthy();
    expect(screen.getByText(/Mahesh Pawar/)).toBeTruthy();
    expect(screen.getByText(/MH-12-TR-7788/)).toBeTruthy();

    // 2. 12 milestones rendered with honest states
    expect(screen.getByText('Order confirmed')).toBeTruthy();
    expect(screen.getByText('Settlement completed')).toBeTruthy();
    expect(screen.getByText(/Live GPS tracking is unavailable/i)).toBeTruthy();

    // 3. Protected 4-digit Delivery OTP shown with warning, NEVER saved to storage
    expect(screen.getByTestId('buyer-delivery-otp').textContent).toBe('7492');
    expect(screen.getByText(/Do not share this OTP before the produce has physically arrived/i)).toBeTruthy();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    // 4. Buyer has NO button to mark DELIVERED or release escrow
    expect(screen.queryByRole('button', { name: /Mark Delivered|Release Escrow/i })).toBeNull();

    // 5. Delivery issue modal validates minimum 10 chars then submits cleanly
    fireEvent.click(screen.getByRole('button', { name: /Report Delivery Issue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Delivery Issue/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 10 characters/i);
    expect(directDeliveryApi.raiseDeliveryIssue).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Issue Description/i), {
      target: { value: 'Crates arrived crushed at back tailgate.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Delivery Issue/i }));

    await waitFor(() => {
      expect(directDeliveryApi.raiseDeliveryIssue).toHaveBeenCalledWith(
        'ord-p5-1',
        expect.objectContaining({
          category: 'DAMAGED_PRODUCE',
          description: 'Crates arrived crushed at back tailgate.',
        })
      );
    });
  });

  test('renders completed delivery screen cleanly and shows consumed OTP message', async () => {
    const completedDelivery = {
      ...BASE_DELIVERY,
      status: 'COMPLETED',
      deliveryCompleted: true,
      orderInfo: {
        ...BASE_DELIVERY.orderInfo,
        deliveredQuantity: 100,
        escrowStatus: 'COMPLETED',
        settlementStatus: 'COMPLETED',
        farmerPayoutStatus: 'RELEASED',
        driverPayoutStatus: 'RELEASED',
      },
      deliveryInfo: {
        ...BASE_DELIVERY.deliveryInfo,
        deliveredAt: '2026-12-02T11:20:00.000Z',
        settledAt: '2026-12-02T11:25:00.000Z',
      },
    };
    directDeliveryApi.getOrderDelivery.mockResolvedValue(completedDelivery);
    directDeliveryApi.getOrderTracking.mockResolvedValue({
      orderId: 'ord-p5-1',
      gpsAvailable: false,
      trackingMode: 'MILESTONE_ONLY',
      trackingMessage: 'Live GPS tracking is unavailable.',
    });
    directDeliveryApi.getOrderSettlement.mockResolvedValue({
      escrowStatus: 'COMPLETED',
      settlementStatus: 'COMPLETED',
      farmerPayoutStatus: 'RELEASED',
      driverPayoutStatus: 'RELEASED',
      escrowAmount: 2798,
      settlementNote: 'Order delivered and final settlement completed by backend.',
      canReleaseFromFrontend: false,
    });
    directDeliveryApi.getDeliveryOtp.mockResolvedValue({
      available: false,
      otpState: 'CONSUMED',
      message: 'Delivery OTP has already been verified and consumed upon delivery.',
      deliveryOtp: null,
    });

    render(
      <MemoryRouter>
        <DirectOrderDeliveryView orderId="ord-p5-1" onBack={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Your Order Has Been Delivered Successfully/i)).toBeTruthy();
    expect(screen.getByText(/Delivery OTP has already been verified and consumed/i)).toBeTruthy();
    expect(screen.queryByTestId('buyer-delivery-otp')).toBeNull();
    // Do not render fabricated receipt button when receiptAvailable is false
    expect(screen.queryByRole('button', { name: /Download Receipt/i })).toBeNull();
  });

  test('renders TwoTierLogisticsPage filtered by order status and opens individual shipment tracking', async () => {
    const deliveredItem = {
      ...BASE_DELIVERY,
      id: 'ord-p5-2',
      requestNumber: 'SV-REQ-2026-DEL2',
      status: 'DELIVERED',
      deliveryCompleted: true,
      deliveryInfo: {
        ...BASE_DELIVERY.deliveryInfo,
        deliveredAt: '2026-12-03T11:20:00.000Z',
      },
    };
    directDeliveryApi.getDeliveries.mockResolvedValue({
      total: 2,
      deliveries: [BASE_DELIVERY, deliveredItem],
    });
    const onTrackShipment = vi.fn();

    render(
      <MemoryRouter>
        <TwoTierLogisticsPage onTrackShipment={onTrackShipment} onBrowseMarketplace={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText(/SV-REQ-2026-P5TEST/)).toBeTruthy();
    expect(screen.getByText(/SV-REQ-2026-DEL2/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /All Shipments\s*2/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /In Transit\s*1/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Delivered\s*1/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Delivered\s*1/i }));
    expect(screen.getByText(/SV-REQ-2026-DEL2/)).toBeTruthy();
    expect(screen.queryByText(/SV-REQ-2026-P5TEST/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Track Shipment/i }));
    expect(onTrackShipment).toHaveBeenCalledWith('ord-p5-2');
  });

  test('OrdersPage does not render Track Shipment button or DeliveryReadyOrdersSection', async () => {
    orderApi.getOrders.mockResolvedValue({
      total: 1,
      orders: [
        {
          id: 'ord-legacy-1',
          orderNumber: 'ORD-2026-001',
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          agreedPriceTotal: 2400,
          totalQuantityKg: 100,
          deliveryAddress: 'Pune Hub',
          createdAt: '2026-12-02T05:00:00.000Z',
          items: [{ id: 'it-1', productName: 'Tomato', quantityKg: 100, unitPrice: 24, totalPrice: 2400 }],
        },
      ],
    });

    render(
      <MemoryRouter>
        <OrdersPage onSelectOrder={vi.fn()} onBrowseMarketplace={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText('ORD-2026-001')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Track Shipment/i })).toBeNull();
    expect(screen.queryByText(/Pickup, Transit Tracking & Delivery Confirmation/i)).toBeNull();
    expect(screen.queryByText(/Quality Report Pending Review & Escrow/i)).toBeNull();
  });

  test('OrdersPage uses orderNumber for non-UUID ids and OrderDetailPage resolves non-UUID orderIds cleanly', async () => {
    const seedOrder = {
      id: 'seed-order-tomato-001',
      orderNumber: 'SV-2026-00101',
      status: 'IN_TRANSIT',
      paymentStatus: 'PAID',
      agreedPriceTotal: 36000,
      totalQuantityKg: 1500,
      deliveryAddress: 'FreshBasket Hub 4, APMC Market Yard, Hadapsar',
      createdAt: '2026-12-05T05:00:00.000Z',
      items: [],
      supplierOrders: [],
      statusHistory: [],
      shipment: {
        trackingNumber: 'SV-2026-00101',
        stops: [{ id: 'st-1', stopType: 'PICKUP', stopName: 'Farm Pickup', address: 'Manchar, Pune', quantityKg: 1500 }],
        milestoneHistory: [{ id: 'ms-1', status: 'TRANSIT', milestone: 'In transit', notes: 'Cold chain moving' }],
      },
    };
    orderApi.getOrders.mockResolvedValue({ total: 1, orders: [seedOrder] });
    orderApi.getOrderDetails
      .mockRejectedValueOnce(new Error('Order not found.'))
      .mockResolvedValueOnce(seedOrder);

    const onSelectOrder = vi.fn();
    render(
      <MemoryRouter>
        <OrdersPage onSelectOrder={onSelectOrder} onBrowseMarketplace={vi.fn()} />
      </MemoryRouter>
    );

    expect((await screen.findAllByText('SV-2026-00101')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    expect(onSelectOrder).toHaveBeenCalledWith('SV-2026-00101');

    render(
      <MemoryRouter>
        <OrderDetailPage orderId="seed-order-tomato-001" onBack={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Consolidated Order Batch \(1500 kg\)/i)).toBeTruthy();
    expect(screen.getByText(/Cold chain moving/i)).toBeTruthy();
  });

  test('OrdersPage renders DirectOrder status badges and Consolidated Order Batch fallback on empty items', async () => {
    orderApi.getOrders.mockResolvedValue({
      total: 2,
      orders: [
        {
          id: 'dir-ord-sync-1',
          orderNumber: 'SV-REQ-2026-5D3148',
          orderType: 'DIRECT',
          status: 'DRIVER_ASSIGNED',
          paymentStatus: 'PAID',
          agreedPriceTotal: 1224,
          totalQuantityKg: 50,
          deliveryAddress: 'FreshBasket Hub #4',
          createdAt: '2026-12-05T06:47:00.000Z',
          items: [{ id: 'it-dir-1', productName: 'Tomato (Grade A)', quantityKg: 50, unitPrice: 24, totalPrice: 1200 }],
          shipment: { trackingNumber: 'SHP-DIR-265D3148-A8EE', status: 'ASSIGNED' },
        },
        {
          id: 'seed-order-tomato-001',
          orderNumber: 'SV-2026-00101',
          status: 'IN_TRANSIT',
          paymentStatus: 'PAID',
          agreedPriceTotal: 36000,
          totalQuantityKg: 1500,
          deliveryAddress: 'FreshBasket Hub 4',
          createdAt: '2026-12-05T05:00:00.000Z',
          items: [],
          shipment: {
            trackingNumber: 'SV-2026-00101',
            stops: [{ id: 'st-1', stopType: 'PICKUP', stopName: 'Farm Pickup — Ramesh Kulkarni', address: 'Manchar Village, Pune' }],
          },
        },
      ],
    });

    render(
      <MemoryRouter>
        <OrdersPage onSelectOrder={vi.fn()} onBrowseMarketplace={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText('SV-REQ-2026-5D3148')).toBeTruthy();
    expect(screen.getByText('Driver Assigned')).toBeTruthy();
    expect(screen.getByText(/Consolidated Order Batch \(1500 kg\)/i)).toBeTruthy();
  });
});
