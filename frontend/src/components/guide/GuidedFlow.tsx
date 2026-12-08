"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

/**
 * Passo a passo guiado: uma pergunta por tela; a pessoa digita e aperta Enter para seguir.
 * As respostas ficam em `values` (pela `key` de cada pergunta) e um passo "save" grava no servidor.
 */
export type Values = Record<string, string>;

export type GuideStep =
  | { kind: "info"; section: string; icon: string; title: string; text: string; tips?: string[]; button?: string; skip?: string; skipEndsFlow?: boolean }
  | {
      kind: "ask";
      section: string;
      key: string;
      question: (v: Values) => string;
      help?: string;
      placeholder?: string;
      type?: "text" | "money" | "number" | "phone";
      suggestions?: string[];
      optional?: boolean;
      initial?: (v: Values) => string;
      suffix?: string;
    }
  | {
      /** Escolher uma opção entre cartões: clicar já grava a escolha e segue. */
      kind: "choose";
      section: string;
      key: string;
      question: (v: Values) => string;
      help?: string;
      options: { value: string; label: string; text?: string; icon?: string }[];
      initial?: (v: Values) => string;
    }
  | { kind: "save"; section: string; save: (v: Values) => Promise<unknown>; done: (v: Values) => string; doneText?: string }
  | { kind: "custom"; section: string; render: (v: Values, next: () => void) => React.ReactNode };

