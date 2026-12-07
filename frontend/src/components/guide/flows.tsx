"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { SHOP_CATEGORIES } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { num, type GuideStep, type Values } from "./GuidedFlow";

/* Passos guiados do painel do salão e do representante (os mesmos do app de gestão). */

const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";

// ---------- salão ----------

export function serviceSteps(intro = true): GuideStep[] {
  const section = intro ? "Seu primeiro serviço" : "Novo serviço";
  return [
    ...(intro
      ? [
          {
            kind: "info",
            section,
            icon: "scissors",
            title: "Vamos cadastrar um serviço",
            text: "Serviço é o que suas clientes agendam: corte, escova, unha... Com ele cadastrado, já dá para marcar horários.",
            button: "Cadastrar serviço",
          } as GuideStep,
        ]
      : []),
    {
      kind: "ask",
      section,
      key: "service.name",
      question: () => "Qual serviço você mais faz?",
      placeholder: "Ex.: Corte feminino",
      suggestions: ["Corte feminino", "Escova", "Manicure", "Design de sobrancelha", "Corte masculino"],
    },
    {
      kind: "ask",
      section,
      key: "service.price",
      type: "money",
      question: (v) => `Quanto custa ${v["service.name"]}?`,
      help: "O valor que a cliente paga. Dá para mudar quando quiser.",
      placeholder: "50,00",
    },
    {
      kind: "ask",
      section,
      key: "service.duration",
      type: "number",
      question: () => "Quanto tempo leva?",
      help: "Em minutos. A agenda usa isso para não marcar duas clientes no mesmo horário.",
      placeholder: "60",
      suffix: "min",
      suggestions: ["30", "45", "60", "90", "120"],
    },
    {
      kind: "save",
      section,
      save: (v) =>
        api.post("/api/services", {
          name: v["service.name"],
          price: num(v, "service.price"),
          cost: 0,
          durationMinutes: Math.min(600, Math.max(5, Math.round(num(v, "service.duration")))),
          active: true,
        }),
      done: (v) => `Pronto! Cadastrei: ${v["service.name"]}`,
      doneText: "Para pôr mais serviços depois: menu Serviços › Novo.",
    },
  ];
}

export function professionalSteps(meName: string | null, intro = true): GuideStep[] {
  const section = "Quem atende";
  return [
    ...(intro
      ? [
          {
            kind: "info",
            section,
            icon: "users",
            title: "Quem atende no salão?",
            text: "A agenda é separada por profissional. Se só você atende, cadastre só você. Se tem equipe, comece por você e ponha as outras depois.",
          } as GuideStep,
        ]
      : []),
    {
      kind: "ask",
      section,
      key: "pro.name",
      question: () => (meName ? "Qual nome aparece para as clientes?" : "Qual o nome da profissional?"),
      help: meName ? "Já deixamos o seu nome. Pode trocar, se quiser." : undefined,
      initial: meName ? () => meName : undefined,
      placeholder: "Ex.: Ana",
    },
    {
      kind: "ask",
      section,
      key: "pro.commission",
      type: "number",
      question: (v) => `Quanto ${v["pro.name"]} ganha de comissão?`,
      help: "Em %. Se é você, a dona, deixe 0. A comissão de cada atendimento é calculada sozinha.",
      placeholder: "0",
      suffix: "%",
      initial: meName ? () => "0" : undefined,
      suggestions: ["0", "30", "40", "50"],
    },
    {
      kind: "save",
      section,
      save: (v) =>
        api.post("/api/professionals", {
          name: v["pro.name"],
          commissionPercent: Math.min(100, num(v, "pro.commission")),
          active: true,
          categories: [],
        }),
      done: (v) => `${v["pro.name"]} está na agenda!`,
      doneText: "Mais gente na equipe: menu Profissionais › Novo.",
    },
  ];
}

