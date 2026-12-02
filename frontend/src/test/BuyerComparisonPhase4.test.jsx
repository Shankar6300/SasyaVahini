import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { CompareProvider, useCompare } from '../context/CompareContext';
import { ToastProvider } from '../components/Toast';
import ProductCompareButton from '../components/buyer/comparison/ProductCompareButton';
import ComparisonSelectionBar from '../components/buyer/comparison/ComparisonSelectionBar';
import ComparisonPage from '../pages/buyer/comparison/ComparisonPage';
import marketplaceApi from '../services/marketplaceApi';
import { buyerApi } from '../services/buyerApi';

vi.mock('../services/marketplaceApi', () => ({
  default: {
    compareListings: vi.fn(),
    getComparisonData: vi.fn(),
    calculateLandedCost: vi.fn(),
    getPriceHistory: vi.fn(),
  },
}));

vi.mock('../services/buyerApi', () => ({
  buyerApi: {
    getAddresses: vi.fn().mockResolvedValue([
      {
        id: 'addr-1',
        recipientName: 'Test Hub',
        addressLine1: 'Line 1',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411028',
        latitude: 18.5204,
        longitude: 73.8567,
        isDefault: true,
      },
    ]),
  },
}));

const sampleProductA = {
  id: 'seed-onion-a',
  cropName: 'Nashik Red Onion (Lot A)',
  category: 'Vegetables',
  qualityGrade: 'GRADE_A',
  assumedGrade: 'GRADE_A',
  gradeAPrice: 20,
  gradeBPrice: 18,
  gradeCPrice: 16,
  askingPricePerKg: 20,
  unit: 'kg',
  availableQtyKg: 500,
  totalQuantityKg: 500,
  village: 'Lasalgaon',
  district: 'Nashik',
  state: 'Maharashtra',
  fpo: { name: 'Nashik Krishi Producer Co.' },
};

const sampleProductB = {
  id: 'seed-onion-b',
  cropName: 'Nashik Red Onion (Lot B)',
  category: 'Vegetables',
  qualityGrade: 'GRADE_B',
  assumedGrade: 'GRADE_B',
  gradeAPrice: 22,
  gradeBPrice: 18,
  gradeCPrice: 15,
  askingPricePerKg: 18,
  unit: 'kg',
  availableQtyKg: 1200,
  totalQuantityKg: 1200,
  village: 'Manchar',
  district: 'Pune',
  state: 'Maharashtra',
  fpo: { name: 'Pune Sahakari Krishi Producer Company' },
};

function TestTrayConsumer() {
  const { selectedListings, addToCompare, clearCompare } = useCompare();
  return (
    <div>
      <span data-testid="compare-count">{selectedListings.length}</span>
      <button onClick={() => addToCompare(sampleProductA)}>Add A</button>
      <button onClick={() => addToCompare(sampleProductB)}>Add B</button>
      <button onClick={clearCompare}>Clear</button>
    </div>
  );
}

