"use client";

import { useEffect, useRef, useState } from "react";
import { formatCents } from "@/lib/format";

/* Cores da marca validadas (rosa e roxo passam nos testes de daltonismo e contraste); textos usam as cores de texto. */
const SERIES = [
  { key: "ownCents", color: "#E5267A" },
  { key: "customerCents", color: "#7C3AED" },
] as const;
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type MonthPoint = { month: string; ownCents: number; customerCents: number; orders: number };

/** "R$ 1,2 mil" para os eixos; o valor exato fica na dica e na tabela. */
function compact(cents: number) {
  const v = cents / 100;
  if (v >= 1000) return `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]}/${String(y).slice(2)}`;
}

/** Eixo "bonito": 0 até um teto redondo, com 3 linhas de grade. */
function niceMax(v: number) {
  if (v <= 0) return 10000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * exp;
}

/**
 * Vendas mês a mês: barra empilhada com o que os salões compraram (consumo) e as vendas às clientes.
 * Passe o mouse (ou toque) numa barra para ver os valores; a tabela fica logo abaixo.
 */
export function MonthlyChart({ data, labels }: { data: MonthPoint[]; labels: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null);
  // desenha na largura real da tela: texto em tamanho de verdade no celular e no computador
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 220;
  const pad = { l: 62, r: 8, t: 20, b: 28 };
  const max = niceMax(Math.max(...data.map((d) => d.ownCents + d.customerCents)));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(44, slot * 0.6);
  const grid = [0, max / 4, max / 2, (3 * max) / 4, max];
  const tip = hover == null ? null : data[hover];

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-700">
        {SERIES.map((s, i) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color }} />
            {labels[i]}
          </span>
        ))}
      </div>
      <div className="relative" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label={`Vendas por mês: ${labels.join(" e ")}`}>
          {grid.map((g) => (
            <g key={g}>
              <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#E9E3EA" strokeWidth={1} />
              <text x={pad.l - 8} y={y(g) + 4} textAnchor="end" fontSize={11} fill="#6E6585">
                {compact(g)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = pad.l + slot * i + slot / 2;
            const x = cx - bw / 2;
            const own = d.ownCents;
            const cust = d.customerCents;
            const yOwn = y(own);
            const yTop = y(own + cust);
            const base = y(0);
            const gap = own > 0 && cust > 0 ? 2 : 0; // 2px entre os pedaços empilhados
            const r = 4;
            const top = cust > 0 ? "customer" : own > 0 ? "own" : null;
            const rounded = (x0: number, y0: number, h: number, color: string) =>
              h <= 0 ? null : (
                <path
                  d={`M${x0},${y0 + h} V${y0 + Math.min(r, h)} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + Math.min(r, h)} V${y0 + h} Z`}
                  fill={color}
                />
              );
            return (
              <g key={d.month} opacity={hover == null || hover === i ? 1 : 0.45}>
                {own > 0 &&
                  (top === "own" ? rounded(x, yOwn, base - yOwn, SERIES[0].color) : <rect x={x} y={yOwn} width={bw} height={base - yOwn} fill={SERIES[0].color} />)}
                {cust > 0 && rounded(x, yTop, yOwn - gap - yTop, SERIES[1].color)}
                <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#6E6585">
                  {monthLabel(d.month)}
                </text>
                {/* alvo maior que a barra para o mouse e o toque */}
                <rect
                  x={pad.l + slot * i}
                  y={pad.t}
                  width={slot}
                  height={H - pad.t - pad.b}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setHover(hover === i ? null : i)}
                />
              </g>
            );
          })}
          {/* rótulo só no mês atual (o último) */}
          {data.length > 0 && data[data.length - 1].ownCents + data[data.length - 1].customerCents > 0 && (
            <text
              x={pad.l + slot * (data.length - 1) + slot / 2}
              y={y(data[data.length - 1].ownCents + data[data.length - 1].customerCents) - 6}
              textAnchor="middle"
              fontSize={11}
              fontWeight={700}
              fill="#1E1530"
            >
              {compact(data[data.length - 1].ownCents + data[data.length - 1].customerCents)}
            </text>
          )}
        </svg>
        {tip && (
          <div
            className="pointer-events-none absolute top-0 w-52 rounded-xl bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-zinc-200"
            style={{ left: Math.min(Math.max(pad.l + slot * hover! + slot / 2 - 104, 0), W - 208) }}
          >
            <p className="font-extrabold text-brand-ink">{monthLabel(tip.month)}</p>
            {[0, 1].map((k) => (
              <p key={k} className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 shrink-0 rounded-sm" style={{ background: SERIES[k].color }} />
                <span className="flex-1 truncate">{labels[k]}</span>
                <b className="whitespace-nowrap">{formatCents(k === 0 ? tip.ownCents : tip.customerCents)}</b>
              </p>
            ))}
            <p className="text-zinc-500">
              Total {formatCents(tip.ownCents + tip.customerCents)} · {tip.orders} pedido(s)
            </p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold text-brand-muted">Ver em tabela</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-1 font-semibold">Mês</th>
              <th className="py-1 font-semibold">{labels[0]}</th>
              <th className="py-1 font-semibold">{labels[1]}</th>
              <th className="py-1 font-semibold">Pedidos</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month} className="border-t border-zinc-100">
                <td className="py-1">{monthLabel(d.month)}</td>
                <td className="py-1">{formatCents(d.ownCents)}</td>
                <td className="py-1">{formatCents(d.customerCents)}</td>
                <td className="py-1">{d.orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** Produtos mais vendidos no período: barras horizontais pelo valor, com a quantidade ao lado. */
export function TopProductsChart({ products }: { products: { name: string; quantity: number; totalCents: number }[] }) {
  const top = products.slice(0, 6);
  const max = Math.max(...top.map((p) => p.totalCents), 1);
  return (
    <ul className="space-y-2.5">
      {top.map((p) => (
        <li key={p.name} title={`${p.quantity} un. · ${formatCents(p.totalCents)}`}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold text-brand-ink">{p.name}</span>
            <span className="shrink-0 text-zinc-600">
              {p.quantity} un. · <b className="text-brand-ink">{formatCents(p.totalCents)}</b>
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full rounded-full bg-[#F6EEF3]">
            <div className="h-2.5 rounded-full" style={{ width: `${Math.max(3, (p.totalCents / max) * 100)}%`, background: "#E5267A" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
