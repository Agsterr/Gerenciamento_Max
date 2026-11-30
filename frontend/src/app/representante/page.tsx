"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, ErrorMessage } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/lib/auth";
import { formatCents } from "@/lib/format";
import type { RepDashboard, RepMetrics, ShopAccount, ShopSummary } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useCopy } from "./shared";

type MonthPoint = { month: string; ownCents: number; customerCents: number; orders: number };

/**
 * Início do representante: quanto ele ganha (e vai ganhar), o que o link dele está trazendo, a loja e o simulador.
 * Feito para convencer e para ele saber o que fazer agora, sem ler muito.
 */
export default function RepresentativeHome() {
  const { user } = useAuth();
  const { data: d, error } = useApi<RepDashboard>("/api/representative/me");
  const { data: m } = useApi<RepMetrics>("/api/representative/metrics");
  // loja: se nunca abriu ou está vencida, as chamadas falham ou voltam vazias e o bloco mostra o convite
  const { data: shop } = useApi<ShopSummary>("/api/representative/shop/summary");
  const { data: months } = useApi<MonthPoint[]>("/api/representative/shop/report/monthly?months=1");
  const { data: accounts } = useApi<ShopAccount[]>("/api/representative/shop/accounts");
  const { copied, copy } = useCopy();

  if (error) return <ErrorMessage message={error} />;
  if (!d) return <p className="text-center text-zinc-500">Carregando...</p>;

  const first = (user?.name ?? d.name).trim().split(/\s+/)[0];
  const share = `Conheça o Salão Max: agenda e agendamento online para salão de beleza. Veja como funciona e teste grátis: ${d.link}`;
  const shopMonth = months?.[0] ? months[0].ownCents + months[0].customerCents : 0;
  const toReceive = accounts?.reduce((t, a) => t + Math.max(a.netCents, 0), 0) ?? 0;
  const steps = [
    { title: "Cadastre sua chave Pix", href: "/representante/ganhos", done: !!d.pixKey },
    { title: "Mande o seu link para salões", href: "/representante/divulgar", done: (m?.visitsTotal ?? 0) > 0 || d.salons.length > 0 },
    { title: "Primeiro salão cadastrado", href: "/representante/divulgar", done: d.salons.length > 0 },
    { title: "Primeiro salão pagando", href: "/representante/saloes", done: (m?.paying ?? 0) > 0 },
  ];
  const allDone = steps.every((s) => s.done);

  return (
    <>
      {/* ---------- destaque: quanto ele ganha ---------- */}
      <section className="bg-night shadow-soft relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-8">
        <div className="bg-brand pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-40 blur-3xl" />
        <p className="text-sm font-bold text-white/70">Olá, {first}</p>
        <h1 className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl">
          {m && m.paying > 0 ? (
            <>
              Você recebe <span className="text-[#FF9BC2]">{formatCents(m.recurringCents)}</span> por mês, todo mês
            </>
          ) : (
            <>
              Ganhe <span className="text-[#FF9BC2]">{formatCents(d.commissionCents)}</span> por mês com cada salão
            </>
          )}
        </h1>
        <p className="mt-1 text-white/75">
          {m && m.paying > 0
            ? `${m.paying === 1 ? "É 1 salão pagando" : `São ${m.paying} salões pagando`}. Enquanto ${m.paying === 1 ? "ele pagar" : "eles pagarem"}, você recebe, sem fazer mais nada.`
            : "Indique o Salão Max. Quando o salão assinar, a comissão cai no seu Pix todo mês."}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <HeroStat label="Comissões este mês" value={formatCents(m?.commissionMonthCents ?? 0)} hint={m ? `mês passado: ${formatCents(m.commissionLastMonthCents)}` : ""} />
          <HeroStat label="Disponível no Pix" value={formatCents(d.totals.availableCents)} hint={`+ ${formatCents(d.totals.releasingCents)} em espera`} />
          <div className="col-span-2 sm:col-span-1">
            <HeroStat label="Vendas da loja este mês" value={formatCents(shopMonth)} hint={toReceive > 0 ? `a receber dos salões: ${formatCents(toReceive)}` : "produtos para os salões"} />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => copy("link", d.link)}>{copied === "link" ? "Link copiado!" : "Copiar meu link"}</Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-emerald-500 px-4 py-2 font-bold text-white"
          >
            Mandar no WhatsApp
          </a>
          <Link href="/representante/divulgar" className="rounded-xl bg-white/10 px-4 py-2 font-bold text-white ring-1 ring-white/20">
            Mais materiais
          </Link>
        </div>
      </section>

      {/* ---------- o link funcionando: visitas → cadastros → pagando ---------- */}
      {m && (
        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold text-brand-ink">Seu link trabalhando por você</h2>
            <span className="text-xs text-zinc-500">últimos 30 dias</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Funnel value={m.visits30} label="abriram seu link" icon="eye" />
            <Funnel value={m.signups30} label="criaram o salão" icon="scissors" note={m.visits30 && m.signups30 ? `${Math.round((m.signups30 / m.visits30) * 100)}% das visitas` : null} />
            <Funnel value={m.paying} label="pagando hoje" icon="wallet" note={m.signupsTotal && m.paying ? `${Math.round((m.paying / m.signupsTotal) * 100)}% dos cadastros` : null} />
          </div>
          <Sparkline values={m.visitsByDay} />
          <p className="mt-1 text-xs text-zinc-500">Visitas ao seu link por dia (14 dias). Total desde o início: {m.visitsTotal}.</p>
        </Card>
      )}

      {/* ---------- simulador: o gatilho ---------- */}
      <Simulator commission={d.commissionCents} current={m?.paying ?? 0} />

      {/* ---------- loja ---------- */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-brand-ink">Sua loja de produtos</h2>
          <Link href="/representante/loja" className="inline-flex items-center gap-1 text-sm font-bold text-brand-rose">
            Abrir a loja <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
        {shop ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label="Vendas no mês" value={formatCents(shopMonth)} />
            <Mini label="Pedidos novos" value={String(shop.pendingOrders)} alert={shop.pendingOrders > 0} />
            <Mini label="Em andamento" value={String(shop.openOrders)} />
            <Mini label="A receber" value={formatCents(toReceive || shop.toReceiveCents)} />
          </div>
        ) : (
          <p className="mt-2 text-sm text-zinc-600">
            Venda produtos e equipamentos para os salões que você indicou e para as clientes deles. <b>15 dias grátis</b> para experimentar.
          </p>
        )}
        <ul className="mt-3 space-y-1.5 text-sm text-zinc-700">
          {[
            "O salão pede pelo app e você vê tudo separado por bairro para entregar",
            "As clientes do salão também compram, e o salão ganha comissão: ele divulga para você",
            "Acertos, prazos de pagamento e lembretes automáticos para o salão pagar em dia",
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}
            </li>
          ))}
        </ul>
      </Card>

      {/* ---------- próximos passos (somem quando tudo estiver feito) ---------- */}
      {!allDone && (
        <Card>
          <h2 className="text-lg font-extrabold text-brand-ink">Seus próximos passos</h2>
          <ol className="mt-2 divide-y divide-zinc-100">
            {steps.map((s, i) => (
              <li key={s.title}>
                <Link href={s.href} className="flex items-center gap-3 py-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                      s.done ? "bg-emerald-100 text-emerald-700" : "bg-brand text-white"
                    }`}
                  >
                    {s.done ? <Icon name="check" className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={`flex-1 font-bold ${s.done ? "text-zinc-400 line-through" : "text-brand-ink"}`}>{s.title}</span>
                  {!s.done && <Icon name="arrow" className="h-4 w-4 text-brand-muted" />}
                </Link>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-zinc-500">
            Só conta o salão que se cadastrar pelo seu link ou com o seu código <b>{d.code}</b>.
          </p>
        </Card>
      )}
    </>
  );
}

function HeroStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
      <p className="text-xs font-semibold text-white/70">{label}</p>
      <p className="mt-0.5 text-xl font-extrabold sm:text-2xl">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-white/60">{hint}</p>}
    </div>
  );
}

function Funnel({ value, label, icon, note }: { value: number; label: string; icon: string; note?: string | null }) {
  return (
    <div className="rounded-2xl bg-[#FFF7FA] px-3 py-3 text-center">
      <Icon name={icon} className="mx-auto h-5 w-5 text-brand-rose" />
      <p className="mt-1 text-2xl font-extrabold text-brand-ink">{value}</p>
      <p className="text-xs leading-tight text-zinc-600 [overflow-wrap:anywhere]">{label}</p>
      {note && <p className="mt-1 text-[11px] font-bold text-emerald-700">{note}</p>}
    </div>
  );
}

/** Barrinhas das visitas por dia (último = hoje). */
function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="mt-4 flex h-12 items-end gap-1" role="img" aria-label={`Visitas por dia: ${values.join(", ")}`}>
      {values.map((v, i) => (
        <div
          key={i}
          title={`${v} visita(s)`}
          className="flex-1 rounded-t-[4px]"
          style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: i === values.length - 1 ? "#E5267A" : v ? "#F4A6C6" : "#F1E3EB" }}
        />
      ))}
    </div>
  );
}

function Mini({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className={`rounded-2xl px-3 py-2.5 ${alert ? "bg-amber-50 ring-1 ring-amber-200" : "bg-zinc-50"}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-lg font-extrabold text-brand-ink">{value}</p>
    </div>
  );
}

/** "Quantos salões você consegue?": mostra o ganho por mês e por ano, e quanto falta a partir de onde ele está. */
function Simulator({ commission, current }: { commission: number; current: number }) {
  const [n, setN] = useState(Math.max(10, current + 5));
  const month = n * commission;
  return (
    <Card>
      <h2 className="text-lg font-extrabold text-brand-ink">Quanto você pode ganhar?</h2>
      <p className="text-sm text-zinc-600">Arraste e veja: cada salão pagando é {formatCents(commission)} todo mês para você.</p>
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-brand-muted">Salões pagando</span>
        <span className="text-2xl font-extrabold text-brand-ink">{n}</span>
      </div>
      <input
        type="range"
        min={1}
        max={100}
        value={n}
        onChange={(e) => setN(Number(e.target.value))}
        aria-label="Quantidade de salões pagando"
        className="mt-1 w-full accent-[#E5267A]"
      />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-2xl bg-emerald-50 px-3 py-3 sm:px-4">
          <p className="text-xs font-semibold text-emerald-800">Por mês</p>
          <p className="text-lg font-extrabold text-emerald-800 sm:text-2xl">{formatCents(month)}</p>
        </div>
        <div className="min-w-0 rounded-2xl bg-emerald-50 px-3 py-3 sm:px-4">
          <p className="text-xs font-semibold text-emerald-800">Em 1 ano</p>
          <p className="text-lg font-extrabold text-emerald-800 sm:text-2xl">{formatCents(month * 12)}</p>
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-600">
        {current > 0 && n > current
          ? `Você já tem ${current}. ${n - current === 1 ? "Falta 1 salão" : `Faltam ${n - current} salões`} para chegar lá.`
          : "Comissão de cada mensalidade paga, sem estoque e sem cobrar ninguém: o Salão Max cobra e te repassa."}{" "}
        Fora as vendas da sua loja.
      </p>
    </Card>
  );
}
