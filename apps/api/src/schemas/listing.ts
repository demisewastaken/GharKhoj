import { z } from 'zod';

/**
 * Rule 1: All money is represented as integer paisa (BIGINT in PostgreSQL).
 */
export const PaisaSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

/**
 * Strictly two categories for MVP; extensible enum.
 */
export const ListingCategorySchema = z.enum(['room_flat', 'hostel', 'house', 'land']);
export type ListingCategory = z.infer<typeof ListingCategorySchema>;

export const ListingPurposeSchema = z.enum(['rent', 'sale']);
export type ListingPurpose = z.infer<typeof ListingPurposeSchema>;

export const MunicipalitySchema = z.enum([
  'Kathmandu',
  'Lalitpur',
  'Pokhara',
  'Bhaktapur',
  'Chitwan',
]);
export type Municipality = z.infer<typeof MunicipalitySchema>;

export const CampusSchema = z.enum(['pulchowk', 'ku', 'tu', 'islington']);
export type Campus = z.infer<typeof CampusSchema>;

export const PriceSignalSchema = z.enum(['fair_price', 'great_deal', 'unusually_low']);

export const WaterSupplySchema = z.enum(['24_7', 'scheduled', 'tanker']);
export type WaterSupply = z.infer<typeof WaterSupplySchema>;

const OptionalBooleanQuerySchema = z.preprocess((value) => {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

export const ListingDetailsSchema = z.object({
  roomCount: z.string().trim().max(80).optional(),
  seaterType: z.string().trim().max(80).optional(),
  washroomType: z.string().trim().max(80).optional(),
  waterFacility: z.string().trim().max(100).optional(),
  floorOrMeals: z.string().trim().max(80).optional(),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  houseRules: z.string().trim().max(400).optional(),
  secondaryAddress: z.string().trim().max(180).optional(),
});
export type ListingDetails = z.infer<typeof ListingDetailsSchema>;

export const ListingSchema = z.object({
  id: z.string().uuid(),
  ownerId: z.string().uuid(),
  category: ListingCategorySchema,
  listingPurpose: ListingPurposeSchema.default('rent'),
  areaLabel: z.string().trim().max(40).nullable().optional(),
  roadAccess: z.string().trim().max(60).nullable().optional(),
  title: z.string().min(3).max(160),
  municipality: MunicipalitySchema,
  toleLandmark: z.string().min(2).max(200),
  description: z.string().max(1000),
  rentPaisa: PaisaSchema,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  captureSource: z.literal('camera'),
  photoUrl: z.string().min(1).nullable(),
  photoUrls: z.array(z.string().min(1)).default([]),
  maskedPhone: z.string().min(3),
  priceSignal: PriceSignalSchema,
  distanceMeters: z.number().nonnegative().nullable().optional(),
  estimatedWalkMinutes: z.number().int().positive().nullable(),
  details: ListingDetailsSchema.default({ amenities: [] }),
  waterSupply: WaterSupplySchema.default('24_7'),
  hasInverter: z.boolean().default(false),
  hasBikeParking: z.boolean().default(false),
  curfewTime: z.string().trim().max(40).nullable().optional(),
  isRented: z.boolean().default(false),
  createdAt: z.string(),
});

export const ListingResponseSchema = ListingSchema;

export const CreateListingBodySchema = z
  .object({
    category: ListingCategorySchema,
    listingPurpose: ListingPurposeSchema.optional(),
    areaLabel: z.string().trim().max(40).nullable().optional(),
    roadAccess: z.string().trim().max(60).nullable().optional(),
    title: z.string().trim().min(3).max(160),
    municipality: MunicipalitySchema,
    toleLandmark: z.string().trim().max(200).optional(),
    landmark: z.string().trim().max(200).optional(),
    description: z.string().trim().max(1000).default(''),
    rentPaisa: PaisaSchema,
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    captureSource: z.literal('camera'),
    photoBase64: z.string().trim().min(16).max(8_000_000).nullable().optional(),
    photosBase64: z.array(z.string().trim().min(16).max(8_000_000)).min(1).max(5).optional(),
    photoUrl: z.string().trim().min(1).max(8_000_000).nullable().optional(),
    photoUrls: z.array(z.string().trim().min(1).max(8_000_000)).min(1).max(5).optional(),
    details: ListingDetailsSchema.default({ amenities: [] }),
    waterSupply: WaterSupplySchema.default('24_7'),
    hasInverter: z.boolean().default(false),
    hasBikeParking: z.boolean().default(false),
    curfewTime: z.string().trim().max(40).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const rawList =
      data.photoUrls ??
      data.photosBase64 ??
      (data.photoUrl ? [data.photoUrl] : data.photoBase64 ? [data.photoBase64] : []);
    if (rawList.length > 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A maximum of 5 photos is allowed per listing.',
        path: ['photoUrls'],
      });
    }
  });

