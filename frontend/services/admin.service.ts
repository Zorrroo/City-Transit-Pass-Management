import { subDays } from "date-fns"

import { appEnv } from "@/lib/env"
import {
  adminPassTypesResponseSchema,
  dashboardStatsSchema,
  passTypeMutationResponseSchema,
  upsertPassTypeInputSchema,
} from "@/schemas/admin"
import { getStoredAuthToken } from "@/services/auth-token"
import { ApiError, apiClient } from "@/services/api-client"
import {
  createId,
  getCurrentMockUser,
  mockDelay,
  mockStore,
  syncPassStatuses,
} from "@/services/mock-store"
import type {
  AdminPassTypesResponse,
  DashboardStats,
  PassTypeMutationResponse,
  UpsertPassTypeInput,
} from "@/types/admin"

function requireAdmin() {
  const token = getStoredAuthToken()
  const user = getCurrentMockUser(token)

  if (!user) {
    throw new ApiError("Please login to continue.", 401)
  }

  if (user.role !== "ADMIN") {
    throw new ApiError("Admin access required.", 403)
  }

  return user
}

export async function getDashboardStats(): Promise<DashboardStats> {
  if (!appEnv.useMockApi) {
    const response = await apiClient.get<{
      passes_sold: {
        daily_passes: number
        weekly_passes: number
        monthly_passes: number
      }
      validations_by_mode: Array<{
        transport_mode: string
        total_validations: number
      }>
      active_passes?: number
      expired_passes?: number
    }>("/api/admin/dashboard")

    const normalized = {
      passesSold: {
        daily: response.passes_sold.daily_passes,
        weekly: response.passes_sold.weekly_passes,
        monthly: response.passes_sold.monthly_passes,
      },
      validationsByMode: response.validations_by_mode.map((entry) => ({
        mode: entry.transport_mode as DashboardStats["validationsByMode"][number]["mode"],
        count: entry.total_validations,
      })),
      activePasses:
        typeof response.active_passes === "number" ? response.active_passes : undefined,
      expiredPasses:
        typeof response.expired_passes === "number" ? response.expired_passes : undefined,
    }

    return dashboardStatsSchema.parse(normalized)
  }

  requireAdmin()
  syncPassStatuses()

  const now = new Date()
  const startDaily = subDays(now, 1).getTime()
  const startWeekly = subDays(now, 7).getTime()
  const startMonthly = subDays(now, 30).getTime()

  const passesSold = {
    daily: 0,
    weekly: 0,
    monthly: 0,
  }

  mockStore.userPasses.forEach((entry) => {
    const purchaseTime = new Date(entry.purchaseDate).getTime()

    if (purchaseTime >= startDaily) {
      passesSold.daily += 1
    }
    if (purchaseTime >= startWeekly) {
      passesSold.weekly += 1
    }
    if (purchaseTime >= startMonthly) {
      passesSold.monthly += 1
    }
  })

  const modeCounts = {
    BUS: 0,
    METRO: 0,
    FERRY: 0,
  }

  mockStore.trips.forEach((trip) => {
    modeCounts[trip.transportMode] += 1
  })

  const activePasses = mockStore.userPasses.filter(
    (entry) => entry.status === "ACTIVE"
  ).length
  const expiredPasses = mockStore.userPasses.length - activePasses

  const stats = dashboardStatsSchema.parse({
    passesSold,
    validationsByMode: [
      { mode: "BUS", count: modeCounts.BUS },
      { mode: "METRO", count: modeCounts.METRO },
      { mode: "FERRY", count: modeCounts.FERRY },
    ],
    activePasses,
    expiredPasses,
  })

  return mockDelay(stats)
}

export async function getAdminPassTypes(): Promise<AdminPassTypesResponse> {
  if (!appEnv.useMockApi) {
    const response = await apiClient.get<{
      passTypes: Array<{
        id: number
        name: string
        validity_days: number
        price: number
        transport_modes: string[]
        max_trips_per_day: number | null
      }>
    }>("/api/admin/pass-types")

    const passTypes = response.passTypes.map((entry) => ({
      id: String(entry.id),
      name: entry.name,
      validityDays: entry.validity_days,
      price: Number(entry.price),
      transportModes: entry.transport_modes as AdminPassTypesResponse["passTypes"][number]["transportModes"],
      maxTripsPerDay: entry.max_trips_per_day,
    }))

    return adminPassTypesResponseSchema.parse({ passTypes })
  }

  requireAdmin()

  const response = adminPassTypesResponseSchema.parse({
    passTypes: [...mockStore.passTypes].sort(
      (left, right) => left.validityDays - right.validityDays
    ),
  })

  return mockDelay(response)
}

