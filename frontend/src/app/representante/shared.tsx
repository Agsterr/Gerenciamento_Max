"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/** Copiar para a área de transferência com o aviso "Copiado!" por 2 segundos (sem permissão, abre o prompt). */
export function useCopy() {
  const [copied, setCopied] = useState<string>();
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(undefined), 2000);
    } catch {
      window.prompt("Copie o link:", text);
    }
  }
  return { copied, copy };
}

/** Origem do site (https://...) a partir do link de indicação. */
export function siteBase(link: string) {
  try {
    return new URL(link).origin;
  } catch {
    return "";
  }
}

/** Link para compartilhar: o endereço, "Copiar" e "WhatsApp" (e "Ver como fica", se pedir). */
export function ShareLink({
  id,
  url,
  message,
  copied,
  onCopy,
  preview = false,
  dark = false,
}: {
  id: string;
  url: string;
  message: string;
  copied?: string;
  onCopy: (key: string, text: string) => void;
  preview?: boolean;
  dark?: boolean;
}) {
  return (
    <>
      <p
        className={`mt-3 break-all rounded-xl px-3 py-2 text-sm font-semibold ${dark ? "bg-white/10 text-white" : "bg-zinc-50 text-zinc-800"}`}
      >
        {url}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={() => onCopy(id, url)}>{copied === id ? "Copiado!" : "Copiar link"}</Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
        >
          WhatsApp
        </a>
        {preview && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={`rounded-xl px-4 py-2 font-bold ${dark ? "bg-white/10 text-white" : "bg-zinc-100 text-zinc-800"}`}
          >
            Ver como fica
          </a>
        )}
      </div>
    </>
  );
}

/** Título de página da área do representante, com uma frase curta explicando para que serve. */
export function RepTitle({ title, text }: { title: string; text?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-extrabold text-brand-ink">{title}</h1>
      {text && <p className="mt-1 text-zinc-600">{text}</p>}
    </div>
  );
}