export function productSteps(intro = true, optional = false): GuideStep[] {
  const section = "Produtos";
  return [
    ...(intro
      ? [
          {
            kind: "info",
            section,
            icon: "box",
            title: "Você vende ou usa produtos?",
            text: "Cadastrando, o sistema controla o estoque, avisa quando está acabando e mostra o lucro de cada venda. Os que têm preço de venda aparecem na vitrine para suas clientes.",
            button: "Cadastrar um produto",
            skip: optional ? "Agora não" : undefined,
          } as GuideStep,
        ]
      : []),
    { kind: "ask", section, key: "product.name", question: () => "Qual o nome do produto?", placeholder: "Ex.: Shampoo hidratante 300 ml" },
    {
      kind: "ask",
      section,
      key: "product.cost",
      type: "money",
      question: () => "Quanto você pagou em cada um?",
      help: "O preço de custo. Serve para calcular o seu lucro.",
      placeholder: "25,00",
    },
    { kind: "ask", section, key: "product.sale", type: "money", question: () => "Por quanto você vende?", help: "Se é só para usar no salão, digite 0.", placeholder: "45,00" },
    {
      kind: "ask",
      section,
      key: "product.qty",
      type: "number",
      question: () => "Quantos você tem agora?",
      help: "O estoque de hoje. Depois, cada venda ou uso desconta sozinho.",
      placeholder: "0",
      suffix: "un.",
    },
    {
      kind: "save",
      section,
      save: async (v) => {
        const created = await api.post<{ id: number }>("/api/products", {
          name: v["product.name"],
          unit: "un",
          costPrice: num(v, "product.cost"),
          salePrice: num(v, "product.sale"),
          minStock: 0,
          active: true,
          showcase: num(v, "product.sale") > 0,
        });
        const qty = num(v, "product.qty");
        if (qty > 0 && created?.id) {
          await api.post(`/api/products/${created.id}/movements`, { type: "IN", quantity: qty, unitValue: num(v, "product.cost") });
        }
      },
      done: (v) => `Pronto! Cadastrei: ${v["product.name"]}`,
      doneText: "Entrada e baixa de estoque: menu Produtos › Movimentar.",
    },
  ];
}

export function customerSteps(intro = true): GuideStep[] {
  const section = "Clientes";
  return [
    ...(intro
      ? [
          {
            kind: "info",
            section,
            icon: "users",
            title: "Agora, uma cliente",
            text: "Com o telefone dela, o sistema manda lembrete do horário pelo WhatsApp e guarda o histórico de tudo que ela fez.",
            tips: ["Quem agenda pelo seu link entra aqui sozinha"],
            button: "Cadastrar cliente",
          } as GuideStep,
        ]
      : []),
    { kind: "ask", section, key: "customer.name", question: () => "Qual o nome da cliente?", placeholder: "Ex.: Juliana Souza" },
    {
      kind: "ask",
      section,
      key: "customer.phone",
      type: "phone",
      question: (v) => `Qual o WhatsApp de ${first(v["customer.name"] ?? "")}?`,
      help: "Com DDD.",
      placeholder: "11 98765-4321",
    },
    {
      kind: "save",
      section,
      save: (v) => api.post("/api/customers", { name: v["customer.name"], phone: (v["customer.phone"] ?? "").replace(/\D/g, "") }),
      done: (v) => `${first(v["customer.name"] ?? "")} está nos seus clientes!`,
      doneText: "Clique no nome dela, em Clientes, para ver o histórico.",
    },
  ];
}

/** Link com "Copiar" e "WhatsApp", usado no passo "convide suas clientes" e no do representante. */
function LinkBox({ url, message }: { url: string; message: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="bg-brand mt-5 rounded-3xl p-4 text-white shadow-glow">
      <p className="flex items-center gap-2 font-extrabold">
        <Icon name="share" className="h-5 w-5" /> Seu link
      </p>
      <p className="mt-2 break-all rounded-xl bg-white/15 px-3 py-2 text-sm font-bold">{url}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="rounded-xl bg-white px-3 py-2.5 font-extrabold text-brand-rose"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              window.prompt("Copie o link:", url);
            }
          }}
        >
          {copied ? "Copiado!" : "Copiar"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-emerald-600 px-3 py-2.5 text-center font-extrabold text-white"
        >
          WhatsApp
        </a>
      </div>
    </div>
  );
}

