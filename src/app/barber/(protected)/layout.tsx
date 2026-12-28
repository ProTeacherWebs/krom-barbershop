import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { BarberShell } from "@/components/barber/BarberShell";

export default async function BarberProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session || (session.role !== "BARBER" && session.role !== "ADMIN")) {
    redirect("/barber/login");
  }

  let barberInfo: {
    name: string;
    grade: string;
    slug: string | null;
    photoUrl: string | null;
  } = {
    name: session.name,
    grade: session.role === "ADMIN" ? "Просмотр администратора" : "Мастер KROM",
    slug: null,
    photoUrl: null,
  };

  if (process.env.DATABASE_URL) {
    try {
      const target = session.barberId
        ? await prisma.barber.findUnique({
            where: { id: session.barberId },
            select: { name: true, grade: true, slug: true, photoUrl: true },
          })
        : await prisma.barber.findFirst({
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { name: true, grade: true, slug: true, photoUrl: true },
          });
      if (target) {
        barberInfo = target;
      }
    } catch {
      // Keep fallback label if database is unreachable
    }
  }

  return (
    <BarberShell session={session} barber={barberInfo}>
      {children}
    </BarberShell>
  );
}
