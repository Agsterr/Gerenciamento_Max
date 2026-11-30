"use client";

import Link from "next/link";
import { Button, Card, ErrorMessage } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/lib/auth";
import { formatCents } from "@/lib/format";
import type { RepDashboard, ShopAccount } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useCopy } from "./shared";

/** Início do representante: o que tem a receber, atalho para o link e o passo a passo para ganhar. */
export default function RepresentativeHome() {
  const { user } = useAuth();
  const { data: d, error } = useApi<RepDashboard>("/api/representative/me");
  const { copied, copy } = useCopy();
  // acertos da loja (só aparece se houver valores em aberto; sem loja ativa a lista vem vazia ou dá erro e não mostra nada)
  const { data: accounts } = useApi<ShopAccount[]>("/api/representative/shop/accounts");

  if (error) return <ErrorMessage message={error} />;
  if (!d) return <p className="text-center text-zinc-500">Carregando...</p>;

  const paying = d.salons.filter((s) => s.status === "PAGANDO").length;
  const first = (user?.name ?? d.name).trim().split(/\s+/)[0];
  const share = `Conheça o Salão Max: agenda e agendamento online para salão de beleza. Veja como funciona e teste grátis: ${d.link}`;
  const steps: { title: string; text: string; href: string; done: boolean }[] = [
    { title: "Cadastre sua chave Pix", text: "É para onde vai o seu dinheiro.", href: "/representante/ganhos", done: !!d.pixKey },
    { title: "Mande o seu link", text: "Para donos de salão, pelo WhatsApp.", href: "/representante/divulgar", done: d.salons.length > 0 },
    { title: "Ajude o salão a começar", text: "Mande o tutorial do app.", href: "/representante/divulgar", done: d.salons.length > 0 },
    { title: `Ganhe ${formatCents(d.commissionCents)} por mês`, text: "Em cada mês que o salão pagar.", href: "/representante/ganhos", done: paying > 0 },
  ];

  return (
    <>
      <div>
        <p className="text-sm font-bold text-brand-rose">Olá, {first}</p>
        <h1 className="text-2xl font-extrabold text-brand-ink">Seu resumo</h1>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link href="/representante/ganhos" className="bg-night shadow-soft col-span-2 rounded-3xl p-5 text-white sm:col-span-1">
          <p className="text-sm opacity-75">Disponível para receber</p>
          <p className="mt-1 text-3xl font-extrabold">{formatCents(d.totals.availableCents)}</p>
          <p className="mt-1 text-xs opacity-70">+ {formatCents(d.totals.releasingCents)} em espera</p>
        </Link>
        <Link href="/representante/saloes" className="shadow-soft rounded-3xl bg-white p-4 sm:p-5">
          <p className="text-sm text-zinc-500">Salões indicados</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-ink sm:text-3xl">{d.salons.length}</p>
          <p className="mt-1 text-xs text-emerald-700">{paying} pagando</p>
        </Link>
        <Link href="/representante/ganhos" className="shadow-soft rounded-3xl bg-white p-4 sm:p-5">
          <p className="text-sm text-zinc-500">Você ganha por salão</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-ink sm:text-3xl">{formatCents(d.commissionCents)}</p>
          <p className="mt-1 text-xs text-zinc-500">todo mês que ele pagar</p>
        </Link>
      </div>

      {accounts && accounts.length > 0 && (
        <Link href="/representante/loja?aba=acertos" className="block">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-extrabold text-brand-ink">Acertos da loja</p>
              <span className="inline-flex items-center gap-1 text-sm font-bold text-brand-rose">
                Ver cada salão <Icon name="arrow" className="h-4 w-4" />
              </span>
            </div>
            <ul className="mt-2 divide-y divide-zinc-100 text-sm">
              {accounts.slice(0, 4).map((a) => (
                <li key={a.salonId} className="flex justify-between gap-3 py-1.5">
                  <span className="truncate">{a.salonName}</span>
                  <span className={`shrink-0 font-bold ${a.netCents > 0 ? "text-emerald-700" : a.netCents < 0 ? "text-amber-700" : "text-zinc-500"}`}>
                    {a.netCents > 0 ? `receber ${formatCents(a.netCents)}` : a.netCents < 0 ? `pagar ${formatCents(-a.netCents)}` : "ok"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </Link>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-extrabold text-brand-ink">Seu link de indicação</p>
            <p className="break-all text-sm text-zinc-600">{d.link}</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => copy("link", d.link)}>{copied === "link" ? "Copiado!" : "Copiar"}</Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(share)}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
            >
              WhatsApp
            </a>
          </div>
        </div>
        <Link href="/representante/divulgar" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand-rose">
          Link da Play Store e outros materiais <Icon name="arrow" className="h-4 w-4" />
        </Link>
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold text-brand-ink">Como ganhar, em 4 passos</h2>
        <ol className="mt-3 divide-y divide-zinc-100">
          {steps.map((s, i) => (
            <li key={s.title}>
              <Link href={s.href} className="flex items-center gap-3 py-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-extrabold ${
                    s.done ? "bg-emerald-100 text-emerald-700" : "bg-brand text-white"
                  }`}
                >
                  {s.done ? <Icon name="check" className="h-5 w-5" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-brand-ink">{s.title}</span>
                  <span className="block text-sm text-zinc-500">{s.text}</span>
                </span>
                <Icon name="arrow" className="h-4 w-4 shrink-0 text-brand-muted" />
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Só conta o salão que se cadastrar pelo seu link ou com o seu código <b>{d.code}</b>.
        </p>
      </Card>
    </>
  );
}
