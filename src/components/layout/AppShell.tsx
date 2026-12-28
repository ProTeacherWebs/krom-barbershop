"use client";

import { usePathname } from "next/navigation";
import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";
import { CustomCursor } from "@/components/ui/CustomCursor";

interface AppShellProps {
  children: React.ReactNode;
  navbar: React.ReactNode;
  footer: React.ReactNode;
}

export function AppShell({ children, navbar, footer }: AppShellProps) {
  const pathname = usePathname();
  const isWorkspaceRoute =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/barber") ||
    pathname.startsWith("/tg");

  if (isWorkspaceRoute) {
    return <>{children}</>;
  }

  return (
    <SmoothScrollProvider>
      <div className="grain-overlay" aria-hidden="true" />
      <CustomCursor />
      {navbar}
      <main className="relative">{children}</main>
      {footer}
    </SmoothScrollProvider>
  );
}
