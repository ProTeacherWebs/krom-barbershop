import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  SESSION_COOKIE_NAME,
  type SessionPayload,
  type SessionRole,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth-edge";
import {
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
} from "@/lib/booking-service";

export {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
  type SessionRole,
};

export class AuthError extends Error {
  readonly status: 401 | 403;
  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAuth(
  allowedRoles?: SessionRole[]
): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new AuthError(401, "Требуется авторизация");
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new AuthError(403, "Недостаточно прав для выполнения действия");
  }
  return session;
}

export async function requireAdmin(): Promise<SessionPayload> {
  return requireAuth(["ADMIN"]);
}

export async function requireBarber(): Promise<SessionPayload> {
  return requireAuth(["BARBER", "ADMIN"]);
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof BookingConflictError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 409 }
    );
  }
  if (err instanceof BookingValidationError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 400 }
    );
  }
  if (err instanceof BookingNotFoundError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 404 }
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return NextResponse.json(
        { error: "Запись с таким уникальным значением уже существует" },
        { status: 409 }
      );
    }
    if (err.code === "P2003") {
      return NextResponse.json(
        {
          error:
            "Невозможно удалить: объект связан с существующими записями. Деактивируйте его вместо удаления.",
        },
        { status: 409 }
      );
    }
    if (err.code === "P2025") {
      return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
    }
  }

  console.error("API Error:", err);
  return NextResponse.json(
    { error: "Внутренняя ошибка сервера" },
    { status: 500 }
  );
}
