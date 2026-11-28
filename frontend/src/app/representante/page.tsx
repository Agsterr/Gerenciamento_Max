"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Empty, ErrorMessage, Field, Stat } from "@/components/ui";
import { api, playGestaoUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCents, formatDate } from "@/lib/format";
import type { RepDashboard, RepInvite } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const SALON_STATUS = {
  PAGANDO: ["Pagando", "bg-emerald-100 text-emerald-800"],
  TESTE: ["Em teste grátis", "bg-amber-100 text-amber-800"],
  VENCIDO: ["Plano vencido", "bg-zinc-200 text-zinc-700"],
} as const;

const COMMISSION_STATUS = {
  PENDING: ["Em espera", "bg-amber-100 text-amber-800"],
  AVAILABLE: ["Disponível", "bg-sky-100 text-sky-800"],
  PAID: ["Pago", "bg-emerald-100 text-emerald-800"],
  REVERSED: ["Estornado", "bg-rose-100 text-rose-800"],
} as const;

/** Painel do representante: link de indicação, salões indicados e o que ele tem a receber. */
export default function RepresentativePage() {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (ready && !user) router.replace("/login");
    else if (ready && user && user.role !== "REPRESENTATIVE") router.replace(user.role === "PLATFORM_ADMIN" ? "/plataforma" : "/painel");
  }, [ready, user, router]);

  if (!user || user.role !== "REPRESENTATIVE") return <p className="p-8 text-center text-zinc-500">Carregando...</p>;

  return (
    <div className="min-h-screen">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/representante" className="flex items-center gap-2 text-lg font-extrabold">
            <span className="text-brand">Salão Max</span>
            <span className="text-sm font-bold text-brand-muted">Representante</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-zinc-600 sm:inline">{user.name}</span>
            <button
              onClick={() => {
                signOut();
                router.push("/login");
              }}
              className="text-zinc-500 hover:text-brand-rose"
            >
              Sair
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl space-y-5 p-4 md:p-8">
        <Dashboard />
      </main>
    </div>
  );
}

