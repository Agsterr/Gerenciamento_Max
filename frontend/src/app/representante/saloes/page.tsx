"use client";

import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorMessage, Field } from "@/components/ui";
import { api } from "@/lib/api";
import { formatCents, formatDate } from "@/lib/format";
import type { RepDashboard, RepInvite } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { RepTitle } from "../shared";

const SALON_STATUS = {
  PAGANDO: ["Pagando", "bg-emerald-100 text-emerald-800"],
  TESTE: ["Em teste grátis", "bg-amber-100 text-amber-800"],
  VENCIDO: ["Plano vencido", "bg-zinc-200 text-zinc-700"],
} as const;

/** Salões indicados pelo representante e convites para quem já usa o app. */
export default function RepSalonsPage() {
  const { data: d, error } = useApi<RepDashboard>("/api/representative/me");
  const paying = d?.salons.filter((s) => s.status === "PAGANDO").length ?? 0;
  const trial = d?.salons.filter((s) => s.status === "TESTE").length ?? 0;
  return (
    <>
      <RepTitle title="Salões" text="Quem se cadastrou pelo seu link ou com o seu código, e os convites que você mandou." />
      <ErrorMessage message={error} />
      {d && (
        <div className="grid grid-cols-3 gap-3">
          <MiniStat label="Indicados" value={d.salons.length} />
          <MiniStat label="Pagando" value={paying} tone="text-emerald-700" />
          <MiniStat label="Em teste" value={trial} tone="text-amber-700" />
        </div>
      )}
      <Card>
        <h2 className="mb-2 text-lg font-extrabold text-brand-ink">Meus salões</h2>
        {!d ? (
          <p className="text-zinc-500">Carregando...</p>
        ) : d.salons.length === 0 ? (
          <Empty>Ninguém se cadastrou pelo seu link ainda. Vá em Divulgar e mande o seu link.</Empty>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {d.salons.map((s) => {
              const [label, cls] = SALON_STATUS[s.status];
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="font-bold">{s.name}</p>
                    <p className="text-xs text-zinc-500">Cadastrado em {formatDate(s.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <Badge className={cls}>{label}</Badge>
                    <p className="mt-1 text-xs text-zinc-500">
                      {s.paidMonths} {s.paidMonths === 1 ? "mês pago" : "meses pagos"} · {formatCents(s.earnedCents)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Invites />
    </>
  );
}

function MiniStat({ label, value, tone = "text-brand-ink" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="shadow-soft rounded-2xl bg-white p-3 text-center">
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
      <p className="text-xs font-semibold text-zinc-500">{label}</p>
    </div>
  );
}

const INVITE_STYLE: Record<string, [string, string]> = {
  PENDING: ["Pendente", "bg-amber-100 text-amber-800"],
  WAITING: ["Em espera", "bg-sky-100 text-sky-800"],
  ACTIVE: ["Sua cabeleireira", "bg-emerald-100 text-emerald-800"],
  DECLINED: ["Recusado", "bg-zinc-200 text-zinc-700"],
  REPLACED: ["Encerrado", "bg-zinc-200 text-zinc-700"],
};

/** Convite para uma cabeleireira que já usa o app. Se ela já foi indicada por outro fornecedor, fica pendente e sem comissão. */
function Invites() {
  const { data: invites, error, reload } = useApi<RepInvite[]>("/api/representative/invites");
  const [target, setTarget] = useState("");
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setMsg(undefined);
    try {
      await api.post("/api/representative/invites", { salon: target });
      setTarget("");
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-extrabold text-brand-ink">Convidar um salão que já usa o app</h2>
      <p className="mb-3 text-sm text-zinc-600">
        Informe o link de agendamento dela (salaomax.../s/nome) ou o e-mail do dono. Ela aceita no painel dela. Se ela já foi indicada por outro fornecedor, o convite
        fica pendente e você só ganha comissão se ela parar de pagar e voltar a assinar.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Link do salão ou e-mail do dono" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <Button disabled={busy || !target.trim()} onClick={send}>
          Enviar convite
        </Button>
      </div>
      <ErrorMessage message={error ?? msg} />
      {invites && invites.length > 0 && (
        <ul className="mt-4 space-y-2">
          {invites.map((i) => {
            const [label, color] = INVITE_STYLE[i.status] ?? [i.status, "bg-zinc-100"];
            return (
              <li key={i.id} className="rounded-xl border border-zinc-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{i.salonName}</p>
                  <div className="flex items-center gap-2">
                    <Badge className={color}>{label}</Badge>
                    {(i.status === "PENDING" || i.status === "WAITING") && (
                      <button
                        className="text-xs font-semibold text-zinc-500 hover:text-brand-rose"
                        onClick={async () => {
                          await api.del(`/api/representative/invites/${i.id}`);
                          reload();
                        }}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
                <p className={`mt-1 ${i.blockedByOther ? "font-semibold text-amber-800" : "text-zinc-600"}`}>{i.message}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
