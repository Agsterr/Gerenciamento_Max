package com.max.salao.platform;

import java.util.List;

import com.max.salao.plan.PlatformSettings;
import com.max.salao.platform.PlatformDtos.BlockRequest;
import com.max.salao.platform.PlatformDtos.PlanRequest;
import com.max.salao.platform.PlatformDtos.SettingsRequest;
import com.max.salao.platform.PlatformDtos.PlatformUser;
import com.max.salao.platform.PlatformDtos.SalonSummary;
import com.max.salao.release.AppReleaseDtos.ForceUpdateRequest;
import com.max.salao.release.AppReleaseDtos.ReleaseResponse;
import com.max.salao.release.AppReleaseService;
import com.max.salao.release.MobileApp;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Painel do administrador da plataforma (papel PLATFORM_ADMIN, ver SecurityConfig). */
@RestController
@RequestMapping("/api/platform")
public class PlatformController {

    private final PlatformService service;
    private final AppReleaseService releases;
    private final PlatformSettings settings;
    private final com.max.salao.referral.ReferralService referrals;

    private final com.max.salao.shop.ShopBillingService shopBilling;

    public PlatformController(PlatformService service, AppReleaseService releases, PlatformSettings settings,
                              com.max.salao.referral.ReferralService referrals, com.max.salao.shop.ShopBillingService shopBilling) {
        this.shopBilling = shopBilling;
        this.referrals = referrals;
        this.service = service;
        this.releases = releases;
        this.settings = settings;
    }

    @GetMapping("/salons")
    public List<SalonSummary> salons(@RequestParam(required = false) String q) {
        return service.listSalons(q);
    }

    @PostMapping("/salons/{id}/block")
    public SalonSummary blockSalon(@PathVariable Long id, @Valid @RequestBody BlockRequest req) {
        return service.blockSalon(id, req.reason());
    }

    @PostMapping("/salons/{id}/unblock")
    public SalonSummary unblockSalon(@PathVariable Long id) {
        return service.unblockSalon(id);
    }

    @PutMapping("/salons/{id}")
    public SalonSummary editSalon(@PathVariable Long id, @Valid @RequestBody PlatformDtos.SalonEditRequest req) {
        return service.editSalon(id, req);
    }

    @DeleteMapping("/salons/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSalon(@PathVariable Long id) {
        service.deleteSalon(id);
    }

    @PutMapping("/users/{id}")
    public PlatformUser editUser(@PathVariable Long id, @Valid @RequestBody PlatformDtos.UserEditRequest req) {
        return service.editUser(id, req);
    }

    @PostMapping("/users/{id}/password")
    public PlatformUser setPassword(@PathVariable Long id, @Valid @RequestBody PlatformDtos.PasswordRequest req) {
        return service.setPassword(id, req.password());
    }

    @DeleteMapping("/users/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable Long id) {
        service.deleteUser(id);
    }

    @PostMapping("/salons/{id}/plan")
    public SalonSummary setPlan(@PathVariable Long id, @Valid @RequestBody PlanRequest req) {
        return service.setPlan(id, req);
    }

    /** Prazo e limites do teste grátis e contato para assinar (vale para todos os salões). */
    @GetMapping("/settings")
    public PlatformSettings.Values settings() {
        return settings.get();
    }

    @PutMapping("/settings")
    public PlatformSettings.Values saveSettings(@Valid @RequestBody SettingsRequest req) {
        PlatformSettings.Values current = settings.get();
        return settings.save(new PlatformSettings.Values(req.trialDays(), req.maxProfessionals(), req.maxServices(),
                req.maxCustomers(), req.contactWhatsapp(), req.contactEmail(),
                req.maxPhotos() != null ? req.maxPhotos() : current.maxPhotos(),
                req.maxPhotosPaid() != null ? req.maxPhotosPaid() : current.maxPhotosPaid(),
                req.billingEnabled() != null ? req.billingEnabled() : current.billingEnabled(),
                req.playProductId() != null ? req.playProductId() : current.playProductId()));
    }

    public record PayOutResponse(long paidCents) {
    }

    /** Representantes com o que cada um tem a receber. */
    @GetMapping("/representatives")
    public List<com.max.salao.referral.ReferralService.RepresentativeSummary> representatives() {
        return referrals.listForAdmin();
    }

    /** Situação da loja de cada representante (id do representante → plano da loja). */
    @GetMapping("/representatives/shop")
    public java.util.Map<Long, com.max.salao.shop.ShopBillingService.Plan> shopPlans() {
        return shopBilling.adminAll();
    }

    /** {@code mode}: PAID (liberada até), TRIAL (teste até) ou NONE (tira a liberação). */
    public record ShopAccessRequest(String mode, java.time.LocalDate until) {
    }

    @PostMapping("/representatives/{id}/shop")
    public com.max.salao.shop.ShopBillingService.Plan setShop(@PathVariable Long id, @RequestBody ShopAccessRequest req) {
        return shopBilling.adminSet(id, req.mode(), req.until());
    }

    /** Repassa (marca como pagas) as comissões disponíveis do representante; o Pix é feito por fora. */
    @PostMapping("/representatives/{id}/pay-out")
    public PayOutResponse payOut(@PathVariable Long id) {
        return new PayOutResponse(referrals.payOut(id));
    }

    @GetMapping("/salons/{id}/users")
    public List<PlatformUser> users(@PathVariable Long id) {
        return service.listUsers(id);
    }

    @PostMapping("/users/{id}/block")
    public PlatformUser blockUser(@PathVariable Long id, @Valid @RequestBody BlockRequest req) {
        return service.blockUser(id, req.reason());
    }

    @PostMapping("/users/{id}/unblock")
    public PlatformUser unblockUser(@PathVariable Long id) {
        return service.unblockUser(id);
    }

    /** Sem {@code app}, lista as versões dos dois apps. */
    @GetMapping("/releases")
    public List<ReleaseResponse> releases(@RequestParam(required = false) String app) {
        return releases.list(app == null || app.isBlank() ? null : MobileApp.parse(app));
    }

    @PutMapping("/releases/{id}/force-update")
    public ReleaseResponse forceUpdate(@PathVariable Long id, @RequestBody ForceUpdateRequest req) {
        return releases.setForceUpdate(id, req.forceUpdate());
    }

    /** Upload manual de APK pelo painel (mesmas regras do deploy pelo CI). */
    @PostMapping(value = "/releases", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ReleaseResponse upload(@RequestPart("file") MultipartFile file,
                                  @RequestParam String app,
                                  @RequestParam String versionName,
                                  @RequestParam int versionCode,
                                  @RequestParam(required = false) String releaseNotes,
                                  @RequestParam(defaultValue = "false") boolean forceUpdate) {
        return releases.publish(MobileApp.parse(app), file, versionName, versionCode, releaseNotes, forceUpdate);
    }
}