export function inviteSteps(slug: string | null): GuideStep[] {
  return [
    {
      kind: "custom",
      section: "Convide suas clientes",
      render: (_v, next) => {
        const url = `${typeof window === "undefined" ? "" : window.location.origin}/s/${slug ?? ""}`;
        return (
          <>
            <h2 className="text-2xl font-extrabold text-brand-ink">Mande seu link para as clientes</h2>
            <p className="mt-2 text-zinc-700">
              Por ele, a cliente vê seus serviços, preços e produtos, escolhe o horário livre e agenda sozinha, a qualquer hora. O horário cai direto na sua
              agenda.
            </p>
            <LinkBox url={url} message={`Agende seu horário comigo: ${url}`} />
            <ul className="mt-4 space-y-2 text-sm text-zinc-700">
              {["Mande no WhatsApp ou ponha no status", "Coloque na bio do Instagram", "O link fica sempre em Configurações"].map((t) => (
                <li key={t} className="flex gap-2">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand-rose" /> {t}
                </li>
              ))}
            </ul>
            <button type="button" onClick={next} className="bg-brand mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-extrabold text-white shadow-glow">
              Continuar <Icon name="arrow" className="h-5 w-5" />
            </button>
          </>
        );
      },
    },
  ];
}

export function salonFirstSteps(user: { name: string; salonSlug: string | null }): GuideStep[] {
  return [
    {
      kind: "info",
      section: "Boas-vindas",
      icon: "hand",
      title: `Olá, ${first(user.name)}! Que bom ter você aqui.`,
      text: "Vou te ensinar a usar o sistema enquanto a gente deixa seu salão pronto. É rapidinho: você responde uma pergunta por vez e eu cadastro tudo.",
      tips: ["Seu primeiro serviço", "Quem atende", "Um produto (se quiser)", "Sua primeira cliente", "O link para as clientes agendarem sozinhas"],
      button: "Vamos começar",
      skip: "Já sei usar, pular tudo",
      skipEndsFlow: true,
    },
    ...serviceSteps(),
    ...professionalSteps(user.name),
    ...productSteps(true, true),
    ...customerSteps(),
    ...inviteSteps(user.salonSlug),
    {
      kind: "info",
      section: "Tudo pronto",
      icon: "sparkles",
      title: `Seu salão está pronto, ${first(user.name)}!`,
      text: "Agora é só usar. Algumas dicas para o dia a dia:",
      tips: [
        "Na Agenda, clique em + Agendar para marcar um horário",
        "Clique num horário para confirmar, começar ou finalizar",
        "No menu ficam Serviços, Profissionais e Produtos para cadastrar mais",
        "Ficou com dúvida? Clique no ? no alto da tela",
      ],
      button: "Ir para a agenda",
    },
  ];
}

// ---------- representante ----------

export function repProductSteps(intro = true, optional = false): GuideStep[] {
  const section = "Sua loja";
  const cats = SHOP_CATEGORIES.PRODUCT as readonly string[];
  return [
    ...(intro
      ? [
          {
            kind: "info",
            section,
            icon: "store",
            title: "Venda seus produtos para os salões",
            text: "Na loja, os salões que você indicou veem seus produtos no app e fazem o pedido. Você recebe o pedido, entrega e controla quem pagou.",
            tips: ["7 dias grátis para testar", "Os salões podem mostrar seus produtos às clientes deles"],
            button: "Cadastrar um produto",
            skip: optional ? "Agora não" : undefined,
          } as GuideStep,
        ]
      : []),
    { kind: "ask", section, key: "rp.name", question: () => "Qual o nome do produto?", placeholder: "Ex.: Kit hidratação 1 L" },
    {
      kind: "ask",
      section,
      key: "rp.category",
      question: () => "De que tipo ele é?",
      help: "Clique numa categoria (ou escreva outra).",
      placeholder: "Ex.: Cabelo",
      suggestions: cats.slice(0, 8),
    },
    { kind: "ask", section, key: "rp.cost", type: "money", question: () => "Quanto ele custa para você?", help: "Só você vê. Serve para mostrar o seu lucro.", placeholder: "30,00" },
    {
      kind: "ask",
      section,
      key: "rp.price",
      type: "money",
      question: () => "Por quanto você vende ao salão?",
      placeholder: "55,00",
    },
    {
      kind: "save",
      section,
      save: (v: Values) =>
        api.post("/api/representative/shop/products", {
          name: v["rp.name"],
          description: "",
          kind: "PRODUCT",
          category: v["rp.category"],
          costCents: Math.round(num(v, "rp.cost") * 100),
          suggestedCents: Math.round(num(v, "rp.price") * 100),
          promoCents: null,
          promoUntil: null,
          active: true,
          deliveryDays: null,
          autoShowcase: false,
          customerAllowed: true,
        }),
      done: (v) => `Pronto! ${v["rp.name"]} está na sua loja`,
      doneText: "Foto, prazo de entrega e promoção: aba Loja › Produtos › Editar.",
    },
  ];
}

