package com.max.salao.shop;

import java.util.List;
import java.util.Map;

import com.max.salao.booking.PublicBookingController;
import com.max.salao.shared.AbuseLimiter;
import com.max.salao.shared.TenantContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Loja do representante: painel dele (/api/representative/shop) e a compra pelo salão (/api/shop, só o dono). */
@RestController
public class ShopController {

    public record StatusRequest(@NotBlank String status) {
    }

    public record PaymentRequest(int amountCents, String method, String note) {
    }

    public record VisibleRequest(boolean visible) {
    }

    public record ShowcaseRequest(boolean on) {
    }

    public record CheckoutRequest(@jakarta.validation.constraints.Size(max = 30) String cpfCnpj) {
    }

    public record UrlResponse(String url) {
    }

    private final ShopService shop;
    private final ShopBillingService billing;
    private final AbuseLimiter abuse;

    private final ShopPromoService promos;

    public ShopController(ShopService shop, ShopBillingService billing, AbuseLimiter abuse, ShopPromoService promos) {
        this.promos = promos;
        this.shop = shop;
        this.billing = billing;
        this.abuse = abuse;
    }

    private long rep(Jwt jwt) {
        return shop.representativeOf(Long.parseLong(jwt.getSubject()));
    }

    // ---- representante

    @GetMapping("/api/representative/shop/products")
    public List<ShopService.ProductView> products(@AuthenticationPrincipal Jwt jwt) {
        return shop.products(rep(jwt));
    }

    @PostMapping("/api/representative/shop/products")
    @ResponseStatus(HttpStatus.CREATED)
    public ShopService.ProductView create(@AuthenticationPrincipal Jwt jwt, @RequestBody ShopService.ProductRequest req) {
        return shop.saveProduct(rep(jwt), null, req);
    }

    @PutMapping("/api/representative/shop/products/{id}")
    public ShopService.ProductView update(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody ShopService.ProductRequest req) {
        return shop.saveProduct(rep(jwt), id, req);
    }

    @DeleteMapping("/api/representative/shop/products/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        shop.deleteProduct(rep(jwt), id);
    }

    @PostMapping("/api/representative/shop/products/{id}/photo")
    public ShopService.ProductView photo(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestParam("file") MultipartFile file) {
        return shop.uploadPhoto(rep(jwt), id, file);
    }

    @GetMapping("/api/representative/shop/orders")
    public List<ShopService.OrderView> orders(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String status) {
        return shop.repOrders(rep(jwt), status);
    }

    @GetMapping("/api/representative/shop/summary")
    public ShopService.Summary summary(@AuthenticationPrincipal Jwt jwt) {
        return shop.summary(rep(jwt));
    }

    @PutMapping("/api/representative/shop/orders/{id}/status")
    public ShopService.OrderView status(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody StatusRequest req) {
        return shop.setStatus(rep(jwt), id, req.status());
    }

    @PostMapping("/api/representative/shop/orders/{id}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public ShopService.OrderView pay(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody PaymentRequest req) {
        return shop.addPayment(rep(jwt), id, req.amountCents(), req.method(), req.note());
    }

    /** {@code method}: CASH (repassou em dinheiro) ou DISCOUNT (abateu do que o salão deve). Sem corpo = CASH. */
    public record CommissionRequest(String method) {
    }

    @PostMapping("/api/representative/shop/orders/{id}/commission")
    public ShopService.OrderView commission(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                            @RequestBody(required = false) CommissionRequest req) {
        return shop.settleCommission(rep(jwt), id, req == null ? null : req.method());
    }

    /** {@code days} a partir do pedido ou {@code date}; os dois nulos tiram o prazo. */
    public record DueRequest(Integer days, java.time.LocalDate date) {
    }

    @PutMapping("/api/representative/shop/orders/{id}/due")
    public ShopService.OrderView due(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody DueRequest req) {
        return shop.setDueDate(rep(jwt), id, req.days(), req.date());
    }

    @PutMapping("/api/representative/shop/orders/{id}/delivery-date")
    public ShopService.OrderView deliveryDate(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody DueRequest req) {
        return shop.setDeliveryDate(rep(jwt), id, req.days(), req.date());
    }

    public record DeliveryRequest(String delivery) {
    }

    /** Pedido de cliente do salão: DIRECT (entrega à cliente) ou SALON (entrega no salão). */
    @PutMapping("/api/representative/shop/orders/{id}/delivery")
    public ShopService.OrderView delivery(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody DeliveryRequest req) {
        return shop.setDelivery(rep(jwt), id, req.delivery());
    }

