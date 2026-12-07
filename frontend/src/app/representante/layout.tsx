"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppBar, UserMenu } from "@/components/AppBar";
import { GuideButton } from "@/components/guide/Help";
import { useAuth } from "@/lib/auth";

const NAV = [
  { href: "/representante", label: "Início", icon: "home" },
  { href: "/representante/divulgar", label: "Divulgar", icon: "share" },
  { href: "/representante/saloes", label: "Salões", icon: "scissors" },
  { href: "/representante/ganhos", label: "Ganhos", icon: "wallet" },
  { href: "/representante/loja", label: "Loja", icon: "store" },
];

/** Área do representante: menu no alto (Início, Divulgar, Salões, Ganhos, Loja) e a conta no canto. */
export default function RepresentativeLayout({ children }: { children: React.ReactNode }) {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace("/login");
    else if (ready && user && user.role !== "REPRESENTATIVE") router.replace(user.role === "PLATFORM_ADMIN" ? "/plataforma" : "/painel");
  }, [ready, user, router]);

  if (!user || user.role !== "REPRESENTATIVE") return <p className="p-8 text-center text-zinc-500">Carregando...</p>;

  const items = NAV.map((n) => ({
    id: n.href,
    label: n.label,
    icon: n.icon,
    href: n.href,
    active: n.href === "/representante" ? pathname === n.href : pathname.startsWith(n.href),
  }));

  return (
    <div className="min-h-screen bg-[#FFF7FA]">
      <AppBar
        area="Representante"
        homeHref="/representante"
        items={items}
        account={
          <div className="flex items-center gap-1">
            <GuideButton user={user} />
            <UserMenu
              name={user.name}
              email={user.email}
              subtitle="Representante"
              links={[
                { label: "Meus ganhos e Pix", href: "/representante/ganhos", icon: "wallet" },
                { label: "Tutorial do app", href: "/aprenda", icon: "sparkles" },
              ]}
              onSignOut={() => {
                signOut();
                router.push("/login");
              }}
            />
          </div>
        }
      />
      <main className="mx-auto w-full max-w-5xl space-y-5 p-4 md:p-8">{children}</main>
    </div>
  );
}