export function repFirstSteps(rep: { name: string; link: string }): GuideStep[] {
  return [
    {
      kind: "info",
      section: "Boas-vindas",
      icon: "hand",
      title: `Olá, ${first(rep.name)}! Boas-vindas ao time!`,
      text: "Você ganha todo mês por cada salão que indicar e que pagar o Salão Max. Vou te mostrar como funciona e deixar tudo pronto em 2 minutos.",
      tips: ["Seu WhatsApp", "Sua chave Pix (para receber)", "Seu link de indicação", "Sua loja de produtos (se quiser)"],
      button: "Vamos começar",
      skip: "Já sei usar, pular tudo",
      skipEndsFlow: true,
    },
    {
      kind: "ask",
      section: "Seus dados",
      key: "rep.phone",
      type: "phone",
      question: () => "Qual o seu WhatsApp?",
      help: "Os salões usam para falar com você sobre pedidos e acertos.",
      placeholder: "11 98765-4321",
    },
    {
      kind: "ask",
      section: "Seus dados",
      key: "rep.pix",
      question: () => "Qual a sua chave Pix?",
      help: "É para onde vão as suas comissões. Pode ser CPF, e-mail, telefone ou chave aleatória.",
      placeholder: "Ex.: seu CPF",
      optional: true,
    },
    {
      kind: "save",
      section: "Seus dados",
      save: async (v) => {
        await api.put("/api/representative/phone", { phone: v["rep.phone"] });
        if (v["rep.pix"]) await api.put("/api/representative/pix", { pixKey: v["rep.pix"] });
      },
      done: () => "Dados salvos!",
      doneText: "Dá para mudar quando quiser, na aba Ganhos.",
    },
    {
      kind: "custom",
      section: "Seu link",
      render: (_v, next) => (
        <>
          <h2 className="text-2xl font-extrabold text-brand-ink">Este é o seu link de indicação</h2>
          <p className="mt-2 text-zinc-700">
            Mande para os salões. Quem se cadastrar por ele fica ligado a você para sempre, e você recebe enquanto o salão pagar.
          </p>
          <LinkBox url={rep.link} message={`Conheça o Salão Max: agenda online, clientes e financeiro do seu salão no celular. Teste grátis: ${rep.link}`} />
          <ul className="mt-4 space-y-2 text-sm text-zinc-700">
            {["Mande para os salões que você já visita", "Ponha no status e nos grupos de cabeleireiras", "Na aba Divulgar tem mensagens e imagens prontas"].map((t) => (
              <li key={t} className="flex gap-2">
                <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand-rose" /> {t}
              </li>
            ))}
          </ul>
          <button type="button" onClick={next} className="bg-brand mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-extrabold text-white shadow-glow">
            Continuar <Icon name="arrow" className="h-5 w-5" />
          </button>
        </>
      ),
    },
    ...repProductSteps(true, true),
    {
      kind: "info",
      section: "Tudo pronto",
      icon: "sparkles",
      title: `Tudo pronto, ${first(rep.name)}!`,
      text: "Agora é divulgar. Para acompanhar:",
      tips: [
        "Início: quanto você ganha e quantas pessoas abriram seu link",
        "Salões: quem se cadastrou e quem já paga",
        "Ganhos: suas comissões e o Pix",
        "Ficou com dúvida? Clique no ? no alto da tela",
      ],
      button: "Ir para o início",
    },
  ];
}
