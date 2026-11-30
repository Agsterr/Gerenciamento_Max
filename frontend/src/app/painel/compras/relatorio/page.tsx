"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { ShopReportView } from "@/components/ShopReportView";

/** Relatório do salão com os vendedores: compras para o salão, vendas às clientes, comissão e quanto deve a cada um. */
export default function SalonShopReportPage() {
  return (
    <>
      <PageHeader title="Relatório das compras e vendas">
        <Link href="/painel/compras" className="rounded-xl bg-white px-4 py-2 font-bold text-brand-ink ring-1 ring-[#F1E3EB] print:hidden">
          Voltar
        </Link>
      </PageHeader>
      <ShopReportView who="salon" />
    </>
  );
}
