"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/ui";
import { api } from "@/lib/api";
import type { RepDashboard, User } from "@/lib/types";
import { GuidedFlow, type GuideStep } from "./GuidedFlow";
import {
  customerSteps,
  inviteSteps,
  productSteps,
  professionalSteps,
  repContactSteps,
  repDeliverySteps,
  repFirstSteps,
  repInviteSteps,
  repProductSteps,
  salonFirstSteps,
  serviceSteps,
} from "./flows";

type Action = { label: string; icon: string; steps: () => GuideStep[] };
type Help = { title: string; intro: string; tips: string[]; actions?: Action[] };

/** Ajuda de cada página do painel do salão (pelo endereço). */
function salonHelp(path: string, user: User): Help {
  const service: Action = { label: "Cadastrar um serviço", icon: "scissors", steps: () => serviceSteps(false) };
  const invite: Action = { label: "Mandar meu link para as clientes", icon: "share", steps: () => inviteSteps(user.salonSlug) };
  const pages: [string, Help][] = [
    ["/painel/clientes", {
      title: "Como usar Clientes",
      intro: "Todas as suas clientes, com telefone e histórico.",
      tips: ["Novo cliente: cadastra uma nova", "Busque pelo nome ou pelo telefone", "Clique na cliente para ver tudo o que ela já fez", "Quem agenda pelo seu link entra aqui sozinha"],
      actions: [{ label: "Cadastrar uma cliente", icon: "users", steps: () => customerSteps(false) }, invite],
    }],
    ["/painel/servicos", {
      title: "Como usar Serviços",
      intro: "O que a cliente escolhe ao agendar: nome, preço e tempo.",
      tips: ["Novo: cadastra um serviço", "O tempo do serviço ocupa a agenda da profissional", "Serviço inativo some do agendamento online"],
      actions: [service],
    }],
    ["/painel/profissionais", {
      title: "Como usar Profissionais",
      intro: "Cada profissional tem a própria agenda e a própria comissão.",
      tips: ["Novo: cadastra uma profissional", "As categorias definem que serviços ela faz", "A comissão é calculada em cada atendimento finalizado"],
      actions: [{ label: "Cadastrar uma profissional", icon: "users", steps: () => professionalSteps(null, false) }],
    }],
    ["/painel/produtos", {
      title: "Como usar Produtos",
      intro: "Estoque, custo e preço de venda dos seus produtos.",
      tips: ["Novo: cadastra um produto", "Movimentar: dá entrada (compra) ou baixa (venda, uso, perda)", "O sistema avisa quando o estoque passa do mínimo"],
      actions: [{ label: "Cadastrar um produto", icon: "box", steps: () => productSteps(false) }],
    }],
    ["/painel/financeiro", {
      title: "Como usar o Financeiro",
      intro: "Entradas, saídas, comissões e o lucro do salão.",
      tips: ["Escolha o período no alto", "Os atendimentos finalizados entram sozinhos", "Lance as despesas para ver o lucro de verdade"],
    }],
    ["/painel/configuracoes", {
      title: "Como usar Configurações",
      intro: "Dados do salão, horário de funcionamento e o seu link.",
      tips: ["O link de agendamento fica aqui", "Horário de funcionamento: os dias e horas em que dá para agendar"],
      actions: [invite],
    }],
    ["/painel", {
      title: "Como usar a Agenda",
      intro: "Os horários de cada dia, de toda a equipe.",
      tips: [
        "+ Agendar: escolha a cliente, o serviço e a hora",
        "Clique num horário para confirmar, começar, finalizar ou cancelar",
        "Troque de dia pelas setas ou pelo calendário",
        "O sino mostra os avisos: agendamento novo, cancelamento, confirmação",
      ],
      actions: [service, invite],
    }],
  ];
  const found = pages.find(([p]) => (p === "/painel" ? path === p : path.startsWith(p)));
  return (
    found?.[1] ?? {
      title: "Como usar esta página",
      intro: "Cada item do menu cuida de uma parte do salão.",
      tips: ["Agenda: os horários do dia", "Clientes, Serviços, Profissionais e Produtos: os cadastros", "Financeiro: entradas, saídas e lucro"],
    }
  );
}

