"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorMessage, Field, NewPasswordFields } from "@/components/ui";
import { api } from "@/lib/api";
import { TurnstileWidget, useTurnstile } from "@/components/Turnstile";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";

/** Cadastro público do representante: gera o código e o link para indicar salões. */
export default function RepresentativeSignUp() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const captcha = useTurnstile();
  const [captchaKey, setCaptchaKey] = useState(0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (password !== confirm) return setError("As senhas não conferem.");
    if (captcha.required && !captcha.token) return setError("Confirme que você não é um robô.");
    setBusy(true);
    setError(undefined);
    try {
      const res = await api.post<{ token: string; user: User }>("/api/auth/register-representative", {
        name: form.get("name"),
        email: form.get("email"),
        password,
        pixKey: form.get("pixKey"),
        phone: form.get("phone"),
      }, captcha.headers);
      signIn(res.token, res.user);
      router.push("/representante");
    } catch (err) {
      setError((err as Error).message);
      captcha.setToken(undefined);
      setCaptchaKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bg-night flex min-h-screen items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md rounded-3xl p-7">
        <Link href="/" className="text-brand text-lg font-extrabold">
          Salão Max
        </Link>
        <h1 className="mt-2 text-xl font-semibold">Seja representante</h1>
        <div className="mb-4 mt-3 rounded-2xl bg-[#FFF1F6] p-4 text-sm text-brand-ink">
          <p className="font-extrabold">Ganhe R$ 15,00 por mês por salão indicado</p>
          <p className="mt-1">
            Você recebe um link só seu. Cada salão que se cadastrar por ele e pagar a mensalidade gera R$ 15,00 para você, todo mês
            em que o pagamento for confirmado. Se o salão cancelar, os próximos meses deixam de contar; se o pagamento for
            estornado, aquele valor é descontado.
          </p>
          <p className="mt-3 font-extrabold">Venda seus produtos também</p>
          <p className="mt-1">
            Com a loja, você cadastra produtos e equipamentos com foto e preço sugerido, e os salões fazem pedidos pelo app, separados
            por vendedor e organizados por bairro para a entrega. As clientes dos salões também compram. Acertos, prazos, descontos e
            relatórios ficam no seu painel. Os primeiros 15 dias são grátis; depois, R$&nbsp;49,90 por mês.
          </p>
          <div className="mt-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/screens/rep-inicio.webp" alt="Painel do representante" className="h-28 w-auto rounded-xl ring-1 ring-[#F1E3EB]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/screens/rep-relatorio.webp" alt="Relatório da loja" className="h-28 w-auto rounded-xl ring-1 ring-[#F1E3EB]" />
            <Link href="/apresentacao#representante" className="text-sm font-bold text-brand-rose">
              Ver o painel por dentro →
            </Link>
          </div>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <Field label="Seu nome" name="name" required autoComplete="name" />
          <Field label="E-mail" name="email" type="email" required autoComplete="email" />
          <Field label="Seu WhatsApp (opcional)" name="phone" inputMode="tel" placeholder="(11) 99999-9999" />
          <Field label="Chave Pix para receber (pode preencher depois)" name="pixKey" />
          <NewPasswordFields value={password} onChange={setPassword} confirm={confirm} onConfirmChange={setConfirm} />
          <TurnstileWidget siteKey={captcha.siteKey} onToken={captcha.setToken} resetKey={captchaKey} />
          <ErrorMessage message={error} />
          <Button className="w-full" disabled={busy}>
            {busy ? "Criando..." : "Criar meu link"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-zinc-600">
          Já é representante?{" "}
          <Link href="/login" className="font-bold text-brand-rose">
            Entrar
          </Link>
        </p>
      </Card>
    </main>
  );
}
