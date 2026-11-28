import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { PhoneFrame } from "@/components/PhoneFrame";
import { playGestaoUrl } from "@/lib/api";

export const metadata: Metadata = {
  metadataBase: new URL("https://salaomax.focodev.com.br"),
  title: "Aprenda a usar o Salão Max",
  description: "Passo a passo simples para o salão começar a usar o Salão Max Gestão: cadastro, serviços, link de agendamento, agenda e financeiro.",
  openGraph: {
    title: "Aprenda a usar o Salão Max",
    description: "Em 10 minutos o seu salão está pronto para receber agendamentos pelo celular.",
    images: ["/icon-gestao.png"],
  },
};

type Step = {
  title: string;
  /** Onde fica no app, do jeito que aparece na tela. */
  where?: string;
  items: ReactNode[];
  img?: { src: string; top: string; alt: string };
};

const STEPS: Step[] = [
  {
    title: "Baixe o app e crie o seu salão",
    items: [
      <>Baixe o <b>Salão Max Gestão</b> na Google Play (botão aqui em cima).</>,
      <>Abra o app e toque em <b>Novo por aqui? Cadastre seu salão</b>.</>,
      <>Preencha o nome do salão, o seu nome, e-mail e uma senha. Se alguém te indicou, o código já aparece preenchido.</>,
      <>Pronto: o teste grátis começa na hora, sem cartão.</>,
    ],
    img: { src: "/screens/gestao-agenda.webp", top: "#2F1762", alt: "Agenda do app" },
  },
  {
    title: "Cadastre os serviços e a equipe",
    where: "Aba Cadastros",
    items: [
      <>Em <b>Serviços</b>, toque em <b>Novo</b> e coloque nome, preço e quanto tempo demora (ex.: Escova, R$ 50, 40 min).</>,
      <>Em <b>Equipe</b>, cadastre quem atende. Se é só você, cadastre você mesma.</>,
      <>Em <b>Produtos</b>, se quiser, cadastre o que vende ou usa no salão.</>,
    ],
    img: { src: "/screens/gestao-cadastros.jpg", top: "#291556", alt: "Cadastros de serviços e equipe" },
  },
  {
    title: "Escolha os dias e horários que o salão abre",
    where: "Aba Ajustes → Funcionamento",
    items: [
      <>Marque os dias da semana e o horário de abrir e fechar.</>,
      <>Toque em <b>Salvar funcionamento</b>. As clientes só conseguem marcar nesses horários.</>,
    ],
  },
  {
    title: "Mande o seu link para as clientes",
    where: "Aba Agenda, logo no alto",
    items: [
      <>O cartão <b>Link de agendamento</b> tem o endereço do seu salão. Toque em <b>WhatsApp</b> para mandar ou em <b>Copiar</b>.</>,
      <>Coloque o link na bio do Instagram e no status do WhatsApp.</>,
      <>A cliente abre o link, escolhe o serviço e o horário e informa só nome e WhatsApp. Não precisa baixar nada.</>,
    ],
    img: { src: "/screens/cliente-horarios.webp", top: "#E5267A", alt: "Cliente escolhendo o horário" },
  },
  {
    title: "Use a agenda no dia a dia",
    where: "Aba Agenda",
    items: [
      <>Agendamento novo das clientes chega com aviso no celular.</>,
      <>Para marcar um horário você mesma (cliente que ligou ou chegou na hora), toque em <b>Agendar</b>.</>,
      <>Toque no horário para <b>confirmar</b>, <b>iniciar o atendimento</b> e <b>finalizar</b>. Ao finalizar, o valor entra no financeiro.</>,
    ],
    img: { src: "/screens/gestao-novo.jpg", top: "#150B2D", alt: "Novo agendamento no app" },
  },
  {
    title: "Cadastre suas clientes",
    where: "Aba Clientes",
    items: [
      <>Toque em <b>Cliente</b> e use <b>Importar da agenda do celular</b>: nome e WhatsApp vêm sozinhos.</>,
      <>Quem agenda pelo link já entra na lista automaticamente.</>,
    ],
  },
  {
    title: "Acompanhe quanto o salão ganha",
    where: "Aba Painel → Financeiro",
    items: [
      <>Veja o que entrou, as despesas (aluguel, produtos) e o lucro do mês.</>,
      <>Em <b>Relatório PDF</b> você baixa tudo para guardar ou mandar para o contador.</>,
    ],
    img: { src: "/screens/gestao-financeiro.webp", top: "#291557", alt: "Financeiro do salão" },
  },
  {
    title: "Funciona sem internet",
    items: [
      <>Sem sinal, o app continua abrindo a agenda e os cadastros.</>,
      <>O que você fizer fica guardado e é enviado sozinho quando a internet voltar.</>,
      <>Quer outra cor? Em <b>Ajustes → Cor do aplicativo</b> você troca a cor do app e do ícone.</>,
    ],
    img: { src: "/screens/gestao-offline.webp", top: "#FFF3C4", alt: "App funcionando sem internet" },
  },
];

