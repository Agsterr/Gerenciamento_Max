"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppBar, UserMenu } from "@/components/AppBar";
import { Badge, Button, Card, Empty, ErrorMessage, Field, Modal, PageHeader, PasswordField, Select } from "@/components/ui";
import { api, appDownloadUrl, credStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, formatCents, formatDate, formatDateTime, formatLastSeen, isoDate } from "@/lib/format";
import type { AppRelease, MobileApp, PlatformRepresentative, PlatformSalon, PlatformUser, ShopPlan, TrialTerms, User } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const APPS: { id: MobileApp; label: string }[] = [
  { id: "gestao", label: "Salão Max Gestão (salão)" },
  { id: "cliente", label: "Salão Max (clientes)" },
];

/** Administração da plataforma: bloqueio de salões/usuários e versões dos apps fora da loja. */
export default function PlatformPage() {
  const { user, ready, signOut } = useAuth();
  const [tab, setTab] = useState<"salons" | "reps" | "trial" | "apps">("salons");

  if (!ready) return <p className="p-8 text-center text-zinc-500">Carregando...</p>;
  if (user?.role !== "PLATFORM_ADMIN") return <PlatformLogin loggedAsSalon={!!user} />;

  return (
    <div className="min-h-screen bg-[#FFF7FA]">
      <AppBar
        area="Plataforma"
        homeHref="/plataforma"
        maxWidth="max-w-6xl"
        items={(
          [
            ["salons", "Salões", "scissors"],
            ["reps", "Representantes", "users"],
            ["trial", "Teste grátis", "clock"],
            ["apps", "Apps", "phone"],
          ] as const
        ).map(([id, label, icon]) => ({ id, label, icon, active: tab === id, onClick: () => setTab(id) }))}
        account={<UserMenu name={user.name} email={user.email} subtitle="Administrador" onSignOut={signOut} />}
      />
      <main className="mx-auto w-full max-w-6xl p-4 md:p-8">{tab === "salons" ? <SalonsTab /> : tab === "reps" ? <RepresentativesTab /> : tab === "trial" ? <TrialTab /> : <AppsTab />}</main>
    </div>
  );
}

function PlatformLogin({ loggedAsSalon }: { loggedAsSalon: boolean }) {
  const { signIn } = useAuth();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const res = await api.post<{ token: string; user: User }>("/api/auth/login", {
        email: form.get("email"),
        password: form.get("password"),
      });
      if (res.user.role !== "PLATFORM_ADMIN") {
        setError("Esta conta não é de administrador da plataforma. Use o login do painel do salão.");
        return;
      }
      signIn(res.token, res.user);
      if (form.get("keep")) credStore.set(String(form.get("email")), String(form.get("password")));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bg-night flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm rounded-3xl p-7">
        <Link href="/" className="text-brand text-lg font-extrabold">
          Salão Max
        </Link>
        <h1 className="mb-4 mt-2 text-xl font-semibold">Administração da plataforma</h1>
        {loggedAsSalon && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Você está logado como usuário de salão. Entre com a conta da plataforma.
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-3">
          <Field label="E-mail" name="email" type="email" required autoComplete="username" />
          <PasswordField label="Senha" name="password" required autoComplete="current-password" />
          <label className="flex items-start gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="keep" className="mt-0.5 h-4 w-4 accent-brand-rose" />
            <span>
              Manter conectado
              <span className="block text-xs text-zinc-500">Salva seu acesso neste aparelho. Use só em aparelho seu.</span>
            </span>
          </label>
          <ErrorMessage message={error} />
          <Button className="w-full" disabled={busy}>
            {busy ? "Entrando..." : "Entrar"}
          </Button>
        </form>
      </Card>
    </main>
  );
}

// ---------------- Salões ----------------

type BlockTarget = { kind: "salon" | "user"; id: number; name: string };

/** Ações de controle total do administrador sobre salões, usuários e representantes. */
type AdminAction =
  | { kind: "editSalon"; salon: PlatformSalon }
  | { kind: "deleteSalon"; salon: PlatformSalon }
  | { kind: "editUser"; id: number; name: string; email: string }
  | { kind: "password"; id: number; name: string; email: string }
  | { kind: "deleteUser"; id: number; name: string; representative?: boolean };

const PAGE_SIZE = 15;
const NEW_DAYS = 7;

type SalonFilter = "all" | "new" | "trial" | "paid" | "expired";
type OriginFilter = "all" | "rep" | "direct";