    /** Desconto por unidade em itens e/ou no total do pedido (substitui os anteriores). */
    public record DiscountRequest(List<ShopService.ItemDiscount> items, long orderDiscountCents) {
    }

    @PutMapping("/api/representative/shop/orders/{id}/discount")
    public ShopService.OrderView discount(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @RequestBody DiscountRequest req) {
        return shop.setDiscount(rep(jwt), id, req.items(), req.orderDiscountCents());
    }

    /** Salões atendidos com a última compra de cada um (quem está há mais tempo sem comprar primeiro). */
    @GetMapping("/api/representative/shop/customers")
    public List<ShopService.ShopCustomer> customers(@AuthenticationPrincipal Jwt jwt) {
        return shop.customers(rep(jwt));
    }

    /** Avisa os salões (sino e celular) de um produto em promoção. */
    @PostMapping("/api/representative/shop/products/{id}/announce")
    public ShopPromoService.Sent announce(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        billing.requireActive(rep(jwt));
        return promos.announceToSalons(rep(jwt), id);
    }

    public record DeliveryOptionsRequest(String deliveryOptions) {
    }

    /** Formas de entrega que o representante aceita nas vendas às clientes dos salões. */
    @GetMapping("/api/representative/shop/settings")
    public Map<String, String> settings(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("deliveryOptions", shop.deliveryOptions(rep(jwt)));
    }

    @PutMapping("/api/representative/shop/settings")
    public Map<String, String> saveSettings(@AuthenticationPrincipal Jwt jwt, @RequestBody DeliveryOptionsRequest req) {
        return Map.of("deliveryOptions", shop.setDeliveryOptions(rep(jwt), req.deliveryOptions()));
    }

    /** Acertos com cada salão: quanto deve, comissões a repassar e a diferença. */
    @GetMapping("/api/representative/shop/accounts")
    public List<ShopService.Account> accounts(@AuthenticationPrincipal Jwt jwt) {
        return shop.accounts(rep(jwt));
    }

    /** Abate as comissões em aberto no que o salão deve. */
    @PostMapping("/api/representative/shop/accounts/{salonId}/offset")
    public ShopService.Account offset(@AuthenticationPrincipal Jwt jwt, @PathVariable Long salonId) {
        return shop.offsetCommissions(rep(jwt), salonId);
    }

    public record ReceiveRequest(int amountCents, String method) {
    }

    /** Pagamento único do salão, distribuído nos pedidos em aberto do mais antigo ao mais novo. */
    @PostMapping("/api/representative/shop/accounts/{salonId}/payments")
    public ShopService.Account receive(@AuthenticationPrincipal Jwt jwt, @PathVariable Long salonId, @RequestBody ReceiveRequest req) {
        return shop.receiveFromSalon(rep(jwt), salonId, req.amountCents(), req.method());
    }

