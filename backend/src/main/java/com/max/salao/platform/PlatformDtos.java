package com.max.salao.platform;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.max.salao.auth.Role;
import com.max.salao.plan.Plan;
import com.max.salao.plan.PlanStatus;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class PlatformDtos {

    private PlatformDtos() {
    }

    public record SalonSummary(
            Long id,
            String name,
            String slug,
            String phone,
            String address,
            LocalDateTime createdAt,
            long userCount,
            boolean blocked,
            String blockedReason,
            LocalDateTime blockedAt,
            Plan plan,
            PlanStatus planStatus,
            LocalDateTime trialEndsAt,
            LocalDate paidUntil,
            boolean billingPreview,
            boolean viaPlay,
            /* último uso por qualquer usuário do salão; nulo = nenhum desde que passamos a registrar */
            LocalDateTime lastSeenAt,
            /* representante que indicou; nulos = veio direto (site ou loja, sem link) */
            Long referrerId,
            String referrerName) {
    }

    public record SalonEditRequest(@NotBlank @Size(max = 120) String name, @Size(max = 30) String phone,
                                   @Size(max = 255) String address) {
    }

    public record UserEditRequest(@NotBlank @Size(max = 120) String name, @NotBlank @Email @Size(max = 160) String email) {
    }

    public record PasswordRequest(@NotBlank @Size(min = 6, max = 100) String password) {
    }

    /** PAID com {@code paidUntil} nulo = sem vencimento; TRIAL usa {@code trialEndsAt}. */
    public record PlanRequest(@NotNull Plan plan, LocalDate paidUntil, LocalDateTime trialEndsAt,
                              /* nulo = mantém */ Boolean billingPreview) {
    }

    public record SettingsRequest(
            @Min(1) @Max(365) int trialDays,
            @Min(1) @Max(1000) int maxProfessionals,
            @Min(1) @Max(1000) int maxServices,
            @Min(1) @Max(100000) int maxCustomers,
            @Size(max = 30) String contactWhatsapp,
            @Size(max = 120) String contactEmail,
            /* nulos = mantém (painel antigo não manda) */ @Min(0) @Max(10000) Integer maxPhotos,
            @Min(0) @Max(10000) Integer maxPhotosPaid,
            /* nulos = mantém */ Boolean billingEnabled,
            @Size(max = 100) String playProductId) {
    }

    public record PlatformUser(
            Long id,
            String name,
            String email,
            Role role,
            boolean active,
            boolean blocked,
            String blockedReason,
            LocalDateTime blockedAt,
            LocalDateTime lastSeenAt) {
    }

    public record BlockRequest(@NotBlank @Size(max = 300) String reason) {
    }
}
