const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Valor em centavos -> "R$ 15,00". */
// Intl põe um espaço que não quebra entre "R$" e o número; com espaço comum, em tela estreita ou com letra grande o valor
// desce de linha em vez de ser cortado.
export const formatCents = (cents: number | null | undefined) => money.format((cents ?? 0) / 100).replace(/\u00a0/g, " ");

export const formatMoney = (value: number | null | undefined) => money.format(value ?? 0).replace(/\u00a0/g, " ");

/** "2026-10-20T14:30:00" -> "14:30" */
export const formatTime = (iso: string) => iso.slice(11, 16);

/** "2026-10-20" -> "20/10/2026" */
export const formatDate = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export const formatDateTime = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

/** Último acesso em texto curto: "hoje às 14:32", "ontem às 09:10" ou "03/11/2026 às 18:00". */
export function formatLastSeen(iso: string | null) {
  if (!iso) return "sem registro";
  const day = iso.slice(0, 10);
  const label = day === isoDate() ? "hoje" : day === addDays(isoDate(), -1) ? "ontem" : formatDate(iso);
  return `${label} às ${formatTime(iso)}`;
}

/** Data local no formato ISO (yyyy-mm-dd), sem conversão para UTC. */
export function isoDate(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function weekdayLabel(iso: string) {
  const label = new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Próximos dias em que o salão abre ("1,2,..." com 1 = segunda), a partir de hoje. */
export function bookableDays(workDays: string, count = 14) {
  const work = workDays.split(",");
  const today = isoDate();
  return Array.from({ length: count * 2 }, (_, i) => addDays(today, i))
    .filter((d) => work.includes(String(((new Date(d + "T12:00:00").getDay() + 6) % 7) + 1)))
    .slice(0, count);
}

/** "2026-10-20T14:30:00" -> "Ter., 20/10 às 14:30" */
export function shortDateTime(iso: string) {
  const day = new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} às ${formatTime(iso)}`;
}

/** Link do WhatsApp com mensagem pronta (telefone salvo só com dígitos, DDD incluso). */
/** Link do WhatsApp; sem telefone, abre o WhatsApp para a pessoa escolher o contato. */
export const whatsappLink = (phone: string | null | undefined, text?: string) =>
  `https://wa.me/${phone && phone.replace(/\D/g, "") ? "55" + phone.replace(/\D/g, "") : ""}` + (text ? `?text=${encodeURIComponent(text)}` : "");

export const formatPhone = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone;
};

/** Situação como o cliente entende: aguardando o salão, confirmado pelo salão, cancelado... */
export function customerStatusLabel(status: string, salonConfirmed: boolean): string {
  if (status === "SCHEDULED" || status === "CONFIRMED") return salonConfirmed ? "Confirmado pelo salão" : "Aguardando confirmação do salão";
  return STATUS_LABEL[status] ?? status;
}

export const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "Agendado",
  CONFIRMED: "Confirmado",
  IN_PROGRESS: "Em atendimento",
  DONE: "Finalizado",
  CANCELED: "Cancelado",
  NO_SHOW: "Faltou",
};

export const STATUS_COLOR: Record<string, string> = {
  SCHEDULED: "bg-sky-100 text-sky-800",
  CONFIRMED: "bg-indigo-100 text-indigo-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  DONE: "bg-emerald-100 text-emerald-800",
  CANCELED: "bg-zinc-200 text-zinc-600",
  NO_SHOW: "bg-rose-100 text-rose-800",
};

export const WEEKDAYS = [
  { value: "1", label: "Seg" },
  { value: "2", label: "Ter" },
  { value: "3", label: "Qua" },
  { value: "4", label: "Qui" },
  { value: "5", label: "Sex" },
  { value: "6", label: "Sáb" },
  { value: "7", label: "Dom" },
];

export const REMINDER_MODES: { value: import("./types").ReminderMode; label: string }[] = [
  { value: "OFF", label: "Desligado" },
  { value: "ONE_DAY", label: "1 dia antes" },
  { value: "TWO_DAYS", label: "2 dias antes" },
  { value: "BOTH", label: "2 dias e 1 dia antes" },
];

/** Agrupa serviços por categoria na ordem em que aparecem; sem categoria vai para o fim, como "Outros". */
export function groupByCategory<T extends { category: string | null }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = item.category?.trim() || "Outros";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const others = groups.get("Outros");
  groups.delete("Outros");
  return [...groups.entries(), ...(others ? ([["Outros", others]] as [string, T[]][]) : [])];
}

