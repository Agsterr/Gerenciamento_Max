"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorMessage, PageHeader, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { formatCents, formatDate, formatDateTime, SHOP_STATUS, COMMISSION_METHOD, deliveryLabel, dueLabel, whatsappLink } from "@/lib/format";
import type { ShopAccount, ShopOrder } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const STEPS = ["PENDING", "PREPARING", "SHIPPED", "DELIVERED"] as const;

/** "Minhas compras": os pedidos do salão na loja do representante, com a situação de cada um e o que ainda falta pagar. */
export default function PurchasesPage() {
  const { data: orders, error, reload } = useApi<ShopOrder[]>("/api/shop/orders");
  const { data: sales } = useApi<ShopOrder[]>("/api/shop/customer-orders");
  const { data: accounts } = useApi<ShopAccount[]>("/api/shop/accounts");
  const { data: balance, reload: reloadBalance } = useApi<{ owedCents: number; paidCents: number; vendors: { vendorId: number; vendorName: string; owedCents: number; paidCents: number }[] }>("/api/shop/balance");
  const [vendor, setVendor] = useState<number | null>(null);
  const [msg, setMsg] = useState<string>();

  async function act(fn: () => Promise<unknown>) {
    setMsg(undefined);
    try {
      await fn();
      reload();
      reloadBalance();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Minhas compras">
        <div className="flex flex-wrap gap-2">
          <Link href="/painel/compras/relatorio" className="rounded-xl bg-white px-4 py-2 font-bold text-brand-ink ring-1 ring-[#F1E3EB]">
            Relatório
          </Link>
          <Link href="/painel/loja" className="bg-brand shadow-glow rounded-xl px-4 py-2 font-bold text-white">
            Ir para a loja
          </Link>
        </div>
      </PageHeader>
      {accounts && accounts.length > 0 && (
        <Card className="mb-4">
          <h2 className="text-lg font-extrabold text-brand-ink">Acerto com cada vendedor</h2>
          <p className="mb-2 text-sm text-zinc-600">O que você deve, a comissão que o vendedor te deve e quanto fica para acertar.</p>
          <div className="divide-y divide-zinc-100">
            {accounts.map((a) => (
              <div key={a.salonId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <p className="font-extrabold text-brand-ink">{a.salonName}</p>
                  <p className="text-zinc-600">
                    Você deve {formatCents(a.owesYouCents)}
                    {a.youOweCents > 0 && <> · comissão a receber {formatCents(a.youOweCents)}</>}
                  </p>
                  {(a.overdueCents > 0 || a.nextDue) && (
                    <p className={`font-bold ${a.overdueCents > 0 ? "text-rose-700" : "text-sky-800"}`}>
                      {a.overdueCents > 0 ? `Vencido: ${formatCents(a.overdueCents)}` : `Próximo pagamento: ${formatDate(a.nextDue!)}`}
                    </p>
                  )}
                  {a.phone && (
                    <a
                      href={whatsappLink(a.phone, `Olá, ${a.salonName}! Sobre o acerto da loja do Salão Max.`)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                    >
                      Falar com {a.salonName} no WhatsApp
                    </a>
                  )}
                </div>
                <p
                  className={`rounded-xl px-3 py-1.5 font-extrabold ${
                    a.netCents > 0 ? "bg-rose-50 text-brand-rose" : a.netCents < 0 ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {a.netCents > 0 ? `Você paga ${formatCents(a.netCents)}` : a.netCents < 0 ? `Você recebe ${formatCents(-a.netCents)}` : "Tudo certo"}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
      {balance && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <Stat label="Falta pagar" value={formatCents(balance.owedCents)} hint="pedidos não cancelados menos o que já foi pago" />
          <Stat label="Já pago" value={formatCents(balance.paidCents)} />
        </div>
      )}
      {balance && balance.vendors.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            onClick={() => setVendor(null)}
            className={`rounded-xl px-3 py-1.5 text-sm font-extrabold ${vendor === null ? "bg-night text-white" : "bg-white text-brand-ink ring-1 ring-zinc-200"}`}
          >
            Todos os vendedores
          </button>
          {balance.vendors.map((v) => (
            <button
              key={v.vendorId}
              onClick={() => setVendor(v.vendorId)}
              className={`rounded-xl px-3 py-1.5 text-sm font-extrabold ${vendor === v.vendorId ? "bg-night text-white" : "bg-white text-brand-ink ring-1 ring-zinc-200"}`}
            >
              {v.vendorName} · deve {formatCents(v.owedCents)}
            </button>
          ))}
        </div>
      )}
      <ErrorMessage message={error ?? msg} />
      {orders && orders.length === 0 && <Empty>Você ainda não fez pedidos. Abra a loja e escolha o que precisa.</Empty>}
      <div className="space-y-3">
        {orders?.filter((o) => vendor === null || o.vendorId === vendor).map((o) => {
          const [label, color] = SHOP_STATUS[o.status];
          const step = STEPS.indexOf(o.status as (typeof STEPS)[number]);
          return (
            <Card key={o.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-brand-ink">
                    Pedido #{o.id} · <span className="text-brand-rose">{o.vendorName}</span>
                  </p>
                  <p className="text-sm text-zinc-500">{formatDateTime(o.createdAt)}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge className={color}>{label}</Badge>
                  {deliveryLabel(o.deliveryDate, o.status) && (
                    <Badge className={deliveryLabel(o.deliveryDate, o.status)!.tone}>{deliveryLabel(o.deliveryDate, o.status)!.text}</Badge>
                  )}
                  {o.status !== "CANCELED" && dueLabel(o.dueDate, o.balanceCents) && (
                    <Badge className={dueLabel(o.dueDate, o.balanceCents)!.tone}>{dueLabel(o.dueDate, o.balanceCents)!.text}</Badge>
                  )}
                </div>
              </div>
              {o.status !== "CANCELED" && (
                <ol className="mt-3 flex items-start gap-1 text-xs font-semibold">
                  {STEPS.map((s, i) => (
                    <li key={s} className="flex flex-1 flex-col items-center gap-1 text-center">
                      <span className={`h-1.5 w-full rounded-full ${i <= step ? "bg-brand" : "bg-zinc-200"}`} />
                      <span className={i <= step ? "text-brand-ink" : "text-zinc-400"}>{SHOP_STATUS[s][0]}</span>
                    </li>
                  ))}
                </ol>
              )}
              <ul className="mt-3 divide-y divide-zinc-100 text-sm">
                {o.items.map((i, idx) => (
                  <li key={idx} className="flex justify-between gap-3 py-1.5">
                    <span>
                      {i.quantity} × {i.name}
                    </span>
                    <span className="shrink-0 font-semibold">{formatCents(i.quantity * i.unitCents)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <p className="text-zinc-500">Total</p>
                  <p className="font-extrabold">{formatCents(o.totalCents)}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Pago</p>
                  <p className="font-extrabold text-emerald-700">{formatCents(o.paidCents)}</p>
                </div>
                <div>
                  <p className="text-zinc-500">Falta pagar</p>
                  <p className="font-extrabold text-brand-rose">{o.status === "CANCELED" ? "—" : formatCents(o.balanceCents)}</p>
                </div>
              </div>
              {o.status === "SHIPPED" && <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">O representante enviou. Quando receber, confirme.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {o.status === "SHIPPED" && (
                  <Button size="sm" onClick={() => act(() => api.post(`/api/shop/orders/${o.id}/received`))}>
                    Confirmar recebimento
                  </Button>
                )}
                {o.status === "PENDING" && (
                  <Button size="sm" variant="danger" onClick={() => confirm(`Cancelar o pedido #${o.id}?`) && act(() => api.post(`/api/shop/orders/${o.id}/cancel`))}>
                    Cancelar pedido
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {sales && sales.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-extrabold text-brand-ink">Vendas para minhas clientes</h2>
          <p className="mb-3 text-sm text-zinc-600">
            Pedidos que suas clientes fizeram pela sua página. O representante entrega direto à cliente (e acerta a sua comissão em
            dinheiro ou abatendo do que você deve) ou deixa no salão (você cobra a cliente, fica com a comissão e repassa o resto).
          </p>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <Stat
              label="Comissão a receber"
              value={formatCents(sales.filter((o) => o.delivery === "DIRECT" && o.status === "DELIVERED" && !o.commissionSettled).reduce((t, o) => t + o.commissionCents, 0))}
              hint="vendas entregues direto às clientes"
            />
            <Stat label="Comissão já recebida" value={formatCents(sales.filter((o) => o.commissionSettled).reduce((t, o) => t + o.commissionCents, 0))} />
          </div>
          <div className="space-y-3">
            {sales.map((o) => {
              const [label, color] = SHOP_STATUS[o.status];
              return (
                <Card key={o.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-brand-ink">
                        {o.contactName} · {formatCents(o.totalCents)}
                      </p>
                      <p className="text-xs font-bold uppercase tracking-wide text-brand-muted">Entrega: {o.vendorName}</p>
                      <p className="text-sm text-zinc-500">{formatDateTime(o.createdAt)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge className={color}>{label}</Badge>
                      {deliveryLabel(o.deliveryDate, o.status) && (
                        <Badge className={deliveryLabel(o.deliveryDate, o.status)!.tone}>{deliveryLabel(o.deliveryDate, o.status)!.text}</Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-zinc-700">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
                  {o.delivery === "SALON" ? (
                    <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                      <b>Entrega no salão.</b> Cobre <b>{formatCents(o.totalCents)}</b> da cliente, fique com{" "}
                      <b className="text-emerald-700">{formatCents(o.commissionCents)}</b> e repasse <b>{formatCents(o.netCents)}</b> ao representante
                      {o.status !== "CANCELED" && o.balanceCents > 0 ? ` (falta ${formatCents(o.balanceCents)})` : o.status !== "CANCELED" ? " (já repassado)" : ""}.
                    </p>
                  ) : (
                    <p className="mt-2 text-sm">
                      Entrega direto à cliente · sua comissão: <b className="text-emerald-700">{formatCents(o.commissionCents)}</b>
                      {o.commissionMethod
                        ? ` · ${COMMISSION_METHOD[o.commissionMethod]}`
                        : o.status === "DELIVERED"
                          ? " · a receber"
                          : o.status === "CANCELED"
                            ? ""
                            : " · depois da entrega"}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