function Dashboard() {
  const { data: d, error, reload } = useApi<RepDashboard>("/api/representative/me");
  const [copied, setCopied] = useState(false);
  const [pix, setPix] = useState<string>();
  const [pixMsg, setPixMsg] = useState<string>();
  const [copiedKey, setCopiedKey] = useState<string>();

  if (error) return <ErrorMessage message={error} />;
  if (!d) return <p className="text-center text-zinc-500">Carregando...</p>;

  const share = `Conheça o Salão Max: agenda e agendamento online para salão de beleza. Veja como funciona e teste grátis: ${d.link}`;
  const base = (() => {
    try {
      return new URL(d.link).origin;
    } catch {
      return "";
    }
  })();
  const materials = [
    {
      key: "tutorial",
      title: "Tutorial do app (para o salão aprender a usar)",
      text: "Passo a passo com fotos: criar o salão, cadastrar serviços, mandar o link para as clientes, usar a agenda e ver o financeiro. Mande depois que o salão criar a conta.",
      url: `${base}/aprenda`,
      msg: `Aqui está o passo a passo para usar o Salão Max no seu salão: ${base}/aprenda`,
    },
    {
      key: "apresentacao",
      title: "Apresentação do Salão Max (para donos de salão)",
      text: "Explica como o aplicativo funciona, a versão web e o app, os preços e o teste grátis. O botão de assinar já leva o seu código.",
      url: d.link,
      msg: `Conheça o Salão Max: veja como funciona e teste grátis. ${d.link}`,
    },
    {
      key: "cliente",
      title: "Como o cliente do salão agenda",
      text: "Passo a passo para quem vai agendar no salão. Serve para o dono mostrar aos clientes dele.",
      url: `${d.link}#cliente`,
      msg: `Veja como é fácil agendar seu horário no salão, em 1 minuto: ${d.link}#cliente`,
    },
    {
      key: "cadastro",
      title: "Cadastro direto (sem apresentação)",
      text: "Leva direto para criar o salão, com o seu código. Use com quem já conhece o aplicativo.",
      url: `${base}/cadastro?ref=${d.code}`,
      msg: `Crie seu salão no Salão Max e teste grátis: ${base}/cadastro?ref=${d.code}`,
    },
  ];
  const pixValue = pix ?? d.pixKey ?? "";
  const play = playGestaoUrl(d.code);
  const playMsg = `Baixe o Salão Max Gestão na Play Store e teste grátis: ${play}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(d!.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copie o link:", d!.link);
    }
  }

  async function copyLink(key: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(undefined), 2000);
    } catch {
      window.prompt("Copie o link:", url);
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

  const steps: [string, React.ReactNode][] = [
    [
      "Cadastre sua chave Pix",
      <>Lá embaixo, em <b>Como você recebe</b>. É para essa chave que vai o seu dinheiro.</>,
    ],
    [
      "Mande o seu link para donos de salão",
      <>
        Use o <b>link de indicação</b> (abre uma apresentação no navegador) ou o <b>link do app na Play Store</b>. Os dois já levam o seu
        código <b>{d.code}</b>: não precisa fazer mais nada.
      </>,
    ],
    [
      "Ajude o salão a começar",
      <>
        O salão testa grátis, sem cartão. Mande o <b>tutorial do app</b> (em Materiais para enviar) e, se puder, mostre o app no seu
        celular.
      </>,
    ],
    [
      `Ganhe ${formatCents(d.commissionCents)} todo mês`,
      <>
        Quando o salão assinar, pelo site ou pela Play, você ganha {formatCents(d.commissionCents)} em cada mês que ele pagar. O valor
        libera {d.holdDays} dias depois do pagamento e cai no seu Pix.
      </>,
    ],
  ];

  return (
    <>
      <Card>
        <h2 className="text-xl font-extrabold text-brand-ink">Como ganhar {formatCents(d.commissionCents)} por mês com cada salão</h2>
        <ol className="mt-4 space-y-4">
          {steps.map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="bg-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-extrabold text-white">{i + 1}</span>
              <div className="min-w-0">
                <p className="font-extrabold text-brand-ink">{title}</p>
                <p className="text-[15px] leading-snug text-zinc-600">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Importante:</b> só conta o salão que criar a conta pelo seu link ou digitar o seu código no cadastro. Se o salão parar de pagar,
          a comissão daquele salão para também.
        </p>
      </Card>

      <Card className="bg-night !text-white">
        <p className="text-sm font-semibold opacity-80">Seu link de indicação</p>
        <p className="mt-1 break-all text-lg font-extrabold">{d.link}</p>
        <p className="mt-1 text-sm opacity-80">
          Código <b>{d.code}</b> · cada mensalidade paga de um salão indicado gera {formatCents(d.commissionCents)} para você.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={copy}>{copied ? "Copiado!" : "Copiar link"}</Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-white px-4 py-2 font-bold text-zinc-800"
          >
            Enviar pelo WhatsApp
          </a>
        </div>
      </Card>

      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
              <path d="M4.2 2.6c-.3.3-.4.7-.4 1.2v16.4c0 .5.1.9.4 1.2l9.1-9.4-9.1-9.4Zm10.3 10.6 2.6 2.7-11 6.3c-.4.2-.8.3-1.1.2l9.5-9.2Zm0-2.4L5 1.6c.3-.1.7 0 1.1.2l11 6.3-2.6 2.7Zm3.9-1.9 3 1.7c.9.5.9 1.8 0 2.3l-3 1.7-2.8-2.9 2.8-2.8Z" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="font-extrabold text-brand-ink">App na Play Store com o seu código</p>
            <p className="text-sm text-zinc-600">
              Para o dono do salão baixar direto no celular Android. Quem instala por este link já abre o cadastro com o seu código
              preenchido, e o salão fica indicado por você.
            </p>
          </div>
        </div>
        <p className="mt-3 break-all rounded-xl bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-800">{play}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={() => copyLink("play", play)}>{copiedKey === "play" ? "Copiado!" : "Copiar link"}</Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(playMsg)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
          >
            WhatsApp
          </a>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Se a pessoa instalar o app de outro jeito, peça para digitar o código <b>{d.code}</b> no campo “Código de indicação” do cadastro.
        </p>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-extrabold text-brand-ink">Minha loja</p>
          <p className="text-sm text-zinc-600">Cadastre produtos e equipamentos e receba os pedidos dos salões que você indicou.</p>
        </div>
        <Link href="/representante/loja" className="bg-brand shadow-glow rounded-xl px-4 py-2 font-bold text-white">
          Abrir a loja
        </Link>
      </Card>

      <Invites />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Disponível para receber" value={formatCents(d.totals.availableCents)} hint="já passou do prazo de estorno" />
        <Stat label="Em espera" value={formatCents(d.totals.releasingCents)} hint={`libera ${d.holdDays} dias após o pagamento`} />
        <Stat label="Já recebido" value={formatCents(d.totals.paidCents)} />
        <Stat label="Perdido por estorno" value={formatCents(d.totals.reversedCents)} />
      </div>

      <Card>
        <details>
        <summary className="cursor-pointer font-extrabold text-brand-ink">Materiais para enviar</summary>
        <p className="mb-3 mt-2 text-sm text-zinc-600">
          Seu link de indicação já abre uma apresentação do aplicativo antes do cadastro, e o seu código segue sozinho. Escolha o que mandar:
        </p>
        <div className="space-y-3">
          {materials.map((m) => (
            <div key={m.key} className="rounded-2xl border border-zinc-200 p-4">
              <p className="font-bold text-brand-ink">{m.title}</p>
              <p className="mt-1 text-sm text-zinc-600">{m.text}</p>
              <p className="mt-2 break-all rounded-xl bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-800">{m.url}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => copyLink(m.key, m.url)}>{copiedKey === m.key ? "Copiado!" : "Copiar link"}</Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(m.msg)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
                >
                  WhatsApp
                </a>
                <a href={m.url} target="_blank" rel="noreferrer" className="rounded-xl bg-zinc-100 px-4 py-2 font-bold text-zinc-800">
                  Ver como fica
                </a>
              </div>
            </div>
          ))}
        </div>
        </details>
      </Card>

      <Card>
        <h2 className="mb-2 font-extrabold text-brand-ink">Como você recebe</h2>
        <p className="mb-3 text-sm text-zinc-600">
          O Salão Max faz o Pix das comissões disponíveis na chave abaixo. Comissão de pagamento estornado ou contestado é perdida;
          se o salão apenas cancelar, o que já foi pago continua seu e só os meses seguintes deixam de contar.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Sua chave Pix" placeholder="CPF, e-mail, telefone ou chave aleatória" className="min-w-0 flex-1" value={pixValue} onChange={(e) => setPix(e.target.value)} />
          <Button onClick={savePix}>Salvar</Button>
        </div>
        {pixMsg && <p className="mt-2 text-sm text-zinc-600">{pixMsg}</p>}
      </Card>

      <Card>
        <h2 className="mb-2 font-extrabold text-brand-ink">Salões que você indicou ({d.salons.length})</h2>
        {d.salons.length === 0 ? (
          <Empty>Ninguém se cadastrou pelo seu link ainda. Compartilhe o link acima.</Empty>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {d.salons.map((s) => {
              const [label, cls] = SALON_STATUS[s.status];
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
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

      <Card>
        <h2 className="mb-2 font-extrabold text-brand-ink">Comissões</h2>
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
      </Card>
    </>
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
      <p className="font-extrabold text-brand-ink">Convidar uma cabeleireira que já usa o app</p>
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