type Promo = { promoPrice: number | null; promoStartsOn: string | null; promoEndsOn: string | null };

/** Preço promocional que vale no dia (data "YYYY-MM-DD"); sem dia, o de hoje. Nulo = preço normal. */
export function promoPriceOn(s: Promo, day?: string | null): number | null {
  if (s.promoPrice == null || !s.promoStartsOn || !s.promoEndsOn) return null;
  const d = day ?? new Date().toLocaleDateString("sv-SE");
  return d >= s.promoStartsOn && d <= s.promoEndsOn ? s.promoPrice : null;
}

/** Situação de um pedido da loja do representante: rótulo e cor. */
export const SHOP_STATUS: Record<string, [string, string]> = {
  PENDING: ["Pendente", "bg-amber-100 text-amber-800"],
  PREPARING: ["Em preparação", "bg-sky-100 text-sky-800"],
  SHIPPED: ["Enviado", "bg-violet-100 text-violet-800"],
  DELIVERED: ["Entregue", "bg-emerald-100 text-emerald-800"],
  CANCELED: ["Cancelado", "bg-zinc-200 text-zinc-700"],
};

export const SHOP_TAGS: Record<string, [string, string]> = {
  PROMOCAO: ["Promoção", "bg-rose-100 text-rose-800"],
  NOVO: ["Novo", "bg-emerald-100 text-emerald-800"],
  EQUIPAMENTO: ["Equipamento", "bg-indigo-100 text-indigo-800"],
};

/** "R$ 12,50" digitado → centavos (aceita vírgula ou ponto). */
export function parseCents(text: string): number {
  const n = Number(text.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Categorias fixas da loja (as mesmas do servidor, ShopCategories.DEFAULTS). O representante pode criar outras. */
export const SHOP_CATEGORIES = {
  PRODUCT: ["Cabelo", "Coloração", "Tratamento capilar", "Finalização", "Unhas", "Maquiagem", "Sobrancelha e cílios", "Barba", "Estética e pele", "Descartáveis", "Acessórios"],
  EQUIPMENT: ["Secadores", "Chapinhas e babyliss", "Máquinas de corte", "Mobiliário", "Outros equipamentos"],
} as const;

/** Como a comissão do salão foi acertada num pedido de cliente. */
export const COMMISSION_METHOD: Record<string, string> = {
  CASH: "repassada em dinheiro",
  DISCOUNT: "abatida do saldo do salão",
  RETAINED: "o salão ficou com ela (entrega no salão)",
};

/** Situação do prazo de pagamento: "Pagar até 30/12", "Vence hoje" ou "Vencido em 28/11" (com a cor). */
export function dueLabel(due: string | null, balanceCents: number): { text: string; tone: string } | null {
  if (!due || balanceCents <= 0) return null;
  const today = new Date();
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (due < t) return { text: `Vencido em ${formatDate(due)}`, tone: "bg-rose-100 text-rose-800" };
  if (due === t) return { text: "Vence hoje", tone: "bg-amber-100 text-amber-900" };
  return { text: `Pagar até ${formatDate(due)}`, tone: "bg-sky-100 text-sky-800" };
}

/** Prazo de entrega do produto: "Entrega no dia", "Entrega em até 7 dias" ou nulo (a combinar). */
export function deliveryTerm(days: number | null | undefined): string | null {
  if (days == null) return null;
  if (days === 0) return "Entrega no dia";
  return days === 1 ? "Entrega em 1 dia" : `Entrega em até ${days} dias`;
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Situação da entrega do pedido: "Entrega hoje", "Entrega prevista 05/12" ou "Entrega atrasada (02/12)". */
export function deliveryLabel(date: string | null, status: string): { text: string; tone: string; when: "today" | "late" | "later" } | null {
  if (!date || status === "DELIVERED" || status === "CANCELED") return null;
  const t = todayIso();
  if (date < t) return { text: `Entrega atrasada (${formatDate(date)})`, tone: "bg-rose-100 text-rose-800", when: "late" };
  if (date === t) return { text: "Entrega hoje", tone: "bg-amber-100 text-amber-900", when: "today" };
  return { text: `Entrega prevista ${formatDate(date)}`, tone: "bg-sky-100 text-sky-800", when: "later" };
}
