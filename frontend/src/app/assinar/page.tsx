"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";

/**
 * Link curto para o salão assinar pelo site (Pix, boleto ou cartão, sem a taxa da loja): /assinar.
 * Quem já entrou vai direto para Meu plano; quem não entrou passa pelo login e volta para lá.
 */
export default function SubscribeShortcut() {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (user && (user.role === "OWNER" || user.role === "STAFF")) router.replace("/painel/assinatura");
    else router.replace("/login?next=/painel/assinatura");
  }, [ready, user, router]);

  return <p className="p-8 text-center text-zinc-500">Abrindo a assinatura...</p>;
}
