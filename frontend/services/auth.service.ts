import { ApiError, apiClient } from "@/services/api-client"
import {
  buildMockToken,
  createId,
  mockDelay,
  mockStore,
  toPublicUser,
} from "@/services/mock-store"
import { appEnv } from "@/lib/env"
import {
  authResponseSchema,
  loginInputSchema,
  registerInputSchema,
} from "@/schemas/auth"
import type { AuthSession, LoginInput, RegisterInput } from "@/types/auth"

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function toApiRole(role: RegisterInput["role"]) {
  if (role === "ADMIN") {
    return "Admin"
  }
  if (role === "VALIDATOR") {
    return "Validator"
  }
  return "Commuter"
}

function fromApiRole(role: string | null | undefined) {
  if (!role) {
    return "COMMUTER" as const
  }
  const normalized = role.toLowerCase()
  if (normalized === "admin") {
    return "ADMIN" as const
  }
  if (normalized === "validator") {
    return "VALIDATOR" as const
  }
  return "COMMUTER" as const
}

export async function loginUser(input: LoginInput): Promise<AuthSession> {
  const payload = loginInputSchema.parse(input)

  if (!appEnv.useMockApi) {
    const response = await apiClient.post<
      {
        token: string
        user: { id: string; name: string; role: string }
      },
      { mobile: string; password: string }
    >("/api/auth/login", payload)

    const session = authResponseSchema.parse({
      token: response.token,
      user: {
        id: response.user.id,
        name: response.user.name,
        role: fromApiRole(response.user.role),
        mobile: payload.mobile,
      },
    })

    return session
  }

  const user = mockStore.users.find(
    (entry) =>
      entry.mobile === payload.mobile && entry.password === payload.password
  )

  if (!user) {
    throw new ApiError(
      "Invalid credentials. Try 9990001111 / password123.",
      401
    )
  }

  const session = authResponseSchema.parse({
    token: buildMockToken(user.id),
    user: toPublicUser(user),
  })

  return mockDelay(session)
}

export async function registerUser(input: RegisterInput): Promise<AuthSession> {
  const payload = registerInputSchema.parse(input)

  if (!appEnv.useMockApi) {
    await apiClient.post<
      { message: string; user: { id: string; name: string; role: string } },
      {
        name: string
        mobile: string
        email: string
        password: string
        role: string
      }
    >("/api/auth/register", {
      name: payload.name,
      mobile: payload.mobile,
      email: payload.email,
      password: payload.password,
      role: toApiRole(payload.role),
    })

    return loginUser({ mobile: payload.mobile, password: payload.password })
  }

  const emailExists = mockStore.users.some(
    (entry) => normalizeEmail(entry.email) === normalizeEmail(payload.email)
  )
  if (emailExists) {
    throw new ApiError("An account with this email already exists.", 409)
  }

  const mobileExists = mockStore.users.some(
    (entry) => entry.mobile === payload.mobile
  )
  if (mobileExists) {
    throw new ApiError("An account with this mobile already exists.", 409)
  }

  const user = {
    id: createId("user"),
    name: payload.name,
    email: normalizeEmail(payload.email),
    mobile: payload.mobile,
    password: payload.password,
    role: payload.role,
    createdAt: new Date().toISOString(),
  }

  mockStore.users.push(user)

  const session = authResponseSchema.parse({
    token: buildMockToken(user.id),
    user: toPublicUser(user),
  })

  return mockDelay(session)
}

