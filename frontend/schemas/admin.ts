import { z } from "zod"

import { passTypeSchema, transportModeCodeSchema } from "@/schemas/pass"

export const dashboardStatsSchema = z.object({
  passesSold: z.object({
    daily: z.number().int().nonnegative(),
    weekly: z.number().int().nonnegative(),
    monthly: z.number().int().nonnegative(),
  }),
  validationsByMode: z.array(
    z.object({
      mode: transportModeCodeSchema,
      count: z.number().int().nonnegative(),
    })
  ),
  activePasses: z.number().int().nonnegative().optional(),
  expiredPasses: z.number().int().nonnegative().optional(),
})

export const upsertPassTypeInputSchema = z.object({
  name: z.string().trim().min(2),
  validityDays: z.number().int().positive(),
  price: z.number().nonnegative(),
  transportModes: z.array(transportModeCodeSchema).min(1),
  maxTripsPerDay: z.number().int().positive().nullable(),
})

export const passTypeMutationResponseSchema = z.object({
  passType: passTypeSchema,
})

export const adminPassTypesResponseSchema = z.object({
  passTypes: z.array(passTypeSchema),
})

