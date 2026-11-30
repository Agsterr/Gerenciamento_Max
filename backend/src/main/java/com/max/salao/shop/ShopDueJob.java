package com.max.salao.shop;

import java.text.NumberFormat;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import com.max.salao.notification.NotificationService;
import com.max.salao.shared.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Lembrete diário à cabeleireira dos pagamentos da loja com prazo: 3 dias antes, no dia e 1 dia depois do vencimento.
 * Um aviso por pedido e por etapa (no sino do painel e do app).
 */
@Component
public class ShopDueJob {

    private static final Logger log = LoggerFactory.getLogger(ShopDueJob.class);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM");

    private final ShopService shop;
    private final NotificationService notifications;
    private final Clock clock;

    public ShopDueJob(ShopService shop, NotificationService notifications, Clock clock) {
        this.shop = shop;
        this.notifications = notifications;
        this.clock = clock;
    }

    @Scheduled(cron = "${app.shop.due-cron:0 10 8 * * *}", zone = "${app.timezone}")
    public void run() {
        LocalDate today = LocalDate.now(clock);
        int sent = notify(shop.dueOrders(today.plusDays(3), false), "soon")
                + notify(shop.dueOrders(today, false), "today")
                + notify(shop.dueOrders(today.minusDays(1), false), "late");
        if (sent > 0) {
            log.info("Lembretes de pagamento da loja: {}", sent);
        }
    }

    int notify(List<ShopService.OrderView> orders, String stage) {
        int sent = 0;
        Map<Long, List<ShopService.OrderView>> bySalon = orders.stream().collect(Collectors.groupingBy(ShopService.OrderView::salonId));
        for (Map.Entry<Long, List<ShopService.OrderView>> e : bySalon.entrySet()) {
            try {
                TenantContext.set(e.getKey());
                for (ShopService.OrderView o : e.getValue()) {
                    String when = switch (stage) {
                        case "soon" -> "vence em 3 dias (" + DAY.format(o.dueDate()) + ")";
                        case "today" -> "vence hoje";
                        default -> "venceu ontem (" + DAY.format(o.dueDate()) + ")";
                    };
                    String title = "Pagamento da loja " + when;
                    String message = "Pedido #" + o.id() + " de " + o.vendorName() + ": falta pagar " + money(o.balanceCents())
                            + ". Combine o pagamento com o vendedor.";
                    if (notifications.notifyShopDue("shop-due:" + o.id() + ":" + o.dueDate() + ":" + stage, title, message)) {
                        sent++;
                    }
                }
            } catch (RuntimeException ex) {
                log.warn("Lembrete de pagamento da loja do salão {} falhou: {}", e.getKey(), ex.getMessage());
            } finally {
                TenantContext.clear();
            }
        }
        return sent;
    }

    private static String money(long cents) {
        return NumberFormat.getCurrencyInstance(new Locale("pt", "BR")).format(cents / 100.0);
    }
}
