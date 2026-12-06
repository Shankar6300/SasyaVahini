const { z } = require('zod');

const demandForecastSchema = z.object({
  crop: z.string().min(1, 'Crop name is required'),
  district: z.string().optional().default('Pune'),
  location: z.string().optional(),
  state: z.string().optional(),
  month: z.number().int().min(1).max(12).optional(),
  season: z.enum(['Kharif', 'Rabi', 'Zaid']).optional(),
  festival_period: z.boolean().optional().default(false),
  previous_demand_kg: z.number().nonnegative().optional(),
  current_supply_kg: z.number().nonnegative().optional(),
  temperature_celsius: z.number().optional(),
  current_price_per_kg: z.number().positive().optional(),
  market_avg_price: z.number().positive().optional(),
  target_date: z.string().optional(),
});

const priceRecommendSchema = z.object({
  crop: z.string().min(1, 'Crop name is required'),
  district: z.string().optional().default('Pune'),
  location: z.string().optional(),
  state: z.string().optional(),
  quantity_kg: z.number().positive('Quantity must be greater than 0').optional().default(1000),
  quantity: z.number().positive().optional(),
  current_supply_kg: z.number().nonnegative().optional(),
  predicted_demand_kg: z.number().nonnegative().optional(),
  historical_price_per_kg: z.number().nonnegative().optional(),
  current_price_per_kg: z.number().positive().optional(),
  market_avg_price: z.number().positive().optional(),
  quality_grade: z.string().optional(),
  transit_days: z.number().nonnegative().optional().default(1.5),
});

module.exports = {
  demandForecastSchema,
  priceRecommendSchema,
};
