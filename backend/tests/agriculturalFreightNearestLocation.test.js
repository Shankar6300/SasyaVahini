/**
 * SasyaVahini — Agricultural Freight & Nearest Location Verification Tests
 *
 * Verifies that produce ordered from nearest locations / same district
 * accurately uses localized road hauling instead of defaulting to distant hub rates.
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const {
  resolveLocationCoordinates,
  calculateAgriculturalFreight,
  AGRICULTURAL_COORDINATES,
} = require('../src/utils/locationResolver');
const logisticsConfig = require('../src/config/logistics.config');

describe('Agricultural Freight & Nearest Location Resolution (Member 3)', () => {
  describe('1. Location & Coordinate Resolution', () => {
    it('resolves direct numeric coordinates accurately', () => {
      const loc = { latitude: 19.9975, longitude: 73.7898, district: 'Nashik' };
      const res = resolveLocationCoordinates(loc);
      expect(res.lat).toBe(19.9975);
      expect(res.lng).toBe(73.7898);
      expect(res.isEstimated).toBe(false);
    });

    it('resolves rural mandi village names like Lasalgaon to correct district coordinates', () => {
      const loc = { village: 'Lasalgaon', district: 'Nashik' };
      const res = resolveLocationCoordinates(loc);
      expect(res.lat).toBe(AGRICULTURAL_COORDINATES.lasalgaon.lat);
      expect(res.lng).toBe(AGRICULTURAL_COORDINATES.lasalgaon.lng);
      expect(res.district).toBe('Nashik');
    });

    it('resolves by PIN code prefix (422 for Nashik, 411 for Pune)', () => {
      const nashikAddr = { postalCode: '422306', city: 'Rural Town' };
      const resNashik = resolveLocationCoordinates(nashikAddr);
      expect(resNashik.district).toBe('Nashik');

      const puneAddr = { postalCode: '411028', city: 'Hadapsar' };
      const resPune = resolveLocationCoordinates(puneAddr);
      expect(resPune.district).toBe('Pune');
    });

    it('handles whitespace, casing, and district suffixes in address strings', () => {
      const addr = { city: '  Nashik District  ', state: 'Maharashtra' };
      const res = resolveLocationCoordinates(addr);
      expect(res.lat).toBe(AGRICULTURAL_COORDINATES.nashik.lat);
      expect(res.district).toBe('Nashik');
    });
  });

  describe('2. Agricultural Freight Calculation for Nearest Location', () => {
    it('charges local hauling rate (₹250) when ordering from the same local cluster', () => {
      const listing = {
        cropName: 'Nashik Red Onion',
        district: 'Nashik',
        village: 'Lasalgaon',
      };
      const buyerAddress = {
        city: 'Lasalgaon',
        district: 'Nashik',
        postalCode: '422306',
      };

      const quote = calculateAgriculturalFreight(listing, 10, buyerAddress, logisticsConfig);

      expect(quote.isLocalHaul).toBe(true);
      expect(quote.roadKm).toBeLessThanOrEqual(15);
      expect(quote.deliveryCost).toBe(250); // 50% of tempo baseFare (₹500 * 0.5)
      expect(quote.estimatedTimeWindow).toContain('Express Local Delivery');
    });

    it('charges fair intra-district road freight when buyer and seller are in the same district', () => {
      const listing = {
        cropName: 'Tomato',
        district: 'Pune',
        village: 'Manchar',
        latitude: 18.8226,
        longitude: 73.9233,
      };
      const buyerAddress = {
        city: 'Pune',
        locality: 'Hadapsar',
        postalCode: '411028',
      };

      const quote = calculateAgriculturalFreight(listing, 50, buyerAddress, logisticsConfig);

      expect(quote.roadKm).toBeLessThan(60);
      expect(quote.deliveryCost).toBeLessThan(1500); // Fair transit, NOT cross-state ~₹4,300+
      expect(quote.originDistrict).toBe('Pune');
      expect(quote.destinationDistrict).toBe('Pune');
    });

    it('correctly calculates inter-district highway road freight when locations are genuinely distant', () => {
      const listing = {
        cropName: 'Nashik Red Onion',
        district: 'Nashik',
        village: 'Lasalgaon',
      };
      const distantBuyerAddress = {
        city: 'Pune',
        district: 'Pune',
        postalCode: '411001',
      };

      const quote = calculateAgriculturalFreight(listing, 100, distantBuyerAddress, logisticsConfig);

      expect(quote.isLocalHaul).toBe(false);
      expect(quote.roadKm).toBeGreaterThan(150);
      expect(quote.deliveryCost).toBeGreaterThan(3000);
    });
  });
});
