import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import MarketIntelligenceWidget from '../components/ml/MarketIntelligenceWidget';
import BuyerMarketplaceIntelligence from '../components/buyer/BuyerMarketplaceIntelligence';

vi.mock('../services/mlApi', () => ({
  getDemandForecast: vi.fn(),
  getPriceRecommendation: vi.fn(),
  syncLiveMandiData: vi.fn(),
}));

vi.mock('../components/VoiceAssistant', () => ({
  default: () => <div data-testid="voice-assistant-mock" />,
}));

import { getDemandForecast, getPriceRecommendation } from '../services/mlApi';

describe('v0.7.0 Simplified Farmer & Buyer Intelligence Widgets', () => {
  beforeEach(() => {
    getDemandForecast.mockResolvedValue({
      crop: 'Tomato',
      district: 'Pune',
      state: 'Maharashtra',
      predicted_demand_kg: 16500,
      demand_p10_kg: 9500,
      demand_p90_kg: 24500,
      current_supply_kg: 15000,
      demand_gap_kg: 1500,
      demand_level: 'HIGH',
      recommended_price_per_kg: 22.5,
      spot_price_used: 21.0,
      spot_price_source: 'live_apmc_district',
      msp_floor: null,
      daily_trajectory: Array.from({ length: 7 }, (_, i) => ({
        day: i + 1,
        date: `2026-12-0${i + 3}`,
        p10_kg: 9000 + i * 200,
        p50_kg: 16000 + i * 300,
        p90_kg: 24000 + i * 400,
        expected_price_per_kg: i === 2 ? 19.5 : 22.0 + (i === 4 ? 1.5 : 0),
      })),
      explanations: ['Local market reference: Rs. 21.00/kg'],
    });

    getPriceRecommendation.mockResolvedValue({
      crop: 'Tomato',
      district: 'Pune',
      recommended_price_per_kg: 22.5,
      price_range_min: 19.35,
      price_range_max: 25.65,
      spot_price_used: 21.0,
      explanations: ['Safe selling range estimated cleanly.'],
    });
  });

  it('Farmer MarketIntelligenceWidget shows 4 plain features and hides technical jargon', async () => {
    render(<MarketIntelligenceWidget initialCrop="Tomato" initialDistrict="Pune" onPriceSelect={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/1\. Suggested Selling Price/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/2\. Local Market Check/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Best Day to Sell/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Buyer Interest/i)).toBeInTheDocument();

    const fullText = document.body.textContent || '';
    expect(fullText).not.toMatch(/\bP10\b|\bP50\b|\bP90\b/);
    expect(fullText).not.toMatch(/Agmarknet|XAI Waterfall|Mandi Road Arbitrage|36 - 48 Hours|v0\.5\.0/i);
  });

  it('Buyer BuyerMarketplaceIntelligence shows 3 plain features and removes hardcoded sourcing basket', async () => {
    render(<BuyerMarketplaceIntelligence initialCrop="Onion" initialDestination="Mumbai" onProcurePlan={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText(/1\. Best Day to Buy/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/2\. Market Supply Signal/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Estimated Rate & Order Budget/i)).toBeInTheDocument();

    const fullText = document.body.textContent || '';
    expect(fullText).not.toMatch(/Nashik APMC|Shanmukh|102-D ML Model|Agmarknet|v0\.5\.0|94\.2%/i);
  });
});