/** "R$ 1.500,50" → 1500.5; "45" → 45; texto sem número → null. */
export function parseNumber(raw: string): number | null {
  let s = raw.replace(/[^0-9,.]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const num = (v: Values, k: string) => parseNumber(v[k] ?? "") ?? 0;

export function GuidedFlow({ title, steps, onClose }: { title: string; steps: GuideStep[]; onClose: (finished: boolean) => void }) {
  const [i, setI] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [history, setHistory] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [save, setSave] = useState<{ state: "busy" | "ok" | "error"; message?: string }>();
  const input = useRef<HTMLInputElement>(null);
  const step = steps[i];

  // chegou num passo: preenche o campo, põe o cursor nele ou grava
  useEffect(() => {
    setError(undefined);
    if (step.kind === "ask") {
      setText(values[step.key] ?? step.initial?.(values) ?? "");
      setTimeout(() => input.current?.focus(), 50);
    }
    if (step.kind === "save") runSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // Esc fecha; a página de trás não rola
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSave() {
    if (step.kind !== "save") return;
    setSave({ state: "busy" });
    try {
      await step.save(values);
      setSave({ state: "ok" });
    } catch (e) {
      setSave({ state: "error", message: (e as Error).message });
    }
  }

  function go(to: number) {
    if (to >= steps.length) return onClose(true);
    setHistory((h) => [...h, i]);
    setI(to);
  }
  const next = () => go(i + 1);

  function skipSection() {
    let j = i + 1;
    while (j < steps.length && steps[j].section === step.section) j++;
    go(j);
  }

  function back() {
    const h = [...history];
    let to = h.pop();
    // voltar para um "gravar" já feito repetiria o cadastro
    while (to !== undefined && steps[to].kind === "save" && h.length) to = h.pop();
    if (to === undefined) return;
    setHistory(h);
    setI(to);
  }

  function close() {
    if (confirm("Sair do passo a passo? O que já foi salvo continua salvo. Dá para voltar pelo botão ? de cada tela.")) onClose(false);
  }

  function answer(value?: string) {
    if (step.kind !== "ask") return;
    const raw = (value ?? text).trim();
    let err: string | undefined;
    const numeric = step.type === "money" || step.type === "number";
    if (!raw && !step.optional) err = "Escreva uma resposta para continuar";
    else if (raw && numeric && parseNumber(raw) === null) err = `Digite só o número. Ex.: ${step.type === "money" ? "50,00" : "30"}`;
    else if (raw && step.type === "phone" && raw.replace(/\D/g, "").length < 10) err = "Digite o telefone com DDD. Ex.: 11 98765-4321";
    if (err) {
      setError(err);
      input.current?.focus();
      return;
    }
    setValues((v) => ({ ...v, [step.key]: raw }));
    next();
  }

  const primary = "bg-brand flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-white shadow-glow";
  const link = "rounded-lg px-2 py-2 text-sm font-bold text-brand-rose hover:underline";

  let body: React.ReactNode;
  let footer: React.ReactNode = null;
  if (step.kind === "info") {
    body = (
      <>
        <span className="bg-brand flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-glow">
          <Icon name={step.icon} className="h-8 w-8" />
        </span>
        <h2 className="mt-5 text-2xl font-extrabold text-brand-ink [overflow-wrap:anywhere]">{step.title}</h2>
        <p className="mt-2 text-zinc-700">{step.text}</p>
        {step.tips && (
          <ul className="mt-4 space-y-2">
            {step.tips.map((t) => (
              <li key={t} className="flex gap-2 text-sm text-zinc-700">
                <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand-rose" /> {t}
              </li>
            ))}
          </ul>
        )}
      </>
    );
    footer = (
      <>
        <button type="button" className={primary} onClick={next} autoFocus>
          {step.button ?? "Continuar"} <Icon name="arrow" className="h-5 w-5" />
        </button>
        {step.skip ? (
          <button type="button" className={link} onClick={step.skipEndsFlow ? () => onClose(false) : skipSection}>
            {step.skip}
          </button>
        ) : (
          history.length > 0 && (
            <button type="button" className={link} onClick={back}>
              Voltar
            </button>
          )
        )}
      </>
    );
  } else if (step.kind === "ask") {
    const numeric = step.type === "money" || step.type === "number";
    body = (
      <form
        id="guide-form"
        onSubmit={(e) => {
          e.preventDefault();
          answer();
        }}
      >
        <h2 className="text-2xl font-extrabold text-brand-ink [overflow-wrap:anywhere]">{step.question(values)}</h2>
        {step.help && <p className="mt-2 text-zinc-600">{step.help}</p>}
        <label className="mt-5 flex items-center gap-2 rounded-2xl border-2 border-brand-rose/60 bg-white px-4 py-3 focus-within:border-brand-rose">
          {step.type === "money" && <span className="text-xl font-bold text-zinc-500">R$</span>}
          <input
            ref={input}
            autoFocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(undefined);
            }}
            placeholder={step.placeholder}
            inputMode={step.type === "money" ? "decimal" : step.type === "number" ? "numeric" : step.type === "phone" ? "tel" : "text"}
            enterKeyHint="next"
            aria-label={step.question(values)}
            className="min-w-0 flex-1 bg-transparent text-xl font-bold text-brand-ink outline-none placeholder:font-semibold placeholder:text-zinc-300"
          />
          {step.suffix && <span className="shrink-0 font-bold text-zinc-500">{step.suffix}</span>}
        </label>
        {error && <p className="mt-2 text-sm font-semibold text-rose-700">{error}</p>}
        <p className="mt-2 text-sm text-zinc-500">↵ Digite e aperte Enter para seguir</p>
        {step.suggestions && step.suggestions.length > 0 && (
          <>
            <p className="mt-5 text-sm text-zinc-500">Ou clique numa opção:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {step.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => answer(s)}
                  className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-bold text-brand-ink hover:border-brand-rose hover:text-brand-rose"
                >
                  {s}
                  {numeric && step.suffix ? ` ${step.suffix}` : ""}
                </button>
              ))}
            </div>
          </>
        )}
      </form>
    );
    footer = (
      <>
        <button type="submit" form="guide-form" className={primary}>
          Próximo <Icon name="arrow" className="h-5 w-5" />
        </button>
        <div className="flex justify-between">
          {history.length > 0 ? (
            <button type="button" className={link} onClick={back}>
              ← Voltar
            </button>
          ) : (
            <span />
          )}
          {step.optional && (
            <button type="button" className={link} onClick={() => answer("")}>
              Deixar em branco
            </button>
          )}
        </div>
      </>
    );
  } else if (step.kind === "choose") {
    const current = values[step.key] ?? step.initial?.(values);
    body = (
      <>
        <h2 className="text-2xl font-extrabold text-brand-ink [overflow-wrap:anywhere]">{step.question(values)}</h2>
        {step.help && <p className="mt-2 text-zinc-600">{step.help}</p>}
        <div className="mt-5 space-y-2.5">
          {step.options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                setValues((v) => ({ ...v, [step.key]: o.value }));
                next();
              }}
              className={`flex w-full items-start gap-3 rounded-2xl border-2 bg-white px-4 py-3 text-left hover:border-brand-rose ${
                current === o.value ? "border-brand-rose" : "border-[#F1E3EB]"
              }`}
            >
              {o.icon && <Icon name={o.icon} className="mt-0.5 h-5 w-5 shrink-0 text-brand-rose" />}
              <span className="min-w-0">
                <span className="block font-extrabold text-brand-ink">{o.label}</span>
                {o.text && <span className="mt-0.5 block text-sm text-zinc-600">{o.text}</span>}
              </span>
            </button>
          ))}
        </div>
      </>
    );
    footer = history.length > 0 && (
      <button type="button" className={link} onClick={back}>
        ← Voltar
      </button>
    );
  } else if (step.kind === "save") {
    if (!save || save.state === "busy") {
      body = <p className="py-16 text-center text-zinc-500">Salvando...</p>;
    } else if (save.state === "error") {
      body = (
        <>
          <h2 className="text-2xl font-extrabold text-brand-ink">Não deu para salvar</h2>
          <p className="mt-2 text-zinc-700">{save.message ?? "Confira a internet e tente de novo."}</p>
        </>
      );
      footer = (
        <>
          <button type="button" className={primary} onClick={runSave}>
            Tentar de novo
          </button>
          <div className="flex justify-between">
            <button type="button" className={link} onClick={back}>
              Corrigir
            </button>
            <button type="button" className={link} onClick={next}>
              Pular
            </button>
          </div>
        </>
      );
    } else {
      body = (
        <>
          <span className="flex h-16 w-16 animate-[pop_.4s_ease-out] items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Icon name="check" className="h-9 w-9" />
          </span>
          <h2 className="mt-5 text-2xl font-extrabold text-brand-ink [overflow-wrap:anywhere]">{step.done(values)}</h2>
          {step.doneText && <p className="mt-2 text-zinc-700">{step.doneText}</p>}
        </>
      );
      footer = (
        <button type="button" className={primary} onClick={next} autoFocus>
          Continuar <Icon name="arrow" className="h-5 w-5" />
        </button>
      );
    }
  } else {
    body = step.render(values, next);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/50 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <style>{"@keyframes pop{0%{transform:scale(.6)}70%{transform:scale(1.1)}100%{transform:scale(1)}}"}</style>
      <div className="flex max-h-full w-full flex-col overflow-hidden bg-[#FFF7FA] sm:max-h-[90vh] sm:max-w-lg sm:rounded-3xl sm:shadow-2xl">
        <div className="bg-gradient-to-br from-[#2A1748] to-[#1E1530] px-5 pb-4 pt-4 text-white">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-white/70">{title}</p>
              <p className="text-xl font-extrabold">{step.section}</p>
            </div>
            <button type="button" onClick={close} aria-label="Sair do passo a passo" className="rounded-xl p-1.5 text-2xl leading-none text-white/80 hover:bg-white/10">
              ×
            </button>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="bg-brand h-2 rounded-full transition-all duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
          </div>
        </div>
        <div key={`body-${i}`} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 animate-[fadein_.25s_ease-out]">
          <style>{"@keyframes fadein{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}"}</style>
          {body}
        </div>
        {footer && <div key={`foot-${i}`} className="space-y-1 border-t border-[#F1E3EB] bg-white px-5 pb-4 pt-3">{footer}</div>}
      </div>
    </div>
  );
}