/** Ajuda de cada aba da área do representante. */
function repHelp(path: string, rep?: RepDashboard): Help {
  const product: Action = { label: "Cadastrar um produto na loja", icon: "store", steps: () => repProductSteps(false) };
  const extra = (a: Action | null) => (a ? [a] : []);
  const invite = rep ? { label: "Convidar um salão pelo WhatsApp", icon: "share", steps: () => repInviteSteps(rep) } : null;
  const contact = rep ? { label: "Atualizar meu WhatsApp e Pix", icon: "wallet", steps: () => repContactSteps(rep) } : null;
  const delivery: Action = { label: "Escolher como eu entrego", icon: "pin", steps: () => repDeliverySteps() };
  const pages: [string, Help][] = [
    ["/representante/divulgar", {
      title: "Como divulgar",
      intro: "Tudo pronto para mandar aos salões.",
      tips: ["Copie seu link ou mande direto no WhatsApp", "Use as mensagens prontas", "Quem se cadastrar pelo seu link fica ligado a você"],
      actions: extra(invite),
    }],
    ["/representante/saloes", {
      title: "Como usar Salões",
      intro: "Os salões que se cadastraram pelo seu link.",
      tips: ["Em teste: ainda nos dias grátis", "Pagando: você recebe a comissão todo mês", "Chame no WhatsApp quem está perto de acabar o teste"],
      actions: extra(invite),
    }],
    ["/representante/ganhos", {
      title: "Como usar Ganhos",
      intro: "Suas comissões e para onde vai o dinheiro.",
      tips: ["Cadastre a chave Pix para receber", "A comissão fica em espera alguns dias antes de liberar", "Seu WhatsApp aparece para os salões nos acertos"],
      actions: extra(contact),
    }],
    ["/representante/loja", {
      title: "Como usar a Loja",
      intro: "Venda seus produtos aos salões que você indicou.",
      tips: [
        "Produtos: cadastre com foto, preço e prazo de entrega",
        "Pedidos: aceite, entregue e marque como pago",
        "Acertos: quanto cada salão te deve e o que você deve a ele",
        "Relatório: vendas do mês e os mais vendidos",
      ],
      actions: [product, delivery],
    }],
    ["/representante", {
      title: "Como usar o Início",
      intro: "O resumo do que você ganha.",
      tips: ["Quanto você recebe por mês e quantos salões pagam", "Quantas pessoas abriram o seu link", "Simulador: quanto dá com mais salões"],
      actions: [...extra(invite), product, ...extra(contact)],
    }],
  ];
  const found = pages.find(([p]) => (p === "/representante" ? path === p : path.startsWith(p)));
  return found?.[1] ?? pages[pages.length - 1][1];
}

const doneKey = (u: User) => `guide_first_steps_done_${u.id}`;
const isDone = (u: User) => {
  try {
    return localStorage.getItem(doneKey(u)) === "1";
  } catch {
    return true; // sem armazenamento (aba anônima bloqueada): não insiste
  }
};
const markDone = (u: User) => {
  try {
    localStorage.setItem(doneKey(u), "1");
  } catch {
    /* sem armazenamento: tudo bem */
  }
};

async function count(path: string) {
  const r = await api.get<unknown>(path);
  if (Array.isArray(r)) return r.length;
  const page = r as { total?: number; items?: unknown[] };
  return page?.total ?? page?.items?.length ?? 0;
}

/**
 * Botão ? do alto da tela: explica a página atual e faz cadastros passo a passo.
 * Também abre sozinho os primeiros passos, uma vez, para quem está começando (salão sem nenhum cadastro;
 * representante sem salões, WhatsApp nem Pix). Quem já usa nunca vê nada além do botão.
 */
