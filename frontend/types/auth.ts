export type UserRole = "COMMUTER" | "VALIDATOR" | "ADMIN"

export interface User {
  id: string
  name: string
  role: UserRole
  email?: string
  mobile?: string
  createdAt?: string
}

export interface LoginInput {
  mobile: string
  password: string
}

export interface RegisterInput {
  name: string
  email: string
  mobile: string
  password: string
  role: UserRole
}

export interface AuthSession {
  token: string
  user: User
}

