package com.max.salao.shop;

import java.text.NumberFormat;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;

import com.max.salao.notification.Notification;
import com.max.salao.notification.NotificationService;
import com.max.salao.push.PushNotifier;
import com.max.salao.shared.BusinessException;
import com.max.salao.shared.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Avisos de promoção da loja: o representante avisa os salões que compram dele (sino + celular da dona),
 * e a cabeleireira avisa as clientes dela de um produto da vitrine (celular, no app do cliente). Um aviso por dia.
 */
@Service
public class ShopPromoService {

    private static final Logger log = LoggerFactory.getLogger(ShopPromoService.class);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM");

    private final ShopService shop;
    private final NotificationService notifications;
    private final PushNotifier push;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public ShopPromoService(ShopService shop, NotificationService notifications, PushNotifier push, JdbcTemplate jdbc, Clock clock) {
        this.shop = shop;
        this.notifications = notifications;
        this.push = push;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public record Sent(int salons, int phones) {
    }

    /** O representante avisa os salões de um produto em promoção. */
    public Sent announceToSalons(long repId, long productId) {
        ShopService.ProductView p = shop.repProduct(repId, productId);
        if (!p.onPromo()) {
            throw new BusinessException("Coloque o valor de promoção no produto antes de avisar os salões");
        }
        if (!p.active()) {
            throw new BusinessException("O produto está escondido da loja");
        }
        String vendor = jdbc.queryForObject("select u.name from representative r join app_user u on u.id = r.user_id where r.id = ?",
                String.class, repId).trim().split("\\s+")[0];
        String title = "Promoção de " + vendor + ": " + p.name();
        String body = "Por " + money(p.priceCents()) + (p.promoUntil() == null ? "" : " até " + DAY.format(p.promoUntil()))
                + ". Peça na Loja do representante.";
        int salons = 0, phones = 0;
        for (Long salonId : shop.salonsOf(repId)) {
            Boolean blocked = jdbc.queryForObject("select blocked from salon where id = ?", Boolean.class, salonId);
            Integer hidden = jdbc.queryForObject("select count(*) from shop_hidden where salon_id = ? and product_id = ?", Integer.class,
                    salonId, productId);
            if (Boolean.TRUE.equals(blocked) || (hidden != null && hidden > 0) || shop.noticedToday(productId, salonId, "SALONS")) {
                continue;
            }
            try {
                TenantContext.set(salonId);
                String key = "shop-promo:" + productId + ":" + LocalDate.now(clock);
                if (notifications.notifyShop(Notification.Type.SHOP_PROMO, key, title, body)) {
                    salons++;
                    phones += push.toOwners(key, title, body, Map.of("type", "shop", "productId", String.valueOf(productId)));
                }
                shop.recordNotice(productId, salonId, "SALONS");
            } catch (RuntimeException e) {
                log.warn("Aviso de promoção para o salão {} falhou: {}", salonId, e.getMessage());
            } finally {
                TenantContext.clear();
            }
        }
        if (salons == 0) {
            throw new BusinessException("Nenhum salão para avisar agora (já foram avisados hoje ou não há salões comprando de você)");
        }
        return new Sent(salons, phones);
    }

    /** A cabeleireira avisa as clientes dela de um produto da vitrine (notificação no app do cliente). */
    public Sent announceToCustomers(long salonId, long productId) {
        ShopService.PublicShopProduct p = shop.showcaseProduct(salonId, productId);
        if (shop.noticedToday(productId, salonId, "CUSTOMERS")) {
            throw new BusinessException("Você já avisou suas clientes desse produto hoje");
        }
        Map<String, Object> salon = jdbc.queryForMap("select name, slug from salon where id = ?", salonId);
        String title = "Novidade no " + salon.get("name");
        String body = p.name() + " por " + money(p.priceCents()) + ". Peça pelo link do salão e receba em casa ou retire no salão.";
        int phones = push.promotion("shop-promo:" + productId + ":" + LocalDate.now(clock), title, body,
                Map.of("type", "promo", "slug", (String) salon.get("slug"), "promotionId", "shop-" + productId, "serviceId", ""));
        shop.recordNotice(productId, salonId, "CUSTOMERS");
        return new Sent(1, phones);
    }

    private static String money(long cents) {
        return NumberFormat.getCurrencyInstance(new Locale("pt", "BR")).format(cents / 100.0);
    }
}
