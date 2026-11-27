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
import org.springframework.data.domain.Limit;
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

    public PlatformService(SalonRepository salons, AppUserRepository users, AccountStatusService statuses,
                           Clock clock, PlanService plans) {
        this.plans = plans;
        this.salons = salons;
        this.users = users;
        this.statuses = statuses;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<SalonSummary> listSalons(String q) {
        List<Salon> found = salons.searchAll(q == null ? "" : q.trim(), Limit.of(MAX_SALONS));
        Map<Long, UserStats> stats = found.isEmpty() ? Map.of() : stats(found.stream().map(Salon::getId).toList());
        return found.stream().map(s -> toSummary(s, stats.getOrDefault(s.getId(), UserStats.NONE))).toList();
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
            throw new BusinessException("O administrador da plataforma não pode ser bloqueado");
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
        return toSummary(salon, stats(List.of(salon.getId())).getOrDefault(salon.getId(), UserStats.NONE));
    }

    private SalonSummary toSummary(Salon s, UserStats stats) {
        return new SalonSummary(s.getId(), s.getName(), s.getSlug(), s.getPhone(), s.getAddress(), s.getCreatedAt(),
                stats.count(), s.isBlocked(), s.getBlockedReason(), s.getBlockedAt(),
                s.getPlan(), plans.status(s), s.getTrialEndsAt(), s.getPaidUntil(), s.isBillingPreview(),
                s.getPlayPurchaseToken() != null, stats.lastSeenAt());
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
