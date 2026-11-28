"use client";

import { Card, ErrorMessage } from "@/components/ui";
import { playGestaoUrl } from "@/lib/api";
import type { RepDashboard } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { RepTitle, ShareLink, siteBase, useCopy } from "../shared";

/** Links e materiais para mandar aos salões; todos já levam o código do representante. */
export default function RepSharePage() {
  const { data: d, error } = useApi<RepDashboard>("/api/representative/me");
  const { copied, copy } = useCopy();

  if (error) return <ErrorMessage message={error} />;
  if (!d) return <p className="text-center text-zinc-500">Carregando...</p>;

  const base = siteBase(d.link);
  const play = playGestaoUrl(d.code);
  const materials = [
    {
      key: "assinar",
      title: "Assinar pelo site (mais barato)",
      text: "Para o salão que já usa o app e quer pagar pelo site: Pix, boleto ou cartão, sem a taxa da loja. Ele entra com o e-mail e a senha e cai direto na assinatura.",
      url: `${base}/assinar`,
      msg: `Para assinar o Salão Max pelo site (Pix, boleto ou cartão, mais barato que pela loja), entre aqui com o seu e-mail e senha: ${base}/assinar`,
    },
    {
      key: "tutorial",
      title: "Tutorial do app",
      text: "Para o salão aprender a usar: criar a conta, cadastrar serviços, mandar o link para as clientes. Mande depois que ele se cadastrar.",
      url: `${base}/aprenda`,
      msg: `Aqui está o passo a passo para usar o Salão Max no seu salão: ${base}/aprenda`,
    },
    {
      key: "cliente",
      title: "Como a cliente do salão agenda",
      text: "Mostra como a cliente marca horário em 1 minuto. Bom para o dono ver o que ganha.",
      url: `${d.link}#cliente`,
      msg: `Veja como é fácil agendar seu horário no salão, em 1 minuto: ${d.link}#cliente`,
    },
    {
      key: "cadastro",
      title: "Cadastro direto no site",
      text: "Vai direto para criar o salão, sem apresentação. Para quem já conhece o app.",
      url: `${base}/cadastro?ref=${d.code}`,
      msg: `Crie seu salão no Salão Max e teste grátis: ${base}/cadastro?ref=${d.code}`,
    },
  ];

  return (
    <>
      <RepTitle title="Divulgar" text={`Todos os links já levam o seu código ${d.code}. É só copiar ou mandar pelo WhatsApp.`} />

      <Card className="bg-night !text-white">
        <p className="text-xs font-bold uppercase tracking-wider opacity-70">Principal</p>
        <h2 className="text-lg font-extrabold">Seu link de indicação</h2>
        <p className="text-sm opacity-80">Abre uma apresentação do Salão Max no navegador, com o botão de cadastro.</p>
        <ShareLink
          id="link"
          url={d.link}
          message={`Conheça o Salão Max: agenda e agendamento online para salão de beleza. Veja como funciona e teste grátis: ${d.link}`}
          copied={copied}
          onCopy={copy}
          preview
          dark
        />
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold text-brand-ink">App na Play Store</h2>
        <p className="text-sm text-zinc-600">Para o dono do salão baixar no Android. O cadastro do app já vem com o seu código preenchido.</p>
        <ShareLink
          id="play"
          url={play}
          message={`Baixe o Salão Max Gestão na Play Store e teste grátis: ${play}`}
          copied={copied}
          onCopy={copy}
        />
        <p className="mt-2 text-xs text-zinc-500">
          Instalou de outro jeito? Peça para digitar o código <b>{d.code}</b> no campo “Código de indicação” do cadastro.
        </p>
      </Card>

      <div>
        <h2 className="mb-3 mt-2 text-lg font-extrabold text-brand-ink">Outros materiais</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {materials.map((m) => (
            <Card key={m.key}>
              <p className="font-extrabold text-brand-ink">{m.title}</p>
              <p className="mt-1 text-sm text-zinc-600">{m.text}</p>
              <ShareLink id={m.key} url={m.url} message={m.msg} copied={copied} onCopy={copy} preview />
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
