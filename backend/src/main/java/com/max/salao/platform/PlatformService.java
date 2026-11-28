package com.max.salao.platform;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.max.salao.auth.AppUser;
import com.max.salao.auth.AppUserRepository;
import com.max.salao.auth.Role;
import com.max.salao.platform.PlatformDtos.PlatformUser;
import com.max.salao.platform.PlatformDtos.SalonSummary;
import com.max.salao.plan.Plan;
import com.max.salao.plan.PlanService;
import com.max.salao.salon.Salon;
import com.max.salao.salon.SalonRepository;
import com.max.salao.security.AccountStatusService;
import com.max.salao.shared.BusinessException;
import com.max.salao.shared.NotFoundException;
import com.max.salao.auth.AccountDeletionService;
import org.springframework.data.domain.Limit;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Ações do administrador da plataforma sobre salões e usuários (fora do isolamento por tenant). */
@Service
public class PlatformService {

    private static final int MAX_SALONS = 2000;

    private final SalonRepository salons;
    private final AppUserRepository users;
    private final AccountStatusService statuses;
    private final Clock clock;
    private final PlanService plans;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final AccountDeletionService deletion;

    public PlatformService(SalonRepository salons, AppUserRepository users, AccountStatusService statuses,
                           Clock clock, PlanService plans, JdbcTemplate jdbc, PasswordEncoder passwordEncoder,
                           AccountDeletionService deletion) {
        this.plans = plans;
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.deletion = deletion;
        this.salons = salons;
        this.users = users;
        this.statuses = statuses;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<SalonSummary> listSalons(String q) {
        List<Salon> found = salons.searchAll(q == null ? "" : q.trim(), Limit.of(MAX_SALONS));
        Map<Long, UserStats> stats = found.isEmpty() ? Map.of() : stats(found.stream().map(Salon::getId).toList());
        Map<Long, String> reps = representativeNames();
        return found.stream().map(s -> toSummary(s, stats.getOrDefault(s.getId(), UserStats.NONE), reps)).toList();
    }

    /** Edita nome, telefone e endereço do salão (o link /s/... não muda, para não quebrar o que já foi divulgado). */
    @Transactional
    public SalonSummary editSalon(Long id, PlatformDtos.SalonEditRequest req) {
        Salon salon = salon(id);
        salon.setName(req.name().trim());
        salon.setPhone(blankToNull(req.phone()));
        salon.setAddress(blankToNull(req.address()));
        return toSummary(salon);
    }

    /** Apaga o salão com todos os dados. Não cancela assinatura na Play nem no Asaas: isso é feito lá. */
    @Transactional
    public void deleteSalon(Long id) {
        salon(id);
        deletion.deleteSalon(id);
        statuses.evictAll();
    }

    @Transactional
    public PlatformUser editUser(Long id, PlatformDtos.UserEditRequest req) {
        AppUser user = user(id);
        String email = req.email().trim().toLowerCase();
        users.findByEmailIgnoreCase(email).filter(other -> !other.getId().equals(id)).ifPresent(other -> {
            throw new BusinessException("Já existe outra conta com esse e-mail");
        });
        user.setName(req.name().trim());
        user.setEmail(email);
        return toUser(user);
    }

    /** Define uma senha nova (a antiga não pode ser vista: só fica guardada embaralhada). */
    @Transactional
    public PlatformUser setPassword(Long id, String password) {
        AppUser user = user(id);
        user.setPasswordHash(passwordEncoder.encode(password));
        jdbc.update("DELETE FROM password_reset WHERE user_id = ?", id);
        return toUser(user);
    }

    /**
     * Exclui um usuário. Representante: some com o código, comissões e loja, e os salões dele ficam sem indicação.
     * Único dono de um salão: pede para excluir o salão inteiro.
     */
    @Transactional
    public void deleteUser(Long id) {
        AppUser user = user(id);
        if (user.getRole() == Role.OWNER && user.getSalonId() != null
                && users.findBySalonIdOrderByName(user.getSalonId()).stream()
                        .noneMatch(u -> !u.getId().equals(id) && u.getRole() == Role.OWNER)) {
            throw new BusinessException("É o único dono do salão. Para tirar essa conta, exclua o salão inteiro.");
        }
        jdbc.update("DELETE FROM app_user WHERE id = ?", id);
        statuses.evictAll();
    }

    private Map<Long, String> representativeNames() {
        return jdbc.query("SELECT r.id, u.name FROM representative r JOIN app_user u ON u.id = r.user_id",
                (rs, i) -> Map.entry(rs.getLong(1), rs.getString(2))).stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    @Transactional
    public SalonSummary blockSalon(Long id, String reason) {
        Salon salon = salon(id);
        salon.setBlocked(true);
        salon.setBlockedReason(reason.trim());
        salon.setBlockedAt(LocalDateTime.now(clock));
        statuses.evictAll();
        return toSummary(salon);
    }

    @Transactional
    public SalonSummary unblockSalon(Long id) {
        Salon salon = salon(id);
        salon.setBlocked(false);
        salon.setBlockedReason(null);
        salon.setBlockedAt(null);
        statuses.evictAll();
        return toSummary(salon);
    }

    @Transactional(readOnly = true)
    public List<PlatformUser> listUsers(Long salonId) {
        salon(salonId);
        return users.findBySalonIdOrderByName(salonId).stream().map(PlatformService::toUser).toList();
    }

    @Transactional
    public PlatformUser blockUser(Long id, String reason) {
        AppUser user = user(id);
        user.setBlocked(true);
        user.setBlockedReason(reason.trim());
        user.setBlockedAt(LocalDateTime.now(clock));
        statuses.evictAll();
        return toUser(user);
    }

    @Transactional
    public PlatformUser unblockUser(Long id) {
        AppUser user = user(id);
        user.setBlocked(false);
        user.setBlockedReason(null);
        user.setBlockedAt(null);
        statuses.evictAll();
        return toUser(user);
    }

    private Salon salon(Long id) {
        return salons.findById(id).orElseThrow(() -> new NotFoundException("Salão não encontrado"));
    }

    private AppUser user(Long id) {
        AppUser user = users.findById(id).orElseThrow(() -> new NotFoundException("Usuário não encontrado"));
        if (user.getRole() == Role.PLATFORM_ADMIN) {
            throw new BusinessException("A conta do administrador da plataforma não pode ser alterada por aqui");
        }
        return user;
    }

    private record UserStats(long count, LocalDateTime lastSeenAt) {
        static final UserStats NONE = new UserStats(0, null);
    }

    private Map<Long, UserStats> stats(List<Long> salonIds) {
        return users.statsBySalon(salonIds).stream().collect(Collectors.toMap(r -> (Long) r[0],
                r -> new UserStats((Long) r[1], (LocalDateTime) r[2])));
    }

    private SalonSummary toSummary(Salon salon) {
        return toSummary(salon, stats(List.of(salon.getId())).getOrDefault(salon.getId(), UserStats.NONE), representativeNames());
    }

    private SalonSummary toSummary(Salon s, UserStats stats, Map<Long, String> reps) {
        return new SalonSummary(s.getId(), s.getName(), s.getSlug(), s.getPhone(), s.getAddress(), s.getCreatedAt(),
                stats.count(), s.isBlocked(), s.getBlockedReason(), s.getBlockedAt(),
                s.getPlan(), plans.status(s), s.getTrialEndsAt(), s.getPaidUntil(), s.isBillingPreview(),
                s.getPlayPurchaseToken() != null, stats.lastSeenAt(),
                s.getReferrerId(), s.getReferrerId() == null ? null : reps.get(s.getReferrerId()));
    }

    /** Ativa o plano pago (com ou sem vencimento) ou volta/estende o teste grátis. */
    @Transactional
    public SalonSummary setPlan(Long id, PlatformDtos.PlanRequest req) {
        Salon salon = salon(id);
        if (req.billingPreview() != null) {
            salon.setBillingPreview(req.billingPreview());
        }
        salon.setPlan(req.plan());
        if (req.plan() == Plan.PAID) {
            salon.setPaidUntil(req.paidUntil());
        } else {
            if (req.trialEndsAt() == null) {
                throw new BusinessException("Informe até quando vai o teste");
            }
            salon.setTrialEndsAt(req.trialEndsAt());
            salon.setPaidUntil(null);
        }
        return toSummary(salon);
    }

    private static PlatformUser toUser(AppUser u) {
        return new PlatformUser(u.getId(), u.getName(), u.getEmail(), u.getRole(), u.isActive(), u.isBlocked(),
                u.getBlockedReason(), u.getBlockedAt(), u.getLastSeenAt());
    }
}
