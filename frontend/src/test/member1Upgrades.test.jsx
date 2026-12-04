import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n';
import api from '../services/api';
import {
  setTokens,
  setStoredUser,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  clearSession
} from '../services/auth.storage';
import FarmerBuyerOrdersSection from '../components/farmer/FarmerBuyerOrdersSection';
import OrderDiscussionModal from '../components/farmer/OrderDiscussionModal';
import RegisterPage from '../pages/RegisterPage';
import LoginPage from '../pages/LoginPage';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn()
  }
}));

const mockRegister = vi.fn();
const mockLogin = vi.fn();
const mockRequestOtp = vi.fn();
const mockLoginWithOtpSession = vi.fn();
const mockAdminPreviewLogin = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'f1', name: 'Demo Farmer', role: 'FARMER' },
    register: mockRegister,
    login: mockLogin,
    requestOtp: mockRequestOtp,
    loginWithOtpSession: mockLoginWithOtpSession,
    adminPreviewLogin: mockAdminPreviewLogin,
    googleLogin: vi.fn(),
    refreshUser: vi.fn()
  })
}));

describe('Member 1 Upgrades: Session Isolation, Email-OTP Registration, Google Auth & Freight UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    window.confirm = vi.fn(() => true);
    window.alert = vi.fn();
  });

  it('scopes access, refresh, and user session to sessionStorage so multiple portal tabs do not collide', () => {
    setTokens('acc-farmer-1', 'ref-farmer-1');
    setStoredUser({ id: 'u-farmer', role: 'FARMER' });

    expect(getAccessToken()).toBe('acc-farmer-1');
    expect(getRefreshToken()).toBe('ref-farmer-1');
    expect(getStoredUser()).toEqual({ id: 'u-farmer', role: 'FARMER' });
    expect(localStorage.getItem('sv_refresh_token')).toBeNull();
    expect(localStorage.getItem('sv_user')).toBeNull();

    clearSession();
    expect(getRefreshToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });

  it('displays fair logistics fee breakdown and sends logisticsCharges from OrderDiscussionModal', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'ord-freight-1',
            requestNumber: 'SV-REQ-2026-FR1',
            cropName: 'Tomato',
            unit: 'kg',
            quantityKg: 500,
            agreedPriceTotal: 12500,
            proposedUnitPrice: 25,
            estimatedLogisticsFee: 640,
            logisticsDistanceKm: 28,
            status: 'DISCUSSION_IN_PROGRESS',
            escrowStatus: 'UNFUNDED',
            deliveryDispatchStatus: 'DRIVER_ASSIGNED',
            assignedDriverName: 'Suresh Jadhav',
            assignedVehicleNumber: 'MH12TR4040',
            assignedDriverPhone: '+919822112233',
            shipment: { trackingNumber: 'SHP-DIR-7788' },
            buyer: { id: 'b1', name: 'Buyer One', organizationName: 'Metro Foods' }
          }
        ]
      }
    });

    render(<FarmerBuyerOrdersSection />);

    await waitFor(() => {
      expect(screen.getByText(/Est\. Freight/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/640/)).toBeInTheDocument();
    expect(screen.getByText(/28 km/i)).toBeInTheDocument();
    expect(screen.getByText(/Suresh Jadhav/i)).toBeInTheDocument();
    expect(screen.getByText(/SHP-DIR-7788/i)).toBeInTheDocument();

    api.get.mockResolvedValueOnce({
      data: {
        data: {
          orderId: 'ord-freight-1',
          orderNumber: 'SV-REQ-2026-FR1',
          status: 'DISCUSSION_IN_PROGRESS',
          termsVersion: 1,
          latestTermsJson: { grade: 'GRADE_A', unitPrice: 25, quantity: 500, unit: 'kg' },
          freightEstimate: { distanceKm: 28, estimatedLogisticsFee: 640, effectiveLogisticsFee: 640 },
          isMutuallyAgreed: false,
          hasFarmerAgreed: false,
          hasBuyerAgreed: false,
          messages: []
        }
      }
    });
    api.post.mockResolvedValueOnce({ data: { data: { termsVersion: 2, logisticsCharges: 700 } } });
    api.get.mockResolvedValueOnce({ data: { data: { messages: [] } } });

    render(
      <OrderDiscussionModal
        isOpen
        onClose={vi.fn()}
        order={{ id: 'ord-freight-1', requestNumber: 'SV-REQ-2026-FR1', cropName: 'Tomato', quantityKg: 500 }}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Revise Terms/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Revise Terms/i }));

    const feeInput = screen.getByPlaceholderText('640');
    fireEvent.change(feeInput, { target: { value: '700' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Counter-Terms/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/orders/ord-freight-1/discussion/propose',
        expect.objectContaining({ logisticsCharges: 700 })
      );
    });
  });

  it('requires Email OTP before creating a standard account and removes SMS OTP UI on RegisterPage', async () => {
    api.post.mockResolvedValueOnce({ data: { data: { sent: true } } });

    render(
      <MemoryRouter initialEntries={['/register?role=FARMER']}>
        <RegisterPage />
      </MemoryRouter>
    );

    expect(screen.queryByText(/Send SMS OTP/i)).toBeNull();
    expect(screen.queryByText(/SMS Gateway Temporarily Unconfigured/i)).toBeNull();
    const phoneInput = screen.getByPlaceholderText('+919876543210');
    expect(phoneInput).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Ramesh Shinde/i), { target: { value: 'Ganesh Kale' } });
    fireEvent.change(screen.getByPlaceholderText(/partner@sasyavahini\.in/i), { target: { value: 'ganesh@example.com' } });
    fireEvent.change(phoneInput, { target: { value: '+919876509876' } });
    fireEvent.change(document.getElementById('reg-password'), { target: { value: 'FarmerPass1' } });

    fireEvent.click(screen.getByRole('button', { name: /Verify Email & Create Account/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/otp/request', {
        identifier: 'ganesh@example.com',
        purpose: 'EMAIL_VERIFY'
      });
    });
    // Account must not be registered until email OTP is verified
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('supports passwordless Google onboarding for FPO role when googleId query param is supplied', async () => {
    mockRegister.mockResolvedValueOnce({ id: 'u-fpo-google', role: 'FPO' });

    render(
      <MemoryRouter
        initialEntries={['/register?role=FPO&email=fpo.google%40example.com&name=Sahyadri+User&googleId=gid-fpo-123']}
      >
        <RegisterPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Verified via Google/i)).toBeInTheDocument();
    expect(document.getElementById('reg-password')).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('+919876543210'), { target: { value: '+919811223344' } });
    fireEvent.change(document.getElementById('reg-fpoName'), { target: { value: 'Sahyadri Organic FPO' } });
    fireEvent.change(document.getElementById('reg-regNo'), { target: { value: 'FPO-MH-2026-88' } });

    fireEvent.click(document.getElementById('register-submit-btn'));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'FPO',
          email: 'fpo.google@example.com',
          googleId: 'gid-fpo-123',
          requireEmailVerification: false,
          password: undefined
        })
      );
    });
  });

  it('provides Farmer/FPO role switch and Email OTP mode instead of Phone OTP on LoginPage', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: /Phone OTP/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Email OTP/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /FPO/i }));
    expect(screen.getByText(/FPO & Cooperative Portal/i)).toBeInTheDocument();
  });
});
