jest.mock('../src/services/logistics.service', () => ({
  getLogisticsQuote: jest.fn(),
}));

const logisticsService = require('../src/services/logistics.service');
const logisticsController = require('../src/controllers/logistics.controller');

describe('logistics quote endpoint location inputs', () => {
  it('forwards pincode/district values without substituting default coordinates', async () => {
    logisticsService.getLogisticsQuote.mockResolvedValue({ distanceKm: 72.4 });
    const req = {
      body: {
        originPincode: '410501',
        originDistrict: 'Pune',
        destDistrict: 'Mumbai',
      },
      query: {},
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    await logisticsController.getQuote(req, res, next);

    expect(logisticsService.getLogisticsQuote).toHaveBeenCalledWith(expect.objectContaining({
      origin: expect.objectContaining({ lat: null, lng: null, pincode: '410501', district: 'Pune' }),
      destination: expect.objectContaining({ lat: null, lng: null, district: 'Mumbai' }),
    }));
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
