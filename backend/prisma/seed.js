/**
 * SasyaVahini — Database Seed Script
 *
 * Creates clearly labeled DEMO data for development and testing.
 * All data is marked as simulation — do not use as real market data.
 *
 * Run: npm run db:seed (inside backend/)
 *
 * Owner: Member 1
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env'), override: true });

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { seedLogistics } = require('./seed.logistics');

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'DemoPass1'; // All demo accounts share this password

async function hashPw(pw) {
  return bcrypt.hash(pw, 12);
}

async function main() {
  console.log('🌱 SasyaVahini Seed — DEMO data only. Not real market data.\n');

  // ─── Admin ────────────────────────────────────────────────────────────────
  const adminPw = await hashPw(DEMO_PASSWORD);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.sasyavahini.in' },
    update: { name: 'Admin' },
    create: {
      name: 'Admin',
      email: 'admin@demo.sasyavahini.in',
      phone: '+919800000001',
      passwordHash: adminPw,
      role: 'ADMIN',
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      adminProfile: {
        create: { department: 'DoCA', designation: 'Senior Officer' },
      },
    },
  });

  // ─── Farmer ───────────────────────────────────────────────────────────────
  const farmerPw = await hashPw(DEMO_PASSWORD);
  const farmer = await prisma.user.upsert({
    where: { email: 'farmer@demo.sasyavahini.in' },
    update: {},
    create: {
      name: 'Ramesh Kulkarni',
      email: 'farmer@demo.sasyavahini.in',
      phone: '+919800000002',
      passwordHash: farmerPw,
      role: 'FARMER',
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      farmerProfile: {
        create: {
          state: 'Maharashtra',
          district: 'Pune',
          village: 'Manchar',
          latitude: 18.8226,
          longitude: 73.9233,
          landSizeAcres: 3.5,
          produceTypes: ['Tomato', 'Onion', 'Potato'],
          aadhaarVerified: true,
          bankAccountVerified: true,
        },
      },
    },
  });

  // ─── FPO ──────────────────────────────────────────────────────────────────
  const fpoPw = await hashPw(DEMO_PASSWORD);
  const fpo = await prisma.user.upsert({
    where: { email: 'fpo@demo.sasyavahini.in' },
    update: {},
    create: {
      name: 'Pune Sahakari Krishi FPO',
      email: 'fpo@demo.sasyavahini.in',
      phone: '+919800000003',
      passwordHash: fpoPw,
      role: 'FPO',
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      fpoProfile: {
        create: {
          fpoName: 'Pune Sahakari Krishi Producer Company',
          registrationNo: 'MH-FPC-2023-001',
          memberCount: 35,
          state: 'Maharashtra',
          district: 'Pune',
          registrationCertVerified: true,
        },
      },
    },
  });

  // ─── Buyer ────────────────────────────────────────────────────────────────
  const buyerPw = await hashPw(DEMO_PASSWORD);
  const buyer = await prisma.user.upsert({
    where: { email: 'buyer@demo.sasyavahini.in' },
    update: {},
    create: {
      name: 'FreshBasket Supermarkets',
      email: 'buyer@demo.sasyavahini.in',
      phone: '+919800000004',
      passwordHash: buyerPw,
      role: 'BUYER',
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      buyerProfile: {
        create: {
          organizationName: 'FreshBasket Supermarkets India Pvt. Ltd.',
          buyerType: 'Supermarket',
          gstNumber: '27AABCF1234G1Z5',
          deliveryState: 'Maharashtra',
          deliveryDistrict: 'Pune',
          verificationStatus: 'VERIFIED',
          contactPerson: 'Karan Mehra (Procurement Lead)',
          businessCategory: 'Supermarket',
        },
      },
    },
  });

  // Seed sample verified address for demo buyer
  const buyerProfileRecord = await prisma.buyerProfile.findUnique({ where: { userId: buyer.id } });
  if (buyerProfileRecord) {
    const existingAddr = await prisma.buyerAddress.findFirst({
      where: { buyerId: buyerProfileRecord.id },
    });
    if (!existingAddr) {
      await prisma.buyerAddress.create({
        data: {
          buyerId: buyerProfileRecord.id,
          recipientName: 'FreshBasket Supermarkets Hub #4',
          contactNumber: '+919800000004',
          addressType: 'BUSINESS',
          addressLine1: 'Warehouse 4, Agro Logistics Park',
          addressLine2: 'Sector 19, APMC Market Yard',
          locality: 'Hadapsar',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '411028',
          country: 'India',
          deliveryInstructions: 'Enter Gate 3, ramp unloading dock #2',
          isDefault: true,
        },
      });
    }
  }

  // ─── Logistics ────────────────────────────────────────────────────────────
  const logisticsPw = await hashPw(DEMO_PASSWORD);
  const logistics = await prisma.user.upsert({
    where: { email: 'logistics@demo.sasyavahini.in' },
    update: {
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      logisticsProfile: {
        update: {
          partnerType: 'VEHICLE_OWNER',
          ownerName: 'SasyaVahini Express Fleet',
          companyName: 'SasyaVahini Express Logistics',
          licenseNo: 'MH-TRP-2023-0042',
          drivingLicenceNo: 'MH-12-2015004012',
          licenceExpiry: new Date('2031-10-31'),
          permittedClasses: ['LMV', 'LMV-TR', 'HGMV'],
          emergencyContact: '+919822014012',
          serviceStates: ['Maharashtra'],
          serviceDistricts: ['Pune', 'Nashik', 'Satara'],
          accountHolderName: 'SasyaVahini Express Logistics',
          bankName: 'HDFC Bank',
          accountNumber: '50100449123412',
          ifscCode: 'HDFC0001234',
          licenseVerified: true,
          driverVerified: true,
          verificationStatus: 'VERIFIED',
          verifiedAt: new Date(),
          adminRemarks: 'Demo compliance profile verified with sample statutory documents.',
        },
      },
    },
    create: {
      name: 'SasyaVahini Express Fleet',
      email: 'logistics@demo.sasyavahini.in',
      phone: '+919800000005',
      passwordHash: logisticsPw,
      role: 'LOGISTICS',
      status: 'ACTIVE',
      isEmailVerified: true,
      isPhoneVerified: true,
      logisticsProfile: {
        create: {
          partnerType: 'VEHICLE_OWNER',
          ownerName: 'SasyaVahini Express Fleet',
          companyName: 'SasyaVahini Express Logistics',
          licenseNo: 'MH-TRP-2023-0042',
          drivingLicenceNo: 'MH-12-2015004012',
          licenceExpiry: new Date('2031-10-31'),
          permittedClasses: ['LMV', 'LMV-TR', 'HGMV'],
          emergencyContact: '+919822014012',
          serviceStates: ['Maharashtra'],
          serviceDistricts: ['Pune', 'Nashik', 'Satara'],
          accountHolderName: 'SasyaVahini Express Logistics',
          bankName: 'HDFC Bank',
          accountNumber: '50100449123412',
          ifscCode: 'HDFC0001234',
          licenseVerified: true,
          driverVerified: true,
          verificationStatus: 'VERIFIED',
          verifiedAt: new Date(),
          adminRemarks: 'Demo compliance profile verified with sample statutory documents.',
        },
      },
    },
  });

  // ─── Demo produce listing ────────────────────────────────────────────────
  const farmerProfile = await prisma.farmerProfile.findUnique({ where: { userId: farmer.id } });
  const fpoProfile = await prisma.fPOProfile.findUnique({ where: { userId: fpo.id } });

  if (farmerProfile && fpoProfile) {
    // Link farmer to FPO for collective aggregation and member directory
    await prisma.farmerProfile.update({
      where: { id: farmerProfile.id },
      data: { fpoId: fpoProfile.id },
    });

    await prisma.produceListing.upsert({
      where: { id: 'seed-listing-tomato-001' },
      update: {},
      create: {
        id: 'seed-listing-tomato-001',
        farmerId: farmerProfile.id,
        fpoId: fpoProfile.id,
        cropName: 'Tomato',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        totalQuantityKg: 2000,
        askingPricePerKg: 24,
        minPricePerKg: 18,
        harvestDate: new Date('2026-11-01'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        latitude: 18.8226,
        longitude: 73.9233,
        description: '[DEMO DATA] Fresh Grade A tomatoes. Not a real listing.',
      },
    });

    // Seed listing matching prompt test case: 100 kg at ₹20/kg
    await prisma.produceListing.upsert({
      where: { id: 'seed-listing-onion-001' },
      update: {},
      create: {
        id: 'seed-listing-onion-001',
        farmerId: farmerProfile.id,
        fpoId: fpoProfile.id,
        cropName: 'Onion',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        totalQuantityKg: 100,
        askingPricePerKg: 20,
        minPricePerKg: 16,
        harvestDate: new Date('2026-11-02'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        description: '[DEMO DATA] Member lot A: 100 kg at ₹20/kg',
      },
    });

    // Seed second listing matching prompt test case: 200 kg at ₹25/kg
    await prisma.produceListing.upsert({
      where: { id: 'seed-listing-onion-002' },
      update: {},
      create: {
        id: 'seed-listing-onion-002',
        farmerId: farmerProfile.id,
        fpoId: fpoProfile.id,
        cropName: 'Onion',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        totalQuantityKg: 200,
        askingPricePerKg: 25,
        minPricePerKg: 20,
        harvestDate: new Date('2026-11-02'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        description: '[DEMO DATA] Member lot B: 200 kg at ₹25/kg',
      },
    });

    // Seed additional diverse produce across categories for Phase 3 Marketplace
    const additionalListings = [
      {
        id: 'seed-listing-potato-001',
        cropName: 'Potato (Kufri Jyoti)',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        isOrganic: false,
        totalQuantityKg: 1500,
        askingPricePerKg: 21,
        minPricePerKg: 17,
        harvestDate: new Date('2026-11-04'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Khed',
        description: 'Uniform medium-large clean tubers, optimal dry matter for boiling & frying.',
      },
      {
        id: 'seed-listing-chili-001',
        cropName: 'Green Chili (G4)',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        isOrganic: false,
        totalQuantityKg: 450,
        askingPricePerKg: 48,
        minPricePerKg: 40,
        harvestDate: new Date('2026-11-06'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Junnar',
        description: 'Fresh dark green spicy G4 chillies, crisp and firm stems.',
      },
      {
        id: 'seed-listing-wheat-001',
        cropName: 'Sharbati Wheat',
        category: 'Grains',
        qualityGrade: 'ORGANIC_PREMIUM',
        isOrganic: true,
        totalQuantityKg: 5000,
        askingPricePerKg: 34,
        minPricePerKg: 30,
        harvestDate: new Date('2026-10-25'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Shirur',
        description: 'Certified organic golden Sharbati wheat grains, high protein, 100% pesticide-free.',
      },
      {
        id: 'seed-listing-rice-001',
        cropName: 'Sona Masoori Rice',
        category: 'Grains',
        qualityGrade: 'GRADE_A',
        isOrganic: false,
        totalQuantityKg: 3500,
        askingPricePerKg: 42,
        minPricePerKg: 38,
        harvestDate: new Date('2026-10-28'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Baramati',
        description: 'Medium-grain aged aromatic white rice, non-sticky and light texture.',
      },
      {
        id: 'seed-listing-pomegranate-001',
        cropName: 'Bhagwa Pomegranate',
        category: 'Fruits',
        qualityGrade: 'GRADE_A',
        isOrganic: false,
        totalQuantityKg: 800,
        askingPricePerKg: 95,
        minPricePerKg: 85,
        harvestDate: new Date('2026-11-05'),
        state: 'Maharashtra',
        district: 'Solapur',
        village: 'Pandharpur',
        description: 'Export-grade Bhagwa pomegranates, deep ruby red arils, sweet and soft-seeded.',
      },
      {
        id: 'seed-listing-mango-001',
        cropName: 'Alphonso Mango (Hapus)',
        category: 'Fruits',
        qualityGrade: 'GRADE_A',
        isOrganic: true,
        totalQuantityKg: 600,
        askingPricePerKg: 130,
        minPricePerKg: 115,
        harvestDate: new Date('2026-11-03'),
        state: 'Maharashtra',
        district: 'Ratnagiri',
        village: 'Devgad',
        description: 'Geographically Indicated (GI) Devgad Alphonso mangoes, natural carbide-free ripening.',
      },
      {
        id: 'seed-listing-tur-001',
        cropName: 'Tur Dal (Pigeon Pea)',
        category: 'Pulses',
        qualityGrade: 'ORGANIC_PREMIUM',
        isOrganic: true,
        totalQuantityKg: 1200,
        askingPricePerKg: 118,
        minPricePerKg: 105,
        harvestDate: new Date('2026-10-30'),
        state: 'Maharashtra',
        district: 'Latur',
        village: 'Ausa',
        description: 'Desi unpolished organic tur dal, rich natural yellow colour and high protein content.',
      },
      {
        id: 'seed-listing-turmeric-001',
        cropName: 'Salem Turmeric Fingers',
        category: 'Spices',
        qualityGrade: 'GRADE_A',
        isOrganic: true,
        totalQuantityKg: 900,
        askingPricePerKg: 98,
        minPricePerKg: 88,
        harvestDate: new Date('2026-10-20'),
        state: 'Maharashtra',
        district: 'Sangli',
        village: 'Walwa',
        description: 'Sun-dried cured turmeric fingers with over 4.8% curcumin content, lab verified.',
      },
      {
        id: 'seed-listing-onion-lowstock',
        cropName: 'Nashik Red Onion (Lot C)',
        category: 'Vegetables',
        qualityGrade: 'GRADE_B',
        isOrganic: false,
        totalQuantityKg: 85,
        askingPricePerKg: 18,
        minPricePerKg: 15,
        harvestDate: new Date('2026-11-05'),
        state: 'Maharashtra',
        district: 'Nashik',
        village: 'Lasalgaon',
        description: 'Medium red onions, standard commercial grade. Remaining end-of-batch stock.',
      },
    ];

    for (const item of additionalListings) {
      await prisma.produceListing.upsert({
        where: { id: item.id },
        update: {},
        create: {
          ...item,
          farmerId: farmerProfile.id,
          fpoId: fpoProfile.id,
        },
      });
    }
  }

  // Demo procurement: buyer requirement -> order -> assigned shipment.
  const buyerProfile = await prisma.buyerProfile.findUnique({ where: { userId: buyer.id } });
  const demoLogisticsProfile = await prisma.logisticsProfile.findUnique({ where: { userId: logistics.id } });
  const demoVehicle = demoLogisticsProfile
    ? await prisma.vehicle.findFirst({ where: { logisticsId: demoLogisticsProfile.id, status: 'AVAILABLE' } })
    : null;

  if (buyerProfile) {
    const requirement = await prisma.buyerRequirement.upsert({
      where: { id: 'seed-requirement-tomato-001' },
      update: {
        status: 'FULFILLED',
        quantityKg: 1500,
      },
      create: {
        id: 'seed-requirement-tomato-001',
        buyerId: buyerProfile.id,
        cropName: 'Tomato',
        quantityKg: 1500,
        maxPricePerKg: 24,
        requiredByDate: new Date('2026-11-30'),
        qualityGrade: 'GRADE_A',
        deliveryState: 'Maharashtra',
        deliveryDistrict: 'Pune',
        deliveryAddress: 'FreshBasket Hub 4, APMC Market Yard, Hadapsar',
        latitude: 18.5089,
        longitude: 73.9260,
        status: 'FULFILLED',
      },
    });

    const order = await prisma.order.upsert({
      where: { id: 'seed-order-tomato-001' },
      update: {
        buyerId: buyerProfile.id,
        requirementId: requirement.id,
        totalQuantityKg: 1500,
        agreedPriceTotal: 36000,
        status: 'IN_TRANSIT',
        deliveryAddress: 'FreshBasket Hub 4, APMC Market Yard, Hadapsar',
        deliveryLatitude: 18.5089,
        deliveryLongitude: 73.9260,
      },
      create: {
        id: 'seed-order-tomato-001',
        buyerId: buyerProfile.id,
        requirementId: requirement.id,
        orderNumber: 'SV-2026-00101',
        totalQuantityKg: 1500,
        agreedPriceTotal: 36000,
        status: 'IN_TRANSIT',
        deliveryAddress: 'FreshBasket Hub 4, APMC Market Yard, Hadapsar',
        deliveryLatitude: 18.5089,
        deliveryLongitude: 73.9260,
      },
    });

    await prisma.shipment.upsert({
      where: { orderId: order.id },
      update: {
        trackingNumber: 'SV-2026-00101',
        vehicleId: demoVehicle?.id || null,
        logisticsId: demoLogisticsProfile?.id || null,
        status: 'TRANSIT',
        deliveryOtp: '482910',
        totalWeightKg: 1500,
        totalDistanceKm: 96,
        baselineDistanceKm: 165,
        savedDistanceKm: 69,
        estimatedFuelSavedRs: 1639,
        utilizationPercent: 100,
        estimatedMinutes: 110,
        routeGeometryJson: {
          type: 'LineString',
          coordinates: [
            [73.9233, 18.8226],
            [73.8910, 18.7606],
            [73.9260, 18.5089],
          ],
        },
        stops: {
          deleteMany: {},
          create: [
            { stopType: 'PICKUP', sequence: 1, farmerId: farmerProfile?.id || null, listingId: 'seed-listing-tomato-001', stopName: 'Farm Pickup — Ramesh Kulkarni', address: 'Manchar Village, Pune', latitude: 18.8226, longitude: 73.9233, quantityKg: 1500, status: 'COMPLETED', completedAt: new Date() },
            { stopType: 'DELIVERY', sequence: 2, stopName: 'FreshBasket Hub 4', address: 'APMC Market Yard, Hadapsar, Pune', latitude: 18.5089, longitude: 73.9260, quantityKg: 1500, status: 'PENDING', arrivalEta: new Date(Date.now() + 45 * 60 * 1000) },
          ],
        },
        milestoneHistory: {
          deleteMany: {},
          create: [
            { status: 'ASSIGNED', milestone: 'Vehicle assigned', notes: 'Tata Intra V30 refrigerated vehicle assigned.', recordedBy: logistics.id },
            { status: 'PICKUP', milestone: 'Pickup completed', notes: '1500 kg tomato lot collected at Manchar.', recordedBy: logistics.id },
            { status: 'TRANSIT', milestone: 'In transit', latitude: 18.7606, longitude: 73.8636, temperatureC: 14.2, notes: 'Cold chain in transit to FreshBasket Hub.', recordedBy: logistics.id },
          ],
        },
        locationPings: {
          deleteMany: {},
          create: [
            { vehicleId: demoVehicle?.id || null, latitude: 18.7606, longitude: 73.8636, speedKmh: 44, temperatureC: 14.2 },
          ],
        },
      },
      create: {
        trackingNumber: 'SV-2026-00101',
        orderId: order.id,
        vehicleId: demoVehicle?.id || null,
        logisticsId: demoLogisticsProfile?.id || null,
        status: 'TRANSIT',
        deliveryOtp: '482910',
        totalWeightKg: 1500,
        totalDistanceKm: 96,
        baselineDistanceKm: 165,
        savedDistanceKm: 69,
        estimatedFuelSavedRs: 1639,
        utilizationPercent: 100,
        estimatedMinutes: 110,
        routeGeometryJson: {
          type: 'LineString',
          coordinates: [
            [73.9233, 18.8226],
            [73.8910, 18.7606],
            [73.9260, 18.5089],
          ],
        },
        stops: {
          create: [
            { stopType: 'PICKUP', sequence: 1, farmerId: farmerProfile?.id || null, listingId: 'seed-listing-tomato-001', stopName: 'Farm Pickup — Ramesh Kulkarni', address: 'Manchar Village, Pune', latitude: 18.8226, longitude: 73.9233, quantityKg: 1500, status: 'COMPLETED', completedAt: new Date() },
            { stopType: 'DELIVERY', sequence: 2, stopName: 'FreshBasket Hub 4', address: 'APMC Market Yard, Hadapsar, Pune', latitude: 18.5089, longitude: 73.9260, quantityKg: 1500, status: 'PENDING', arrivalEta: new Date(Date.now() + 45 * 60 * 1000) },
          ],
        },
        milestoneHistory: {
          create: [
            { status: 'ASSIGNED', milestone: 'Vehicle assigned', notes: 'Tata Intra V30 refrigerated vehicle assigned.', recordedBy: logistics.id },
            { status: 'PICKUP', milestone: 'Pickup completed', notes: '1500 kg tomato lot collected at Manchar.', recordedBy: logistics.id },
            { status: 'TRANSIT', milestone: 'In transit', latitude: 18.7606, longitude: 73.8636, temperatureC: 14.2, notes: 'Cold chain in transit to FreshBasket Hub.', recordedBy: logistics.id },
          ],
        },
        locationPings: {
          create: [
            { vehicleId: demoVehicle?.id || null, latitude: 18.7606, longitude: 73.8636, speedKmh: 44, temperatureC: 14.2 },
          ],
        },
      },
    });
  }

  await seedLogistics(prisma);

  console.log('\n✅ Demo seed complete. All data is clearly labeled simulation data.\n');
  console.log('Demo credentials (password for all: DemoPass1)');
  console.log('  Admin:     admin@demo.sasyavahini.in');
  console.log('  Farmer:    farmer@demo.sasyavahini.in');
  console.log('  FPO:       fpo@demo.sasyavahini.in');
  console.log('  Buyer:     buyer@demo.sasyavahini.in');
  console.log('  Logistics: logistics@demo.sasyavahini.in');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
