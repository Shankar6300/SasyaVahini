const routingService = require('../src/services/routing.service');

describe('routing-service quick quote with missing GPS', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('passes pincode and district to the routing service and returns its geocoded road quote', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      json: async () => ({
        success: true,
        data: {
          distanceKm: 72.4,
          durationMinutes: 93,
          source: 'OSRM',
          resolvedOrigin: { latitude: 18.52, longitude: 73.85, source: 'GEOCODED_PINCODE' },
          resolvedDestination: { latitude: 19.07, longitude: 72.88, source: 'GEOCODED_DISTRICT' },
        },
      }),
    });

    const quote = await routingService.getQuickQuote({
      originPincode: '410501',
      originDistrict: 'Pune',
      destDistrict: 'Mumbai',
    });

    const requestBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(requestBody.originPincode).toBe('410501');
    expect(requestBody.destDistrict).toBe('Mumbai');
    expect(quote.distanceKm).toBe(72.4);
    expect(quote.resolvedOrigin.source).toBe('GEOCODED_PINCODE');
  });

  it('rejects missing GPS without location labels rather than fabricating a Haversine quote', async () => {
    global.fetch = jest.fn();

    await expect(routingService.getQuickQuote({}))
      .rejects.toThrow(/GPS coordinates or a pincode\/district/);

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('does not use its local coordinate-only fallback when geocoding service is unavailable', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('routing service unavailable'));
    const localRouteFallback = jest.spyOn(routingService, 'getRouteOptions');

    await expect(routingService.getQuickQuote({
      originDistrict: 'Pune',
      destPincode: '400001',
    })).rejects.toThrow(/could not resolve/);

    expect(localRouteFallback).not.toHaveBeenCalled();
  });
});
