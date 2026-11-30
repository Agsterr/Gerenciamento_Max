"use client";

import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorMessage, Field, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { formatCents, formatDate } from "@/lib/format";
import type { RepDashboard } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { RepTitle } from "../shared";

const COMMISSION_STATUS = {
  PENDING: ["Em espera", "bg-amber-100 text-amber-800"],
  AVAILABLE: ["Disponível", "bg-sky-100 text-sky-800"],
  PAID: ["Pago", "bg-emerald-100 text-emerald-800"],
  REVERSED: ["Estornado", "bg-rose-100 text-rose-800"],
} as const;

/** Quanto o representante tem a receber, a chave Pix e o histórico de comissões. */
export default function RepEarningsPage() {
  const { data: d, error, reload } = useApi<RepDashboard>("/api/representative/me");
  const [pix, setPix] = useState<string>();
  const [pixMsg, setPixMsg] = useState<string>();
  const [phone, setPhone] = useState<string>();
  const [phoneMsg, setPhoneMsg] = useState<string>();

  if (error) return <ErrorMessage message={error} />;
  if (!d) return <p className="text-center text-zinc-500">Carregando...</p>;
  const pixValue = pix ?? d.pixKey ?? "";
  const phoneValue = phone ?? d.phone ?? "";

  async function savePhone() {
    setPhoneMsg(undefined);
    try {
      await api.put("/api/representative/phone", { phone: phoneValue });
      setPhoneMsg("WhatsApp salvo. Os salões veem um botão para falar com você no acerto.");
      reload();
    } catch (e) {
      setPhoneMsg((e as Error).message);
    }
  }

  async function savePix() {
    setPixMsg(undefined);
    try {
      await api.put("/api/representative/pix", { pixKey: pixValue });
      setPixMsg("Chave Pix salva.");
      reload();
    } catch (e) {
      setPixMsg((e as Error).message);
    }
  }

  return (
    <>
      <RepTitle
        title="Ganhos"
        text={`${formatCents(d.commissionCents)} por mês pago de cada salão. O valor libera ${d.holdDays} dias depois do pagamento e o Salão Max manda no seu Pix.`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Disponível para receber" value={formatCents(d.totals.availableCents)} hint="cai no seu Pix" />
        <Stat label="Em espera" value={formatCents(d.totals.releasingCents)} hint={`libera em ${d.holdDays} dias`} />
        <Stat label="Já recebido" value={formatCents(d.totals.paidCents)} />
        <Stat label="Perdido por estorno" value={formatCents(d.totals.reversedCents)} />
      </div>

      <Card>
        <h2 className="text-lg font-extrabold text-brand-ink">Sua chave Pix</h2>
        <p className="mb-3 text-sm text-zinc-600">É para onde vai o seu dinheiro.</p>
        {!d.pixKey && (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">Cadastre a chave para poder receber.</p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <Field
            label="Chave Pix"
            placeholder="CPF, e-mail, telefone ou chave aleatória"
            className="min-w-0 flex-1"
            value={pixValue}
            onChange={(e) => setPix(e.target.value)}
          />
          <Button onClick={savePix}>Salvar</Button>
        </div>
        {pixMsg && <p className="mt-2 text-sm text-zinc-600">{pixMsg}</p>}
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold text-brand-ink">Seu WhatsApp</h2>
        <p className="mb-3 text-sm text-zinc-600">Aparece para os salões no acerto da loja, para falarem com você.</p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="WhatsApp" placeholder="(11) 99999-9999" inputMode="tel" className="min-w-0 flex-1" value={phoneValue} onChange={(e) => setPhone(e.target.value)} />
          <Button onClick={savePhone}>Salvar</Button>
        </div>
        {phoneMsg && <p className="mt-2 text-sm text-zinc-600">{phoneMsg}</p>}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-extrabold text-brand-ink">Histórico de comissões</h2>
        {d.commissions.length === 0 ? (
          <Empty>Quando um salão indicado pagar a mensalidade, a comissão aparece aqui.</Empty>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {d.commissions.map((c) => {
              // pendente com o prazo de estorno vencido já está disponível para o repasse
              const key = c.status === "PENDING" && new Date(c.availableAt) <= new Date() ? "AVAILABLE" : c.status;
              const [label, cls] = COMMISSION_STATUS[key];
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-bold">{c.salonName}</p>
                    <p className="text-xs text-zinc-500">
                      Pago em {formatDate(c.createdAt)}
                      {c.status === "PENDING" && ` · disponível em ${formatDate(c.availableAt)}`}
                    </p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className={`font-extrabold ${c.status === "REVERSED" ? "text-zinc-400 line-through" : ""}`}>{formatCents(c.amountCents)}</p>
                    <Badge className={cls}>{label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-zinc-500">
          Pagamento estornado ou contestado perde a comissão. Se o salão só cancelar, o que já foi pago continua seu.
        </p>
      </Card>
    </>
  );
}
