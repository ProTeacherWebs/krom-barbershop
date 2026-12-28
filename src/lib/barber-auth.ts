import { prisma } from "@/lib/prisma";
import { AuthError, requireBarber, type SessionPayload } from "@/lib/auth";

export const ALLOWED_PORTFOLIO_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const MAX_PORTFOLIO_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Resolves the effective barberId for a session.
 * BARBER users are strictly pinned to their own session.barberId and can never
 * override it with a request parameter.
 */
export function resolveBarberIdForSession(
  session: SessionPayload,
  requestedBarberId?: string | null
): string {
  if (session.role === "BARBER") {
    if (!session.barberId) {
      throw new AuthError(403, "Профиль мастера не привязан к учётной записи");
    }
    return session.barberId;
  }

  return requestedBarberId?.trim() || session.barberId || "";
}

export async function requireBarberContext(
  requestedBarberId?: string | null
): Promise<{ session: SessionPayload; barberId: string }> {
  const session = await requireBarber();
  const resolved = resolveBarberIdForSession(session, requestedBarberId);
  if (resolved) {
    return { session, barberId: resolved };
  }

  // ADMIN without a linked barberId falls back to the first barber profile
  const firstBarber = await prisma.barber.findFirst({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true },
  });

  if (!firstBarber) {
    throw new AuthError(403, "В системе нет профилей мастеров");
  }

  return { session, barberId: firstBarber.id };
}

export function validatePortfolioUpload(file: {
  type: string;
  size: number;
  name: string;
}): { ok: true; ext: string } | { ok: false; error: string } {
  const ext = ALLOWED_PORTFOLIO_MIME[file.type.toLowerCase()];
  if (!ext) {
    return {
      ok: false,
      error: "Допустимые форматы изображений: JPEG, PNG или WebP.",
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: "Файл пуст." };
  }
  if (file.size > MAX_PORTFOLIO_FILE_BYTES) {
    return {
      ok: false,
      error: "Размер файла не должен превышать 5 МБ.",
    };
  }
  return { ok: true, ext };
}
