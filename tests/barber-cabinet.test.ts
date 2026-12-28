import { describe, expect, it } from "vitest";
import { AuthError } from "@/lib/auth";
import {
  MAX_PORTFOLIO_FILE_BYTES,
  resolveBarberIdForSession,
  validatePortfolioUpload,
} from "@/lib/barber-auth";

describe("barber session isolation", () => {
  it("always pins BARBER role to session.barberId and ignores requestedBarberId", () => {
    const resolved = resolveBarberIdForSession(
      {
        userId: "u1",
        email: "artem@krombarber.uz",
        role: "BARBER",
        name: "Артём Волков",
        barberId: "barber-artem",
      },
      "barber-other"
    );
    expect(resolved).toBe("barber-artem");
  });

  it("throws 403 when BARBER session has no linked barberId", () => {
    expect(() =>
      resolveBarberIdForSession({
        userId: "u2",
        email: "orphan@krombarber.uz",
        role: "BARBER",
        name: "Без профиля",
        barberId: null,
      })
    ).toThrowError(AuthError);
  });

  it("allows ADMIN to inspect a requested barberId", () => {
    const resolved = resolveBarberIdForSession(
      {
        userId: "u-admin",
        email: "admin@krombarber.uz",
        role: "ADMIN",
        name: "Admin",
        barberId: null,
      },
      "barber-marat"
    );
    expect(resolved).toBe("barber-marat");
  });
});

describe("portfolio upload validation", () => {
  it("accepts JPEG, PNG, and WebP files under 5 MB", () => {
    expect(
      validatePortfolioUpload({
        type: "image/jpeg",
        size: 1024 * 500,
        name: "fade.jpg",
      })
    ).toEqual({ ok: true, ext: ".jpg" });

    expect(
      validatePortfolioUpload({
        type: "image/png",
        size: 1024 * 100,
        name: "crop.png",
      })
    ).toEqual({ ok: true, ext: ".png" });

    expect(
      validatePortfolioUpload({
        type: "image/webp",
        size: 1024 * 200,
        name: "beard.webp",
      })
    ).toEqual({ ok: true, ext: ".webp" });
  });

  it("rejects unsupported MIME types and oversized files", () => {
    const svg = validatePortfolioUpload({
      type: "image/svg+xml",
      size: 1024,
      name: "evil.svg",
    });
    expect(svg.ok).toBe(false);

    const pdf = validatePortfolioUpload({
      type: "application/pdf",
      size: 1024,
      name: "doc.pdf",
    });
    expect(pdf.ok).toBe(false);

    const empty = validatePortfolioUpload({
      type: "image/jpeg",
      size: 0,
      name: "empty.jpg",
    });
    expect(empty.ok).toBe(false);

    const huge = validatePortfolioUpload({
      type: "image/jpeg",
      size: MAX_PORTFOLIO_FILE_BYTES + 1,
      name: "huge.jpg",
    });
    expect(huge.ok).toBe(false);
  });
});
