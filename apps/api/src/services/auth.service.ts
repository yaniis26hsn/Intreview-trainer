import argon2 from "argon2"
import { SignJWT, jwtVerify } from "jose"
import { prisma } from "../lib/prisma.ts"
import { AppError } from "../middleware/error.middleware.ts"
import { env } from "../config/env.ts"
import { randomUUID } from "node:crypto"

const ACCESS_TOKEN_SECRET = new TextEncoder().encode(env.JWT_SECRET)
const REFRESH_TOKEN_SECRET = new TextEncoder().encode(env.JWT_SECRET)

export interface TokenPair {
  accessToken: string
  refreshToken: string
}

export interface TokenPayload {
  sub: string
  email: string
  jti: string
}

export const authService = {
  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    })
  },

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password)
    } catch {
      return false
    }
  },

  async generateTokenPair(userId: string, email: string): Promise<TokenPair> {
    const jti = randomUUID()

    const accessToken = await new SignJWT({ sub: userId, email, jti })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(env.JWT_ACCESS_TTL)
      .sign(ACCESS_TOKEN_SECRET)

    const refreshToken = await new SignJWT({ sub: userId, jti })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(env.JWT_REFRESH_TTL)
      .sign(REFRESH_TOKEN_SECRET)

    return { accessToken, refreshToken }
  },

  async verifyAccessToken(token: string): Promise<TokenPayload> {
    const { payload } = await jwtVerify(token, ACCESS_TOKEN_SECRET)
    return payload as unknown as TokenPayload
  },

  async verifyRefreshToken(token: string): Promise<TokenPayload> {
    const { payload } = await jwtVerify(token, REFRESH_TOKEN_SECRET)
    return payload as unknown as TokenPayload
  },

  async register(email: string, name: string, password: string, guestToken?: string) {
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw new AppError("CONFLICT", "Email already registered", 409)
    }

    const passwordHash = await this.hashPassword(password)
    const user = await prisma.user.create({
      data: { email, name, passwordHash },
    })

    // Claim guest interviews
    if (guestToken) {
      await this.claimGuestInterviews(user.id, guestToken)
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      guestToken,
    }
  },

  async login(email: string, password: string, guestToken?: string) {
    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password", 401)
    }

    const valid = await this.verifyPassword(password, user.passwordHash)
    if (!valid) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password", 401)
    }

    const { accessToken, refreshToken } = await this.generateTokenPair(
      user.id,
      user.email
    )

    // Claim guest interviews
    if (guestToken) {
      await this.claimGuestInterviews(user.id, guestToken)
    }

    const refreshTokenHash = await this.hashPassword(refreshToken)
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refreshTokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    })

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      accessToken,
      refreshToken,
      guestToken,
    }
  },

  async claimGuestInterviews(userId: string, guestToken: string) {
    await prisma.interview.updateMany({
      where: {
        guestToken,
        userId: null,
      },
      data: {
        userId,
        guestToken: null,
      },
    })
  },

  async refresh(refreshToken: string) {
    let payload: TokenPayload
    try {
      payload = await this.verifyRefreshToken(refreshToken)
    } catch {
      throw new AppError("UNAUTHORIZED", "Invalid or expired refresh token", 401)
    }

    const stored = await prisma.refreshToken.findFirst({
      where: {
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    })

    if (!stored) {
      throw new AppError("UNAUTHORIZED", "Invalid or expired refresh token", 401)
    }

    const valid = await this.verifyPassword(refreshToken, stored.tokenHash)
    if (!valid) {
      // Token reuse detected - revoke all tokens for this user
      await prisma.refreshToken.updateMany({
        where: { userId: payload.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      throw new AppError("UNAUTHORIZED", "Token reuse detected", 401)
    }

    // Rotate: revoke old, issue new
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    })

    const { accessToken, refreshToken: newRefreshToken } =
      await this.generateTokenPair(payload.sub, payload.email)

    const newHash = await this.hashPassword(newRefreshToken)
    await prisma.refreshToken.create({
      data: {
        userId: payload.sub,
        tokenHash: newHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        replacedById: stored.id,
      },
    })

    return { accessToken, refreshToken: newRefreshToken }
  },

  async logout(userId: string) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
  },

  async getUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, createdAt: true },
    })
    if (!user) {
      throw new AppError("NOT_FOUND", "User not found", 404)
    }
    return user
  },

  async updateName(userId: string, name: string) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name },
      select: { id: true, email: true, name: true, createdAt: true },
    })
    return user
  },

  async updatePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    })
    if (!user) {
      throw new AppError("NOT_FOUND", "User not found", 404)
    }

    const valid = await this.verifyPassword(currentPassword, user.passwordHash)
    if (!valid) {
      throw new AppError("UNAUTHORIZED", "Current password is incorrect", 401)
    }

    const passwordHash = await this.hashPassword(newPassword)
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    })

    // Invalidate all other sessions: revoke every refresh token except the one
    // tied to the current access token is not directly knowable here, so we
    // revoke all refresh tokens to force re-login on all other devices.
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
  },

  async deleteAccount(userId: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    })
    if (!user) {
      throw new AppError("NOT_FOUND", "User not found", 404)
    }

    const valid = await this.verifyPassword(password, user.passwordHash)
    if (!valid) {
      throw new AppError("UNAUTHORIZED", "Password is incorrect", 401)
    }

    // Cascade deletes interviews, answers, evaluations, refreshTokens,
    // providerConfigs, cvFiles, usageEvents via onDelete: Cascade / SetNull.
    await prisma.user.delete({
      where: { id: userId },
    })
  },
}
