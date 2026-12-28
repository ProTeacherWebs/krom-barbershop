import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "krom_session";

export type SessionRole = "ADMIN" | "BARBER";

export interface SessionPayload {
  userId: string;
  email: string;
  role: SessionRole;
  name: string;
  barberId: string | null;
}

const DEFAULT_DEV_SECRET = "krom-dev-secret-change-me-in-production-32bytes";

function getJwtSecret(): Uint8Array {
  const raw = process.env.JWT_SECRET?.trim() || DEFAULT_DEV_SECRET;
  return new TextEncoder().encode(raw);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    name: payload.name,
    barberId: payload.barberId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "BARBER") ||
      (payload.barberId !== null && typeof payload.barberId !== "string")
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
      name: payload.name,
      barberId: payload.barberId,
    };
  } catch {
    return null;
  }
}
