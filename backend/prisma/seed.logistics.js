/**
 * SasyaVahini — Logistics Fleet Seed Data
 *
 * Seeds 10 Pune Agricultural Zone fleet vehicles and hubs.
 * Exports: seedLogistics(prisma)
 *
 * Owner: Member 4
 */

const PUNE_FLEET = [
  {
    vehicleNumber: 'MH-12-QX-4012',
    vehicleType: 'Mini-Truck',
    capacityKg: 2500,
    driverName: 'Shivaji Mane',
    driverPhone: '+919822014012',
    currentLatitude: 18.7606,
    currentLongitude: 73.8636,
    hubName: 'Chakan Hub',
  },
  {
    vehicleNumber: 'MH-12-VT-8819',
    vehicleType: 'Mini-Truck',
    capacityKg: 3500,
    driverName: 'Deepak Shinde',
    driverPhone: '+919822018819',
    currentLatitude: 19.1170,
    currentLongitude: 73.9780,
    hubName: 'Narayangaon Hub',
  },
  {
    vehicleNumber: 'MH-14-GH-1290',
    vehicleType: 'Tempo',
    capacityKg: 1500,
    driverName: 'Amol Borade',
    driverPhone: '+919822011290',
    currentLatitude: 18.5089,
    currentLongitude: 73.9260,
    hubName: 'Hadapsar Hub',
  },
  {
    vehicleNumber: 'MH-12-RT-6712',
    vehicleType: 'Truck',
    capacityKg: 5000,
    driverName: 'Sunil Jadhav',
    driverPhone: '+919822016712',
    currentLatitude: 18.9880,
    currentLongitude: 73.9400,
    hubName: 'Manchar Hub',
  },
  {
    vehicleNumber: 'MH-12-PL-3310',
    vehicleType: 'Tempo',
    capacityKg: 2000,
    driverName: 'Ganesh Shelke',
    driverPhone: '+919822013310',
    currentLatitude: 19.2064,
    currentLongitude: 73.8765,
    hubName: 'Junnar Hub',
  },
  {
    vehicleNumber: 'MH-14-ZX-5541',
    vehicleType: 'Refrigerated',
    capacityKg: 4000,
    driverName: 'Rahul Sawant',
    driverPhone: '+919822015541',
    currentLatitude: 18.1517,
    currentLongitude: 74.5775,
    hubName: 'Baramati Hub',
  },
  {
    vehicleNumber: 'MH-12-KP-9901',
    vehicleType: 'Tempo',
    capacityKg: 1800,
    driverName: 'Pandurang Kale',
    driverPhone: '+919822019901',
    currentLatitude: 18.8470,
    currentLongitude: 73.9100,
    hubName: 'Khed Hub',
  },
  {
    vehicleNumber: 'MH-12-BN-2234',
    vehicleType: 'Mini-Truck',
    capacityKg: 3000,
    driverName: 'Vikas Kadam',
    driverPhone: '+919822012234',
    currentLatitude: 18.7650,
    currentLongitude: 73.8550,
    hubName: 'Chakan Depot',
  },
  {
    vehicleNumber: 'MH-14-EE-7712',
    vehicleType: 'Truck',
    capacityKg: 6000,
    driverName: 'Sanjay Thorat',
    driverPhone: '+919822017712',
    currentLatitude: 18.6270,
    currentLongitude: 73.8470,
    hubName: 'Bhosari Fleet Hub',
  },
  {
    vehicleNumber: 'MH-12-LL-1092',
    vehicleType: 'Mini-Truck',
    capacityKg: 2500,
    driverName: 'Sachin Patil',
    driverPhone: '+919822011092',
    currentLatitude: 18.8270,
    currentLongitude: 74.3780,
    hubName: 'Shirur Depot',
  },
];

/**
 * Seed 10 Pune Agricultural Zone fleet vehicles
 * @param {import('@prisma/client').PrismaClient} prisma
 */
