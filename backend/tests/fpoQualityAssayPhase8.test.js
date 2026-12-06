/**
 * SasyaVahini — Phase 8: Digital Quality Assaying & Visual Inspection Certificates Test Suite
 *
 * Requirements Covered:
 * 1. Scientific quality grading algorithm (Grade A, Grade B, Grade C thresholds)
 * 2. Price adjustment factor calculation and lot price recalculation (1.00, 0.90, 0.78)
 * 3. Successful assay submission via POST /api/fpo/lots/:lotId/assay with certificate code generation and status transition to TESTED
 * 4. Invariant Protection: Enforces HTTP 409 Conflict when attempting to assay an already ALLOCATED or FULFILLED lot
 * 5. FPO Multi-Tenant Isolation: FPO 2 cannot assay FPO 1's produce lot
 * 6. Structured Printable Inspection Certificate Generation: GET /api/fpo/lots/:lotId/assay/certificate
 * 7. Farmer Traceability: Contributing farmer views their contribution assay report & certificate
 * 8. Farmer Privacy Isolation: Farmer B cannot access Farmer A's contribution assay
 */

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { calculateQualityGrade } = require('../src/services/qualityAssay.service');

process.env.NODE_ENV = 'test';
jest.setTimeout(180000);

describe('Phase 8: Digital Quality Assaying & Visual Inspection Certificates', () => {
  let fpoToken = null;
  let fpoUser = null;
  let fpoProfile = null;

  let fpo2Token = null;
  let fpo2User = null;
  let fpo2Profile = null;

  // Contributing Farmers
  let farmerA = null, tokenA = null, listingA = null, notifA = null, contributionA = null;
  let farmerB = null, tokenB = null, listingB = null, notifB = null;

  // Created Lots
  let testLotA = null;
  let testLotB = null;
  let testLotC = null;
  let allocatedLot = null;

  let createdUserIds = [];
  let createdListingIds = [];
  let createdNotificationIds = [];
  let createdLotIds = [];
  let createdAssayIds = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash('DemoPass1', 10);

    // 1. Authenticate Demo FPO
    const fpoRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'fpo@demo.sasyavahini.in', password: 'DemoPass1' });
    expect(fpoRes.status).toBe(200);
    fpoToken = fpoRes.body.data.accessToken;
    fpoUser = fpoRes.body.data.user;

    fpoProfile = await prisma.fPOProfile.findUnique({
      where: { userId: fpoUser.id }
    });
    expect(fpoProfile).toBeDefined();

    // 2. Create Secondary FPO for Tenant Isolation
    const fpo2Email = `fpo2_phase8_${Date.now()}@test.sasyavahini.in`;
    fpo2User = await prisma.user.create({
      data: {
        name: 'Nashik Agro Producers Co',
        email: fpo2Email,
        phone: '+919876' + Math.floor(100000 + Math.random() * 900000),
        role: 'FPO',
        passwordHash: hash,
        status: 'ACTIVE',
        isPhoneVerified: true,
        isEmailVerified: true,
        fpoProfile: {
          create: {
            fpoName: 'Nashik Agro Producer Co',
            registrationNo: `FPO-P8-${Date.now().toString().slice(-6)}`,
            district: 'Nashik',
            state: 'Maharashtra',
            memberCount: 0
          }
        }
      },
      include: { fpoProfile: true }
    });
    createdUserIds.push(fpo2User.id);
    fpo2Profile = fpo2User.fpoProfile;

    const fpo2Login = await request(app)
      .post('/api/auth/login')
      .send({ email: fpo2Email, password: 'DemoPass1' });
    expect(fpo2Login.status).toBe(200);
    fpo2Token = fpo2Login.body.data.accessToken;

    // Helper to create and authenticate a member farmer with confirmed contribution
    async function createMemberWithContribution({ name, cropName, quantityKg, askingPrice, offeredPrice }) {
      const email = `farmer_p8_${Date.now()}_${Math.floor(Math.random() * 10000)}@test.sasyavahini.in`;
      const phone = '+91982' + Math.floor(1000000 + Math.random() * 9000000);
      const user = await prisma.user.create({
        data: {
          name,
          email,
          phone,
          role: 'FARMER',
          passwordHash: hash,
          status: 'ACTIVE',
          isPhoneVerified: true,
          isEmailVerified: true,
          farmerProfile: {
            create: {
              fpoId: fpoProfile.id,
              state: 'Maharashtra',
              district: 'Pune',
              village: 'Narayangaon Cluster',
              landSizeAcres: 4.5
            }
          }
        },
        include: { farmerProfile: true }
      });
      createdUserIds.push(user.id);

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'DemoPass1' });
      const token = loginRes.body.data.accessToken;

      const listing = await prisma.produceListing.create({
        data: {
          farmerId: user.farmerProfile.id,
          cropName,
          category: 'Vegetables',
          totalQuantityKg: quantityKg,
          askingPricePerKg: askingPrice,
          minPricePerKg: askingPrice - 2,
          qualityGrade: 'GRADE_A',
          harvestDate: new Date(),
          status: 'AVAILABLE',
          state: 'Maharashtra',
          district: 'Pune'
        }
      });
      createdListingIds.push(listing.id);

      const reqRes = await request(app)
        .post('/api/fpo/contributions/request')
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          purpose: 'Phase 8 Quality Assaying',
          requests: [
            {
              listingId: listing.id,
              requestedQtyKg: quantityKg,
              offeredPricePerKg: offeredPrice
            }
          ]
        });
      expect([200, 201]).toContain(reqRes.status);
      const notifId = reqRes.body.data.requests[0].id || reqRes.body.data.requests[0].notificationId;
      createdNotificationIds.push(notifId);

      const acceptRes = await request(app)
        .post(`/api/farmers/contributions/${notifId}/accept`)
        .set('Authorization', `Bearer ${token}`);
      expect(acceptRes.status).toBe(200);

      return { user, token, listing, notifId };
    }

    // Create Farmer A & Farmer B
    const resA = await createMemberWithContribution({
      name: 'Farmer A (Anand)',
      cropName: 'Tomato',
      quantityKg: 1000,
      askingPrice: 30.0,
      offeredPrice: 30.0
    });
    farmerA = resA.user; tokenA = resA.token; listingA = resA.listing; notifA = resA.notifId;

    const resB = await createMemberWithContribution({
      name: 'Farmer B (Bablu)',
      cropName: 'Tomato',
      quantityKg: 1200,
      askingPrice: 30.0,
      offeredPrice: 30.0
    });
    farmerB = resB.user; tokenB = resB.token; listingB = resB.listing; notifB = resB.notifId;

    // Helper to create a produce lot directly for testing
    async function createTestLot({ lotNumber, cropName, quantityKg, pricePerKg, status = 'AGGREGATED' }) {
      const lot = await prisma.produceLot.create({
        data: {
          lotNumber,
          fpoId: fpoProfile.id,
          cropName,
          category: 'Vegetables',
          qualityGrade: 'GRADE_A',
          totalQuantityKg: quantityKg,
          availableQuantityKg: status === 'ALLOCATED' ? 0 : quantityKg,
          allocatedQuantityKg: status === 'ALLOCATED' ? quantityKg : 0,
          weightedAvgPricePerKg: pricePerKg,
          status,
          storageLocation: 'Central Cold Hub Pune'
        }
      });
      createdLotIds.push(lot.id);

      // Link Farmer A's contribution to this lot
      const contr = await prisma.produceLotContribution.create({
        data: {
          lotId: lot.id,
          notificationId: notifA,
          listingId: listingA.id,
          farmerId: farmerA.farmerProfile.id,
          allocatedQtyKg: quantityKg,
          agreedPricePerKg: pricePerKg,
          status: 'COMMITTED'
        }
      });
      return { lot, contribution: contr };
    }

    const lotARes = await createTestLot({
      lotNumber: `LOT-P8-A-${Date.now()}`,
      cropName: 'Tomato',
      quantityKg: 1000,
      pricePerKg: 30.0
    });
    testLotA = lotARes.lot;
    contributionA = lotARes.contribution;

    const lotBRes = await createTestLot({
      lotNumber: `LOT-P8-B-${Date.now()}`,
      cropName: 'Tomato',
      quantityKg: 800,
      pricePerKg: 40.0
    });
    testLotB = lotBRes.lot;

    const lotCRes = await createTestLot({
      lotNumber: `LOT-P8-C-${Date.now()}`,
      cropName: 'Tomato',
      quantityKg: 600,
      pricePerKg: 50.0
    });
    testLotC = lotCRes.lot;

    const allocatedRes = await createTestLot({
      lotNumber: `LOT-P8-ALLOC-${Date.now()}`,
      cropName: 'Tomato',
      quantityKg: 500,
      pricePerKg: 32.0,
      status: 'ALLOCATED'
    });
    allocatedLot = allocatedRes.lot;
  });

  afterAll(async () => {
    // Clean up created records in reverse dependency order
    if (createdAssayIds.length > 0) {
      await prisma.qualityAssay.deleteMany({
        where: { id: { in: createdAssayIds } }
      }).catch(() => {});
    }

    if (createdLotIds.length > 0) {
      await prisma.produceLotContribution.deleteMany({
        where: { lotId: { in: createdLotIds } }
      }).catch(() => {});
      await prisma.qualityAssay.deleteMany({
        where: { produceLotId: { in: createdLotIds } }
      }).catch(() => {});
      await prisma.produceLot.deleteMany({
        where: { id: { in: createdLotIds } }
      }).catch(() => {});
    }

    if (createdNotificationIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: createdNotificationIds } }
      }).catch(() => {});
    }

    if (createdListingIds.length > 0) {
      await prisma.produceListing.deleteMany({
        where: { id: { in: createdListingIds } }
      }).catch(() => {});
    }

    if (createdUserIds.length > 0) {
      await prisma.farmerProfile.deleteMany({
        where: { userId: { in: createdUserIds } }
      }).catch(() => {});
      await prisma.fPOProfile.deleteMany({
        where: { userId: { in: createdUserIds } }
      }).catch(() => {});
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } }
      }).catch(() => {});
    }
  });

  describe('1. Scientific Quality Grading Threshold Logic (Unit)', () => {
    it('accurately evaluates Grade A thresholds (Moisture <= 12%, Foreign Matter <= 1%, Defects <= 2%, Uniformity >= 80, Maturity >= 80)', () => {
      const result = calculateQualityGrade({
        moisturePercent: 11.2,
        foreignMatterPercent: 0.6,
        defectRatePercent: 1.5,
        sizeUniformityScore: 85,
        colorMaturityScore: 90
      });

      expect(result.assignedGrade).toBe('GRADE_A');
      expect(result.priceAdjustmentFactor).toBe(1.00);
      expect(result.reason).toContain('Grade A');
    });

    it('accurately evaluates Grade B thresholds (Moisture <= 15%, Foreign Matter <= 3%, Defects <= 5%, Uniformity >= 65, Maturity >= 65)', () => {
      const result = calculateQualityGrade({
        moisturePercent: 14.5,
        foreignMatterPercent: 2.1,
        defectRatePercent: 3.8,
        sizeUniformityScore: 72,
        colorMaturityScore: 70
      });

      expect(result.assignedGrade).toBe('GRADE_B');
      expect(result.priceAdjustmentFactor).toBe(0.90);
      expect(result.reason).toContain('Grade B');
    });

    it('accurately evaluates Grade C when physical parameters fail commercial thresholds', () => {
      // High defect rate 8.2%
      const result = calculateQualityGrade({
        moisturePercent: 12.0,
        foreignMatterPercent: 1.0,
        defectRatePercent: 8.2,
        sizeUniformityScore: 80,
        colorMaturityScore: 80
      });

      expect(result.assignedGrade).toBe('GRADE_C');
      expect(result.priceAdjustmentFactor).toBe(0.78);
      expect(result.reason).toContain('Grade C');
    });
  });

  describe('2. POST /api/fpo/lots/:lotId/assay — Quality Assay Submission & Pricing', () => {
    it('successfully submits Grade A assay and maintains base price with factor 1.00', async () => {
      const res = await request(app)
        .post(`/api/fpo/lots/${testLotA.id}/assay`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          moisturePercent: 11.0,
          foreignMatterPercent: 0.5,
          defectRatePercent: 1.2,
          sizeUniformityScore: 88,
          colorMaturityScore: 90,
          photoUrls: ['https://example.com/photos/inspection-tomato-1.jpg'],
          inspectorNotes: 'High export grade verified at central sorting facility.'
        });

      expect(res.status).toBe(201);
      const data = res.body.data;
      expect(data.assay).toBeDefined();
      expect(data.assay.assignedGrade).toBe('GRADE_A');
      expect(data.assay.certificateCode).toMatch(/^CERT-2026-[A-F0-9]{6}$/);
      expect(data.assay.priceAdjustmentFactor).toBe(1.00);

      // Verify ProduceLot was updated
      expect(data.updatedLot.qualityGrade).toBe('GRADE_A');
      expect(data.updatedLot.status).toBe('TESTED');
      expect(data.updatedLot.weightedAvgPricePerKg).toBe(30.0);

      createdAssayIds.push(data.assay.id);
    });

    it('submits Grade B assay, adjusts lot price by -10% (0.90 factor), and records audit trail', async () => {
      // Lot B base price was ₹40.0/kg. Grade B factor is 0.90 -> Expected price = 40 * 0.90 = ₹36.0/kg
      const res = await request(app)
        .post(`/api/fpo/lots/${testLotB.id}/assay`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          moisturePercent: 14.0,
          foreignMatterPercent: 2.2,
          defectRatePercent: 4.1,
          sizeUniformityScore: 70,
          colorMaturityScore: 68,
          inspectorNotes: 'Acceptable commercial quality with minor surface variations.'
        });

      expect(res.status).toBe(201);
      const data = res.body.data;
      expect(data.assay.assignedGrade).toBe('GRADE_B');
      expect(data.assay.priceAdjustmentFactor).toBe(0.90);
      expect(data.updatedLot.qualityGrade).toBe('GRADE_B');
      expect(data.updatedLot.status).toBe('TESTED');
      expect(data.updatedLot.weightedAvgPricePerKg).toBe(36.0);

      createdAssayIds.push(data.assay.id);
    });

    it('submits Grade C assay, adjusts lot price by -22% (0.78 factor)', async () => {
      // Lot C base price was ₹50.0/kg. Grade C factor is 0.78 -> Expected price = 50 * 0.78 = ₹39.0/kg
      const res = await request(app)
        .post(`/api/fpo/lots/${testLotC.id}/assay`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          moisturePercent: 18.2, // High moisture
          foreignMatterPercent: 4.5,
          defectRatePercent: 7.0,
          sizeUniformityScore: 50,
          colorMaturityScore: 55,
          inspectorNotes: 'Moisture exceeds commercial threshold; suitable for pulping/processing.'
        });

      expect(res.status).toBe(201);
      const data = res.body.data;
      expect(data.assay.assignedGrade).toBe('GRADE_C');
      expect(data.assay.priceAdjustmentFactor).toBe(0.78);
      expect(data.updatedLot.weightedAvgPricePerKg).toBe(39.0);

      createdAssayIds.push(data.assay.id);
    });

    it('rejects invalid inputs exceeding score boundaries (score > 100 or negative percent)', async () => {
      const res = await request(app)
        .post(`/api/fpo/lots/${testLotA.id}/assay`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          moisturePercent: -5.0, // Invalid negative
          foreignMatterPercent: 1.0,
          defectRatePercent: 2.0,
          sizeUniformityScore: 150, // Invalid > 100
          colorMaturityScore: 80
        });

      expect(res.status).toBe(422);
    });
  });

  describe('3. Invariant Protection: Re-assaying ALLOCATED or FULFILLED Lot', () => {
    it('enforces HTTP 409 Conflict when attempting to assay an already ALLOCATED lot', async () => {
      const res = await request(app)
        .post(`/api/fpo/lots/${allocatedLot.id}/assay`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          moisturePercent: 11.5,
          foreignMatterPercent: 0.8,
          defectRatePercent: 1.5,
          sizeUniformityScore: 85,
          colorMaturityScore: 85
        });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toContain('allocated');
    });
  });

  describe('4. FPO Multi-Tenant Isolation', () => {
    it('rejects FPO 2 attempting to record assay on FPO 1 lot with HTTP 404', async () => {
      const res = await request(app)
        .post(`/api/fpo/lots/${testLotA.id}/assay`)
        .set('Authorization', `Bearer ${fpo2Token}`)
        .send({
          moisturePercent: 11.0,
          foreignMatterPercent: 0.5,
          defectRatePercent: 1.0,
          sizeUniformityScore: 90,
          colorMaturityScore: 90
        });

      expect(res.status).toBe(404);
      expect(res.body.error.message).toContain('not found in your organization');
    });
  });

  describe('5. GET /api/fpo/lots/:lotId/assay/certificate — Digital Inspection Certificate', () => {
    it('generates structured printable digital certificate payload with full provenance and lab readings', async () => {
      const res = await request(app)
        .get(`/api/fpo/lots/${testLotA.id}/assay/certificate`)
        .set('Authorization', `Bearer ${fpoToken}`);

      expect(res.status).toBe(200);
      const cert = res.body.data.certificate;
      expect(cert.certificateCode).toMatch(/^CERT-2026-[A-F0-9]{6}$/);
      expect(cert.fpo.name).toBe(fpoProfile.fpoName);
      expect(cert.lot.lotNumber).toBe(testLotA.lotNumber);
      expect(cert.assay.assignedGrade).toBe('GRADE_A');
      expect(cert.assay.moisturePercent).toBe(11.0);
      expect(cert.assay.sizeUniformityScore).toBe(88);
      expect(cert.traceability.contributingFarmersCount).toBeGreaterThanOrEqual(1);
      expect(cert.traceability.contributingFarmers[0].farmerName).toContain('Farmer A');
    });
  });

  describe('6. Farmer Contribution Assay Traceability & Tenant Isolation', () => {
    it('allows contributing Farmer A to view their contribution assay certificate', async () => {
      const res = await request(app)
        .get(`/api/farmers/contributions/${contributionA.id}/assay`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.status).toBe('ASSAYED');
      expect(data.certificateCode).toMatch(/^CERT-2026-[A-F0-9]{6}$/);
      expect(data.assay.assignedGrade).toBe('GRADE_A');
      expect(data.contribution.allocatedQtyKg).toBe(1000);
      expect(data.contribution.agreedPricePerKg).toBe(30.0);
    });

    it('rejects Farmer B attempting to access Farmer A contribution assay with HTTP 403 Forbidden', async () => {
      const res = await request(app)
        .get(`/api/farmers/contributions/${contributionA.id}/assay`)
        .set('Authorization', `Bearer ${tokenB}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('AUTHORIZATION_ERROR');
    });
  });
});
