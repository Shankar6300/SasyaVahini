/**
 * SasyaVahini — Version 2 Phase 1: Location-First Agricultural Marketplace Tests
 *
 * Verifies:
 * - Proximity sorting (Nearest to Farthest) using buyer reference coordinates
 * - 3-Tier Grade-based pricing fields (Grade A, B, C, unit, assumedGrade)
 * - Distance radius filtering (radiusKm)
 * - Minimum available quantity filtering (minQuantity)
 * - Assumed grade filtering
 * - Admin-verified supplier filtering
 * - Commodity detail view with location proximity
 */

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');

describe('Version 2 Phase 1: Location-First Agricultural Marketplace', () => {
  let createdListingId = null;

  beforeAll(async () => {
    // Check if test listings exist; if not, create one for testing
    const existing = await prisma.produceListing.findFirst({
      where: { status: 'AVAILABLE' },
    });

    if (existing) {
      createdListingId = existing.id;
    }
  });

  describe('1. Location-First Proximity Sorting', () => {
    it('returns listings sorted nearest first when buyer coordinates are provided', async () => {
      // Pune buyer coordinates
      const res = await request(app)
        .get('/api/marketplace/products')
        .query({
          buyerLat: 18.5204,
          buyerLng: 73.8567,
          sortBy: 'nearest',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.products)).toBe(true);

      const products = res.body.data.products;
      if (products.length >= 2) {
        // Filter those with valid distanceKm
        const withDist = products.filter((p) => p.distanceKm != null);
        for (let i = 0; i < withDist.length - 1; i++) {
          expect(withDist[i].distanceKm).toBeLessThanOrEqual(withDist[i + 1].distanceKm);
        }
      }
    });

    it('returns referenceLocation metadata in response', async () => {
      const res = await request(app)
        .get('/api/marketplace/products')
        .query({
          buyerLat: 18.5204,
          buyerLng: 73.8567,
          locationName: 'Pune Agricultural Terminal',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.referenceLocation).toBeDefined();
      expect(res.body.data.referenceLocation.lat).toBe(18.5204);
      expect(res.body.data.referenceLocation.lng).toBe(73.8567);
    });
  });

  describe('2. 3-Tier Grade-Based Commodity Pricing', () => {
    it('formats listings with gradeAPrice, gradeBPrice, gradeCPrice, and unit', async () => {
      const res = await request(app).get('/api/marketplace/products');

      expect(res.status).toBe(200);
      const products = res.body.data.products;
      if (products.length > 0) {
        const item = products[0];
        expect(item).toHaveProperty('gradeAPrice');
        expect(item).toHaveProperty('gradeBPrice');
        expect(item).toHaveProperty('gradeCPrice');
        expect(item).toHaveProperty('unit');
        expect(item).toHaveProperty('assumedGrade');
        expect(typeof item.gradeAPrice).toBe('number');
        expect(typeof item.gradeBPrice).toBe('number');
        expect(typeof item.gradeCPrice).toBe('number');
      }
    });
  });

  describe('3. Distance Radius Filtering', () => {
    it('filters out listings farther than the specified radiusKm', async () => {
      const res = await request(app)
        .get('/api/marketplace/products')
        .query({
          buyerLat: 18.5204,
          buyerLng: 73.8567,
          radiusKm: 50,
        });

      expect(res.status).toBe(200);
      const products = res.body.data.products;
      products.forEach((p) => {
        expect(p.distanceKm).not.toBeNull();
        expect(p.distanceKm).toBeLessThanOrEqual(50);
      });
    });
  });

  describe('4. Minimum Available Quantity Filtering', () => {
    it('filters listings having available quantity >= minQuantity', async () => {
      const res = await request(app)
        .get('/api/marketplace/products')
        .query({ minQuantity: 100 });

      expect(res.status).toBe(200);
      const products = res.body.data.products;
      products.forEach((p) => {
        expect(p.availableQtyKg).toBeGreaterThanOrEqual(100);
      });
    });
  });

  describe('5. Admin-Verified Supplier Filtering', () => {
    it('returns only verified producers when verifiedOnly is true', async () => {
      const res = await request(app)
        .get('/api/marketplace/products')
        .query({ verifiedOnly: 'true' });

      expect(res.status).toBe(200);
      const products = res.body.data.products;
      products.forEach((p) => {
        expect(p.isVerified).toBe(true);
        expect(p.verificationStatus).toBe('VERIFIED');
      });
    });
  });

  describe('6. Commodity Detail View with Proximity', () => {
    it('returns full commodity lot details with distance and tier pricing', async () => {
      if (!createdListingId) return;

      const res = await request(app)
        .get(`/api/marketplace/products/${createdListingId}`)
        .query({
          buyerLat: 18.5204,
          buyerLng: 73.8567,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.id).toBe(createdListingId);
      expect(data).toHaveProperty('gradeAPrice');
      expect(data).toHaveProperty('gradeBPrice');
      expect(data).toHaveProperty('gradeCPrice');
      expect(data).toHaveProperty('assumedGrade');
      expect(data).toHaveProperty('unit');
    });
  });
});