export const ListListingsQuerySchema = z
  .object({
    category: ListingCategorySchema.optional(),
    listingPurpose: ListingPurposeSchema.optional(),
    municipality: MunicipalitySchema.optional(),
    maxRentPaisa: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    q: z.string().trim().min(1).max(120).optional(),
    campus: CampusSchema.optional(),
    maxWalkMinutes: z.coerce
      .number()
      .int()
      .refine((v) => v === 10 || v === 20 || v === 30, 'maxWalkMinutes must be 10, 20, or 30')
      .optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(0.2).max(50).optional(),
    includeRented: OptionalBooleanQuerySchema,
    waterSupply: WaterSupplySchema.optional(),
    hasInverter: OptionalBooleanQuerySchema,
    hasBikeParking: OptionalBooleanQuerySchema,
    noCurfew: OptionalBooleanQuerySchema,
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine((query) => (query.lat === undefined) === (query.lng === undefined), {
    message: 'Both lat and lng must be provided together.',
    path: ['lat'],
  });

export const UpdateListingBodySchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    listingPurpose: ListingPurposeSchema.optional(),
    areaLabel: z.string().trim().max(40).nullable().optional(),
    roadAccess: z.string().trim().max(60).nullable().optional(),
    rentPaisa: PaisaSchema.optional(),
    price: z.number().int().positive().max(500_000_000).optional(),
    description: z.string().trim().max(1000).optional(),
    secondaryAddress: z.string().trim().max(160).optional(),
    waterSupply: WaterSupplySchema.optional(),
    hasInverter: z.boolean().optional(),
    hasBikeParking: z.boolean().optional(),
    curfewTime: z.string().trim().max(40).nullable().optional(),
    isRented: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.listingPurpose !== undefined ||
      data.areaLabel !== undefined ||
      data.roadAccess !== undefined ||
      data.rentPaisa !== undefined ||
      data.price !== undefined ||
      data.description !== undefined ||
      data.secondaryAddress !== undefined ||
      data.waterSupply !== undefined ||
      data.hasInverter !== undefined ||
      data.hasBikeParking !== undefined ||
      data.curfewTime !== undefined ||
      data.isRented !== undefined,
    {
      message: 'At least one updatable field must be provided.',
    },
  );

export const LatestListingMetaQuerySchema = z.object({
  since: z.string().datetime({ offset: true }).optional(),
});

export const LatestListingMetaResponseSchema = z.object({
  totalCount: z.number().int().nonnegative(),
  latestCreatedAt: z.string().nullable(),
  latestId: z.string().uuid().nullable(),
  newCount: z.number().int().nonnegative(),
});

export const ListingParamsSchema = z.object({
  id: z.string().uuid(),
});

export const ListingDetailQuerySchema = z.object({
  campus: CampusSchema.optional(),
});

export const CallListingResponseSchema = z.object({
  dialUri: z.string().startsWith('tel:'),
  maskedPhone: z.string().min(3),
});

export const ListingContactResponseSchema = z.object({
  listingId: z.string().uuid(),
  ownerName: z.string().nullable(),
  phoneE164: z.string(),
  phoneDisplay: z.string(),
});

export const DeleteListingResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.string().uuid(),
});

export const SavedListingsResponseSchema = z.object({
  listings: z.array(ListingResponseSchema),
  savedIds: z.array(z.string().uuid()),
});

export const SaveToggleResponseSchema = z.object({
  saved: z.boolean(),
  listingId: z.string().uuid(),
});

export const SyncSavedListingsBodySchema = z.object({
  listingIds: z.array(z.string().uuid()).max(50),
});

export const SyncSavedListingsResponseSchema = z.object({
  savedIds: z.array(z.string().uuid()),
});

export type Listing = z.infer<typeof ListingSchema>;