    /** Totais por mês para o gráfico (padrão: 6 meses). */
    @GetMapping("/api/representative/shop/report/monthly")
    public List<ShopService.MonthPoint> monthly(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "6") int months) {
        return shop.repMonthly(rep(jwt), months);
    }

    /** Relatório da loja no período (padrão: mês atual). Datas no formato 2026-11-01. */
    @GetMapping("/api/representative/shop/report")
    public ShopService.Report report(@AuthenticationPrincipal Jwt jwt,
                                     @RequestParam(required = false) java.time.LocalDate from,
                                     @RequestParam(required = false) java.time.LocalDate to) {
        return shop.report(rep(jwt), from, to);
    }

    /** Quanto o salão do pedido deve a este representante (para o botão de abater a comissão). */
    @GetMapping("/api/representative/shop/salons/{salonId}/debt")
    public java.util.Map<String, Long> salonDebt(@AuthenticationPrincipal Jwt jwt, @PathVariable Long salonId) {
        return java.util.Map.of("owedCents", shop.salonDebtTo(rep(jwt), salonId));
    }

    /** Assinatura da loja (R$ 49,90/mês pelo Asaas, com teste grátis). Abrir esta tela inicia o teste. */
    @GetMapping("/api/representative/shop/plan")
    public ShopBillingService.Plan plan(@AuthenticationPrincipal Jwt jwt) {
        return billing.plan(rep(jwt));
    }

    @PostMapping("/api/representative/shop/plan/checkout")
    public UrlResponse checkout(@AuthenticationPrincipal Jwt jwt, @RequestBody(required = false) CheckoutRequest req) {
        return new UrlResponse(billing.checkout(rep(jwt), req == null ? null : req.cpfCnpj()));
    }

    @PostMapping("/api/representative/shop/plan/cancel")
    public ShopBillingService.Plan cancelPlan(@AuthenticationPrincipal Jwt jwt) {
        return billing.cancel(rep(jwt));
    }

    // ---- salão (dono)

    @GetMapping("/api/shop/catalog")
    public ShopService.Catalog catalog() {
        return shop.catalog(TenantContext.get());
    }

    @PutMapping("/api/shop/products/{id}/visible")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void visible(@PathVariable Long id, @RequestBody VisibleRequest req) {
        shop.setVisible(TenantContext.get(), id, req.visible());
    }

    @GetMapping("/api/shop/address")
    public Map<String, Object> address() {
        return shop.salonAddress(TenantContext.get());
    }

    @PostMapping("/api/shop/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public List<ShopService.OrderView> order(@RequestBody ShopService.OrderRequest req) {
        return shop.placeOrder(TenantContext.get(), req);
    }

    @GetMapping("/api/shop/orders")
    public List<ShopService.OrderView> myOrders() {
        return shop.salonOrders(TenantContext.get());
    }

    @PostMapping("/api/shop/orders/{id}/received")
    public ShopService.OrderView received(@PathVariable Long id) {
        return shop.confirmReceipt(TenantContext.get(), id);
    }

    @PostMapping("/api/shop/orders/{id}/cancel")
    public ShopService.OrderView cancel(@PathVariable Long id) {
        return shop.cancelOwn(TenantContext.get(), id);
    }

    @GetMapping("/api/shop/balance")
    public Map<String, Object> balance() {
        return shop.salonBalance(TenantContext.get());
    }

    @PutMapping("/api/shop/products/{id}/showcase")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void showcase(@PathVariable Long id, @RequestBody ShowcaseRequest req) {
        shop.setShowcase(TenantContext.get(), id, req.on());
    }

    /** A cabeleireira avisa as clientes dela (app do cliente) de um produto da vitrine. */
    @PostMapping("/api/shop/products/{id}/announce-customers")
    public ShopPromoService.Sent announceCustomers(@PathVariable Long id) {
        return promos.announceToCustomers(TenantContext.get(), id);
    }

    /** O salão escolhe, para cada vendedor, se recebe e repassa (SALON) ou se o vendedor entrega direto (DIRECT). */
    @PutMapping("/api/shop/vendors/{repId}/delivery")
    public Map<String, String> salonDelivery(@PathVariable Long repId, @RequestBody DeliveryRequest req) {
        return Map.of("delivery", shop.setSalonDelivery(TenantContext.get(), repId, req.delivery()));
    }

    /** Acerto do salão com cada vendedor. */
    @GetMapping("/api/shop/accounts")
    public List<ShopService.Account> salonAccounts() {
        return shop.salonAccounts(TenantContext.get());
    }

    @GetMapping("/api/shop/report/monthly")
    public List<ShopService.MonthPoint> salonMonthly(@RequestParam(defaultValue = "6") int months) {
        return shop.salonMonthly(TenantContext.get(), months);
    }

    /** Relatório do salão no período (padrão: mês atual), por vendedor. */
    @GetMapping("/api/shop/report")
    public ShopService.Report salonReport(@RequestParam(required = false) java.time.LocalDate from,
                                          @RequestParam(required = false) java.time.LocalDate to) {
        return shop.salonReport(TenantContext.get(), from, to);
    }

    @GetMapping("/api/shop/customer-orders")
    public List<ShopService.OrderView> customerOrders() {
        return shop.salonCustomerOrders(TenantContext.get());
    }

    // ---- página pública do salão (a cliente vê os produtos que o salão marcou e pede; vai direto ao representante)

    @GetMapping("/api/public/salons/{slug}/shop-products")
    public List<ShopService.PublicShopProduct> publicProducts() {
        return shop.publicShowcase(TenantContext.get());
    }

    @PostMapping("/api/public/salons/{slug}/shop-orders")
    @ResponseStatus(HttpStatus.CREATED)
    public ShopService.CustomerOrderReceipt publicOrder(@RequestBody ShopService.CustomerOrderRequest req, HttpServletRequest http) {
        abuse.check("shop-ip:" + PublicBookingController.clientIp(http), 20, java.time.Duration.ofHours(1));
        return shop.placeCustomerOrder(TenantContext.get(), req);
    }
}
