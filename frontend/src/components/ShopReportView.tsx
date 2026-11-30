"use client";

import { useState } from "react";
import { Button, Card, Empty, ErrorMessage, Field, Select, Stat } from "@/components/ui";
import { formatCents, formatDate } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { MonthlyChart, TopProductsChart, type MonthPoint } from "@/components/ShopCharts";


type ReportRow = {
  salonId: number | null;
  salonName: string;
  ownOrders: number;
  ownTotalCents: number;
  customerOrders: number;
  customerTotalCents: number;
  commissionCents: number;
  commissionCashCents: number;
  commissionDiscountCents: number;
  commissionRetainedCents: number;
  commissionOpenCents: number;
  receivedCents: number;
  discountedCents: number;
  owedNowCents: number;
};
type ShopReport = { from: string; to: string; totals: ReportRow; salons: ReportRow[]; products: { name: string; quantity: number; totalCents: number }[] };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Período pronto: este mês, mês passado ou os últimos 90 dias. */
function period(kind: string): [string, string] {
  const now = new Date();
  if (kind === "last") return [iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), iso(new Date(now.getFullYear(), now.getMonth(), 0))];
  if (kind === "90") return [iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 89)), iso(now)];
  return [iso(new Date(now.getFullYear(), now.getMonth(), 1)), iso(now)];
}

const TEXT = {
  rep: {
    endpoint: "/api/representative/shop/report",
    ownSeries: "Compras dos salões",
    own: "Consumo dos salões",
    received: "Recebido",
    discounted: "Abatido de comissões",
    discountedHint: "descontado das dívidas",
    commission: "Comissões dos salões",
    open: "Comissão a acertar",
    openHint: "ainda não paga",
    owed: "Salões devem hoje",
    byWho: "Por salão",
    rowOwed: "Deve hoje",
    rowOwn: "Consumo",
    rowReceived: "Recebido",
    rowCommission: "Comissão do salão",
    first: "Salão",
    file: "relatorio-loja",
  },
  salon: {
    endpoint: "/api/shop/report",
    ownSeries: "Compras do salão",
    own: "Compras para o salão",
    received: "Pago aos vendedores",
    discounted: "Abatido com comissões",
    discountedHint: "comissão que virou desconto",
    commission: "Sua comissão",
    open: "Comissão a receber",
    openHint: "vendas entregues e não acertadas",
    owed: "Você deve hoje",
    byWho: "Por vendedor",
    rowOwed: "Você deve",
    rowOwn: "Compras",
    rowReceived: "Pago",
    rowCommission: "Sua comissão",
    first: "Vendedor",
    file: "relatorio-compras",
  },
} as const;

/**
 * Relatório da loja no período. Para o representante: o que foi para os salões, vendas às clientes, comissões,
 * recebimentos e o saldo de cada salão. Para o salão: o mesmo, por vendedor.
 */
