import { AUTH_STORAGE_KEY } from "@/lib/constants"
import { authSessionSchema } from "@/schemas/auth"
import type { AuthSession } from "@/types/auth"

export function getStoredAuthSession(): AuthSession | null {
  if (typeof window === "undefined") {
    return null
  }

  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
  if (!raw) {
    return null
  }

  try {
    return authSessionSchema.parse(JSON.parse(raw))
  } catch {
    return null
  }
}