export function GuideButton({ user, className = "" }: { user: User; className?: string }) {
  const path = usePathname();
  const [helpOpen, setHelpOpen] = useState(false);
  const [flow, setFlow] = useState<{ title: string; steps: GuideStep[]; first?: boolean }>();
  const [rep, setRep] = useState<RepDashboard>();
  const isRep = user.role === "REPRESENTATIVE";
  const owner = user.role === "OWNER";

  useEffect(() => {
    if (!isRep) return;
    api.get<RepDashboard>("/api/representative/me").then(setRep).catch(() => undefined);
  }, [isRep]);

  // primeiro acesso
  useEffect(() => {
    if (isDone(user) || (!owner && !isRep)) return;
    let cancel = false;
    (async () => {
      try {
        if (owner) {
          const counts = await Promise.all(["/api/services", "/api/customers", "/api/products"].map(count));
          if (cancel) return;
          markDone(user);
          if (counts.some((c) => c > 0)) return;
          setFlow({ title: "Primeiros passos", steps: salonFirstSteps(user), first: true });
        } else {
          const me = await api.get<RepDashboard>("/api/representative/me");
          if (cancel) return;
          markDone(user);
          if (me.salons.length > 0 || me.phone || me.pixKey) return;
          setFlow({ title: "Primeiros passos", steps: repFirstSteps(me), first: true });
        }
      } catch {
        /* sem internet: tenta na próxima vez */
      }
    })();
    return () => {
      cancel = true;
    };
  }, [user, owner, isRep]);

  const help = isRep ? repHelp(path, rep) : salonHelp(path, user);
  const actions = owner || isRep ? help.actions ?? [] : [];
  const firstSteps = owner ? () => salonFirstSteps(user) : isRep && rep ? () => repFirstSteps(rep) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        aria-label="Como usar esta tela"
        title="Como usar esta tela"
        className={`flex h-9 w-9 items-center justify-center rounded-full text-brand-muted hover:bg-[#FFF1F6] hover:text-brand-rose ${className}`}
      >
        <Icon name="help" className="h-6 w-6" />
      </button>
      {/* no corpo da página: a barra do alto (com desfoque) prenderia a janela dentro dela */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            <Modal title={help.title} open={helpOpen} onClose={() => setHelpOpen(false)}>
              <p className="-mt-2 text-sm text-zinc-600">{help.intro}</p>
              <ul className="mt-4 space-y-2.5">
                {help.tips.map((t) => (
                  <li key={t} className="flex gap-2.5 text-sm text-zinc-800">
                    <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand-rose" /> {t}
                  </li>
                ))}
              </ul>
              {(actions.length > 0 || firstSteps) && (
                <>
                  <p className="mt-5 text-sm font-extrabold text-brand-ink">Fazer passo a passo comigo</p>
                  <div className="mt-2 space-y-2">
                    {actions.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          setFlow({ title: "Passo a passo", steps: a.steps() });
                        }}
                        className="flex w-full items-center gap-3 rounded-2xl border border-[#F1E3EB] px-4 py-3 text-left font-bold text-brand-ink hover:border-brand-rose hover:text-brand-rose"
                      >
                        <Icon name={a.icon} className="h-5 w-5 text-brand-rose" /> {a.label}
                      </button>
                    ))}
                    {firstSteps && (
                      <button
                        type="button"
                        onClick={() => {
                          setHelpOpen(false);
                          setFlow({ title: "Primeiros passos", steps: firstSteps(), first: true });
                        }}
                        className="flex items-center gap-2 px-1 py-2 text-sm font-bold text-brand-rose hover:underline"
                      >
                        <Icon name="replay" className="h-4 w-4" /> Ver os primeiros passos de novo
                      </button>
                    )}
                  </div>
                </>
              )}
            </Modal>
            {flow && (
              <GuidedFlow
                title={flow.title}
                steps={flow.steps}
                onClose={(finished) => {
                  setFlow(undefined);
                  // o que foi cadastrado aparece nas listas da página
                  if (finished || flow.first || flow.steps.length > 1) window.location.reload();
                }}
              />
            )}
          </>,
          document.body,
        )}
    </>
  );
}