export async function createAdminPassType(
  input: UpsertPassTypeInput
): Promise<PassTypeMutationResponse> {
  const payload = upsertPassTypeInputSchema.parse(input)

  if (!appEnv.useMockApi) {
    const response = await apiClient.post<
      { passType: { id: number; name: string; validity_days: number; price: number; transport_modes: string[]; max_trips_per_day: number | null } },
      {
        name: string
        validity_days: number
        price: number
        transport_modes: string[]
        max_trips_per_day: number | null
      }
    >("/api/admin/pass-types", {
      name: payload.name,
      validity_days: payload.validityDays,
      price: payload.price,
      transport_modes: payload.transportModes,
      max_trips_per_day: payload.maxTripsPerDay,
    })

    const passType = {
      id: String(response.passType.id),
      name: response.passType.name,
      validityDays: response.passType.validity_days,
      price: Number(response.passType.price),
      transportModes: response.passType.transport_modes as PassTypeMutationResponse["passType"]["transportModes"],
      maxTripsPerDay: response.passType.max_trips_per_day,
    }

    return passTypeMutationResponseSchema.parse({ passType })
  }

  requireAdmin()

  const passType = {
    id: createId("ptype"),
    ...payload,
  }

  mockStore.passTypes.push(passType)

  const response = passTypeMutationResponseSchema.parse({ passType })
  return mockDelay(response)
}

export async function updateAdminPassType(
  passTypeId: string,
  input: UpsertPassTypeInput
): Promise<PassTypeMutationResponse> {
  const payload = upsertPassTypeInputSchema.parse(input)

  if (!appEnv.useMockApi) {
    const response = await apiClient.put<
      { passType: { id: number; name: string; validity_days: number; price: number; transport_modes: string[]; max_trips_per_day: number | null } },
      {
        name: string
        validity_days: number
        price: number
        transport_modes: string[]
        max_trips_per_day: number | null
      }
    >(`/api/admin/pass-types/${passTypeId}`, {
      name: payload.name,
      validity_days: payload.validityDays,
      price: payload.price,
      transport_modes: payload.transportModes,
      max_trips_per_day: payload.maxTripsPerDay,
    })

    const passType = {
      id: String(response.passType.id),
      name: response.passType.name,
      validityDays: response.passType.validity_days,
      price: Number(response.passType.price),
      transportModes: response.passType.transport_modes as PassTypeMutationResponse["passType"]["transportModes"],
      maxTripsPerDay: response.passType.max_trips_per_day,
    }

    return passTypeMutationResponseSchema.parse({ passType })
  }

  requireAdmin()

  const passTypeIndex = mockStore.passTypes.findIndex(
    (entry) => entry.id === passTypeId
  )
  if (passTypeIndex < 0) {
    throw new ApiError("Pass type not found.", 404)
  }

  mockStore.passTypes[passTypeIndex] = {
    ...mockStore.passTypes[passTypeIndex],
    ...payload,
  }

  const response = passTypeMutationResponseSchema.parse({
    passType: mockStore.passTypes[passTypeIndex],
  })

  return mockDelay(response)
}

export async function deleteAdminPassType(passTypeId: string): Promise<void> {
  if (!appEnv.useMockApi) {
    await apiClient.delete<unknown>(`/api/admin/pass-types/${passTypeId}`)
    return
  }

  requireAdmin()

  const usedByPass = mockStore.userPasses.some(
    (entry) => entry.passTypeId === passTypeId
  )
  if (usedByPass) {
    throw new ApiError(
      "This pass type is already used by purchased passes and cannot be deleted.",
      409
    )
  }

  const index = mockStore.passTypes.findIndex((entry) => entry.id === passTypeId)
  if (index < 0) {
    throw new ApiError("Pass type not found.", 404)
  }

  mockStore.passTypes.splice(index, 1)
  await mockDelay(undefined)
}