const ORIGIN_FILTERS: { id: OriginFilter; label: string; match: (s: PlatformSalon) => boolean }[] = [
  { id: "all", label: "Todas as origens", match: () => true },
  { id: "rep", label: "Por representante", match: (s) => s.referrerId != null },
  { id: "direct", label: "Direto (sem representante)", match: (s) => s.referrerId == null },
];

const SALON_FILTERS: { id: SalonFilter; label: string; match: (s: PlatformSalon, newSince: string) => boolean }[] = [
  { id: "all", label: "Todos", match: () => true },
  { id: "new", label: `Novos (${NEW_DAYS} dias)`, match: (s, newSince) => !!s.createdAt && s.createdAt.slice(0, 10) >= newSince },
  { id: "trial", label: "Em teste", match: (s) => s.planStatus === "TRIAL" },
  { id: "paid", label: "Assinantes", match: (s) => s.planStatus === "ACTIVE" },
  { id: "expired", label: "Vencidos", match: (s) => s.planStatus !== "TRIAL" && s.planStatus !== "ACTIVE" },
];

function SalonsTab() {
  const [filter, setFilter] = useState<SalonFilter>("all");
  const [origin, setOrigin] = useState<OriginFilter>("all");
  const [action, setAction] = useState<AdminAction | null>(null);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const { data: salons, error, loading, reload } = useApi<PlatformSalon[]>(
    `/api/platform/salons?q=${encodeURIComponent(search)}`,
  );
  const [openSalon, setOpenSalon] = useState<number | null>(null);
  const [target, setTarget] = useState<BlockTarget | null>(null);
  const [actionError, setActionError] = useState<string>();
  const [usersVersion, setUsersVersion] = useState(0);
  const [planFor, setPlanFor] = useState<PlatformSalon | null>(null);

  async function unblock(kind: BlockTarget["kind"], id: number) {
    setActionError(undefined);
    try {
      await api.post(`/api/platform/${kind === "salon" ? "salons" : "users"}/${id}/unblock`);
      reload();
      setUsersVersion((v) => v + 1);
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  const newSince = addDays(isoDate(), -NEW_DAYS);
  const current = SALON_FILTERS.find((f) => f.id === filter)!;
  const currentOrigin = ORIGIN_FILTERS.find((f) => f.id === origin)!;
  const byOrigin = salons?.filter((s) => currentOrigin.match(s)) ?? [];
  const filtered = byOrigin.filter((s) => current.match(s, newSince));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shownPage = Math.min(page, pages);
  const visible = filtered.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);

  return (
    <>
      <PageHeader title="Salões">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(query.trim());
            setPage(1);
          }}
          className="flex w-full min-w-0 gap-2 sm:w-auto"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou link"
            className="min-w-0 flex-1 sm:w-56 sm:flex-none rounded-xl border border-[#F1E3EB] bg-white px-3 py-2 text-sm outline-none focus:border-brand-rose"
          />
          <Button variant="secondary">Buscar</Button>
        </form>
      </PageHeader>
      <ErrorMessage message={error ?? actionError} />
      {loading && !salons && <p className="text-zinc-500">Carregando...</p>}
      {salons && (
        <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Origem dos salões">
          {ORIGIN_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={origin === f.id}
              onClick={() => {
                setOrigin(f.id);
                setPage(1);
              }}
              className={`rounded-xl border px-3 py-1.5 text-sm font-bold ${
                origin === f.id ? "border-brand-ink bg-brand-ink text-white" : "border-[#F1E3EB] bg-white text-brand-muted"
              }`}
            >
              {f.label} <span className="opacity-70">{salons.filter(f.match).length}</span>
            </button>
          ))}
        </div>
      )}
      {salons && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar salões">
          {SALON_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-sm font-bold ${
                filter === f.id ? "border-transparent bg-brand text-white shadow-glow" : "border-[#F1E3EB] bg-white text-brand-muted"
              }`}
            >
              {f.label} <span className="opacity-70">{byOrigin.filter((s) => f.match(s, newSince)).length}</span>
            </button>
          ))}
        </div>
      )}
      {salons && filtered.length === 0 && <Empty>Nenhum salão encontrado.</Empty>}
      <div className="space-y-3">
        {visible.map((s) => (
          <Card key={s.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-extrabold text-brand-ink">
                  {s.name}{" "}
                  {s.blocked ? (
                    <Badge className="bg-rose-100 text-brand-rose">Bloqueado</Badge>
                  ) : (
                    <PlanBadge salon={s} />
                  )}
                </p>
                <p className="text-sm text-zinc-500">
                  /s/{s.slug} · {s.userCount} {s.userCount === 1 ? "usuário" : "usuários"}
                  {s.createdAt && ` · desde ${formatDate(s.createdAt)}`}
                  {s.phone && ` · ${s.phone}`}
                </p>
                <p className="text-sm">
                  {s.referrerId != null ? (
                    <span className="font-semibold text-violet-700">Indicado por {s.referrerName ?? "representante excluído"}</span>
                  ) : (
                    <span className="text-zinc-500">Direto, sem representante</span>
                  )}
                </p>
                <LastSeen at={s.lastSeenAt} />
                {s.blocked && (
                  <p className="mt-1 text-sm text-brand-rose">
                    Motivo: {s.blockedReason}
                    {s.blockedAt && <span className="text-zinc-400"> ({formatDateTime(s.blockedAt)})</span>}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPlanFor(s)}>
                  Plano
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setAction({ kind: "editSalon", salon: s })}>
                  Editar
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setOpenSalon(openSalon === s.id ? null : s.id)}>
                  {openSalon === s.id ? "Ocultar usuários" : "Usuários"}
                </Button>
                {s.blocked ? (
                  <Button variant="secondary" size="sm" onClick={() => unblock("salon", s.id)}>
                    Desbloquear
                  </Button>
                ) : (
                  <Button variant="danger" size="sm" onClick={() => setTarget({ kind: "salon", id: s.id, name: s.name })}>
                    Bloquear
                  </Button>
                )}
                <Button variant="danger" size="sm" onClick={() => setAction({ kind: "deleteSalon", salon: s })}>
                  Excluir
                </Button>
              </div>
            </div>
            {openSalon === s.id && (
              <SalonUsers
                key={usersVersion}
                salonId={s.id}
                onBlock={(u) => setTarget({ kind: "user", id: u.id, name: u.name })}
                onUnblock={(u) => unblock("user", u.id)}
                onAction={setAction}
              />
            )}
          </Card>
        ))}
      </div>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="Páginas">
          <Button variant="secondary" size="sm" disabled={shownPage === 1} onClick={() => setPage(shownPage - 1)}>
            Anterior
          </Button>
          <span className="text-zinc-600">
            Página {shownPage} de {pages}
          </span>
          <Button variant="secondary" size="sm" disabled={shownPage === pages} onClick={() => setPage(shownPage + 1)}>
            Próxima
          </Button>
        </nav>
      )}
      <PlanModal
        salon={planFor}
        onClose={() => setPlanFor(null)}
        onDone={() => {
          setPlanFor(null);
          reload();
        }}
      />
      <BlockModal
        target={target}
        onClose={() => setTarget(null)}
        onDone={() => {
          setTarget(null);
          reload();
          setUsersVersion((v) => v + 1);
        }}
      />
      <AdminActionModal
        action={action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          reload();
          setUsersVersion((v) => v + 1);
        }}
      />
    </>
  );
}

/** Editar, trocar a senha ou excluir (salão, usuário do salão ou representante). */
function AdminActionModal({ action, onClose, onDone }: { action: AdminAction | null; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  useEffect(() => {
    setError(undefined);
    setConfirmText("");
  }, [action]);

  if (!action) return <Modal title="" open={false} onClose={onClose}>{null}</Modal>;

  const title =
    action.kind === "editSalon"
      ? `Editar ${action.salon.name}`
      : action.kind === "deleteSalon"
        ? `Excluir ${action.salon.name}`
        : action.kind === "editUser"
          ? `Editar ${action.name}`
          : action.kind === "password"
            ? `Nova senha para ${action.name}`
            : `Excluir ${action.name}`;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "");
    const a = action!;
    if (a.kind === "editSalon") return run(() => api.put(`/api/platform/salons/${a.salon.id}`, { name: v("name"), phone: v("phone"), address: v("address") }));
    if (a.kind === "editUser") return run(() => api.put(`/api/platform/users/${a.id}`, { name: v("name"), email: v("email") }));
    if (a.kind === "password") return run(() => api.post(`/api/platform/users/${a.id}/password`, { password: v("password") }));
    if (a.kind === "deleteSalon") return run(() => api.del(`/api/platform/salons/${a.salon.id}`));
    return run(() => api.del(`/api/platform/users/${a.id}`));
  }

  const deleting = action.kind === "deleteSalon" || action.kind === "deleteUser";
  return (
    <Modal title={title} open onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {action.kind === "editSalon" && (
          <>
            <Field label="Nome do salão" name="name" required maxLength={120} defaultValue={action.salon.name} />
            <Field label="Telefone" name="phone" maxLength={30} defaultValue={action.salon.phone ?? ""} />
            <Field label="Endereço" name="address" maxLength={255} defaultValue={action.salon.address ?? ""} />
            <p className="text-xs text-zinc-500">O link /s/{action.salon.slug} não muda, para não quebrar o que o salão já divulgou.</p>
          </>
        )}
        {action.kind === "editUser" && (
          <>
            <Field label="Nome" name="name" required maxLength={120} defaultValue={action.name} />
            <Field label="E-mail (é o login)" name="email" type="email" required maxLength={160} defaultValue={action.email} />
          </>
        )}
        {action.kind === "password" && (
          <>
            <p className="text-sm text-zinc-600">
              A senha atual não pode ser vista: ela fica guardada embaralhada, nem o sistema sabe qual é. Defina uma nova e passe para{" "}
              <b>{action.email}</b>. A antiga para de funcionar na hora.
            </p>
            <PasswordField label="Nova senha (mínimo 6 caracteres)" name="password" required minLength={6} maxLength={100} autoComplete="new-password" />
          </>
        )}
        {deleting && (
          <>
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {action.kind === "deleteSalon" ? (
                <>
                  Apaga <b>para sempre</b> o salão e tudo dele: usuários, agenda, clientes, serviços, financeiro e fotos. Não dá para
                  desfazer.
                  {action.salon.planStatus === "ACTIVE" && (
                    <>
                      {" "}
                      <b>O salão tem plano ativo:</b> cancele antes a assinatura{action.salon.viaPlay ? " na Google Play" : " no Asaas"}, senão a
                      cobrança continua.
                    </>
                  )}
                </>
              ) : action.kind === "deleteUser" && action.representative ? (
                <>
                  Apaga <b>para sempre</b> o representante, o código dele, as comissões e a loja. Os salões indicados continuam, mas ficam sem
                  representante. Faça antes o Pix do que ele tiver a receber.
                </>
              ) : (
                <>
                  Apaga <b>para sempre</b> essa conta. O salão e os dados dele continuam.
                </>
              )}
            </p>
            <Field
              label='Para confirmar, digite EXCLUIR'
              name="confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
            />
          </>
        )}
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={deleting ? "danger" : "primary"} disabled={busy || (deleting && confirmText.trim().toUpperCase() !== "EXCLUIR")}>
            {busy ? "Aguarde..." : deleting ? "Excluir para sempre" : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SalonUsers({
  salonId,
  onBlock,
  onUnblock,
  onAction,
}: {
  salonId: number;
  onBlock: (u: PlatformUser) => void;
  onUnblock: (u: PlatformUser) => void;
  onAction: (a: AdminAction) => void;
}) {
  const { data: users, error } = useApi<PlatformUser[]>(`/api/platform/salons/${salonId}/users`);
  return (
    <div className="mt-3 border-t border-zinc-100 pt-3">
      <ErrorMessage message={error} />
      {users?.length === 0 && <p className="text-sm text-zinc-500">Nenhum usuário.</p>}
      <ul className="divide-y divide-zinc-100 text-sm">
        {users?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <span className="font-semibold">{u.name}</span> <span className="text-zinc-400">{u.email}</span>{" "}
              <span className="text-zinc-500">· {u.role === "OWNER" ? "Dono" : "Funcionário"}</span>
              {!u.active && <span className="text-zinc-400"> · inativo</span>}
              <LastSeen at={u.lastSeenAt} />
              {u.blocked && <p className="text-brand-rose">Bloqueado: {u.blockedReason}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => onAction({ kind: "editUser", id: u.id, name: u.name, email: u.email })}>
                Editar
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onAction({ kind: "password", id: u.id, name: u.name, email: u.email })}>
                Nova senha
              </Button>
              {u.blocked ? (
                <Button variant="secondary" size="sm" onClick={() => onUnblock(u)}>
                  Desbloquear
                </Button>
              ) : (
                <Button variant="danger" size="sm" onClick={() => onBlock(u)}>
                  Bloquear
                </Button>
              )}
              <Button variant="danger" size="sm" onClick={() => onAction({ kind: "deleteUser", id: u.id, name: u.name })}>
                Excluir
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BlockModal({ target, onClose, onDone }: { target: BlockTarget | null; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/api/platform/${target.kind === "salon" ? "salons" : "users"}/${target.id}/block`, { reason });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={target ? `Bloquear ${target.name}` : ""} open={!!target} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-zinc-600">
          {target?.kind === "salon"
            ? "Todos os usuários do salão perdem o acesso na hora e a página pública sai do ar."
            : "O usuário perde o acesso na hora, inclusive nos apps já abertos."}{" "}
          O motivo aparece para quem foi bloqueado.
        </p>
        <Field label="Motivo" name="reason" required maxLength={300} placeholder="Ex.: mensalidade em atraso" />
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy}>{busy ? "Bloqueando..." : "Bloquear"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Representantes ----------------

function RepresentativesTab() {
  const { data: reps, error, reload } = useApi<PlatformRepresentative[]>("/api/platform/representatives");
  const { data: shops, reload: reloadShops } = useApi<Record<string, AdminShopPlan>>("/api/platform/representatives/shop");
  const [shopFor, setShopFor] = useState<PlatformRepresentative | null>(null);
  const [blockTarget, setBlockTarget] = useState<BlockTarget | null>(null);
  const [action, setAction] = useState<AdminAction | null>(null);
  const [message, setMessage] = useState<string>();
  const [actionError, setActionError] = useState<string>();

  async function payOut(r: PlatformRepresentative) {
    if (!confirm(`Marcar ${formatCents(r.totals.availableCents)} como pago a ${r.name}? Faça o Pix para ${r.pixKey ?? "(sem chave Pix cadastrada)"} antes.`)) return;
    setActionError(undefined);
    try {
      const res = await api.post<{ paidCents: number }>(`/api/platform/representatives/${r.id}/pay-out`);
      setMessage(`${formatCents(res.paidCents)} marcado como pago a ${r.name}.`);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  async function unblock(r: PlatformRepresentative) {
    try {
      await api.post(`/api/platform/users/${r.userId}/unblock`);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Representantes" />
      <p className="mb-4 text-sm text-zinc-600">
        Cada mensalidade paga de um salão indicado gera a comissão para o representante. Ela fica em espera pelo prazo de estorno e
        depois fica disponível: faça o Pix e use &quot;Marcar como pago&quot;. Comissão de pagamento estornado ou contestado é perdida.
      </p>
      <ErrorMessage message={error ?? actionError} />
      {message && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}
      {!reps ? null : reps.length === 0 ? (
        <Card>
          <Empty>Nenhum representante cadastrado ainda. O cadastro é em /representantes.</Empty>
        </Card>
      ) : (
        <div className="space-y-3">
          {reps.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-extrabold">
                    {r.name} {r.blocked && <Badge className="bg-rose-100 text-rose-800">bloqueado</Badge>}
                  </p>
                  <p className="text-sm text-zinc-600">
                    {r.email} · código <b>{r.code}</b>
                  </p>
                  <p className="text-sm text-zinc-600">Pix: {r.pixKey ?? "não informado"}</p>
                  <ShopBadge plan={shops?.[String(r.id)]} />
                  <LastSeen at={r.lastSeenAt} />
                  <p className="text-sm text-zinc-600">
                    {r.salons} salão(ões) indicado(s) · {r.payingSalons} pagando · {r.totals.paidMonths} mensalidade(s) contadas
                  </p>
                </div>
                <div className="text-left text-sm sm:text-right">
                  <p>
                    A pagar agora: <b className="text-lg">{formatCents(r.totals.availableCents)}</b>
                  </p>
                  <p className="text-zinc-500">Em espera: {formatCents(r.totals.releasingCents)}</p>
                  <p className="text-zinc-500">Já pago: {formatCents(r.totals.paidCents)}</p>
                  <p className="text-zinc-500">Estornado: {formatCents(r.totals.reversedCents)}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={r.totals.availableCents <= 0} onClick={() => payOut(r)}>
                  Marcar como pago
                </Button>
                {r.blocked ? (
                  <Button size="sm" variant="secondary" onClick={() => unblock(r)}>
                    Desbloquear
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => setBlockTarget({ kind: "user", id: r.userId, name: r.name })}>
                    Bloquear
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setShopFor(r)}>
                  Loja
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setAction({ kind: "editUser", id: r.userId, name: r.name, email: r.email })}>
                  Editar
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setAction({ kind: "password", id: r.userId, name: r.name, email: r.email })}>
                  Nova senha
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setAction({ kind: "deleteUser", id: r.userId, name: r.name, representative: true })}
                >
                  Excluir
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <BlockModal
        target={blockTarget}
        onClose={() => setBlockTarget(null)}
        onDone={() => {
          setBlockTarget(null);
          reload();
        }}
      />
      <AdminActionModal
        action={action}
        onClose={() => setAction(null)}
        onDone={() => {
          setAction(null);
          reload();
        }}
      />
      <ShopAccessModal
        rep={shopFor}
        plan={shopFor ? shops?.[String(shopFor.id)] : undefined}
        onClose={() => setShopFor(null)}
        onDone={() => {
          setShopFor(null);
          reloadShops();
        }}
      />
    </>
  );
}

type AdminShopPlan = Omit<ShopPlan, "status"> & { status: ShopPlan["status"] | "NOT_STARTED" };

/** Situação da loja do representante em uma linha. */
function ShopBadge({ plan }: { plan?: AdminShopPlan }) {
  if (!plan) return null;
  const [text, cls] =
    plan.status === "ACTIVE"
      ? [`Loja liberada até ${plan.paidUntil ? formatDate(plan.paidUntil) : "—"}${plan.hasSubscription ? " (Asaas)" : ""}`, "bg-emerald-100 text-emerald-800"]
      : plan.status === "TRIAL"
        ? [`Loja em teste até ${plan.trialEndsAt ? formatDate(plan.trialEndsAt) : "—"}`, "bg-amber-100 text-amber-900"]
        : plan.status === "NOT_STARTED"
          ? ["Loja: ainda não abriu", "bg-zinc-100 text-zinc-600"]
          : ["Loja vencida (travada)", "bg-rose-100 text-rose-800"];
  return <Badge className={`mt-1 ${cls}`}>{text}</Badge>;
}

/** Liberação manual da loja do representante: até uma data, teste até uma data, ou tirar a liberação. */
function ShopAccessModal({
  rep,
  plan,
  onClose,
  onDone,
}: {
  rep: PlatformRepresentative | null;
  plan?: AdminShopPlan;
  onClose: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"PAID" | "TRIAL" | "NONE">("PAID");
  const [until, setUntil] = useState(addDays(isoDate(), 30));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode("PAID");
    setUntil(addDays(isoDate(), 30));
    setError(undefined);
  }, [rep]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rep) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/api/platform/representatives/${rep.id}/shop`, mode === "NONE" ? { mode } : { mode, until });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={rep ? `Loja de ${rep.name}` : ""} open={!!rep} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <ShopBadge plan={plan} />
        <p className="text-sm text-zinc-600">
          Use para cortesia, testes ou enquanto o pagamento pelo Asaas não está ligado. Não cancela nem cria cobrança no Asaas.
        </p>
        <div className="space-y-2">
          {(
            [
              ["PAID", "Liberar a loja até uma data"],
              ["TRIAL", "Dar teste grátis até uma data"],
              ["NONE", "Tirar a liberação (trava a loja agora)"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm font-semibold">
              <input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} className="h-4 w-4 accent-brand-rose" />
              {label}
            </label>
          ))}
        </div>
        {mode !== "NONE" && (
          <>
            <div className="flex flex-wrap gap-2">
              {[7, 30, 90, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setUntil(addDays(isoDate(), d))}
                  className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-brand-ink ring-1 ring-[#F1E3EB] hover:bg-[#FFF1F6]"
                >
                  +{d} dias
                </button>
              ))}
            </div>
            <Field label="Até" type="date" value={until} onChange={(e) => setUntil(e.target.value)} required />
          </>
        )}
        <ErrorMessage message={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={mode === "NONE" ? "danger" : "primary"} disabled={busy}>
            {busy ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Apps ----------------

function AppsTab() {
  const { data: releases, error, reload } = useApi<AppRelease[]>("/api/platform/releases");
  const [actionError, setActionError] = useState<string>();

  async function toggleForce(r: AppRelease) {
    setActionError(undefined);
    try {
      await api.put(`/api/platform/releases/${r.id}/force-update`, { forceUpdate: !r.forceUpdate });
      reload();
    } catch (err) {
      setActionError((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Apps fora da loja" />
      <p className="-mt-2 mb-4 text-sm text-zinc-600">
        APKs publicados pelo GitHub Actions ou enviados aqui. Os apps instalados por fora da loja avisam quando há versão nova;
        com <strong>atualização obrigatória</strong> ligada, só voltam a funcionar depois de atualizar.
      </p>
      <ErrorMessage message={error ?? actionError} />
      <div className="grid gap-4 lg:grid-cols-2">
        {APPS.map((app) => {
          const list = releases?.filter((r) => r.app === app.id) ?? [];
          return (
            <Card key={app.id}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-extrabold">{app.label}</h2>
                <a href={appDownloadUrl(app.id)} className="text-sm font-bold text-brand-rose hover:underline">
                  Baixar última
                </a>
              </div>
              {releases && list.length === 0 && <p className="text-sm text-zinc-500">Nenhuma versão publicada.</p>}
              <ul className="divide-y divide-zinc-100 text-sm">
                {list.map((r, i) => (
                  <li key={r.id} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="font-bold">
                          {r.versionName} ({r.versionCode})
                        </span>{" "}
                        {i === 0 && <Badge className="bg-emerald-100 text-emerald-700">Atual</Badge>}{" "}
                        {r.forceUpdate && <Badge className="bg-rose-100 text-brand-rose">Obrigatória</Badge>}
                      </span>
                      <Button variant={r.forceUpdate ? "secondary" : "danger"} size="sm" onClick={() => toggleForce(r)}>
                        {r.forceUpdate ? "Tornar opcional" : "Tornar obrigatória"}
                      </Button>
                    </div>
                    <p className="text-zinc-500">
                      {formatDateTime(r.createdAt)} · {(r.fileSizeBytes / 1024 / 1024).toFixed(1)} MB ·{" "}
                      <a href={r.downloadUrl} className="hover:underline">
                        baixar
                      </a>
                    </p>
                    {r.releaseNotes && <p className="text-zinc-600">{r.releaseNotes}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      <UploadCard onDone={reload} />
    </>
  );
}

function UploadCard({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    form.set("forceUpdate", form.get("forceUpdate") ? "true" : "false");
    setBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const r = await api.upload<AppRelease>("/api/platform/releases", form);
      setMessage(`Versão ${r.versionName} (${r.versionCode}) publicada.`);
      formEl.reset();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-4">
      <h2 className="mb-3 font-extrabold">Enviar APK manualmente</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Select label="App" name="app" defaultValue="gestao">
          {APPS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </Select>
        <Field label="Arquivo .apk" name="file" type="file" accept=".apk" required />
        <Field label="Versão (versionName)" name="versionName" required placeholder="1.2.0" maxLength={32} />
        <Field label="Build (versionCode)" name="versionCode" type="number" min={1} required placeholder="12" />
        <Field label="Novidades" name="releaseNotes" className="sm:col-span-2" maxLength={2000} />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="forceUpdate" className="h-4 w-4 accent-brand-rose" /> Atualização obrigatória
        </label>
        <div className="space-y-2 sm:col-span-2">
          <ErrorMessage message={error} />
          {message && <p className="text-sm text-emerald-700">{message}</p>}
          <Button disabled={busy}>{busy ? "Enviando..." : "Publicar versão"}</Button>
        </div>
      </form>
    </Card>
  );
}

function LastSeen({ at }: { at: string | null }) {
  return (
    <p className="text-sm text-zinc-500">
      Último acesso: <span className={at ? "font-semibold text-brand-ink" : ""}>{formatLastSeen(at)}</span>
    </p>
  );
}

function PlanBadge({ salon: s }: { salon: PlatformSalon }) {
  if (s.planStatus === "ACTIVE")
    return (
      <Badge className="bg-emerald-100 text-emerald-700">Pago{s.paidUntil ? ` até ${formatDate(s.paidUntil)}` : ""}</Badge>
    );
  if (s.planStatus === "TRIAL") return <Badge className="bg-amber-100 text-amber-800">Teste até {formatDate(s.trialEndsAt)}</Badge>;
  return <Badge className="bg-rose-100 text-brand-rose">{s.plan === "PAID" ? "Plano vencido" : "Teste vencido"}</Badge>;
}

/** Ativar o plano pago (com ou sem vencimento) ou dar/estender o teste grátis. */
function PlanModal({ salon, onClose, onDone }: { salon: PlatformSalon | null; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"PAID" | "TRIAL">("PAID");
  const [paidUntil, setPaidUntil] = useState("");
  const [trialEnds, setTrialEnds] = useState("");
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!salon) return;
    setMode(salon.plan);
    setPaidUntil(salon.paidUntil ?? "");
    setPreview(salon.billingPreview);
    const base = new Date(Math.max(Date.now(), new Date(salon.trialEndsAt).getTime()));
    base.setDate(base.getDate() + 7);
    setTrialEnds(isoDate(base));
    setError(undefined);
  }, [salon]);

  async function save() {
    if (!salon) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/api/platform/salons/${salon.id}/plan`, {
        plan: mode,
        paidUntil: mode === "PAID" && paidUntil ? paidUntil : null,
        trialEndsAt: mode === "TRIAL" ? `${trialEnds}T23:59:00` : null,
        billingPreview: preview,
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Plano · ${salon?.name ?? ""}`} open={!!salon} onClose={onClose}>
      <div className="space-y-4">
        <div className="inline-flex rounded-xl border border-zinc-300 p-0.5 text-sm">
          {(
            [
              ["PAID", "Pago"],
              ["TRIAL", "Teste grátis"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`rounded-lg px-4 py-1.5 font-bold ${mode === value ? "bg-brand text-white" : "text-zinc-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "PAID" ? (
          <>
            <Field label="Pago até (deixe vazio para sem vencimento)" type="date" value={paidUntil} onChange={(e) => setPaidUntil(e.target.value)} />
            <p className="text-sm text-zinc-500">Sem limites de cadastro. Depois da data, o salão fica só para consulta até você renovar.</p>
          </>
        ) : (
          <>
            <Field label="Teste vai até" type="date" required value={trialEnds} onChange={(e) => setTrialEnds(e.target.value)} />
            <p className="text-sm text-zinc-500">Com os limites do teste grátis (aba “Teste grátis”).</p>
          </>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
          <span>
            <strong>Mostrar “Assinar” nos apps deste salão (teste)</strong>
            <span className="block text-zinc-500">Para testar a compra com a sua conta de testes, sem ligar a cobrança para todo mundo.</span>
          </span>
        </label>
        {salon?.viaPlay && <p className="text-sm text-zinc-500">Este salão assina pela Google Play; a renovação é automática.</p>}
        <ErrorMessage message={error} />
        <Button className="w-full" onClick={save} disabled={busy || (mode === "TRIAL" && !trialEnds)}>
          {busy ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </Modal>
  );
}

/** Prazo, limites do teste grátis e contato que aparece para quem quer assinar. */
function TrialTab() {
  const { data, error, reload } = useApi<TrialTerms>("/api/platform/settings");
  const [form, setForm] = useState<TrialTerms | null>(null);
  const [message, setMessage] = useState<string>();
  const [saveError, setSaveError] = useState<string>();

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  if (!form) return <ErrorMessage message={error} />;
  const num = (key: keyof TrialTerms) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: Number(e.target.value) });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMessage(undefined);
    setSaveError(undefined);
    try {
      await api.put("/api/platform/settings", form);
      setMessage("Salvo! Vale para os próximos cadastros e para os limites de quem está em teste.");
      reload();
    } catch (err) {
      setSaveError((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Teste grátis" />
      <Card className="max-w-xl">
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-zinc-600">
            Todo salão novo começa em teste. Quando o prazo acaba, ele só consulta os dados (não cria, não altera e o agendamento
            online pausa) até você ativar o plano em <strong>Salões → Plano</strong>.
          </p>
          <Field label="Dias de teste" type="number" min={1} max={365} required value={form.trialDays} onChange={num("trialDays")} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Máx. profissionais" type="number" min={1} required value={form.maxProfessionals} onChange={num("maxProfessionals")} />
            <Field label="Máx. serviços" type="number" min={1} required value={form.maxServices} onChange={num("maxServices")} />
            <Field label="Máx. clientes" type="number" min={1} required value={form.maxCustomers} onChange={num("maxCustomers")} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fotos do portfólio (teste)" type="number" min={0} required value={form.maxPhotos} onChange={num("maxPhotos")} />
            <Field label="Fotos do portfólio (plano pago)" type="number" min={0} required value={form.maxPhotosPaid ?? 300} onChange={num("maxPhotosPaid")} />
          </div>
          <div className="rounded-xl border border-zinc-200 p-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={!!form.billingEnabled}
                onChange={(e) => setForm({ ...form, billingEnabled: e.target.checked })}
              />
              <span>
                <strong>Cobrança na loja (assinatura pela Google Play)</strong>
                <span className="block text-zinc-500">
                  Desligada, ninguém vê o botão “Assinar” (nem seus testadores). Ligue só no lançamento público. Para testar antes, use
                  “Mostrar Assinar” no plano de um salão.
                </span>
              </span>
            </label>
            <div className="mt-3">
              <Field
                label="Código do produto na Play Console"
                value={form.playProductId ?? ""}
                onChange={(e) => setForm({ ...form, playProductId: e.target.value })}
              />
            </div>
          </div>
          <Field
            label="Seu WhatsApp para quem quer assinar"
            inputMode="tel"
            placeholder="(11) 99999-9999"
            value={form.contactWhatsapp}
            onChange={(e) => setForm({ ...form, contactWhatsapp: e.target.value })}
          />
          <Field
            label="Ou e-mail de contato"
            type="email"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
          />
          <ErrorMessage message={saveError} />
          {message && <p className="text-sm text-emerald-700">{message}</p>}
          <Button>Salvar</Button>
        </form>
      </Card>
    </>
  );
}