export function ShopReportView({ who }: { who: "rep" | "salon" }) {
  const T = TEXT[who];
  const [kind, setKind] = useState("month");
  const [range, setRange] = useState<[string, string]>(period("month"));
  const { data: r, error } = useApi<ShopReport>(`${T.endpoint}?from=${range[0]}&to=${range[1]}`);
  const { data: months } = useApi<MonthPoint[]>(`${T.endpoint}/monthly?months=6`);

  function csv() {
    if (!r) return;
    const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    const head = [T.first, "Pedidos de consumo", "Valor consumo", "Vendas às clientes", "Valor vendas", "Comissão do salão",
      "Comissão em dinheiro", "Comissão abatida", "Comissão retida pelo salão", "Comissão em aberto", T.rowReceived, "Abatido", T.rowOwed];
    const line = (x: ReportRow) => [x.salonName, x.ownOrders, money(x.ownTotalCents), x.customerOrders, money(x.customerTotalCents),
      money(x.commissionCents), money(x.commissionCashCents), money(x.commissionDiscountCents), money(x.commissionRetainedCents),
      money(x.commissionOpenCents), money(x.receivedCents), money(x.discountedCents), money(x.owedNowCents)];
    const rows = [head, ...r.salons.map(line), line(r.totals)].map((c) => c.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"));
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${T.file}-${r.from}-a-${r.to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-4">
      <Card className="print:hidden">
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label="Período"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              if (e.target.value !== "custom") setRange(period(e.target.value));
            }}
          >
            <option value="month">Este mês</option>
            <option value="last">Mês passado</option>
            <option value="90">Últimos 90 dias</option>
            <option value="custom">Escolher datas</option>
          </Select>
          {kind === "custom" && (
            <>
              <Field label="De" type="date" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} />
              <Field label="Até" type="date" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} />
            </>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              Imprimir
            </Button>
            <Button onClick={csv} disabled={!r}>
              Baixar planilha
            </Button>
          </div>
        </div>
      </Card>
      <ErrorMessage message={error} />
      {r && (
        <>
          <p className="text-sm font-semibold text-zinc-600">
            {formatDate(r.from)} a {formatDate(r.to)}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={T.own} value={formatCents(r.totals.ownTotalCents)} hint={`${r.totals.ownOrders} pedido(s)`} />
            <Stat label="Vendas às clientes" value={formatCents(r.totals.customerTotalCents)} hint={`${r.totals.customerOrders} pedido(s)`} />
            <Stat label={T.received} value={formatCents(r.totals.receivedCents)} hint="baixas no período" />
            <Stat label={T.discounted} value={formatCents(r.totals.discountedCents)} hint={T.discountedHint} />
            <Stat label={T.commission} value={formatCents(r.totals.commissionCents)} hint="das vendas às clientes" />
            <Stat label={T.open} value={formatCents(r.totals.commissionOpenCents)} hint={T.openHint} />
            <Stat label={T.owed} value={formatCents(r.totals.owedNowCents)} hint="saldo atual, todos os períodos" />
          </div>

          {months && months.some((m) => m.ownCents + m.customerCents > 0) && (
            <Card>
              <h2 className="text-lg font-extrabold text-brand-ink">Vendas por mês</h2>
              <p className="mb-2 text-sm text-zinc-500">Últimos 6 meses, sem os pedidos cancelados.</p>
              <MonthlyChart data={months} labels={[T.ownSeries, "Vendas às clientes"]} />
            </Card>
          )}

          <Card>
            <h2 className="mb-2 text-lg font-extrabold text-brand-ink">{T.byWho}</h2>
            {r.salons.length === 0 ? (
              <Empty>Nenhum movimento no período.</Empty>
            ) : (
              <div className="divide-y divide-zinc-100">
                {r.salons.map((x) => (
                  <div key={x.salonId ?? x.salonName} className="py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-base font-extrabold text-brand-ink">{x.salonName}</p>
                      <p className={x.owedNowCents > 0 ? "font-extrabold text-brand-rose" : "text-zinc-500"}>
                        {T.rowOwed}: {formatCents(x.owedNowCents)}
                      </p>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-zinc-600 sm:grid-cols-3">
                      <span>
                        {T.rowOwn}: <b className="text-zinc-800">{formatCents(x.ownTotalCents)}</b> ({x.ownOrders})
                      </span>
                      <span>
                        Vendas às clientes: <b className="text-zinc-800">{formatCents(x.customerTotalCents)}</b> ({x.customerOrders})
                      </span>
                      <span>
                        {T.rowReceived}: <b className="text-emerald-700">{formatCents(x.receivedCents)}</b>
                      </span>
                      <span>
                        {T.rowCommission}: <b className="text-zinc-800">{formatCents(x.commissionCents)}</b>
                      </span>
                      {x.commissionCashCents > 0 && <span>· em dinheiro: {formatCents(x.commissionCashCents)}</span>}
                      {x.commissionDiscountCents > 0 && <span>· abatida: {formatCents(x.commissionDiscountCents)}</span>}
                      {x.commissionRetainedCents > 0 && <span>· retida no salão: {formatCents(x.commissionRetainedCents)}</span>}
                      {x.commissionOpenCents > 0 && <span className="font-semibold text-amber-700">· a acertar: {formatCents(x.commissionOpenCents)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {r.products.length > 0 && (
            <Card>
              <h2 className="text-lg font-extrabold text-brand-ink">Produtos mais vendidos</h2>
              <p className="mb-3 text-sm text-zinc-500">No período escolhido, pelo valor.</p>
              <TopProductsChart products={r.products} />
              {r.products.length > 6 && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-brand-muted">Ver todos ({r.products.length})</summary>
                  <ul className="mt-2 divide-y divide-zinc-100">
                    {r.products.map((p) => (
                      <li key={p.name} className="flex justify-between gap-3 py-1.5">
                        <span>
                          <b>{p.quantity}</b> × {p.name}
                        </span>
                        <span className="font-semibold">{formatCents(p.totalCents)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