const FAQ: [string, string][] = [
  ["Esqueci a senha. E agora?", "Na tela de entrar do app, toque em “Esqueci minha senha” e siga o e-mail que chegar."],
  ["Posso usar no computador também?", "Sim. Entre no site salaomax.focodev.com.br com o mesmo e-mail e senha. O que muda num aparece no outro."],
  ["A cliente precisa criar conta?", "Não. Ela só abre o seu link, escolhe o horário e informa nome e WhatsApp."],
  ["Outra pessoa da equipe pode usar?", "Pode. Cadastre a pessoa na Equipe; cada profissional tem a própria agenda."],
];

export default function LearnPage() {
  return (
    <main className="min-h-screen bg-[#FFF7FA] text-brand-ink">
      <header className="bg-night px-4 pb-10 pt-8 text-white">
        <div className="mx-auto max-w-3xl">
          <Link href="/" className="flex items-center gap-2 font-extrabold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-gestao.png" alt="" className="h-9 w-9 rounded-xl" />
            Salão Max
          </Link>
          <h1 className="mt-8 text-3xl font-extrabold tracking-tight sm:text-4xl">Aprenda a usar o Salão Max</h1>
          <p className="mt-2 text-lg text-white/80">
            Siga os passos na ordem. Em uns 10 minutos o seu salão está pronto para receber agendamentos pelo celular.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={playGestaoUrl()}
              target="_blank"
              rel="noreferrer"
              className="bg-brand shadow-glow inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-bold text-white"
            >
              Baixar na Google Play <Icon name="arrow" />
            </a>
            <Link href="/baixar" className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-5 py-3 font-bold ring-1 ring-white/20">
              Outras formas de instalar
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        {STEPS.map((s, i) => (
          <section key={s.title} className="shadow-soft overflow-hidden rounded-3xl bg-white p-5 sm:p-6">
            <div className={s.img ? "grid items-center gap-5 sm:grid-cols-[1fr_180px]" : ""}>
              <div>
                <div className="flex items-center gap-3">
                  <span className="bg-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-white">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-xl font-extrabold leading-tight">{s.title}</h2>
                    {s.where && <p className="text-sm font-bold text-brand-rose">Onde: {s.where}</p>}
                  </div>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {s.items.map((t, k) => (
                    <li key={k} className="flex gap-2.5 text-[17px] leading-snug text-zinc-700">
                      <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {s.img && <PhoneFrame src={s.img.src} top={s.img.top} alt={s.img.alt} className="mx-auto w-40 sm:w-full" />}
            </div>
          </section>
        ))}

        <section className="rounded-3xl bg-white p-5 shadow-soft sm:p-6">
          <h2 className="text-xl font-extrabold">Dúvidas comuns</h2>
          <div className="mt-3 divide-y divide-zinc-100">
            {FAQ.map(([q, a]) => (
              <div key={q} className="py-3">
                <p className="font-bold">{q}</p>
                <p className="mt-1 text-zinc-600">{a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