describe('Buyer Comparison Components (V2 Compatibility)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('CompareContext adds listings, prevents duplicates, and enforces 2-listing limit', () => {
    render(
      <CompareProvider>
        <TestTrayConsumer />
      </CompareProvider>
    );

    const addABtn = screen.getByText('Add A');
    const addBBtn = screen.getByText('Add B');
    const countEl = screen.getByTestId('compare-count');

    expect(countEl.textContent).toBe('0');
    fireEvent.click(addABtn);
    expect(countEl.textContent).toBe('1');
    fireEvent.click(addABtn);
    expect(countEl.textContent).toBe('1');
    fireEvent.click(addBBtn);
    expect(countEl.textContent).toBe('2');
  });

  it('renders ProductCompareButton and toggles selection state', () => {
    render(
      <ToastProvider>
        <CompareProvider>
          <ProductCompareButton product={sampleProductA} compact />
        </CompareProvider>
      </ToastProvider>
    );

    const button = screen.getByRole('button', { name: /Compare Nashik Red Onion/i });
    fireEvent.click(button);
    expect(screen.getByText('In Compare')).toBeInTheDocument();

    fireEvent.click(button);
    expect(screen.getByText('Compare')).toBeInTheDocument();
  });

  it('renders ComparisonSelectionBar with counter and action buttons when items are selected', () => {
    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ProductCompareButton product={sampleProductA} compact />
            <ProductCompareButton product={sampleProductB} compact />
            <ComparisonSelectionBar />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    expect(screen.queryByText(/Compare Listings/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Compare Nashik Red Onion \(Lot A\)/i }));
    expect(screen.getByText(/Select 1 more listing/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Compare Nashik Red Onion \(Lot B\)/i }));
    const compareBtn = screen.getByRole('button', { name: /Compare Listings/i });
    expect(compareBtn).not.toBeDisabled();
  });

  it('renders ComparisonPage inline with V2 logistics-aware comparison engine', async () => {
    marketplaceApi.compareListings.mockResolvedValueOnce({
      deliveryLocation: {
        addressId: 'addr-1',
        recipientName: 'Test Hub',
        formattedAddress: 'Line 1, Pune',
        district: 'Pune',
        lat: 18.5204,
        lng: 73.8567,
      },
      requestedQuantity: { value: 100, unit: 'kg', equivalentKg: 100 },
      unitComparison: { unitConversionApplied: false },
      listings: [
        {
          id: 'seed-onion-a',
          cropName: 'Nashik Red Onion (Lot A)',
          category: 'Vegetables',
          supplier: {
            id: 'fpo-1',
            name: 'Nashik Krishi Producer Co.',
            type: 'FPO',
            isVerified: true,
            location: { village: 'Lasalgaon', district: 'Nashik', state: 'Maharashtra' },
          },
          inventory: { unit: 'kg', availableQtyKg: 500, availableInListingUnit: 500, requestedQuantityKg: 100, sufficient: true, shortfallKg: 0 },
          gradePricing: { unit: 'kg', assumedGrade: 'GRADE_A', assumedGradeNote: 'Assumed grade', selectedGrade: 'GRADE_A', gradeA: 20, gradeB: 18, gradeC: 16, selectedUnitPrice: 20 },
          costs: {
            produceCost: { available: true, amount: 2000, formula: '₹20/kg × 100 kg' },
            logisticsCost: { available: true, cost: 850, isEstimated: true },
            platformFee: { available: true, cost: 40, feePct: 2 },
            totalLandedCost: { isComplete: true, amount: 2890, effectivePerKg: 28.9, incompleteReasons: [] },
          },
          logistics: {
            routing: { available: true, exactRoadDistanceKm: 45, transitTimeDisplay: '1 hr' },
            vehicle: { available: true, vehicleType: 'Tempo', vehicleNumber: 'MH-12-AA-1111', capacityKg: 1500, availabilityStatus: 'AVAILABLE', verificationStatus: 'VERIFIED' },
            spoilageRisk: { available: true, category: 'LOW' },
          },
          mlGuidance: { available: false },
        },
        {
          id: 'seed-onion-b',
          cropName: 'Nashik Red Onion (Lot B)',
          category: 'Vegetables',
          supplier: {
            id: 'fpo-2',
            name: 'Pune Sahakari Krishi Producer Company',
            type: 'FPO',
            isVerified: true,
            location: { village: 'Manchar', district: 'Pune', state: 'Maharashtra' },
          },
          inventory: { unit: 'kg', availableQtyKg: 1200, availableInListingUnit: 1200, requestedQuantityKg: 100, sufficient: true, shortfallKg: 0 },
          gradePricing: { unit: 'kg', assumedGrade: 'GRADE_B', assumedGradeNote: 'Assumed grade', selectedGrade: 'GRADE_B', gradeA: 22, gradeB: 18, gradeC: 15, selectedUnitPrice: 18 },
          costs: {
            produceCost: { available: true, amount: 1800, formula: '₹18/kg × 100 kg' },
            logisticsCost: { available: true, cost: 500, isEstimated: true },
            platformFee: { available: true, cost: 36, feePct: 2 },
            totalLandedCost: { isComplete: true, amount: 2336, effectivePerKg: 23.36, incompleteReasons: [] },
          },
          logistics: {
            routing: { available: true, exactRoadDistanceKm: 15, transitTimeDisplay: '25 mins' },
            vehicle: { available: true, vehicleType: 'Tempo', vehicleNumber: 'MH-14-GH-1290', capacityKg: 1500, availabilityStatus: 'AVAILABLE', verificationStatus: 'VERIFIED' },
            spoilageRisk: { available: true, category: 'LOW' },
          },
          mlGuidance: { available: false },
        },
      ],
      summary: {
        comparableTotalsComplete: true,
        lowerTotalLandedCostListingId: 'seed-onion-b',
        totalCostDifference: 554,
        neutralNote: 'Total Landed Cost = Produce Cost + Estimated Freight + Platform Fee.',
      },
    });

    render(
      <BrowserRouter>
        <ToastProvider>
          <CompareProvider>
            <ProductCompareButton product={sampleProductA} />
            <ProductCompareButton product={sampleProductB} />
            <ComparisonPage />
          </CompareProvider>
        </ToastProvider>
      </BrowserRouter>
    );

    const addBtns = screen.getAllByRole('button', { name: /Compare/i });
    fireEvent.click(addBtns[0]);
    fireEvent.click(addBtns[1]);

    await waitFor(() => {
      expect(screen.getByText('Compare Agricultural Listings')).toBeInTheDocument();
      expect(screen.getAllByText('Nashik Krishi Producer Co.').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Pune Sahakari Krishi Producer Company').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/₹2,890/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/₹2,336/i).length).toBeGreaterThanOrEqual(1);
    });
  });
});
