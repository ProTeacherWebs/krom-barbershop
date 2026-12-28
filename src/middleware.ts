import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth-edge";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  // Admin login page
  if (pathname === "/admin/login") {
    if (session?.role === "ADMIN") {
      return NextResponse.redirect(new URL("/admin", req.url));
    }
    return NextResponse.next();
  }

  // Admin API routes
  if (pathname.startsWith("/api/admin")) {
    if (!session) {
      return NextResponse.json(
        { error: "Требуется авторизация" },
        { status: 401 }
      );
    }
    if (session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Недостаточно прав" },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // Admin UI routes
  if (pathname.startsWith("/admin")) {
    if (!session || session.role !== "ADMIN") {
      const loginUrl = new URL("/admin/login", req.url);
      if (pathname !== "/admin") {
        loginUrl.searchParams.set("next", pathname);
      }
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // Barber login page
  if (pathname === "/barber/login") {
    if (session && (session.role === "BARBER" || session.role === "ADMIN")) {
      return NextResponse.redirect(new URL("/barber", req.url));
    }
    return NextResponse.next();
  }

  // Barber API routes
  if (pathname.startsWith("/api/barber")) {
    if (!session) {
      return NextResponse.json(
        { error: "Требуется авторизация" },
        { status: 401 }
      );
    }
    if (session.role !== "BARBER" && session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Недостаточно прав" },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // Barber UI routes
  if (pathname.startsWith("/barber")) {
    if (!session || (session.role !== "BARBER" && session.role !== "ADMIN")) {
      return NextResponse.redirect(new URL("/barber/login", req.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/barber/:path*",
    "/api/barber/:path*",
  ],
};