async function seedLogistics(prisma) {
  console.log('🚚 Seeding Logistics Fleet (Pune Agricultural Zone)...');

  // Personal vehicle-owner demo account gets exactly one vehicle.
  const demoLogistics = await prisma.user.findUnique({
    where: { email: 'logistics@demo.sasyavahini.in' },
    include: { logisticsProfile: true },
  });
  let logisticsProfile = demoLogistics?.logisticsProfile || null;

  if (!logisticsProfile) {
    const fallbackUser = await prisma.user.findFirst({ where: { role: 'LOGISTICS' } });
    if (fallbackUser) {
      logisticsProfile = await prisma.logisticsProfile.upsert({
        where: { userId: fallbackUser.id },
        update: {},
        create: {
          userId: fallbackUser.id,
          partnerType: 'VEHICLE_OWNER',
          ownerName: fallbackUser.name,
          companyName: `${fallbackUser.name} Logistics`,
          licenseNo: 'MH-TRP-2026-PUNE01',
          serviceStates: ['Maharashtra'],
          serviceDistricts: ['Pune', 'Satara', 'Ahmednagar', 'Nashik'],
          licenseVerified: true,
          verificationStatus: 'VERIFIED',
          verifiedAt: new Date(),
        },
      });
    }
  }

  if (!logisticsProfile) {
    console.warn('⚠️ No logistics profile found. Skipping DB vehicle insert.');
    return;
  }

  const demoVehicle = PUNE_FLEET[0];
  const vehicle = await prisma.vehicle.upsert({
    where: { vehicleNumber: demoVehicle.vehicleNumber },
    update: {
      logisticsId: logisticsProfile.id,
      vehicleType: 'Refrigerated',
      capacityKg: demoVehicle.capacityKg,
      driverName: demoVehicle.driverName,
      driverPhone: demoVehicle.driverPhone,
      make: 'Tata',
      model: 'Intra V30',
      manufacturingYear: 2023,
      category: 'MCV',
      fuelType: 'DIESEL',
      gvwKg: 3490,
      mileageKmpl: 14.5,
      dimensions: '14ft x 6ft x 6ft',
      isRefrigerated: true,
      minTempC: 8,
      maxTempC: 16,
      baseHub: 'Chakan Agri Hub',
      operatingDistricts: ['Pune', 'Nashik', 'Satara'],
      currentLatitude: demoVehicle.currentLatitude,
      currentLongitude: demoVehicle.currentLongitude,
      lastLocationAt: new Date(),
      status: 'AVAILABLE',
      isOnline: true,
      perKmRate: 24.0,
      baseFare: 800.0,
      rcVerified: true,
      insuranceVerified: true,
      fitnessVerified: true,
      permitVerified: true,
      pucVerified: true,
      taxVerified: true,
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      adminRemarks: 'Demo vehicle verified with complete sample statutory documents.',
    },
    create: {
      logisticsId: logisticsProfile.id,
      vehicleNumber: demoVehicle.vehicleNumber,
      vehicleType: 'Refrigerated',
      capacityKg: demoVehicle.capacityKg,
      driverName: demoVehicle.driverName,
      driverPhone: demoVehicle.driverPhone,
      make: 'Tata',
      model: 'Intra V30',
      manufacturingYear: 2023,
      category: 'MCV',
      fuelType: 'DIESEL',
      gvwKg: 3490,
      mileageKmpl: 14.5,
      dimensions: '14ft x 6ft x 6ft',
      isRefrigerated: true,
      minTempC: 8,
      maxTempC: 16,
      baseHub: 'Chakan Agri Hub',
      operatingDistricts: ['Pune', 'Nashik', 'Satara'],
      status: 'AVAILABLE',
      isOnline: true,
      perKmRate: 24.0,
      baseFare: 800.0,
      currentLatitude: demoVehicle.currentLatitude,
      currentLongitude: demoVehicle.currentLongitude,
      lastLocationAt: new Date(),
      rcVerified: true,
      insuranceVerified: true,
      fitnessVerified: true,
      permitVerified: true,
      pucVerified: true,
      taxVerified: true,
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      adminRemarks: 'Demo vehicle verified with complete sample statutory documents.',
    },
  });

  await prisma.vehicleDocument.deleteMany({ where: { vehicleId: vehicle.id } });
  await prisma.vehicleDocument.createMany({
    data: [
      { vehicleId: vehicle.id, docType: 'RC', docNumber: 'MH-12-QX-4012-RC-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-rc.pdf', expiryDate: new Date('2029-12-31'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample RC verified for demo.' },
      { vehicleId: vehicle.id, docType: 'INSURANCE', docNumber: 'COMM-INS-44910-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-insurance.pdf', expiryDate: new Date('2027-11-30'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample insurance verified for demo.' },
      { vehicleId: vehicle.id, docType: 'PUC', docNumber: 'PUC-MH-88129-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-puc.pdf', expiryDate: new Date('2027-05-31'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample PUC verified for demo.' },
      { vehicleId: vehicle.id, docType: 'FITNESS', docNumber: 'FIT-MH-33120-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-fitness.pdf', expiryDate: new Date('2027-08-31'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample fitness certificate verified for demo.' },
      { vehicleId: vehicle.id, docType: 'PERMIT', docNumber: 'PERMIT-MH-4491-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-permit.pdf', expiryDate: new Date('2029-12-31'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample goods permit verified for demo.' },
      { vehicleId: vehicle.id, docType: 'ROAD_TAX', docNumber: 'MV-TAX-2026-27-DEMO', fileUrl: 'https://example.com/sample/mh12qx4012-road-tax.pdf', expiryDate: new Date('2027-03-31'), verificationStatus: 'VERIFIED', verifiedAt: new Date(), adminRemarks: 'Sample road-tax receipt verified for demo.' },
    ],
  });

  console.log(`✅ Seeded one verified refrigerated vehicle for the personal logistics demo account: ${demoVehicle.vehicleNumber}\n`);
}

module.exports = {
  seedLogistics,
  PUNE_FLEET,
};
