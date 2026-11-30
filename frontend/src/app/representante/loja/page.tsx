"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { Badge, Button, Card, Empty, ErrorMessage, Field, Modal, Select, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ShopReportView } from "@/components/ShopReportView";
import { formatCents, formatDate, formatDateTime, parseCents, COMMISSION_METHOD, deliveryLabel, deliveryTerm, dueLabel, SHOP_CATEGORIES, SHOP_STATUS, SHOP_TAGS, whatsappLink } from "@/lib/format";
import type { ShopAccount, ShopCustomer, ShopOrder, ShopPlan, ShopProduct, ShopSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Loja do representante: produtos e equipamentos que ele oferece aos salões indicados e os pedidos deles. */
export default function RepShopPage() {
  const [tab, setTab] = useState<"orders" | "accounts" | "customers" | "products" | "report">("orders");
  useEffect(() => {
    // atalho do Início: /representante/loja?aba=acertos
    if (new URLSearchParams(window.location.search).get("aba") === "acertos") setTab("accounts");
  }, []);

  return (
    <>
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Loja</h1>
          <p className="mt-1 text-zinc-600">Seus produtos e os pedidos dos salões que você indicou.</p>
        </div>
        <PlanCard />
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["orders", "Pedidos"],
              ["accounts", "Acertos"],
              ["customers", "Clientes"],
              ["products", "Produtos"],
              ["report", "Relatório"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-xl px-3.5 py-2 text-sm font-bold ${tab === k ? "bg-brand text-white shadow-glow" : "bg-white text-brand-muted ring-1 ring-zinc-200"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "orders" ? <Orders /> : tab === "accounts" ? <Accounts /> : tab === "customers" ? <Customers /> : tab === "products" ? <Products /> : <ShopReportView who="rep" />}
    </>
  );
}

// ---------------------------------------------------------------- pedidos

const NEXT: Record<string, [string, string] | undefined> = {
  PENDING: ["PREPARING", "Aceitar e preparar"],
  PREPARING: ["SHIPPED", "Marcar como enviado"],
};

function Orders() {
  const { data: summary, reload: reloadSummary } = useApi<ShopSummary>("/api/representative/shop/summary");
  const [filter, setFilter] = useState("");
  const [when, setWhen] = useState<"" | "today" | "late">("");
  const { data: allOrders, error, reload } = useApi<ShopOrder[]>(`/api/representative/shop/orders${filter ? `?status=${filter}` : ""}`);
  const orders = allOrders?.filter((o) => !when || deliveryLabel(o.deliveryDate, o.status)?.when === when);
  const countWhen = (w: "today" | "late") => allOrders?.filter((o) => deliveryLabel(o.deliveryDate, o.status)?.when === w).length ?? 0;
  const [msg, setMsg] = useState<string>();
  const [paying, setPaying] = useState<ShopOrder>();
  const [discounting, setDiscounting] = useState<ShopOrder>();

  async function act(fn: () => Promise<unknown>) {
    setMsg(undefined);
    try {
      await fn();
      reload();
      reloadSummary();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  // entregas do mesmo bairro ficam juntas (o servidor já ordena por bairro)
  const groups: [string, ShopOrder[]][] = [];
  for (const o of orders ?? []) {
    const key = [o.neighborhood || "Sem bairro", o.city].filter(Boolean).join(" · ");
    const last = groups[groups.length - 1];
    if (last && last[0] === key) last[1].push(o);
    else groups.push([key, [o]]);
  }

  return (
    <>
      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="A receber" value={formatCents(summary.toReceiveCents)} hint="de salões e clientes, menos as baixas" />
            <Stat label="Já recebido" value={formatCents(summary.receivedCents)} />
            <Stat label="Pedidos em andamento" value={String(summary.openOrders)} />
            <Stat label="Novos para aceitar" value={String(summary.pendingOrders)} />
            {summary.commissionOwedCents > 0 && (
              <Stat label="Comissões a repassar" value={formatCents(summary.commissionOwedCents)} hint="de vendas às clientes dos salões, já entregues" />
            )}
          </div>
          {summary.deliveries.length > 0 && (
            <Card>
              <p className="font-extrabold text-brand-ink">Entregas por bairro</p>
              <p className="mb-2 text-sm text-zinc-600">Pedidos ainda não entregues, juntos por bairro para você montar a rota.</p>
              <div className="flex flex-wrap gap-2">
                {summary.deliveries.map((d) => (
                  <span key={d.neighborhood + d.city} className="rounded-xl bg-zinc-100 px-3 py-2 text-sm">
                    <b>{d.neighborhood}</b>
                    {d.city ? ` · ${d.city}` : ""} — {d.orders} {d.orders === 1 ? "pedido" : "pedidos"} · {formatCents(d.totalCents)}
                  </span>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["", "Todas as entregas"],
            ["today", `Entregar hoje (${countWhen("today")})`],
            ["late", `Atrasadas (${countWhen("late")})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setWhen(k)}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${
              when === k ? "bg-night text-white" : k === "late" && countWhen("late") > 0 ? "bg-rose-50 text-rose-800 ring-1 ring-rose-200" : "bg-white text-brand-muted ring-1 ring-zinc-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="max-w-xs">
        <Select label="Situação" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todos</option>
          {Object.entries(SHOP_STATUS).map(([k, [label]]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <ErrorMessage message={error ?? msg} />
      {orders && orders.length === 0 && <Empty>Nenhum pedido por enquanto. Quando um salão indicado por você pedir, ele aparece aqui.</Empty>}
      {groups.map(([place, list]) => (
        <section key={place} className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">{place}</h2>
          {list.map((o) => {
            const [label, color] = SHOP_STATUS[o.status];
            const next = NEXT[o.status];
            return (
              <Card key={o.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-brand-ink">
                      #{o.id} · {o.salonName}
                    </p>
                    <p className="text-sm text-zinc-600">
                      {o.contactName}
                      {o.phone ? ` · ${o.phone}` : ""} · {formatDateTime(o.createdAt)}
                    </p>
                    {(o.address || o.neighborhood) && (
                      <p className="text-sm text-zinc-600">
                        {[o.address, o.neighborhood, o.city].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={color}>{label}</Badge>
                    {o.origin === "CUSTOMER" && <Badge className="bg-sky-100 text-sky-800">Cliente do salão</Badge>}
                    {deliveryLabel(o.deliveryDate, o.status) && (
                      <Badge className={deliveryLabel(o.deliveryDate, o.status)!.tone}>{deliveryLabel(o.deliveryDate, o.status)!.text}</Badge>
                    )}
                  </div>
                </div>
                <ul className="mt-3 divide-y divide-zinc-100 text-sm">
                  {o.items.map((i, idx) => (
                    <li key={idx} className="flex justify-between gap-3 py-1.5">
                      <span>
                        {i.quantity} × {i.name}
                        {i.discountCents > 0 && <span className="text-emerald-700"> (−{formatCents(i.discountCents)}/un.)</span>}
                      </span>
                      <span className="shrink-0 font-semibold">{formatCents(i.quantity * (i.unitCents - i.discountCents))}</span>
                    </li>
                  ))}
                </ul>
                {o.note && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Obs.: {o.note}</p>}
                {o.origin === "CUSTOMER" && <DeliveryChoice order={o} onChange={(d) => act(() => api.put(`/api/representative/shop/orders/${o.id}/delivery`, { delivery: d }))} />}
                {o.status !== "DELIVERED" && o.status !== "CANCELED" && (
                  <DeliveryDateControl order={o} onSet={(body) => act(() => api.put(`/api/representative/shop/orders/${o.id}/delivery-date`, body))} />
                )}
                {o.status !== "CANCELED" && (o.origin === "SALON" || o.delivery === "SALON") && (
                  <DueControl order={o} onSet={(body) => act(() => api.put(`/api/representative/shop/orders/${o.id}/due`, body))} />
                )}
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-zinc-500">{o.dueCents !== o.totalCents ? "Sua parte" : "Total"}</p>
                    <p className="font-extrabold">{formatCents(o.dueCents)}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Pago</p>
                    <p className="font-extrabold text-emerald-700">{formatCents(o.paidCents)}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Falta receber</p>
                    <p className="font-extrabold text-brand-rose">{formatCents(o.balanceCents)}</p>
                  </div>
                </div>
                {o.origin === "CUSTOMER" && (
                  <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
                    {o.delivery === "SALON" ? (
                      <>
                        Entrega no salão: <b>{o.salonName}</b> cobra {formatCents(o.totalCents)} da cliente, fica com{" "}
                        <b>{formatCents(o.commissionCents)}</b> e te repassa <b>{formatCents(o.netCents)}</b>.
                      </>
                    ) : (
                      <>
                        Entrega à cliente: você recebe {formatCents(o.totalCents)} dela. A comissão de <b>{o.salonName}</b> é{" "}
                        <b>{formatCents(o.commissionCents)}</b> e fica para você <b>{formatCents(o.netCents)}</b>.
                      </>
                    )}
                    {o.commissionMethod && <> Comissão {COMMISSION_METHOD[o.commissionMethod]}.</>}
                  </p>
                )}
                {o.payments.length > 0 && (
                  <p className="mt-2 text-xs text-zinc-500">
                    Baixas: {o.payments.map((p) => `${formatCents(p.amountCents)} (${p.method})`).join(" · ")}
                  </p>
                )}
                {o.status === "SHIPPED" && o.origin === "SALON" && <p className="mt-2 text-sm text-violet-700">Aguardando o salão confirmar o recebimento.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {next && (
                    <Button size="sm" onClick={() => act(() => api.put(`/api/representative/shop/orders/${o.id}/status`, { status: next[0] }))}>
                      {next[1]}
                    </Button>
                  )}
                  {o.origin === "CUSTOMER" && o.status === "SHIPPED" && (
                    <Button size="sm" onClick={() => act(() => api.put(`/api/representative/shop/orders/${o.id}/status`, { status: "DELIVERED" }))}>
                      Marcar como entregue
                    </Button>
                  )}
                  {o.origin === "CUSTOMER" && o.delivery === "DIRECT" && o.status === "DELIVERED" && !o.commissionSettled && (
                    <CommissionActions order={o} onSettle={(method) => act(() => api.post(`/api/representative/shop/orders/${o.id}/commission`, { method }))} />
                  )}
                  {o.status === "PENDING" && (
                    <Button size="sm" variant="secondary" onClick={() => act(() => api.put(`/api/representative/shop/orders/${o.id}/status`, { status: "SHIPPED" }))}>
                      Já enviei
                    </Button>
                  )}
                  {o.status !== "CANCELED" && o.status !== "DELIVERED" && (
                    <Button size="sm" variant="secondary" onClick={() => setDiscounting(o)}>
                      {o.discountCents > 0 ? `Desconto: ${formatCents(o.discountCents)}` : "Dar desconto"}
                    </Button>
                  )}
                  {o.status !== "CANCELED" && o.balanceCents > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => setPaying(o)}>
                      Dar baixa (pagamento)
                    </Button>
                  )}
                  {o.phone && (
                    <a
                      href={whatsappLink(o.phone, `Olá, ${o.contactName}! Sobre o seu pedido #${o.id} do Salão Max.`)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-emerald-600 px-3 py-1 text-sm font-bold text-white"
                    >
                      WhatsApp
                    </a>
                  )}
                  {!["DELIVERED", "CANCELED"].includes(o.status) && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => confirm(`Cancelar o pedido #${o.id}?`) && act(() => api.put(`/api/representative/shop/orders/${o.id}/status`, { status: "CANCELED" }))}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </section>
      ))}
      {paying && <PaymentModal order={paying} onClose={() => setPaying(undefined)} onSaved={() => { setPaying(undefined); reload(); reloadSummary(); }} />}
      {discounting && (
        <DiscountModal
          order={discounting}
          onClose={() => setDiscounting(undefined)}
          onDone={() => {
            setDiscounting(undefined);
            reload();
            reloadSummary();
          }}
        />
      )}
    </>
  );
}

function PaymentModal({ order, onClose, onSaved }: { order: ShopOrder; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState((order.balanceCents / 100).toFixed(2).replace(".", ","));
  const [method, setMethod] = useState("Pix");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  return (
    <Modal open title={`Baixa no pedido #${order.id}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.post(`/api/representative/shop/orders/${order.id}/payments`, { amountCents: parseCents(amount), method, note });
            onSaved();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <p className="text-sm text-zinc-600">Falta receber {formatCents(order.balanceCents)}. Registre o que o salão já pagou.</p>
        <Field label="Valor pago (R$)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Select label="Forma" value={method} onChange={(e) => setMethod(e.target.value)}>
          {["Pix", "Dinheiro", "Cartão", "Desconto na comissão", "Outro"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Field label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <Button type="submit">Registrar baixa</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- produtos

const EMPTY = { name: "", description: "", kind: "PRODUCT", category: "", cost: "", suggested: "", promo: "", promoUntil: "", active: true, deliveryDays: "", autoShowcase: false, customerAllowed: true };

function Products() {
  const { data: products, error, reload } = useApi<ShopProduct[]>("/api/representative/shop/products");
  const [editing, setEditing] = useState<ShopProduct | "new">();
  return (
    <>
      <DeliveryOptionsCard />
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-600">
          Cadastre o <b>seu valor</b> (o que o salão paga) e o <b>preço sugerido</b> para vender. A diferença é o ganho do salão.
        </p>
        <Button onClick={() => setEditing("new")}>Novo produto</Button>
      </div>
      <ErrorMessage message={error} />
      {products && products.length === 0 && <Empty>Nenhum produto ainda. Toque em &quot;Novo produto&quot;.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {products?.map((p) => (
          <Card key={p.id} className={p.active ? "" : "opacity-60"}>
            <div className="flex gap-3">
              {p.thumbUrl ? (
                <img src={p.thumbUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-xs text-zinc-400">sem foto</div>
              )}
              <div className="min-w-0">
                <p className="font-extrabold text-brand-ink">{p.name}</p>
                <p className="text-sm text-zinc-600">{p.category ?? (p.kind === "EQUIPMENT" ? "Equipamento" : "Produto")}</p>
                <p className="text-xs font-semibold text-sky-800">{deliveryTerm(p.deliveryDays) ?? "Entrega a combinar"}</p>
                {!p.customerAllowed ? (
                  <p className="text-xs font-semibold text-zinc-500">Só para uso do salão</p>
                ) : (
                  p.autoShowcase && <p className="text-xs font-semibold text-violet-700">Na vitrine das clientes dos salões</p>
                )}
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.tags.map((t) => (
                    <Badge key={t} className={SHOP_TAGS[t]?.[1] ?? "bg-zinc-100"}>
                      {SHOP_TAGS[t]?.[0] ?? t}
                    </Badge>
                  ))}
                  {!p.active && <Badge className="bg-zinc-200 text-zinc-700">Oculto</Badge>}
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-zinc-500">Seu valor</p>
                <p className="font-extrabold">{formatCents(p.priceCents)}</p>
                {p.onPromo && <p className="text-xs text-zinc-400 line-through">{formatCents(p.costCents)}</p>}
              </div>
              <div>
                <p className="text-zinc-500">Sugerido</p>
                <p className="font-extrabold">{formatCents(p.suggestedCents)}</p>
              </div>
              <div>
                <p className="text-zinc-500">Ganho do salão</p>
                <p className="font-extrabold text-emerald-700">{formatCents(p.gainCents)}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>
                Editar
              </Button>
              {p.onPromo && p.active && (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      const r = await api.post<{ salons: number; phones: number }>(`/api/representative/shop/products/${p.id}/announce`);
                      alert(`Aviso enviado para ${r.salons} salão(ões)${r.phones ? ` e ${r.phones} celular(es)` : ""}.`);
                    } catch (e) {
                      alert((e as Error).message);
                    }
                  }}
                >
                  Avisar os salões da promoção
                </Button>
              )}
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  if (!confirm(`Excluir "${p.name}"? Os pedidos antigos continuam guardados.`)) return;
                  await api.del(`/api/representative/shop/products/${p.id}`);
                  reload();
                }}
              >
                Excluir
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {editing && <ProductModal product={editing === "new" ? undefined : editing} used={[...new Set((products ?? []).map((p) => p.category).filter((c): c is string => !!c))]} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />}
    </>
  );
}

function ProductModal({ product, used, onClose, onSaved }: { product?: ShopProduct; used: string[]; onClose: () => void; onSaved: () => void }) {
  const money = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
  const [f, setF] = useState(
    product
      ? { name: product.name, description: product.description ?? "", kind: product.kind, category: product.category ?? "", cost: money(product.costCents),
          suggested: money(product.suggestedCents), promo: money(product.promoCents), promoUntil: product.promoUntil ?? "", active: product.active,
          deliveryDays: product.deliveryDays == null ? "" : String(product.deliveryDays), autoShowcase: product.autoShowcase, customerAllowed: product.customerAllowed }
      : EMPTY,
  );
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  return (
    <Modal open title={product ? "Editar produto" : "Novo produto"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(undefined);
          try {
            const body = {
              name: f.name, description: f.description, kind: f.kind, category: f.category, costCents: parseCents(f.cost),
              suggestedCents: parseCents(f.suggested), promoCents: f.promo ? parseCents(f.promo) : null, promoUntil: f.promo && f.promoUntil ? f.promoUntil : null,
              active: f.active,
              deliveryDays: f.deliveryDays === "" ? null : Number(f.deliveryDays),
              autoShowcase: f.autoShowcase,
              customerAllowed: f.customerAllowed,
            };
            const saved = product
              ? await api.put<ShopProduct>(`/api/representative/shop/products/${product.id}`, body)
              : await api.post<ShopProduct>("/api/representative/shop/products", body);
            if (file) {
              const form = new FormData();
              form.append("file", file);
              await api.upload(`/api/representative/shop/products/${saved.id}/photo`, form);
            }
            onSaved();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Nome" value={f.name} onChange={(e) => set("name", e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Tipo" value={f.kind} onChange={(e) => set("kind", e.target.value)}>
            <option value="PRODUCT">Produto</option>
            <option value="EQUIPMENT">Equipamento (chapinha, secador...)</option>
          </Select>
        </div>
        <CategoryPicker kind={f.kind} used={used} value={f.category} onChange={(v) => set("category", v)} />
        <DeliveryTermPicker value={f.deliveryDays} onChange={(v) => set("deliveryDays", v)} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Seu valor (R$)" inputMode="decimal" value={f.cost} onChange={(e) => set("cost", e.target.value)} required />
          <Field label="Preço sugerido de venda (R$)" inputMode="decimal" value={f.suggested} onChange={(e) => set("suggested", e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor em promoção (R$)" inputMode="decimal" value={f.promo} onChange={(e) => set("promo", e.target.value)} placeholder="opcional" />
          <Field label="Promoção vai até" type="date" value={f.promoUntil} onChange={(e) => set("promoUntil", e.target.value)} />
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold text-brand-ink">Descrição</span>
          <textarea
            className="w-full rounded-xl border border-[#F1E3EB] bg-white px-3 py-2.5 outline-none focus:border-brand-rose"
            rows={3}
            value={f.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </label>
        <PhotoPicker current={product?.thumbUrl ?? product?.imageUrl ?? null} file={file} onChange={setFile} />
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Aparece na loja dos salões
        </label>
<fieldset className="rounded-xl bg-[#FFF1F6] px-3 py-2 text-sm">
          <legend className="px-1 font-semibold text-brand-ink">Para as clientes dos salões</legend>
          {(
            [
              ["salon", "Só para o salão", "Uso profissional: a cliente nunca vê."],
              ["choose", "O salão escolhe", "Não aparece sozinho; cada cabeleireira decide se mostra."],
              ["auto", "Aparecer na hora", "Entra sozinho na vitrine de todos os salões; cada um pode tirar."],
            ] as const
          ).map(([k, title, text]) => {
            const current = !f.customerAllowed ? "salon" : f.autoShowcase ? "auto" : "choose";
            return (
              <label key={k} className="flex cursor-pointer items-start gap-2 py-1">
                <input
                  type="radio"
                  name="visibility"
                  className="mt-0.5"
                  checked={current === k}
                  onChange={() => {
                    set("customerAllowed", k !== "salon");
                    set("autoShowcase", k === "auto");
                  }}
                />
                <span>
                  <span className="font-semibold">{title}</span>
                  <span className="block text-xs text-zinc-600">{text}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Assinatura da loja: teste grátis, vencida (pausa a vitrine) ou ativa. Pagamento pelo Asaas (Pix, boleto ou cartão). */
function PlanCard() {
  const { data: plan, error, reload } = useApi<ShopPlan>("/api/representative/shop/plan");
  const [cpf, setCpf] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("assinatura") === "ok") {
      const t = setTimeout(reload, 3000);
      return () => clearTimeout(t);
    }
  }, [reload]);
  if (error) return <ErrorMessage message={error} />;
  if (!plan) return null;
  const price = formatCents(plan.priceCents);

  async function subscribe() {
    setBusy(true);
    setMsg(undefined);
    try {
      const res = await api.post<{ url: string }>("/api/representative/shop/plan/checkout", { cpfCnpj: cpf });
      window.location.href = res.url;
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm("Cancelar a cobrança mensal da loja? Você continua com a loja até o fim do período já pago.")) return;
    setBusy(true);
    try {
      await api.post("/api/representative/shop/plan/cancel");
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (plan.status === "ACTIVE")
    return (
      <Card className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-700">
          <b className="text-emerald-700">Loja ativa</b> até {plan.paidUntil ? formatDate(plan.paidUntil) : "—"} · {price}/mês
        </p>
        {plan.hasSubscription && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={cancel}>
            Cancelar cobrança mensal
          </Button>
        )}
        <ErrorMessage message={msg} />
      </Card>
    );

  const expired = plan.status === "EXPIRED";
  // quem assina durante o teste só paga no fim dele (o servidor usa a mesma regra para o vencimento)
  const trialEnd = !expired && plan.trialEndsAt && (plan.daysLeft ?? 0) > 1 ? formatDate(plan.trialEndsAt) : null;
  return (
    <div className={`rounded-2xl px-4 py-3 text-sm ring-1 ${expired ? "bg-rose-50 text-rose-900 ring-rose-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
      <p className="font-extrabold">
        {expired ? "Sua assinatura da loja venceu" : `Teste grátis: ${plan.daysLeft === 1 ? "falta 1 dia" : `faltam ${plan.daysLeft} dias`}`}
      </p>
      <p>
        {expired
          ? "Os salões não veem seus produtos nem fazem pedidos novos até você assinar. Pedidos e comissões antigos continuam aqui."
          : `Depois do teste, a loja custa ${price} por mês (Pix, boleto ou cartão).`}
      </p>
      {trialEnd && (
        <p className="mt-1 font-semibold">
          {plan.hasSubscription
            ? `Assinatura criada: a primeira cobrança vence no fim do teste, em ${trialEnd}. No boleto, pague uns dias antes.`
            : `Assinando agora, você não perde os dias grátis: a primeira cobrança vence só em ${trialEnd}.`}
        </p>
      )}
      {plan.billingAvailable ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {!plan.hasSubscription && (
            <label className="block text-sm">
              <span className="mb-1 block font-semibold">CPF ou CNPJ do titular</span>
              <input
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                inputMode="numeric"
                className="w-56 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-zinc-900 outline-none focus:border-brand-rose"
              />
            </label>
          )}
          <Button disabled={busy} onClick={subscribe}>
            {busy ? "Abrindo..." : plan.hasSubscription ? "Abrir a cobrança" : `Assinar por ${price}/mês`}
          </Button>
          {plan.hasSubscription && (
            <Button variant="secondary" disabled={busy} onClick={cancel}>
              Cancelar cobrança mensal
            </Button>
          )}
        </div>
      ) : (
        <p className="mt-2 font-semibold">O pagamento pelo site ainda não está disponível. Fale com o suporte.</p>
      )}
      <ErrorMessage message={msg} />
    </div>
  );
}

const NEW_CATEGORY = "__nova__";

/** Escolher a categoria numa lista (fixas + as que o representante já criou); "Criar nova" abre um campo de texto. */
function CategoryPicker({ kind, used, value, onChange }: { kind: string; used: string[]; value: string; onChange: (v: string) => void }) {
  const fixed: readonly string[] = kind === "EQUIPMENT" ? SHOP_CATEGORIES.EQUIPMENT : SHOP_CATEGORIES.PRODUCT;
  const all = [...SHOP_CATEGORIES.PRODUCT, ...SHOP_CATEGORIES.EQUIPMENT] as string[];
  const mine = used.filter((c) => !all.includes(c)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const known = value === "" || all.includes(value) || mine.includes(value);
  const [creating, setCreating] = useState(!known);
  const others = all.filter((c) => !fixed.includes(c) && c === value); // categoria do outro tipo já escolhida

  return (
    <div className="space-y-2">
      <Select
        label="Categoria"
        value={creating ? NEW_CATEGORY : value}
        onChange={(e) => {
          if (e.target.value === NEW_CATEGORY) {
            setCreating(true);
            onChange("");
          } else {
            setCreating(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">Sem categoria</option>
        <optgroup label="Categorias">
          {[...fixed, ...others].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </optgroup>
        {mine.length > 0 && (
          <optgroup label="Criadas por você">
            {mine.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </optgroup>
        )}
        <option value={NEW_CATEGORY}>+ Criar nova categoria</option>
      </Select>
      {creating && (
        <Field
          label="Nome da nova categoria"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ex.: Kits promocionais"
          maxLength={60}
          autoFocus
          required
        />
      )}
    </div>
  );
}

/** Foto do produto: mostra a atual (ou a escolhida) e dá dois botões grandes, tirar foto com a câmera ou escolher da galeria. */
function PhotoPicker({ current, file, onChange }: { current: string | null; file?: File; onChange: (f?: File) => void }) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview ?? current;
  const pick = (capture: boolean) => (
    <label className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold ${capture ? "bg-brand text-white shadow-glow" : "bg-white text-brand-ink ring-1 ring-[#F1E3EB]"}`}>
      {capture ? "Tirar foto" : "Escolher da galeria"}
      <input
        type="file"
        accept="image/*"
        {...(capture ? { capture: "environment" as const } : {})}
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] ?? undefined)}
      />
    </label>
  );

  return (
    <div className="text-sm">
      <span className="mb-1 block font-semibold text-brand-ink">Foto</span>
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[#F1E3EB] bg-[#FFF7FA] p-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-[#F1E3EB]">
          {shown ? <img src={shown} alt="Foto do produto" className="h-full w-full object-cover" /> : <span className="px-1 text-center text-xs text-zinc-400">Sem foto</span>}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            {pick(true)}
            {pick(false)}
          </div>
          <p className="text-xs text-zinc-500">
            {file ? <>Foto nova escolhida. {" "}<button type="button" className="font-bold text-brand-rose" onClick={() => onChange(undefined)}>Desfazer</button></> : "Fica salva ao tocar em Salvar."}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Pedido de cliente do salão: o representante escolhe se entrega direto à cliente ou deixa no salão. */
function DeliveryChoice({ order: o, onChange }: { order: ShopOrder; onChange: (d: "DIRECT" | "SALON") => void }) {
  const locked = o.status === "DELIVERED" || o.status === "CANCELED";
  const opt = (d: "DIRECT" | "SALON", label: string) => (
    <button
      type="button"
      disabled={locked}
      onClick={() => o.delivery !== d && onChange(d)}
      aria-pressed={o.delivery === d}
      className={`flex-1 rounded-xl px-3 py-2 text-sm font-bold ${
        o.delivery === d ? "bg-brand text-white shadow-glow" : "bg-white text-brand-muted ring-1 ring-[#F1E3EB]"
      } ${locked && o.delivery !== d ? "opacity-40" : ""}`}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-brand-muted">Como vai entregar</p>
      <div className="flex gap-2">
        {opt("DIRECT", "Direto à cliente")}
        {opt("SALON", "No salão")}
      </div>
    </div>
  );
}

/** Acerto da comissão de uma venda entregue direto à cliente: em dinheiro ou abatendo do que o salão deve. */
function CommissionActions({ order: o, onSettle }: { order: ShopOrder; onSettle: (method: "CASH" | "DISCOUNT") => void }) {
  const { data: debt } = useApi<{ owedCents: number }>(`/api/representative/shop/salons/${o.salonId}/debt`);
  const canDiscount = (debt?.owedCents ?? 0) >= o.commissionCents;
  return (
    <>
      <Button size="sm" onClick={() => onSettle("CASH")}>
        Repassei {formatCents(o.commissionCents)} em dinheiro
      </Button>
      <Button size="sm" variant="secondary" disabled={!canDiscount} onClick={() => onSettle("DISCOUNT")}>
        Abater do saldo do salão
        {debt ? ` (deve ${formatCents(debt.owedCents)})` : ""}
      </Button>
    </>
  );
}


// ---------------------------------------------------------------- acertos

/** Texto do extrato para mandar à cabeleireira pelo WhatsApp. */
function statement(a: ShopAccount, vendor: string) {
  const lines = [`Olá! Segue o acerto da loja com ${vendor}:`, ""];
  if (a.debts.length) {
    lines.push("*Pedidos em aberto*");
    a.debts.forEach((d) =>
      lines.push(
        `#${d.orderId} ${formatDate(d.createdAt)} · ${d.kind}: ${d.description} — ${formatCents(d.amountCents)}` +
          (d.dueDate ? ` (vence ${formatDate(d.dueDate)})` : ""),
      ),
    );
    lines.push(`Total: ${formatCents(a.owesYouCents)}`, "");
  }
  if (a.commissions.length) {
    lines.push("*Suas comissões a receber*");
    a.commissions.forEach((c) => lines.push(`#${c.orderId} ${formatDate(c.createdAt)} · ${c.kind} — ${formatCents(c.amountCents)}`));
    lines.push(`Total: ${formatCents(a.youOweCents)}`, "");
  }
  lines.push(
    a.netCents > 0
      ? `*Acerto: você me paga ${formatCents(a.netCents)}*${a.youOweCents > 0 ? " (já descontadas as suas comissões)" : ""}`
      : a.netCents < 0
        ? `*Acerto: eu te pago ${formatCents(-a.netCents)}*`
        : "*Tudo certo: nada a pagar.*",
  );
  return lines.join("\n");
}

/** Acertos com cada salão: quanto deve, comissões a repassar, a diferença e as ações para fechar a conta. */
function Accounts() {
  const { user } = useAuth();
  const { data: accounts, error, reload } = useApi<ShopAccount[]>("/api/representative/shop/accounts");
  const [open, setOpen] = useState<number>();
  const [paying, setPaying] = useState<ShopAccount>();
  const [msg, setMsg] = useState<string>();

  async function offset(a: ShopAccount) {
    setMsg(undefined);
    try {
      await api.post(`/api/representative/shop/accounts/${a.salonId}/offset`);
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const owes = accounts?.reduce((t, a) => t + a.owesYouCents, 0) ?? 0;
  const youOwe = accounts?.reduce((t, a) => t + a.youOweCents, 0) ?? 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Cada salão separado: o que ele te deve (compras e vendas entregues no salão), o que você deve a ele (comissões das vendas que você
        entregou direto às clientes) e o valor do acerto.
      </p>
      <ErrorMessage message={error ?? msg} />
      {accounts && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Salões te devem" value={formatCents(owes)} />
          <Stat label="Você deve (comissões)" value={formatCents(youOwe)} />
          <div className="col-span-2 sm:col-span-1">
            <Stat label="Saldo a receber" value={formatCents(owes - youOwe)} />
          </div>
        </div>
      )}
      {accounts && accounts.length === 0 && <Empty>Tudo acertado. Nenhum salão com valores em aberto.</Empty>}
      {accounts?.map((a) => (
        <Card key={a.salonId}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-lg font-extrabold text-brand-ink">{a.salonName}</p>
            <p
              className={`rounded-xl px-3 py-1.5 text-sm font-extrabold ${
                a.netCents > 0 ? "bg-emerald-50 text-emerald-800" : a.netCents < 0 ? "bg-amber-50 text-amber-900" : "bg-zinc-100 text-zinc-600"
              }`}
            >
              {a.netCents > 0 ? `Acerto: receber ${formatCents(a.netCents)}` : a.netCents < 0 ? `Acerto: pagar ${formatCents(-a.netCents)}` : "Tudo certo"}
            </p>
          </div>
          {(a.overdueCents > 0 || a.nextDue) && (
            <p className={`mt-2 text-sm font-bold ${a.overdueCents > 0 ? "text-rose-700" : "text-sky-800"}`}>
              {a.overdueCents > 0 ? `Vencido: ${formatCents(a.overdueCents)}` : `Próximo vencimento: ${formatDate(a.nextDue!)}`}
            </p>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-zinc-50 px-3 py-2">
              <p className="text-zinc-500">Deve a você</p>
              <p className="font-extrabold">{formatCents(a.owesYouCents)}</p>
              <p className="text-xs text-zinc-500">{a.debts.length} pedido(s) em aberto</p>
            </div>
            <div className="rounded-xl bg-zinc-50 px-3 py-2">
              <p className="text-zinc-500">Você deve (comissões)</p>
              <p className="font-extrabold">{formatCents(a.youOweCents)}</p>
              <p className="text-xs text-zinc-500">{a.commissions.length} venda(s) entregue(s) direto</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {a.youOweCents > 0 && a.owesYouCents > 0 && (
              <Button size="sm" onClick={() => offset(a)}>
                Abater comissões da dívida
              </Button>
            )}
            {a.owesYouCents > 0 && (
              <Button size="sm" variant="secondary" onClick={() => setPaying(a)}>
                Receber pagamento
              </Button>
            )}
            <a
              href={whatsappLink(a.phone, statement(a, user?.name ?? "o seu fornecedor"))}
              target="_blank"
              rel="noreferrer"
              title={a.phone ? `Abre a conversa com ${a.phone}` : "O salão não tem telefone: escolha o contato no WhatsApp"}
              className="rounded-xl bg-emerald-600 px-2.5 py-1 text-sm font-bold text-white"
            >
              Mandar extrato no WhatsApp
            </a>
            <Button size="sm" variant="ghost" onClick={() => setOpen(open === a.salonId ? undefined : a.salonId)}>
              {open === a.salonId ? "Esconder extrato" : "Ver extrato"}
            </Button>
          </div>
          {open === a.salonId && (
            <div className="mt-3 space-y-3 text-sm">
              {a.debts.length > 0 && (
                <div>
                  <p className="font-bold text-brand-ink">Pedidos em aberto</p>
                  <ul className="divide-y divide-zinc-100">
                    {a.debts.map((d) => (
                      <li key={d.orderId} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0">
                          #{d.orderId} · {formatDate(d.createdAt)} · <b>{d.kind}</b>
                          <span className="block text-xs text-zinc-500">{d.description}</span>
                          {dueLabel(d.dueDate, d.amountCents) && (
                            <Badge className={dueLabel(d.dueDate, d.amountCents)!.tone}>{dueLabel(d.dueDate, d.amountCents)!.text}</Badge>
                          )}
                        </span>
                        <span className="shrink-0 font-semibold">{formatCents(d.amountCents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {a.commissions.length > 0 && (
                <div>
                  <p className="font-bold text-brand-ink">Comissões a repassar</p>
                  <ul className="divide-y divide-zinc-100">
                    {a.commissions.map((c) => (
                      <li key={c.orderId} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0">
                          #{c.orderId} · {formatDate(c.createdAt)} · {c.kind}
                          <span className="block text-xs text-zinc-500">{c.description}</span>
                        </span>
                        <span className="shrink-0 font-semibold">{formatCents(c.amountCents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>
      ))}
      {paying && <ReceiveModal account={paying} onClose={() => setPaying(undefined)} onDone={() => { setPaying(undefined); reload(); }} />}
    </div>
  );
}

/** Pagamento único do salão: o valor dá baixa nos pedidos em aberto, do mais antigo para o mais novo. */
function ReceiveModal({ account: a, onClose, onDone }: { account: ShopAccount; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState((Math.max(a.netCents, 0) / 100 || a.owesYouCents / 100).toFixed(2).replace(".", ","));
  const [method, setMethod] = useState("Pix");
  const [error, setError] = useState<string>();
  return (
    <Modal open title={`Receber de ${a.salonName}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(undefined);
          try {
            await api.post(`/api/representative/shop/accounts/${a.salonId}/payments`, { amountCents: parseCents(amount), method });
            onDone();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <p className="text-sm text-zinc-600">
          O salão deve {formatCents(a.owesYouCents)}. O valor dá baixa nos pedidos em aberto, do mais antigo para o mais novo.
          {a.youOweCents > 0 && " Se for abater as comissões, abata antes de receber."}
        </p>
        <Field label="Valor recebido (R$)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <Select label="Forma" value={method} onChange={(e) => setMethod(e.target.value)}>
          {["Pix", "Dinheiro", "Cartão", "Transferência", "Outro"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Registrar</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Prazo de pagamento do pedido: o representante escolhe os dias (atalhos ou qualquer número) ou uma data. */
function DueControl({ order: o, onSet }: { order: ShopOrder; onSet: (body: { days?: number; date?: string | null }) => void }) {
  const [custom, setCustom] = useState(false);
  const [days, setDays] = useState("");
  const label = dueLabel(o.dueDate, o.balanceCents);
  return (
    <div className="mt-3">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-muted">Prazo de pagamento</p>
        {label ? <Badge className={label.tone}>{label.text}</Badge> : o.dueDate ? <Badge className="bg-emerald-100 text-emerald-800">Pago</Badge> : <span className="text-xs text-zinc-500">sem prazo</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[15, 20, 30, 45, 60].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onSet({ days: d })}
            className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-brand-ink ring-1 ring-[#F1E3EB] hover:bg-[#FFF1F6]"
          >
            {d} dias
          </button>
        ))}
        <button type="button" onClick={() => setCustom((v) => !v)} className="rounded-lg px-2.5 py-1 text-sm font-bold text-brand-rose">
          Outro
        </button>
        {o.dueDate && (
          <button type="button" onClick={() => onSet({})} className="rounded-lg px-2.5 py-1 text-sm font-semibold text-zinc-500">
            Tirar prazo
          </button>
        )}
      </div>
      {custom && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <Field label="Dias" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} className="w-24" />
          <Button size="sm" disabled={!days} onClick={() => { onSet({ days: Number(days) }); setCustom(false); }}>
            Usar {days || "?"} dias
          </Button>
          <Field label="ou a data" type="date" onChange={(e) => e.target.value && (onSet({ date: e.target.value }), setCustom(false))} />
        </div>
      )}
    </div>
  );
}

const TERMS = ["0", "1", "2", "3", "5", "7", "10", "15", "30"];

/** Prazo de entrega do produto: no dia, alguns dias, outro número ou a combinar. */
function DeliveryTermPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [other, setOther] = useState(value !== "" && !TERMS.includes(value));
  return (
    <div className="grid grid-cols-2 gap-3">
      <Select
        label="Prazo de entrega"
        value={other ? "outro" : value}
        onChange={(e) => {
          if (e.target.value === "outro") {
            setOther(true);
          } else {
            setOther(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">A combinar</option>
        <option value="0">Entrega no dia</option>
        {TERMS.slice(1).map((d) => (
          <option key={d} value={d}>
            {d === "1" ? "1 dia" : `Até ${d} dias`}
          </option>
        ))}
        <option value="outro">Outro prazo</option>
      </Select>
      {other && (
        <Field label="Dias" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))} />
      )}
    </div>
  );
}

/** Entrega prevista do pedido: hoje, amanhã, alguns dias, uma data ou a combinar. */
function DeliveryDateControl({ order: o, onSet }: { order: ShopOrder; onSet: (body: { days?: number; date?: string }) => void }) {
  const label = deliveryLabel(o.deliveryDate, o.status);
  return (
    <div className="mt-3">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-muted">Entrega</p>
        {label ? <Badge className={label.tone}>{label.text}</Badge> : <span className="text-xs text-zinc-500">a combinar</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            [0, "Hoje"],
            [1, "Amanhã"],
            [2, "2 dias"],
            [3, "3 dias"],
            [7, "7 dias"],
          ] as const
        ).map(([d, l]) => (
          <button
            key={d}
            type="button"
            onClick={() => onSet({ days: d })}
            className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-brand-ink ring-1 ring-[#F1E3EB] hover:bg-[#FFF1F6]"
          >
            {l}
          </button>
        ))}
        <input
          type="date"
          aria-label="Escolher a data de entrega"
          onChange={(e) => e.target.value && onSet({ date: e.target.value })}
          className="rounded-lg border border-[#F1E3EB] bg-white px-2 py-1 text-sm"
        />
        {o.deliveryDate && (
          <button type="button" onClick={() => onSet({})} className="rounded-lg px-2 py-1 text-sm font-semibold text-zinc-500">
            A combinar
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- desconto

/** Desconto do representante: por unidade em cada item e/ou no total do pedido. */
function DiscountModal({ order: o, onClose, onDone }: { order: ShopOrder; onClose: () => void; onDone: () => void }) {
  const money = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
  const [perItem, setPerItem] = useState<Record<number, string>>(Object.fromEntries(o.items.map((i) => [i.id, money(i.discountCents)])));
  const itemsDisc = o.items.reduce((t, i) => t + i.discountCents * i.quantity, 0);
  const [orderDisc, setOrderDisc] = useState(money(o.discountCents - itemsDisc));
  const [error, setError] = useState<string>();
  const gross = o.items.reduce((t, i) => t + i.unitCents * i.quantity, 0);
  const newItems = o.items.reduce((t, i) => t + (perItem[i.id] ? parseCents(perItem[i.id]) : 0) * i.quantity, 0);
  const newTotal = gross - newItems - (orderDisc ? parseCents(orderDisc) : 0);

  return (
    <Modal open title={`Desconto no pedido #${o.id}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(undefined);
          try {
            await api.put(`/api/representative/shop/orders/${o.id}/discount`, {
              items: o.items.map((i) => ({ itemId: i.id, unitDiscountCents: perItem[i.id] ? parseCents(perItem[i.id]) : 0 })),
              orderDiscountCents: orderDisc ? parseCents(orderDisc) : 0,
            });
            onDone();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <p className="text-sm text-zinc-600">Desconto por unidade em cada produto e/ou um desconto no total. Deixe em branco para não dar.</p>
        {o.items.map((i) => (
          <div key={i.id} className="flex items-end gap-2">
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-semibold">{i.name}</p>
              <p className="text-zinc-500">
                {i.quantity} × {formatCents(i.unitCents)}
              </p>
            </div>
            <Field
              label="Desconto por unidade (R$)"
              inputMode="decimal"
              className="w-40"
              value={perItem[i.id] ?? ""}
              onChange={(e) => setPerItem((x) => ({ ...x, [i.id]: e.target.value }))}
            />
          </div>
        ))}
        <Field label="Desconto no total do pedido (R$)" inputMode="decimal" value={orderDisc} onChange={(e) => setOrderDisc(e.target.value)} />
        {newTotal < 0 ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
            O desconto ({formatCents(gross - newTotal)}) passa do valor do pedido ({formatCents(gross)}).
          </p>
        ) : (
          <div className="rounded-xl bg-zinc-50 px-3 py-2 text-sm">
            De <b>{formatCents(gross)}</b> por <b className="text-emerald-700">{formatCents(newTotal)}</b>
            {gross - newTotal > 0 && <> · desconto de {formatCents(gross - newTotal)}</>}
          </div>
        )}
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={newTotal < 0}>
            Salvar desconto
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- clientes (última compra)

/** Salões atendidos com a última compra: quem está parado há mais tempo aparece primeiro, com atalho para chamar. */
function Customers() {
  const { user } = useAuth();
  const { data: list, error } = useApi<ShopCustomer[]>("/api/representative/shop/customers");
  const late = list?.filter((c) => c.daysSince == null || c.daysSince > 30).length ?? 0;
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        A última compra de cada salão. Quem está há mais de 30 dias sem comprar fica em destaque: mande uma mensagem ou avise de uma
        promoção para não perder o cliente.
      </p>
      <ErrorMessage message={error} />
      {list && (
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Salões" value={String(list.length)} />
          <Stat label="Sem comprar há +30 dias" value={String(late)} />
        </div>
      )}
      {list && list.length === 0 && <Empty>Nenhum salão ainda. Os salões que você indicar aparecem aqui.</Empty>}
      {list?.map((c) => {
        const alert = c.daysSince == null || c.daysSince > 30;
        const msg =
          c.lastOrderAt == null
            ? `Olá! Aqui é ${user?.name ?? "o seu fornecedor"}. Já viu os produtos da minha loja no Salão Max? Abra a Loja do representante no app e confira.`
            : `Olá! Aqui é ${user?.name ?? "o seu fornecedor"}. Faz um tempo do seu último pedido. Tenho novidades e promoções na Loja do representante, no app do Salão Max.`;
        return (
          <Card key={c.salonId}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-lg font-extrabold text-brand-ink">{c.salonName}</p>
                <p className="text-sm text-zinc-600">
                  {c.lastOrderAt ? (
                    <>
                      Última compra: <b>{formatDate(c.lastOrderAt)}</b> ({c.daysSince === 0 ? "hoje" : c.daysSince === 1 ? "ontem" : `há ${c.daysSince} dias`})
                    </>
                  ) : (
                    "Ainda não comprou"
                  )}
                </p>
                <p className="text-sm text-zinc-500">
                  Últimos 90 dias: {c.orders90} pedido(s) · {formatCents(c.total90Cents)}
                  {c.owedCents > 0 && <> · deve {formatCents(c.owedCents)}</>}
                </p>
              </div>
              {alert && (
                <Badge className="bg-amber-100 text-amber-900">{c.lastOrderAt ? `Sem comprar há ${c.daysSince} dias` : "Nunca comprou"}</Badge>
              )}
            </div>
            <a
              href={whatsappLink(c.phone, msg)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block rounded-xl bg-emerald-600 px-3 py-1.5 text-sm font-bold text-white"
            >
              Chamar no WhatsApp
            </a>
          </Card>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- opções de entrega

/** Formas de entrega que o representante aceita nas vendas às clientes dos salões; o salão escolhe entre elas. */
function DeliveryOptionsCard() {
  const { data, reload } = useApi<{ deliveryOptions: "BOTH" | "DIRECT" | "SALON" }>("/api/representative/shop/settings");
  const [msg, setMsg] = useState<string>();
  const opts = [
    ["BOTH", "Os dois jeitos", "Cada salão escolhe: receber e repassar à cliente, ou você entregar direto."],
    ["DIRECT", "Só eu entrego à cliente", "Você leva na casa da cliente e recebe dela; depois acerta a comissão com o salão."],
    ["SALON", "Só pelo salão", "Você entrega no salão; a cabeleireira passa à cliente, cobra e te repassa a sua parte."],
  ] as const;
  async function save(v: string) {
    setMsg(undefined);
    try {
      await api.put("/api/representative/shop/settings", { deliveryOptions: v });
      reload();
      setMsg("Salvo. Vale para as próximas vendas.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <Card>
      <p className="font-extrabold text-brand-ink">Vendas às clientes dos salões: como você entrega?</p>
      <p className="mb-2 text-sm text-zinc-600">Você define as opções; a cabeleireira escolhe entre elas, e cada venda já chega do jeito combinado.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {opts.map(([k, title, text]) => (
          <button
            key={k}
            type="button"
            onClick={() => save(k)}
            aria-pressed={data?.deliveryOptions === k}
            className={`rounded-2xl px-3 py-2.5 text-left text-sm ring-1 ${
              data?.deliveryOptions === k ? "bg-[#FFF1F6] ring-2 ring-brand-rose" : "bg-white ring-[#F1E3EB]"
            }`}
          >
            <span className="block font-extrabold text-brand-ink">{title}</span>
            <span className="block text-xs text-zinc-600">{text}</span>
          </button>
        ))}
      </div>
      {msg && <p className="mt-2 text-sm text-zinc-600">{msg}</p>}
    </Card>
  );
}
