import { addDays } from "date-fns"

import { appEnv } from "@/lib/env"
import {
  myPassesResponseSchema,
  passTypesResponseSchema,
  purchasePassInputSchema,
  purchasePassResponseSchema,
} from "@/schemas/pass"
import { getStoredAuthToken } from "@/services/auth-token"
import { getStoredAuthSession } from "@/services/auth-session"
import { ApiError, apiClient } from "@/services/api-client"
import {
  createId,
  createPassCode,
  getCurrentMockUser,
  mockDelay,
  mockStore,
  syncPassStatuses,
} from "@/services/mock-store"
import type {
  MyPassesResponse,
  PassTypesResponse,
  PurchasePassInput,
  PurchasePassResponse,
} from "@/types/pass"

function requireMockUserToken() {
  const token = getStoredAuthToken()
  const user = getCurrentMockUser(token)

  if (!user) {
    throw new ApiError("Please login to continue.", 401)
  }

  return user
}

export async function getPassTypes(): Promise<PassTypesResponse> {
  if (!appEnv.useMockApi) {
    const response = await apiClient.get<
      Array<{
        id: number
        name: string
        validity_days: number
        price: number
        transport_modes: string[]
        max_trips_per_day: number | null
      }>
    >("/api/passes/types")

    const passTypes = response.map((entry) => ({
      id: String(entry.id),
      name: entry.name,
      validityDays: entry.validity_days,
      price: Number(entry.price),
      transportModes: entry.transport_modes as PassTypesResponse["passTypes"][number]["transportModes"],
      maxTripsPerDay: entry.max_trips_per_day,
    }))

    return passTypesResponseSchema.parse({ passTypes })
  }

  const response = passTypesResponseSchema.parse({
    passTypes: [...mockStore.passTypes].sort((left, right) => left.price - right.price),
  })

  return mockDelay(response)
}

export async function purchasePass(
  input: PurchasePassInput
): Promise<PurchasePassResponse> {
  const payload = purchasePassInputSchema.parse(input)

  if (!appEnv.useMockApi) {
    const session = getStoredAuthSession()
    if (!session?.user?.id) {
      throw new ApiError("Please login to continue.", 401)
    }

    const response = await apiClient.post<
      { message: string; pass: { id: string; pass_code: string; expiry_date: string } },
      { user_id: string; pass_type_id: number }
    >("/api/passes/purchase", {
      user_id: session.user.id,
      pass_type_id: Number(payload.passTypeId),
    })

    const userPass = {
      id: response.pass.id,
      userId: session.user.id,
      passTypeId: payload.passTypeId,
      passTypeName: payload.passTypeName ?? "Pass",
      passCode: response.pass.pass_code,
      purchaseDate: new Date().toISOString(),
      expiryDate: response.pass.expiry_date,
      status: "ACTIVE" as const,
      transportModes: payload.transportModes ?? [],
      maxTripsPerDay: payload.maxTripsPerDay ?? null,
    }

    return purchasePassResponseSchema.parse({ pass: userPass })
  }

  const user = requireMockUserToken()
  const passType = mockStore.passTypes.find((entry) => entry.id === payload.passTypeId)

  if (!passType) {
    throw new ApiError("Selected pass type was not found.", 404)
  }

  const purchaseDate = new Date()
  const expiryDate = addDays(purchaseDate, passType.validityDays)

  const userPass = {
    id: createId("upass"),
    userId: user.id,
    passTypeId: passType.id,
    passTypeName: passType.name,
    passCode: createPassCode(),
    purchaseDate: purchaseDate.toISOString(),
    expiryDate: expiryDate.toISOString(),
    status: "ACTIVE" as const,
    transportModes: passType.transportModes,
    maxTripsPerDay: passType.maxTripsPerDay,
  }

  mockStore.userPasses.push(userPass)

  const response = purchasePassResponseSchema.parse({
    pass: userPass,
  })

  return mockDelay(response)
}

export async function getMyPasses(): Promise<MyPassesResponse> {
  if (!appEnv.useMockApi) {
    const session = getStoredAuthSession()
    if (!session?.user?.id) {
      throw new ApiError("Please login to continue.", 401)
    }

    const response = await apiClient.get<{
      passes: Array<{
        id: string
        user_id: string
        pass_type_id: number
        pass_type_name: string
        pass_code: string
        purchase_date: string
        expiry_date: string
        status: string
        transport_modes: string[]
        max_trips_per_day: number | null
      }>
    }>("/api/passes/my-passes", {
      query: { user_id: session.user.id },
    })

    const passes = response.passes.map((entry) => ({
      id: entry.id,
      userId: entry.user_id,
      passTypeId: String(entry.pass_type_id),
      passTypeName: entry.pass_type_name,
      passCode: entry.pass_code,
      purchaseDate: entry.purchase_date,
      expiryDate: entry.expiry_date,
      status: entry.status?.toUpperCase() === "EXPIRED" ? "EXPIRED" : "ACTIVE",
      transportModes: entry.transport_modes as MyPassesResponse["passes"][number]["transportModes"],
      maxTripsPerDay: entry.max_trips_per_day,
    }))

    return myPassesResponseSchema.parse({ passes })
  }

  syncPassStatuses()
  const user = requireMockUserToken()

  const passes = mockStore.userPasses
    .filter((entry) => entry.userId === user.id)
    .sort(
      (left, right) =>
        new Date(right.purchaseDate).getTime() - new Date(left.purchaseDate).getTime()
    )

  const response = myPassesResponseSchema.parse({ passes })
  return mockDelay(response)
}

