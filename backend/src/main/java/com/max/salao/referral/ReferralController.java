package com.max.salao.referral;

import com.max.salao.auth.AuthDtos.TokenResponse;
import com.max.salao.booking.LookupRateLimiter;
import com.max.salao.booking.PublicBookingController;
import com.max.salao.shared.AbuseLimiter;
import com.max.salao.shared.TurnstileVerifier;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Cadastro público do representante e o painel dele (papel REPRESENTATIVE, ver SecurityConfig). */
@RestController
public class ReferralController {

    public record RegisterRepresentative(@NotBlank @Size(max = 120) String name, @NotBlank @Email String email,
                                         @NotBlank @Size(min = 6, max = 100) String password,
                                         @Size(max = 120) String pixKey,
                                         /* WhatsApp, opcional */ @Size(max = 30) String phone) {
    }

    public record PhoneRequest(@Size(max = 30) String phone) {
    }

    public record PixRequest(@Size(max = 120) String pixKey) {
    }

    public record CodeInfo(boolean valid, String name) {
    }

    private final ReferralService service;
    private final LookupRateLimiter rateLimiter;
    private final AbuseLimiter abuse;
    private final TurnstileVerifier turnstile;

    public ReferralController(ReferralService service, LookupRateLimiter rateLimiter, AbuseLimiter abuse,
                              TurnstileVerifier turnstile) {
        this.service = service;
        this.rateLimiter = rateLimiter;
        this.abuse = abuse;
        this.turnstile = turnstile;
    }

    @PostMapping("/api/auth/register-representative")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse register(@Valid @RequestBody RegisterRepresentative req, HttpServletRequest http,
                                  @RequestHeader(value = "X-Turnstile-Token", required = false) String captcha) {
        rateLimiter.check("rep-register:" + PublicBookingController.clientIp(http));
        abuse.check("rep-register-hora:" + PublicBookingController.clientIp(http), 5, java.time.Duration.ofHours(1));
        turnstile.verify(captcha, PublicBookingController.clientIp(http));
        return service.register(req.name(), req.email(), req.password(), req.pixKey(), req.phone());
    }

    /** A página de cadastro do salão mostra "Indicado por Maria" quando o código existe. */
    @GetMapping("/api/public/referral/{code}")
    public CodeInfo code(@PathVariable String code) {
        return service.publicName(code).map(n -> new CodeInfo(true, n)).orElse(new CodeInfo(false, null));
    }

    /** A apresentação do link (/r/CODIGO) avisa que alguém abriu: conta visitas sem guardar quem é. */
    @PostMapping("/api/public/referral/{code}/visit")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void visit(@PathVariable String code, HttpServletRequest http) {
        String ip = PublicBookingController.clientIp(http);
        abuse.check("ref-visit:" + ip, 60, java.time.Duration.ofHours(1));
        service.recordVisit(code, ip + "|" + String.valueOf(http.getHeader("User-Agent")));
    }

    /** Números da tela inicial do representante. */
    @GetMapping("/api/representative/metrics")
    public ReferralService.Metrics metrics(@AuthenticationPrincipal Jwt jwt) {
        return service.metrics(Long.valueOf(jwt.getSubject()));
    }

    @GetMapping("/api/representative/me")
    public ReferralService.Dashboard me(@AuthenticationPrincipal Jwt jwt) {
        return service.dashboard(Long.valueOf(jwt.getSubject()));
    }

    @PutMapping("/api/representative/phone")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void phone(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PhoneRequest req) {
        service.updatePhone(Long.valueOf(jwt.getSubject()), req.phone());
    }

    @PutMapping("/api/representative/pix")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pix(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PixRequest req) {
        service.updatePix(Long.valueOf(jwt.getSubject()), req.pixKey());
    }
}
