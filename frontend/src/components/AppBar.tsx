"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

export type AppBarItem = { id: string; label: string; icon: string; href?: string; onClick?: () => void; active: boolean };

/** Iniciais para o botão da conta: "Mariana Souza" → "MS". */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Botão redondo com as iniciais: abre nome, e-mail, atalhos e "Sair". */
export function UserMenu({
  name,
  email,
  subtitle,
  links = [],
  onSignOut,
  menuClass = "right-0",
}: {
  name: string;
  email: string;
  /** Ex.: "Representante", "Administrador". */
  subtitle?: string;
  links?: { label: string; href?: string; onClick?: () => void; icon: string }[];
  onSignOut: () => void;
  /** Lado em que o menu abre (padrão: alinhado à direita do botão). */
  menuClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Conta de ${name}`}
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 hover:bg-[#FFF1F6]"
      >
        <span className="bg-brand flex h-9 w-9 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-glow">
          {initials(name)}
        </span>
        <Icon name="chevron" className={`h-4 w-4 text-brand-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" className={`absolute ${menuClass} z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#F1E3EB] bg-white shadow-xl`}>
          <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
            <span className="bg-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-extrabold text-white">{initials(name)}</span>
            <div className="min-w-0">
              <p className="truncate font-extrabold text-brand-ink">{name}</p>
              <p className="truncate text-xs text-zinc-500">{email}</p>
              {subtitle && <p className="text-xs font-bold text-brand-rose">{subtitle}</p>}
            </div>
          </div>
          {links.map((l) =>
            l.href ? (
              <Link
                key={l.label}
                href={l.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-[#FFF7FA]"
              >
                <Icon name={l.icon} className="h-4 w-4 text-brand-muted" /> {l.label}
              </Link>
            ) : (
              <button
                key={l.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  l.onClick?.();
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold text-zinc-700 hover:bg-[#FFF7FA]"
              >
                <Icon name={l.icon} className="h-4 w-4 text-brand-muted" /> {l.label}
              </button>
            ),
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-3 border-t border-zinc-100 px-4 py-3 text-left text-sm font-bold text-brand-rose hover:bg-[#FFF1F6]"
          >
            <Icon name="logout" className="h-4 w-4" /> Sair
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Barra do alto das áreas logadas: logo, menu de abas e a conta.
 * No computador as abas ficam no meio da barra; no celular, numa fileira logo abaixo, com ícone e nome.
 */
export function AppBar({
  area,
  homeHref,
  items,
  account,
  maxWidth = "max-w-5xl",
}: {
  area: string;
  homeHref: string;
  items: AppBarItem[];
  account: React.ReactNode;
  maxWidth?: string;
}) {
  const tab = (it: AppBarItem, mobile: boolean) => {
    const cls = mobile
      ? `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-bold ${
          it.active ? "bg-[#FFF1F6] text-brand-rose" : "text-brand-muted"
        }`
      : `flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${
          it.active ? "bg-brand text-white shadow-glow" : "text-brand-muted hover:bg-[#FFF1F6] hover:text-brand-ink"
        }`;
    const body = (
      <>
        <Icon name={it.icon} className={mobile ? "h-5 w-5" : "h-4 w-4"} />
        <span className="truncate">{it.label}</span>
      </>
    );
    return it.href ? (
      <Link key={it.id} href={it.href} aria-current={it.active ? "page" : undefined} className={cls}>
        {body}
      </Link>
    ) : (
      <button key={it.id} type="button" onClick={it.onClick} aria-current={it.active ? "page" : undefined} className={cls}>
        {body}
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#F1E3EB] bg-white/95 backdrop-blur print:hidden">
      <div className={`mx-auto flex ${maxWidth} items-center justify-between gap-3 px-4 py-2.5`}>
        <Link href={homeHref} className="flex shrink-0 items-center gap-2">
          <img src="/icon-gestao.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="leading-tight">
            <span className="text-brand block text-base font-extrabold">Salão Max</span>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-brand-muted">{area}</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Menu">
          {items.map((it) => tab(it, false))}
        </nav>
        {account}
      </div>
      <nav className="flex gap-1 border-t border-zinc-100 px-2 py-1 md:hidden" aria-label="Menu">
        {items.map((it) => tab(it, true))}
      </nav>
    </header>
  );
}
