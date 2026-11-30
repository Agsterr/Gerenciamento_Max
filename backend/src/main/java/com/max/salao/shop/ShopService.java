package com.max.salao.shop;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import com.max.salao.portfolio.ShopPhotos;
import com.max.salao.shared.BusinessException;
import com.max.salao.shared.NotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Loja do representante: ele cadastra produtos e equipamentos (valor dele + preço sugerido de venda); os salões que ele
 * indicou pedem, acompanham o status e confirmam o recebimento. O app só registra: o pagamento é combinado fora e o
 * representante dá baixa. Valores em centavos.
 */
@Service
public class ShopService {

    static final Set<String> KINDS = Set.of("PRODUCT", "EQUIPMENT");
    static final int NEW_DAYS = 30;

    public record ProductRequest(String name, String description, String kind, String category, int costCents,
                                 int suggestedCents, Integer promoCents, LocalDate promoUntil, boolean active,
                                 /* prazo de entrega em dias: 0 = entrega no dia; nulo = a combinar */ Integer deliveryDays,
                                 /* aparece na hora na vitrine das clientes de todos os salões */ Boolean autoShowcase,
                                 /* false = só para uso do salão, nunca vai para as clientes */ Boolean customerAllowed) {
    }

    /** Produto como o representante vê (todos os campos) e como o salão vê (sem o que é só do representante). */
    public record ProductView(Long id, String name, String description, String kind, String category, int costCents,
                              int suggestedCents, Integer promoCents, LocalDate promoUntil, int priceCents,
                              int gainCents, boolean onPromo, boolean isNew, List<String> tags, String imageUrl,
                              String thumbUrl, boolean active, boolean hidden, boolean showcase, Long vendorId,
                              Integer deliveryDays, boolean autoShowcase, boolean customerAllowed) {
    }

    /** Vendedor (representante) que o salão pode comprar: o titular e quem o salão aceitou convidar. */
    public record Vendor(Long id, String name, boolean paused, List<ProductView> products, List<String> categories,
                         /* o que o vendedor aceita nas vendas às clientes: BOTH, DIRECT ou SALON */ String deliveryOptions,
                         /* como este salão quer as vendas às clientes deste vendedor: DIRECT ou SALON */ String salonDelivery) {
        public Vendor(Long id, String name, boolean paused, List<ProductView> products, List<String> categories) {
            this(id, name, paused, products, categories, "BOTH", "DIRECT");
        }
    }

    public record Catalog(boolean available, List<Vendor> vendors) {
    }

    public record ItemRequest(Long productId, int quantity) {
    }

    public record OrderRequest(List<ItemRequest> items, String contactName, String phone, String address,
                               String neighborhood, String city, String note) {
    }

    public record ItemView(Long productId, String name, int quantity, int unitCents, int suggestedCents,
                           /* id da linha e desconto por unidade dado pelo representante */ Long id, int discountCents) {
        public ItemView(Long productId, String name, int quantity, int unitCents, int suggestedCents) {
            this(productId, name, quantity, unitCents, suggestedCents, null, 0);
        }
    }

    public record PaymentView(Long id, int amountCents, String method, String note, LocalDateTime createdAt) {
    }

    public record OrderView(Long id, String origin, String status, long totalCents, long paidCents, long balanceCents,
                            long gainCents, long commissionCents, boolean commissionSettled, long netCents, LocalDateTime createdAt, LocalDateTime updatedAt, Long salonId,
                            String salonName, String contactName, String phone, String address, String neighborhood,
                            String city, String note, List<ItemView> items, List<PaymentView> payments, Long vendorId,
                            String vendorName,
                            /* pedido de cliente: DIRECT (representante entrega à cliente) ou SALON (entrega no salão) */
                            String delivery,
                            /* como a comissão do salão foi acertada: CASH, DISCOUNT ou RETAINED (salão ficou com ela) */
                            String commissionMethod,
                            /* quanto este pedido vale para o representante receber: o total, ou o total menos a comissão
                               quando o salão entrega e cobra a cliente */
                            long dueCents,
                            /* prazo de pagamento definido pelo representante (nulo = sem prazo) */
                            LocalDate dueDate,
                            /* entrega prevista (dos prazos dos produtos ou do representante; nulo = a combinar) */
                            LocalDate deliveryDate,
                            /* desconto total dado no pedido (itens + pedido), em centavos */
                            long discountCents) {
    }

    public record Delivery(String neighborhood, String city, int orders, long totalCents) {
    }

    public record Summary(long toReceiveCents, long receivedCents, int openOrders, int pendingOrders,
                          long commissionOwedCents, List<Delivery> deliveries) {
    }

    /** Produto na vitrine pública do salão: o preço é o sugerido (o que a cliente paga). */
    public record PublicShopProduct(Long id, String name, String description, String category, int priceCents,
                                    List<String> tags, String imageUrl, String thumbUrl, Long vendorId, String vendorName,
                                    Integer deliveryDays,
                                    /* DIRECT = recebe em casa; SALON = retira e paga no salão */ String delivery) {
    }

    public record CustomerOrderRequest(List<ItemRequest> items, String name, String phone, String address,
                                       String neighborhood, String city, String note) {
    }

    public record CustomerOrderReceipt(List<Long> ids, long totalCents, List<String> vendors) {
    }

    private final JdbcTemplate jdbc;
    private final ShopPhotos photos;
    private final ShopBillingService billing;
    private final Clock clock;

    public ShopService(JdbcTemplate jdbc, ShopPhotos photos, ShopBillingService billing, Clock clock) {
        this.jdbc = jdbc;
        this.photos = photos;
        this.billing = billing;
        this.clock = clock;
    }

    // ---------------------------------------------------------------- representante

    public long representativeOf(long userId) {
        List<Long> ids = jdbc.queryForList("select id from representative where user_id = ?", Long.class, userId);
        if (ids.isEmpty()) {
            throw new NotFoundException("Representante não encontrado");
        }
        return ids.get(0);
    }

    @Transactional(readOnly = true)
    public List<ProductView> products(long repId) {
        return jdbc.query("select * from shop_product where representative_id = ? order by created_at desc, id desc",
                (rs, i) -> product(rs, false), repId);
    }

    @Transactional
    public ProductView saveProduct(long repId, Long id, ProductRequest r) {
        billing.requireActive(repId);
        String name = r.name() == null ? "" : r.name().trim();
        if (name.isEmpty()) {
            throw new BusinessException("Informe o nome do produto");
        }
        String kind = r.kind() == null ? "PRODUCT" : r.kind();
        if (!KINDS.contains(kind)) {
            throw new BusinessException("Tipo inválido");
        }
        if (r.costCents() < 0 || r.suggestedCents() < 0 || (r.promoCents() != null && r.promoCents() < 0)) {
            throw new BusinessException("Os valores não podem ser negativos");
        }
        if (r.promoCents() != null && r.promoCents() >= r.costCents()) {
            throw new BusinessException("O valor da promoção tem de ser menor que o valor normal");
        }
        String category = ShopCategories.canonical(r.category(), jdbc.queryForList(
                "select distinct category from shop_product where representative_id = ? and category is not null", String.class, repId));
        Integer promo = r.promoCents();
        LocalDate promoUntil = promo == null ? null : r.promoUntil();
        Integer deliveryDays = r.deliveryDays();
        boolean allowed = r.customerAllowed() == null || r.customerAllowed(); // nulo = como antes (pode ir para as clientes)
        if (deliveryDays != null && (deliveryDays < 0 || deliveryDays > 90)) {
            throw new BusinessException("Prazo de entrega entre 0 (no dia) e 90 dias");
        }
        if (id == null) {
            GeneratedKeyHolder keys = new GeneratedKeyHolder();
            jdbc.update(con -> {
                var ps = con.prepareStatement("insert into shop_product (representative_id, name, description, kind, category, "
                        + "cost_cents, suggested_cents, promo_cents, promo_until, active, delivery_days, auto_showcase, customer_allowed) "
                        + "values (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        Statement.RETURN_GENERATED_KEYS);
                ps.setLong(1, repId);
                ps.setString(2, name);
                ps.setString(3, blank(r.description()));
                ps.setString(4, kind);
                ps.setString(5, category);
                ps.setInt(6, r.costCents());
                ps.setInt(7, r.suggestedCents());
                ps.setObject(8, promo);
                ps.setObject(9, promoUntil == null ? null : Date.valueOf(promoUntil));
                ps.setBoolean(10, r.active());
                ps.setObject(11, deliveryDays);
                ps.setBoolean(12, allowed && Boolean.TRUE.equals(r.autoShowcase()));
                ps.setBoolean(13, allowed);
                return ps;
            }, keys);
            id = ((Number) keys.getKeys().get("id")).longValue();
        } else {
            int n = jdbc.update("update shop_product set name=?, description=?, kind=?, category=?, cost_cents=?, suggested_cents=?, "
                            + "promo_cents=?, promo_until=?, active=?, delivery_days=?, auto_showcase=?, customer_allowed=? "
                            + "where id=? and representative_id=?",
                    name, blank(r.description()), kind, category, r.costCents(), r.suggestedCents(), promo,
                    promoUntil == null ? null : Date.valueOf(promoUntil), r.active(), deliveryDays,
                    allowed && Boolean.TRUE.equals(r.autoShowcase()), allowed, id, repId);
            if (n == 0) {
                throw new NotFoundException("Produto não encontrado");
            }
        }
        return one(repId, id);
    }

    @Transactional
    public void deleteProduct(long repId, long id) {
        if (jdbc.update("delete from shop_product where id = ? and representative_id = ?", id, repId) == 0) {
            throw new NotFoundException("Produto não encontrado");
        }
    }

    public ProductView uploadPhoto(long repId, long id, MultipartFile file) {
        billing.requireActive(repId);
        one(repId, id);
        ShopPhotos.Stored s = photos.store(file, repId);
        jdbc.update("update shop_product set image_url = ?, thumb_url = ? where id = ?", s.imageUrl(), s.thumbUrl(), id);
        return one(repId, id);
    }

    private ProductView one(long repId, long id) {
        List<ProductView> l = jdbc.query("select * from shop_product where id = ? and representative_id = ?",
                (rs, i) -> product(rs, false), id, repId);
        if (l.isEmpty()) {
            throw new NotFoundException("Produto não encontrado");
        }
        return l.get(0);
    }

    @Transactional(readOnly = true)
    public List<OrderView> repOrders(long repId, String status) {
        List<OrderView> all = orders("o.representative_id = ?" + (status == null || status.isBlank() ? "" : " and o.status = ?"),
                status == null || status.isBlank() ? new Object[] {repId} : new Object[] {repId, status});
        // entregas do mesmo bairro ficam juntas
        return all.stream().sorted(java.util.Comparator
                .comparing((OrderView o) -> nz(o.neighborhood()).toLowerCase())
                .thenComparing(o -> nz(o.city()).toLowerCase())
                .thenComparing(OrderView::createdAt, java.util.Comparator.reverseOrder())).toList();
    }

    @Transactional(readOnly = true)
    public Summary summary(long repId) {
        List<OrderView> all = orders("o.representative_id = ?", new Object[] {repId});
        long toReceive = 0, received = 0, commissionOwed = 0;
        int open = 0, pending = 0;
        Map<String, long[]> groups = new LinkedHashMap<>();
        Map<String, String[]> names = new LinkedHashMap<>();
        for (OrderView o : all) {
            if ("CANCELED".equals(o.status())) {
                continue;
            }
            toReceive += o.balanceCents();
            received += o.paidCents();
            if ("CUSTOMER".equals(o.origin()) && "DIRECT".equals(o.delivery()) && "DELIVERED".equals(o.status()) && !o.commissionSettled()) {
                commissionOwed += o.commissionCents();
            }
            if ("PENDING".equals(o.status())) {
                pending++;
            }
            if (Set.of("PENDING", "PREPARING", "SHIPPED").contains(o.status())) {
                open++;
                String key = (nz(o.neighborhood()).toLowerCase() + "|" + nz(o.city()).toLowerCase());
                groups.computeIfAbsent(key, k -> new long[2])[0]++;
                groups.get(key)[1] += o.totalCents();
                names.putIfAbsent(key, new String[] {blankToDash(o.neighborhood()), nz(o.city())});
            }
        }
        List<Delivery> deliveries = groups.entrySet().stream()
                .map(e -> new Delivery(names.get(e.getKey())[0], names.get(e.getKey())[1], (int) e.getValue()[0], e.getValue()[1]))
                .sorted(java.util.Comparator.comparing(d -> d.neighborhood().toLowerCase()))
                .toList();
        return new Summary(toReceive, received, open, pending, commissionOwed, deliveries);
    }

    @Transactional
    public OrderView setStatus(long repId, long orderId, String status) {
        OrderView o = ownOrder(repId, orderId);
        String current = o.status();
        boolean ok = switch (status) {
            case "PREPARING" -> current.equals("PENDING");
            case "SHIPPED" -> current.equals("PENDING") || current.equals("PREPARING");
            // pedido de cliente do salão: quem recebe é a cliente, então o representante marca a entrega
            case "DELIVERED" -> "CUSTOMER".equals(o.origin()) && current.equals("SHIPPED");
            case "CANCELED" -> !current.equals("DELIVERED") && !current.equals("CANCELED");
            default -> false;
        };
        if (!ok) {
            throw new BusinessException("Não dá para mudar este pedido de " + label(current) + " para " + label(status));
        }
        jdbc.update("update shop_order set status = ?, updated_at = ? where id = ?", status, now(), orderId);
        if ("DELIVERED".equals(status) && "CUSTOMER".equals(o.origin()) && "SALON".equals(o.delivery())) {
            // entregue no salão: a cabeleireira cobra a cliente e já fica com a comissão
            jdbc.update("update shop_order set commission_settled = true, commission_method = 'RETAINED' where id = ?", orderId);
        }
        return ownOrder(repId, orderId);
    }

    /**
     * Prazo de pagamento do pedido, escolhido pelo representante: em dias a partir do pedido (20, 30, 60...) ou uma data.
     * Sem os dois, tira o prazo. Só para o que o salão deve (compra do salão ou venda entregue no salão).
     */
    @Transactional
    public OrderView setDueDate(long repId, long orderId, Integer days, LocalDate date) {
        OrderView o = ownOrder(repId, orderId);
        if ("CUSTOMER".equals(o.origin()) && "DIRECT".equals(o.delivery())) {
            throw new BusinessException("Venda entregue direto à cliente: quem paga é a cliente, não o salão");
        }
        if ("CANCELED".equals(o.status())) {
            throw new BusinessException("Pedido cancelado");
        }
        if (days != null && (days < 0 || days > 365)) {
            throw new BusinessException("Prazo entre 0 e 365 dias");
        }
        LocalDate due = date != null ? date : days != null ? o.createdAt().toLocalDate().plusDays(days) : null;
        jdbc.update("update shop_order set due_date = ?, updated_at = ? where id = ?", due, now(), orderId);
        return ownOrder(repId, orderId);
    }

    /** Entrega prevista do pedido: em dias a partir de hoje (0 = hoje) ou uma data; os dois nulos = a combinar. */
    @Transactional
    public OrderView setDeliveryDate(long repId, long orderId, Integer days, LocalDate date) {
        OrderView o = ownOrder(repId, orderId);
        if ("DELIVERED".equals(o.status()) || "CANCELED".equals(o.status())) {
            throw new BusinessException("O pedido já foi " + label(o.status()));
        }
        if (days != null && (days < 0 || days > 90)) {
            throw new BusinessException("Prazo de entrega entre 0 (hoje) e 90 dias");
        }
        LocalDate when = date != null ? date : days != null ? LocalDate.now(clock).plusDays(days) : null;
        jdbc.update("update shop_order set delivery_date = ?, updated_at = ? where id = ?", when == null ? null : Date.valueOf(when), now(), orderId);
        return ownOrder(repId, orderId);
    }

    public record ItemDiscount(Long itemId, int unitDiscountCents) {
    }

    /**
     * Desconto do representante: por unidade em itens e/ou no total do pedido (substitui os descontos anteriores).
     * O total novo não pode ficar abaixo do que já foi pago nem, em venda à cliente, abaixo da comissão do salão.
     */
    @Transactional
    public OrderView setDiscount(long repId, long orderId, List<ItemDiscount> items, long orderDiscountCents) {
        OrderView o = ownOrder(repId, orderId);
        if ("CANCELED".equals(o.status()) || "DELIVERED".equals(o.status())) {
            throw new BusinessException("O pedido já foi " + label(o.status()) + "; não dá para mudar o desconto");
        }
        Map<Long, Integer> perItem = new java.util.HashMap<>();
        for (ItemDiscount d : items == null ? List.<ItemDiscount>of() : items) {
            perItem.put(d.itemId(), Math.max(0, d.unitDiscountCents()));
        }
        long gross = 0, itemsDiscount = 0;
        for (ItemView it : o.items()) {
            int disc = perItem.getOrDefault(it.id(), 0);
            if (disc > it.unitCents()) {
                throw new BusinessException("O desconto de \"" + it.name() + "\" passa do preço da unidade");
            }
            gross += (long) it.unitCents() * it.quantity();
            itemsDiscount += (long) disc * it.quantity();
        }
        if (orderDiscountCents < 0) {
            throw new BusinessException("Desconto inválido");
        }
        long total = gross - itemsDiscount - orderDiscountCents;
        if (total < 0) {
            throw new BusinessException("O desconto passa do valor do pedido");
        }
        if ("CUSTOMER".equals(o.origin()) && total < o.commissionCents()) {
            throw new BusinessException("Com esse desconto o pedido fica menor que a comissão do salão (" + money(o.commissionCents()) + ")");
        }
        long due = "CUSTOMER".equals(o.origin()) && "SALON".equals(o.delivery()) ? total - o.commissionCents() : total;
        if (due < o.paidCents()) {
            throw new BusinessException("Já foi pago " + money(o.paidCents()) + "; o desconto deixaria o pedido abaixo disso");
        }
        for (ItemView it : o.items()) {
            jdbc.update("update shop_order_item set discount_cents = ? where id = ?", perItem.getOrDefault(it.id(), 0), it.id());
        }
        jdbc.update("update shop_order set discount_cents = ?, total_cents = ?, updated_at = ? where id = ?",
                orderDiscountCents, total, now(), orderId);
        return ownOrder(repId, orderId);
    }

    /** Salão atendido pelo representante, com a última compra (para não perder cliente). */
    public record ShopCustomer(Long salonId, String salonName, String phone, LocalDateTime lastOrderAt, Long daysSince,
                               int orders90, long total90Cents, long owedCents) {
    }

    /** Salões que compram (ou podem comprar) do representante: indicados por ele ou que aceitaram o convite. */
    @Transactional(readOnly = true)
    public List<Long> salonsOf(long repId) {
        return jdbc.queryForList("select id from salon where referrer_id = ? union "
                + "select salon_id from representative_invite where representative_id = ? and status in ('ACTIVE','WAITING')",
                Long.class, repId, repId);
    }

    @Transactional(readOnly = true)
    public List<ShopCustomer> customers(long repId) {
        List<OrderView> all = orders("o.representative_id = ? and o.status <> 'CANCELED'", new Object[] {repId});
        java.util.Set<Long> ids = new java.util.LinkedHashSet<>(salonsOf(repId));
        all.forEach(o -> ids.add(o.salonId()));
        LocalDateTime since = LocalDateTime.now(clock).minusDays(90);
        List<ShopCustomer> out = new ArrayList<>();
        for (Long sid : ids) {
            List<OrderView> mine = all.stream().filter(o -> o.salonId().equals(sid) && "SALON".equals(o.origin())).toList();
            LocalDateTime last = mine.stream().map(OrderView::createdAt).max(LocalDateTime::compareTo).orElse(null);
            int n90 = (int) mine.stream().filter(o -> o.createdAt().isAfter(since)).count();
            long t90 = mine.stream().filter(o -> o.createdAt().isAfter(since)).mapToLong(OrderView::totalCents).sum();
            List<Map<String, Object>> salon = jdbc.queryForList("select name, phone from salon where id = ?", sid);
            if (salon.isEmpty()) {
                continue;
            }
            Long days = last == null ? null : java.time.temporal.ChronoUnit.DAYS.between(last.toLocalDate(), LocalDate.now(clock));
            out.add(new ShopCustomer(sid, (String) salon.get(0).get("name"), (String) salon.get(0).get("phone"), last, days, n90, t90,
                    salonDebtTo(repId, sid)));
        }
        // quem está há mais tempo sem comprar (ou nunca comprou) primeiro
        out.sort(java.util.Comparator.comparing((ShopCustomer c) -> c.daysSince() == null ? Long.MAX_VALUE : c.daysSince()).reversed());
        return out;
    }

    /** Produto em promoção do representante (para avisar os salões). */
    @Transactional(readOnly = true)
    public ProductView repProduct(long repId, long productId) {
        return one(repId, productId);
    }

    /** Já avisou desse produto para esse público hoje? (evita mandar o mesmo aviso várias vezes) */
    @Transactional(readOnly = true)
    public boolean noticedToday(long productId, Long salonId, String audience) {
        Integer n = jdbc.queryForObject("select count(*) from shop_promo_notice where product_id = ? and audience = ? "
                + "and (salon_id = ? or (? is null and salon_id is null)) and created_at >= ?", Integer.class,
                productId, audience, salonId, salonId, java.sql.Timestamp.valueOf(LocalDate.now(clock).atStartOfDay()));
        return n != null && n > 0;
    }

    @Transactional
    public void recordNotice(long productId, Long salonId, String audience) {
        jdbc.update("insert into shop_promo_notice (product_id, salon_id, audience) values (?,?,?)", productId, salonId, audience);
    }

    /** Produto da vitrine deste salão (para a cabeleireira avisar as clientes). */
    @Transactional(readOnly = true)
    public PublicShopProduct showcaseProduct(long salonId, long productId) {
        return publicShowcase(salonId).stream().filter(p -> p.id().equals(productId)).findFirst()
                .orElseThrow(() -> new NotFoundException("Esse produto não está na sua vitrine"));
    }

    /** Pedido que o salão deve e vence em {@code date} (ou antes, se {@code orBefore}), ainda com saldo. */
    @Transactional(readOnly = true)
    public List<OrderView> dueOrders(LocalDate date, boolean orBefore) {
        return orders("o.status <> 'CANCELED' and o.due_date " + (orBefore ? "<" : "=") + " ? and (o.origin = 'SALON' or o.delivery = 'SALON')",
                new Object[] {java.sql.Date.valueOf(date)}).stream().filter(o -> o.balanceCents() > 0).toList();
    }

    /** Pedido de cliente: entregar direto à cliente (DIRECT) ou no salão (SALON). Dá para trocar até a entrega. */
    @Transactional
    public OrderView setDelivery(long repId, long orderId, String delivery) {
        OrderView o = ownOrder(repId, orderId);
        if (!"CUSTOMER".equals(o.origin())) {
            throw new BusinessException("Só pedido de cliente do salão tem essa escolha");
        }
        if (!"DIRECT".equals(delivery) && !"SALON".equals(delivery)) {
            throw new BusinessException("Escolha entregar à cliente ou no salão");
        }
        if (!allows(deliveryOptions(repId), delivery)) {
            throw new BusinessException("Essa forma de entrega está desligada nas suas opções da loja");
        }
        if ("DELIVERED".equals(o.status()) || "CANCELED".equals(o.status())) {
            throw new BusinessException("O pedido já foi " + label(o.status()) + "; não dá para mudar a entrega");
        }
        long due = "SALON".equals(delivery) ? o.totalCents() - o.commissionCents() : o.totalCents();
        if (o.paidCents() > due) {
            throw new BusinessException("Já tem baixa maior que o valor desse jeito de entrega. Confira os pagamentos.");
        }
        jdbc.update("update shop_order set delivery = ?, updated_at = ? where id = ?", delivery, now(), orderId);
        return ownOrder(repId, orderId);
    }

    @Transactional
    public OrderView addPayment(long repId, long orderId, int amountCents, String method, String note) {
        OrderView o = ownOrder(repId, orderId);
        if ("CANCELED".equals(o.status())) {
            throw new BusinessException("Pedido cancelado não recebe pagamento");
        }
        if (amountCents <= 0) {
            throw new BusinessException("Informe o valor pago");
        }
        if (amountCents > o.balanceCents()) {
            throw new BusinessException("O valor passa do que falta pagar");
        }
        String m = blank(method) == null ? "Outro" : method.trim();
        jdbc.update("insert into shop_payment (order_id, amount_cents, method, note) values (?,?,?,?)", orderId, amountCents, m, blank(note));
        jdbc.update("update shop_order set updated_at = ? where id = ?", now(), orderId);
        return ownOrder(repId, orderId);
    }

    /**
     * Acerto da comissão do salão num pedido entregue direto à cliente: repassada em dinheiro (CASH) ou abatida do que o
     * salão deve a este representante (DISCOUNT). No abatimento, a comissão vira baixa nos pedidos em aberto do salão,
     * do mais antigo para o mais novo.
     */
    @Transactional
    public OrderView settleCommission(long repId, long orderId, String method) {
        OrderView o = ownOrder(repId, orderId);
        if (!"CUSTOMER".equals(o.origin()) || !"DELIVERED".equals(o.status())) {
            throw new BusinessException("A comissão só é acertada depois que o pedido de cliente foi entregue");
        }
        if (!"DIRECT".equals(o.delivery())) {
            throw new BusinessException("Entregue no salão: a cabeleireira já ficou com a comissão");
        }
        if (o.commissionSettled()) {
            throw new BusinessException("Esta comissão já foi acertada");
        }
        String m = method == null ? "CASH" : method;
        if ("DISCOUNT".equals(m)) {
            long owed = salonDebtTo(repId, o.salonId());
            if (owed < o.commissionCents()) {
                throw new BusinessException("O salão deve " + money(owed) + " a você, menos que a comissão de " + money(o.commissionCents())
                        + ". Repasse em dinheiro.");
            }
            long left = o.commissionCents();
            for (OrderView open : debtOrders(repId, o.salonId())) {
                if (left <= 0) {
                    break;
                }
                long part = Math.min(left, open.balanceCents());
                jdbc.update("insert into shop_payment (order_id, amount_cents, method, note) values (?,?,?,?)", open.id(), part,
                        "Abatimento de comissão", "Comissão do pedido #" + orderId);
                jdbc.update("update shop_order set updated_at = ? where id = ?", now(), open.id());
                left -= part;
            }
        } else if (!"CASH".equals(m)) {
            throw new BusinessException("Escolha repassar em dinheiro ou abater do saldo do salão");
        }
        jdbc.update("update shop_order set commission_settled = true, commission_method = ?, updated_at = ? where id = ?", m, now(), orderId);
        return ownOrder(repId, orderId);
    }

    /** Quanto o salão deve a este representante (pedidos do salão e vendas entregues no salão, sem os cancelados). */
    @Transactional(readOnly = true)
    public long salonDebtTo(long repId, long salonId) {
        return debtOrders(repId, salonId).stream().mapToLong(OrderView::balanceCents).sum();
    }

    private List<OrderView> debtOrders(long repId, long salonId) {
        return orders("o.representative_id = ? and o.salon_id = ? and o.status <> 'CANCELED' "
                        + "and (o.origin = 'SALON' or o.delivery = 'SALON')", new Object[] {repId, salonId}).stream()
                .filter(x -> x.balanceCents() > 0)
                .sorted(java.util.Comparator.comparing(OrderView::createdAt).thenComparing(OrderView::id))
                .toList();
    }

    private static String money(long cents) {
        return String.format(new java.util.Locale("pt", "BR"), "R$ %,.2f", cents / 100.0);
    }

    /** Linha do relatório por salão (valores em centavos). */
    public record ReportSalon(Long salonId, String salonName, int ownOrders, long ownTotalCents, int customerOrders,
                              long customerTotalCents, long commissionCents, long commissionCashCents, long commissionDiscountCents,
                              long commissionRetainedCents, long commissionOpenCents, long receivedCents, long discountedCents,
                              long owedNowCents) {
    }

    public record ReportProduct(String name, long quantity, long totalCents) {
    }

    /**
     * Relatório da loja do representante no período: o que mandou para consumo dos salões, vendas às clientes,
     * comissões (em dinheiro, abatidas, retidas pelo salão ou em aberto), o que recebeu e o que foi abatido.
     * Pedidos contam pela data do pedido; recebimentos pela data da baixa. "Deve hoje" é o saldo atual, sem período.
     */
    public record Report(LocalDate from, LocalDate to, ReportSalon totals, List<ReportSalon> salons, List<ReportProduct> products) {
    }

    @Transactional(readOnly = true)
    public Report report(long repId, LocalDate from, LocalDate to) {
        return buildReport(orders("o.representative_id = ?", new Object[] {repId}), OrderView::salonId, OrderView::salonName, from, to, true);
    }

    /**
     * Relatório do salão no período, por vendedor: o que comprou para consumo, o que vendeu às clientes, a comissão
     * (recebida em dinheiro, abatida, retida no salão ou a receber), o que pagou e quanto deve hoje a cada um.
     */
    @Transactional(readOnly = true)
    public Report salonReport(long salonId, LocalDate from, LocalDate to) {
        // pagamento que a cliente fez direto ao vendedor não é pagamento do salão
        return buildReport(orders("o.salon_id = ?", new Object[] {salonId}), OrderView::vendorId, OrderView::vendorName, from, to, false);
    }

    private Report buildReport(List<OrderView> all, java.util.function.Function<OrderView, Long> key,
                               java.util.function.Function<OrderView, String> label, LocalDate from, LocalDate to,
                               boolean countCustomerPayments) {
        LocalDate end = to == null ? LocalDate.now() : to;
        LocalDate start = from == null ? end.withDayOfMonth(1) : from;
        if (start.isAfter(end)) {
            throw new BusinessException("A data inicial é depois da final");
        }
        java.time.LocalDateTime a = start.atStartOfDay();
        java.time.LocalDateTime b = end.plusDays(1).atStartOfDay();
        Map<Long, long[]> acc = new LinkedHashMap<>();
        Map<Long, String> names = new LinkedHashMap<>();
        Map<String, long[]> products = new LinkedHashMap<>();
        for (OrderView o : all) {
            long[] v = acc.computeIfAbsent(key.apply(o), k -> new long[13]);
            names.putIfAbsent(key.apply(o), label.apply(o));
            if (!"CANCELED".equals(o.status())) {
                v[12] += "CUSTOMER".equals(o.origin()) && "DIRECT".equals(o.delivery()) ? 0 : o.balanceCents();
            }
            boolean paidByCustomer = "CUSTOMER".equals(o.origin()) && "DIRECT".equals(o.delivery());
            for (PaymentView pay : o.payments()) {
                if (paidByCustomer && !countCustomerPayments) {
                    continue;
                }
                if (!pay.createdAt().isBefore(a) && pay.createdAt().isBefore(b)) {
                    if ("Abatimento de comissão".equals(pay.method())) {
                        v[11] += pay.amountCents();
                    } else {
                        v[10] += pay.amountCents();
                    }
                }
            }
            if ("CANCELED".equals(o.status()) || o.createdAt().isBefore(a) || !o.createdAt().isBefore(b)) {
                continue;
            }
            if ("SALON".equals(o.origin())) {
                v[0]++;
                v[1] += o.totalCents();
            } else {
                v[2]++;
                v[3] += o.totalCents();
                v[4] += o.commissionCents();
                String m = o.commissionMethod();
                if ("CASH".equals(m)) {
                    v[5] += o.commissionCents();
                } else if ("DISCOUNT".equals(m)) {
                    v[6] += o.commissionCents();
                } else if ("RETAINED".equals(m)) {
                    v[7] += o.commissionCents();
                } else {
                    v[8] += o.commissionCents();
                }
            }
            for (ItemView it : o.items()) {
                long[] pr = products.computeIfAbsent(it.name(), k -> new long[2]);
                pr[0] += it.quantity();
                pr[1] += (long) it.quantity() * it.unitCents();
            }
        }
        List<ReportSalon> rows = new ArrayList<>();
        long[] t = new long[13];
        for (Map.Entry<Long, long[]> e : acc.entrySet()) {
            long[] v = e.getValue();
            boolean any = false;
            for (int i = 0; i < v.length; i++) {
                t[i] += v[i];
                any |= v[i] != 0;
            }
            if (any) {
                rows.add(row(e.getKey(), names.get(e.getKey()), v));
            }
        }
        rows.sort(java.util.Comparator.comparing((ReportSalon r) -> r.ownTotalCents() + r.customerTotalCents()).reversed());
        List<ReportProduct> top = products.entrySet().stream()
                .map(e -> new ReportProduct(e.getKey(), e.getValue()[0], e.getValue()[1]))
                .sorted(java.util.Comparator.comparing(ReportProduct::totalCents).reversed())
                .toList();
        return new Report(start, end, row(null, "Total", t), rows, top);
    }

    /** Um mês do gráfico: compras dos salões (consumo), vendas às clientes e quantos pedidos. */
    public record MonthPoint(String month, long ownCents, long customerCents, int orders) {
    }

    /** Últimos {@code months} meses (inclui o atual), do mais antigo ao mais novo; sem os cancelados. */
    @Transactional(readOnly = true)
    public List<MonthPoint> repMonthly(long repId, int months) {
        return monthly(orders("o.representative_id = ?", new Object[] {repId}), months);
    }

    @Transactional(readOnly = true)
    public List<MonthPoint> salonMonthly(long salonId, int months) {
        return monthly(orders("o.salon_id = ?", new Object[] {salonId}), months);
    }

    private List<MonthPoint> monthly(List<OrderView> all, int months) {
        int n = Math.max(1, Math.min(months, 24));
        java.time.YearMonth current = java.time.YearMonth.now(clock);
        Map<java.time.YearMonth, long[]> acc = new LinkedHashMap<>();
        for (int i = n - 1; i >= 0; i--) {
            acc.put(current.minusMonths(i), new long[3]);
        }
        for (OrderView o : all) {
            long[] v = acc.get(java.time.YearMonth.from(o.createdAt()));
            if (v == null || "CANCELED".equals(o.status())) {
                continue;
            }
            v["SALON".equals(o.origin()) ? 0 : 1] += o.totalCents();
            v[2]++;
        }
        List<MonthPoint> out = new ArrayList<>();
        acc.forEach((m, v) -> out.add(new MonthPoint(m.toString(), v[0], v[1], (int) v[2])));
        return out;
    }

    private static ReportSalon row(Long id, String name, long[] v) {
        return new ReportSalon(id, name, (int) v[0], v[1], (int) v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[10], v[11], v[12]);
    }

    /** Pedido em aberto no extrato do acerto. */
    public record AccountLine(Long orderId, String kind, String description, LocalDateTime createdAt, long amountCents,
                              LocalDate dueDate) {
    }

    /**
     * Acerto com um salão: quanto ele deve ao representante, quanto o representante deve a ele em comissões de vendas
     * entregues direto às clientes, e a diferença ({@code netCents} positivo = o salão paga; negativo = o representante paga).
     */
    public record Account(Long salonId, String salonName, String phone, long owesYouCents, long youOweCents, long netCents,
                          List<AccountLine> debts, List<AccountLine> commissions,
                          /* vencimento mais próximo entre os pedidos em aberto (nulo = nenhum com prazo) */ LocalDate nextDue,
                          /* soma do que já passou do prazo */ long overdueCents) {
    }

    @Transactional(readOnly = true)
    public List<Account> accounts(long repId) {
        List<OrderView> all = orders("o.representative_id = ?", new Object[] {repId});
        Map<Long, List<OrderView>> bySalon = new LinkedHashMap<>();
        for (OrderView o : all) {
            bySalon.computeIfAbsent(o.salonId(), k -> new ArrayList<>()).add(o);
        }
        List<Account> out = new ArrayList<>();
        for (Map.Entry<Long, List<OrderView>> e : bySalon.entrySet()) {
            Account a = account(e.getKey(), e.getValue());
            if (a.owesYouCents() != 0 || a.youOweCents() != 0) {
                out.add(a);
            }
        }
        out.sort(java.util.Comparator.comparing((Account a) -> Math.abs(a.netCents())).reversed());
        return out;
    }

    @Transactional(readOnly = true)
    public Account account(long repId, long salonId) {
        return account(salonId, orders("o.representative_id = ? and o.salon_id = ?", new Object[] {repId, salonId}));
    }

    private Account account(long salonId, List<OrderView> list) {
        List<AccountLine> debts = new ArrayList<>();
        List<AccountLine> commissions = new ArrayList<>();
        String name = null;
        for (OrderView o : list.stream().sorted(java.util.Comparator.comparing(OrderView::createdAt)).toList()) {
            name = o.salonName();
            if ("CANCELED".equals(o.status())) {
                continue;
            }
            String items = o.items().stream().map(i -> i.quantity() + " × " + i.name()).collect(Collectors.joining(", "));
            boolean owed = "SALON".equals(o.origin()) || "SALON".equals(o.delivery());
            if (owed && o.balanceCents() > 0) {
                debts.add(new AccountLine(o.id(), "SALON".equals(o.origin()) ? "Compra do salão" : "Venda entregue no salão (" + nz(o.contactName()) + ")",
                        items, o.createdAt(), o.balanceCents(), o.dueDate()));
            }
            if ("CUSTOMER".equals(o.origin()) && "DIRECT".equals(o.delivery()) && "DELIVERED".equals(o.status()) && !o.commissionSettled()) {
                commissions.add(new AccountLine(o.id(), "Comissão da venda a " + nz(o.contactName()), items, o.createdAt(), o.commissionCents(), null));
            }
        }
        long owes = debts.stream().mapToLong(AccountLine::amountCents).sum();
        long youOwe = commissions.stream().mapToLong(AccountLine::amountCents).sum();
        List<String> phones = jdbc.query("select phone from salon where id = ?", (rs, i) -> rs.getString(1), salonId);
        String phone = phones.isEmpty() ? null : phones.get(0); // telefone pode ser nulo: nada de Optional aqui
        if (name == null) {
            name = jdbc.query("select name from salon where id = ?", (rs, i) -> rs.getString(1), salonId).stream().findFirst().orElse("");
        }
        LocalDate today = LocalDate.now();
        LocalDate nextDue = debts.stream().map(AccountLine::dueDate).filter(java.util.Objects::nonNull).min(LocalDate::compareTo).orElse(null);
        long overdue = debts.stream().filter(d -> d.dueDate() != null && d.dueDate().isBefore(today)).mapToLong(AccountLine::amountCents).sum();
        return new Account(salonId, name, phone, owes, youOwe, owes - youOwe, debts, commissions, nextDue, overdue);
    }

    /**
     * Abate as comissões em aberto do salão no que ele deve, da mais antiga para a mais nova, enquanto a dívida cobrir.
     * O que sobrar fica para acertar em dinheiro.
     */
    @Transactional
    public Account offsetCommissions(long repId, long salonId) {
        Account a = account(repId, salonId);
        if (a.commissions().isEmpty()) {
            throw new BusinessException("Não há comissão em aberto com este salão");
        }
        int done = 0;
        for (AccountLine c : a.commissions()) {
            if (salonDebtTo(repId, salonId) < c.amountCents()) {
                break;
            }
            settleCommission(repId, c.orderId(), "DISCOUNT");
            done++;
        }
        if (done == 0) {
            throw new BusinessException("O que o salão deve não cobre nenhuma comissão. Acerte em dinheiro.");
        }
        return account(repId, salonId);
    }

    /** Pagamento único do salão (ex.: o acerto do mês): dá baixa nos pedidos em aberto, do mais antigo para o mais novo. */
    @Transactional
    public Account receiveFromSalon(long repId, long salonId, int amountCents, String method) {
        if (amountCents <= 0) {
            throw new BusinessException("Informe o valor recebido");
        }
        long owed = salonDebtTo(repId, salonId);
        if (amountCents > owed) {
            throw new BusinessException("O valor passa do que o salão deve (" + money(owed) + ")");
        }
        String m = blank(method) == null ? "Outro" : method.trim();
        long left = amountCents;
        for (OrderView open : debtOrders(repId, salonId)) {
            if (left <= 0) {
                break;
            }
            long part = Math.min(left, open.balanceCents());
            jdbc.update("insert into shop_payment (order_id, amount_cents, method, note) values (?,?,?,?)", open.id(), part, m, "Acerto do salão");
            jdbc.update("update shop_order set updated_at = ? where id = ?", now(), open.id());
            left -= part;
        }
        return account(repId, salonId);
    }

    /** Salão: o acerto com cada vendedor (o que deve, a comissão que tem a receber e a diferença). */
    @Transactional(readOnly = true)
    public List<Account> salonAccounts(long salonId) {
        List<OrderView> all = orders("o.salon_id = ?", new Object[] {salonId});
        Map<Long, List<OrderView>> byVendor = new LinkedHashMap<>();
        for (OrderView o : all) {
            byVendor.computeIfAbsent(o.vendorId(), k -> new ArrayList<>()).add(o);
        }
        List<Account> out = new ArrayList<>();
        for (Map.Entry<Long, List<OrderView>> e : byVendor.entrySet()) {
            Account a = account(salonId, e.getValue());
            if (a.owesYouCents() != 0 || a.youOweCents() != 0) {
                String vendor = e.getValue().get(0).vendorName();
                List<String> phones = jdbc.query("select phone from representative where id = ?", (rs, i) -> rs.getString(1), e.getKey());
                out.add(new Account(e.getKey(), vendor, phones.isEmpty() ? null : phones.get(0), a.owesYouCents(), a.youOweCents(),
                        a.netCents(), a.debts(), a.commissions(), a.nextDue(), a.overdueCents()));
            }
        }
        return out;
    }

    private OrderView ownOrder(long repId, long orderId) {
        List<OrderView> l = orders("o.id = ? and o.representative_id = ?", new Object[] {orderId, repId});
        if (l.isEmpty()) {
            throw new NotFoundException("Pedido não encontrado");
        }
        return l.get(0);
    }

    // ---------------------------------------------------------------- salão

    /** Vendedores do salão: o titular (quem indicou) e os que o salão aceitou convidar, mesmo em espera. */
    /** Opções de entrega que o representante aceita nas vendas às clientes (BOTH, DIRECT ou SALON). */
    @Transactional(readOnly = true)
    public String deliveryOptions(long repId) {
        List<String> l = jdbc.queryForList("select delivery_options from representative where id = ?", String.class, repId);
        return l.isEmpty() || l.get(0) == null ? "BOTH" : l.get(0);
    }

    @Transactional
    public String setDeliveryOptions(long repId, String options) {
        if (!List.of("BOTH", "DIRECT", "SALON").contains(options)) {
            throw new BusinessException("Escolha as formas de entrega");
        }
        jdbc.update("update representative set delivery_options = ? where id = ?", options, repId);
        return options;
    }

    private static boolean allows(String options, String delivery) {
        return "BOTH".equals(options) || options.equals(delivery);
    }

    /** Como as vendas às clientes deste salão, com este vendedor, são entregues: a escolha do salão, se o vendedor aceita. */
    @Transactional(readOnly = true)
    public String salonDelivery(long salonId, long repId) {
        String options = deliveryOptions(repId);
        if (!"BOTH".equals(options)) {
            return options;
        }
        List<String> chosen = jdbc.queryForList("select delivery from shop_salon_delivery where salon_id = ? and representative_id = ?",
                String.class, salonId, repId);
        return chosen.isEmpty() ? "DIRECT" : chosen.get(0);
    }

    /** O salão escolhe, para um vendedor, se recebe e repassa (SALON) ou se o vendedor entrega direto (DIRECT). */
    @Transactional
    public String setSalonDelivery(long salonId, long repId, String delivery) {
        if (!vendorsOf(salonId).contains(repId)) {
            throw new NotFoundException("Vendedor não encontrado");
        }
        if (!"DIRECT".equals(delivery) && !"SALON".equals(delivery)) {
            throw new BusinessException("Escolha como entregar");
        }
        if (!allows(deliveryOptions(repId), delivery)) {
            throw new BusinessException("Esse vendedor não trabalha desse jeito");
        }
        jdbc.update("insert into shop_salon_delivery (salon_id, representative_id, delivery) values (?,?,?) "
                + "on conflict (salon_id, representative_id) do update set delivery = excluded.delivery", salonId, repId, delivery);
        return delivery;
    }

    private List<Long> vendorsOf(long salonId) {
        return jdbc.queryForList("select representative_id from ("
                + " select referrer_id as representative_id, 0 as ord from salon where id = ? and referrer_id is not null"
                + " union select representative_id, 1 as ord from representative_invite where salon_id = ? and status in ('ACTIVE','WAITING')"
                + ") v group by representative_id order by min(ord), representative_id", Long.class, salonId, salonId);
    }

    private String vendorName(long repId) {
        return firstName(jdbc.queryForObject("select u.name from representative r join app_user u on u.id = r.user_id where r.id = ?", String.class, repId));
    }

    @Transactional(readOnly = true)
    public Catalog catalog(long salonId) {
        List<Long> vendors = vendorsOf(salonId);
        List<Vendor> out = new ArrayList<>();
        for (long rep : vendors) {
            String name = vendorName(rep);
            if (!billing.active(rep)) {
                // a assinatura da loja do vendedor venceu: a vitrine dele pausa até ele renovar
                out.add(new Vendor(rep, name, true, List.of(), List.of()));
                continue;
            }
            List<ProductView> products = jdbc.query("select p.*, (h.product_id is not null) as hidden, "
                    + "(p.customer_allowed and coalesce(sc.visible, p.auto_showcase)) as showcase from shop_product p "
                    + "left join shop_hidden h on h.product_id = p.id and h.salon_id = ? "
                    + "left join shop_showcase sc on sc.product_id = p.id and sc.salon_id = ? "
                    + "where p.representative_id = ? and p.active order by p.created_at desc, p.id desc",
                    (rs, i) -> product(rs, true), salonId, salonId, rep);
            List<String> categories = products.stream().map(ProductView::category).filter(c -> c != null && !c.isBlank())
                    .distinct().sorted(String.CASE_INSENSITIVE_ORDER).toList();
            out.add(new Vendor(rep, name, false, products, categories, deliveryOptions(rep), salonDelivery(salonId, rep)));
        }
        return new Catalog(!out.isEmpty(), out);
    }

    private boolean isVendorProduct(long salonId, long productId, boolean mustBeActive) {
        List<Long> vendors = vendorsOf(salonId);
        if (vendors.isEmpty()) {
            return false;
        }
        Long rep = jdbc.query("select representative_id from shop_product where id = ?" + (mustBeActive ? " and active" : ""),
                rs -> rs.next() ? rs.getLong(1) : null, productId);
        return rep != null && vendors.contains(rep);
    }

    @Transactional
    public void setVisible(long salonId, long productId, boolean visible) {
        if (!isVendorProduct(salonId, productId, false)) {
            throw new NotFoundException("Produto não encontrado");
        }
        if (visible) {
            jdbc.update("delete from shop_hidden where salon_id = ? and product_id = ?", salonId, productId);
        } else {
            jdbc.update("insert into shop_hidden (salon_id, product_id) values (?, ?) on conflict do nothing", salonId, productId);
        }
    }

    /** Marca (ou desmarca) um produto de um vendedor para as clientes do salão verem na página de agendamento. */
    @Transactional
    public void setShowcase(long salonId, long productId, boolean on) {
        if (!isVendorProduct(salonId, productId, true)) {
            throw new NotFoundException("Produto não encontrado");
        }
        if (on && Boolean.FALSE.equals(jdbc.queryForObject("select customer_allowed from shop_product where id = ?", Boolean.class, productId))) {
            throw new BusinessException("O vendedor deixou esse produto só para uso do salão");
        }
        // guarda a escolha do salão (também para tirar um produto que o vendedor pôs na vitrine de todos)
        jdbc.update("insert into shop_showcase (salon_id, product_id, visible) values (?, ?, ?) "
                + "on conflict (salon_id, product_id) do update set visible = excluded.visible", salonId, productId, on);
    }

    /** Vitrine pública: o que o salão marcou, ativo, não oculto e de vendedor com a loja em dia. */
    @Transactional(readOnly = true)
    public List<PublicShopProduct> publicShowcase(long salonId) {
        List<PublicShopProduct> out = new ArrayList<>();
        for (long rep : vendorsOf(salonId)) {
            if (!billing.active(rep)) {
                continue;
            }
            String vendor = vendorName(rep);
            String delivery = salonDelivery(salonId, rep);
            // marcado pelo salão, ou automático do vendedor que o salão não tirou
            out.addAll(jdbc.query("select p.* from shop_product p left join shop_showcase sc on sc.product_id = p.id and sc.salon_id = ? "
                    + "where p.representative_id = ? and p.active and p.suggested_cents > 0 and p.customer_allowed and coalesce(sc.visible, p.auto_showcase) "
                    + "and not exists (select 1 from shop_hidden h where h.product_id = p.id and h.salon_id = ?) "
                    + "order by p.created_at desc, p.id desc", (rs, i) -> {
                ProductView p = product(rs, false);
                return new PublicShopProduct(p.id(), p.name(), p.description(), p.category(), p.suggestedCents(),
                        p.tags().stream().filter(t -> !t.equals("PROMOCAO")).toList(), p.imageUrl(), p.thumbUrl(), rep, vendor,
                        p.deliveryDays(), delivery);
            }, salonId, rep, salonId));
        }
        return out;
    }

    /** Pedido de uma cliente do salão: um pedido por vendedor, direto para ele; o salão ganha a comissão de cada um. */
    @Transactional
    public CustomerOrderReceipt placeCustomerOrder(long salonId, CustomerOrderRequest r) {
        if (vendorsOf(salonId).isEmpty()) {
            throw new NotFoundException("Produto não encontrado");
        }
        if (r.items() == null || r.items().isEmpty()) {
            throw new BusinessException("Escolha pelo menos um produto");
        }
        String name = r.name() == null ? "" : r.name().trim();
        String phone = blank(r.phone());
        String neighborhood = blank(r.neighborhood());
        if (name.isEmpty() || phone == null) {
            throw new BusinessException("Informe seu nome e WhatsApp");
        }
        Map<Long, Integer> qty = new LinkedHashMap<>();
        for (ItemRequest it : r.items()) {
            if (it.productId() == null || it.quantity() <= 0 || it.quantity() > 99) {
                throw new BusinessException("Quantidade inválida");
            }
            qty.merge(it.productId(), it.quantity(), Integer::sum);
        }
        Map<Long, PublicShopProduct> offered = publicShowcase(salonId).stream().collect(Collectors.toMap(PublicShopProduct::id, p -> p));
        // separa por vendedor: cada vendedor recebe só o pedido dele
        Map<Long, Map<Long, Integer>> byVendor = new LinkedHashMap<>();
        for (Map.Entry<Long, Integer> e : qty.entrySet()) {
            PublicShopProduct offer = offered.get(e.getKey());
            if (offer == null) {
                throw new BusinessException("Um dos produtos não está mais disponível.");
            }
            byVendor.computeIfAbsent(offer.vendorId(), k -> new LinkedHashMap<>()).put(e.getKey(), e.getValue());
        }
        if (neighborhood == null && byVendor.keySet().stream().anyMatch(rep -> "DIRECT".equals(salonDelivery(salonId, rep)))) {
            throw new BusinessException("Informe o bairro para a entrega");
        }
        String salonName = jdbc.queryForObject("select name from salon where id = ?", String.class, salonId);
        List<Long> ids = new ArrayList<>();
        List<String> vendors = new ArrayList<>();
        long grand = 0;
        for (Map.Entry<Long, Map<Long, Integer>> v : byVendor.entrySet()) {
            long rep = v.getKey();
            List<ItemView> items = new ArrayList<>();
            long total = 0, commission = 0;
            for (Map.Entry<Long, Integer> e : v.getValue().entrySet()) {
                ProductView p = one(rep, e.getKey());
                items.add(new ItemView(p.id(), p.name(), e.getValue(), p.suggestedCents(), p.suggestedCents()));
                total += (long) p.suggestedCents() * e.getValue();
                commission += (long) (p.suggestedCents() - p.priceCents()) * e.getValue();
            }
            long orderId = insertOrder(rep, salonId, salonName, name, phone, blank(r.address()), neighborhood, blank(r.city()), blank(r.note()),
                    total, "CUSTOMER", commission, items);
            // jeito de entrega já combinado entre o salão e o vendedor
            jdbc.update("update shop_order set delivery = ? where id = ?", salonDelivery(salonId, rep), orderId);
            ids.add(orderId);
            vendors.add(vendorName(rep));
            grand += total;
        }
        return new CustomerOrderReceipt(ids, grand, vendors);
    }

    /** Pedido do salão: um pedido por vendedor, para os pedidos não se misturarem. */
    @Transactional
    public List<OrderView> placeOrder(long salonId, OrderRequest r) {
        List<Long> vendors = vendorsOf(salonId);
        if (vendors.isEmpty()) {
            throw new BusinessException("Seu salão não tem vendedor: a loja não está disponível.");
        }
        if (r.items() == null || r.items().isEmpty()) {
            throw new BusinessException("Escolha pelo menos um produto");
        }
        String contact = r.contactName() == null ? "" : r.contactName().trim();
        if (contact.isEmpty()) {
            throw new BusinessException("Informe o nome de quem recebe");
        }
        String neighborhood = blank(r.neighborhood());
        if (neighborhood == null) {
            throw new BusinessException("Informe o bairro para a entrega");
        }
        Map<Long, Integer> qty = new LinkedHashMap<>();
        for (ItemRequest it : r.items()) {
            if (it.productId() == null || it.quantity() <= 0 || it.quantity() > 999) {
                throw new BusinessException("Quantidade inválida");
            }
            qty.merge(it.productId(), it.quantity(), Integer::sum);
        }
        String salonName = jdbc.queryForObject("select name from salon where id = ?", String.class, salonId);
        Map<Long, List<ItemView>> byVendor = new LinkedHashMap<>();
        Map<Long, Long> totals = new LinkedHashMap<>();
        for (Map.Entry<Long, Integer> e : qty.entrySet()) {
            List<ProductView> found = jdbc.query("select * from shop_product where id = ? and active",
                    (rs, i) -> product(rs, false), e.getKey());
            if (found.isEmpty() || !vendors.contains(found.get(0).vendorId())) {
                throw new BusinessException("Um dos produtos não está mais disponível. Atualize a loja.");
            }
            ProductView p = found.get(0);
            if (!billing.active(p.vendorId())) {
                throw new BusinessException("A loja de " + vendorName(p.vendorId()) + " está pausada no momento. Fale com ele.");
            }
            byVendor.computeIfAbsent(p.vendorId(), k -> new ArrayList<>()).add(new ItemView(p.id(), p.name(), e.getValue(), p.priceCents(), p.suggestedCents()));
            totals.merge(p.vendorId(), (long) p.priceCents() * e.getValue(), Long::sum);
        }
        List<OrderView> out = new ArrayList<>();
        for (Map.Entry<Long, List<ItemView>> v : byVendor.entrySet()) {
            long id = insertOrder(v.getKey(), salonId, salonName, contact, blank(r.phone()), blank(r.address()), neighborhood, blank(r.city()),
                    blank(r.note()), totals.get(v.getKey()), "SALON", 0, v.getValue());
            out.add(ownSalonOrder(salonId, id));
        }
        // o endereço fica guardado no salão para o próximo pedido
        jdbc.update("update salon set address = coalesce(?, address), neighborhood = ?, city = coalesce(?, city) where id = ?",
                blank(r.address()), neighborhood, blank(r.city()), salonId);
        return out;
    }

    private long insertOrder(long rep, long salonId, String salonName, String contact, String phone, String address, String neighborhood,
                             String city, String note, long total, String origin, long commission, List<ItemView> items) {
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement("insert into shop_order (representative_id, salon_id, salon_name, contact_name, phone, "
                    + "address, neighborhood, city, note, total_cents, origin, commission_cents) values (?,?,?,?,?,?,?,?,?,?,?,?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, rep);
            ps.setLong(2, salonId);
            ps.setString(3, salonName);
            ps.setString(4, contact);
            ps.setString(5, phone);
            ps.setString(6, address);
            ps.setString(7, neighborhood);
            ps.setString(8, city);
            ps.setString(9, note);
            ps.setLong(10, total);
            ps.setString(11, origin);
            ps.setLong(12, commission);
            return ps;
        }, keys);
        long orderId = ((Number) keys.getKeys().get("id")).longValue();
        for (ItemView it : items) {
            jdbc.update("insert into shop_order_item (order_id, product_id, name, quantity, unit_cents, suggested_cents) values (?,?,?,?,?,?)",
                    orderId, it.productId(), it.name(), it.quantity(), it.unitCents(), it.suggestedCents());
        }
        // entrega prevista: o maior prazo entre os produtos do pedido (0 = no dia); sem prazo nos produtos, a combinar
        Integer days = jdbc.queryForObject("select max(p.delivery_days) from shop_order_item i join shop_product p on p.id = i.product_id "
                + "where i.order_id = ?", Integer.class, orderId);
        if (days != null) {
            jdbc.update("update shop_order set delivery_date = ? where id = ?", Date.valueOf(LocalDate.now(clock).plusDays(days)), orderId);
        }
        return orderId;
    }

    @Transactional(readOnly = true)
    public List<OrderView> salonOrders(long salonId) {
        return orders("o.salon_id = ? and o.origin = 'SALON'", new Object[] {salonId});
    }

    /** Vendas feitas às clientes do salão pela vitrine pública (o pedido vai direto ao representante). */
    @Transactional(readOnly = true)
    public List<OrderView> salonCustomerOrders(long salonId) {
        return orders("o.salon_id = ? and o.origin = 'CUSTOMER'", new Object[] {salonId});
    }

    /** Endereço que o salão já informou, para preencher o pedido. */
    @Transactional(readOnly = true)
    public Map<String, Object> salonAddress(long salonId) {
        return jdbc.queryForMap("select name as \"salonName\", phone, address, neighborhood, city from salon where id = ?", salonId);
    }

    @Transactional
    public OrderView confirmReceipt(long salonId, long orderId) {
        OrderView o = ownSalonOrder(salonId, orderId);
        if (!"SHIPPED".equals(o.status())) {
            throw new BusinessException("Só dá para confirmar o recebimento de um pedido que foi enviado");
        }
        jdbc.update("update shop_order set status = 'DELIVERED', updated_at = ? where id = ?", now(), orderId);
        return ownSalonOrder(salonId, orderId);
    }

    @Transactional
    public OrderView cancelOwn(long salonId, long orderId) {
        OrderView o = ownSalonOrder(salonId, orderId);
        if (!"PENDING".equals(o.status())) {
            throw new BusinessException("Só dá para cancelar enquanto o pedido está pendente. Fale com o representante.");
        }
        jdbc.update("update shop_order set status = 'CANCELED', updated_at = ? where id = ?", now(), orderId);
        return ownSalonOrder(salonId, orderId);
    }

    /** Quanto o salão deve ao representante (pedidos não cancelados menos o que já pagou). */
    @Transactional(readOnly = true)
    public Map<String, Object> salonBalance(long salonId) {
        long owed = 0, paid = 0;
        Map<Long, long[]> byVendor = new LinkedHashMap<>();
        Map<Long, String> names = new LinkedHashMap<>();
        List<OrderView> owing = new ArrayList<>(salonOrders(salonId));
        // venda à cliente entregue no salão: a cabeleireira cobrou e deve a parte do representante
        salonCustomerOrders(salonId).stream().filter(x -> "SALON".equals(x.delivery())).forEach(owing::add);
        for (OrderView o : owing) {
            if (!"CANCELED".equals(o.status())) {
                owed += o.balanceCents();
                paid += o.paidCents();
                long[] v = byVendor.computeIfAbsent(o.vendorId(), k -> new long[2]);
                v[0] += o.balanceCents();
                v[1] += o.paidCents();
                names.put(o.vendorId(), o.vendorName());
            }
        }
        List<Map<String, Object>> vendors = new ArrayList<>();
        for (Map.Entry<Long, long[]> e : byVendor.entrySet()) {
            vendors.add(Map.of("vendorId", e.getKey(), "vendorName", names.get(e.getKey()), "owedCents", e.getValue()[0], "paidCents", e.getValue()[1]));
        }
        return Map.of("owedCents", owed, "paidCents", paid, "vendors", vendors);
    }

    private OrderView ownSalonOrder(long salonId, long orderId) {
        List<OrderView> l = orders("o.id = ? and o.salon_id = ? and o.origin = 'SALON'", new Object[] {orderId, salonId});
        if (l.isEmpty()) {
            throw new NotFoundException("Pedido não encontrado");
        }
        return l.get(0);
    }

    // ---------------------------------------------------------------- comum

    private List<OrderView> orders(String where, Object[] args) {
        List<Map<String, Object>> rows = jdbc.queryForList("select o.*, (select u.name from representative r join app_user u on u.id = r.user_id where r.id = o.representative_id) as vendor_name from shop_order o where " + where + " order by o.created_at desc, o.id desc", args);
        if (rows.isEmpty()) {
            return List.of();
        }
        List<Long> ids = rows.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
        String in = ids.stream().map(x -> "?").collect(Collectors.joining(","));
        Map<Long, List<ItemView>> items = new LinkedHashMap<>();
        jdbc.query("select * from shop_order_item where order_id in (" + in + ") order by id", rs -> {
            items.computeIfAbsent(rs.getLong("order_id"), k -> new ArrayList<>()).add(new ItemView((Long) rs.getObject("product_id"),
                    rs.getString("name"), rs.getInt("quantity"), rs.getInt("unit_cents"), rs.getInt("suggested_cents"),
                    rs.getLong("id"), rs.getInt("discount_cents")));
        }, ids.toArray());
        Map<Long, List<PaymentView>> pays = new LinkedHashMap<>();
        jdbc.query("select * from shop_payment where order_id in (" + in + ") order by id", rs -> {
            pays.computeIfAbsent(rs.getLong("order_id"), k -> new ArrayList<>()).add(new PaymentView(rs.getLong("id"),
                    rs.getInt("amount_cents"), rs.getString("method"), rs.getString("note"), rs.getTimestamp("created_at").toLocalDateTime()));
        }, ids.toArray());
        List<OrderView> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            long id = ((Number) r.get("id")).longValue();
            List<ItemView> its = items.getOrDefault(id, List.of());
            List<PaymentView> ps = pays.getOrDefault(id, List.of());
            long total = ((Number) r.get("total_cents")).longValue();
            long paid = ps.stream().mapToLong(PaymentView::amountCents).sum();
            long gain = its.stream().mapToLong(i -> (long) (i.suggestedCents() - i.unitCents()) * i.quantity()).sum();
            long commission = ((Number) r.get("commission_cents")).longValue();
            String delivery = (String) r.get("delivery");
            // entrega pelo salão: a cabeleireira cobra a cliente e fica com a comissão; ao representante cabe o resto
            long due = "CUSTOMER".equals(r.get("origin")) && "SALON".equals(delivery) ? total - commission : total;
            out.add(new OrderView(id, (String) r.get("origin"), (String) r.get("status"), total, paid, due - paid, gain,
                    commission, (Boolean) r.get("commission_settled"), total - commission,
                    ((Timestamp) r.get("created_at")).toLocalDateTime(), ((Timestamp) r.get("updated_at")).toLocalDateTime(),
                    ((Number) r.get("salon_id")).longValue(), (String) r.get("salon_name"), (String) r.get("contact_name"),
                    (String) r.get("phone"), (String) r.get("address"), (String) r.get("neighborhood"), (String) r.get("city"),
                    (String) r.get("note"), its, ps, ((Number) r.get("representative_id")).longValue(), firstName((String) r.get("vendor_name")),
                    delivery, (String) r.get("commission_method"), due,
                    r.get("due_date") == null ? null : ((java.sql.Date) r.get("due_date")).toLocalDate(),
                    r.get("delivery_date") == null ? null : ((java.sql.Date) r.get("delivery_date")).toLocalDate(),
                    ((Number) r.get("discount_cents")).longValue()
                            + its.stream().mapToLong(i -> (long) i.discountCents() * i.quantity()).sum()));
        }
        return out;
    }

    private ProductView product(ResultSet rs, boolean withHidden) throws SQLException {
        int cost = rs.getInt("cost_cents");
        int suggested = rs.getInt("suggested_cents");
        Integer promo = (Integer) rs.getObject("promo_cents");
        Date until = rs.getDate("promo_until");
        LocalDate today = LocalDate.now(clock);
        boolean onPromo = promo != null && (until == null || !until.toLocalDate().isBefore(today));
        int price = onPromo ? promo : cost;
        boolean isNew = rs.getTimestamp("created_at").toLocalDateTime().isAfter(LocalDateTime.now(clock).minusDays(NEW_DAYS));
        List<String> tags = new ArrayList<>();
        if (onPromo) {
            tags.add("PROMOCAO");
        }
        if (isNew) {
            tags.add("NOVO");
        }
        String kind = rs.getString("kind");
        if ("EQUIPMENT".equals(kind)) {
            tags.add("EQUIPAMENTO");
        }
        return new ProductView(rs.getLong("id"), rs.getString("name"), rs.getString("description"), kind, rs.getString("category"),
                cost, suggested, promo, until == null ? null : until.toLocalDate(), price, suggested - price, onPromo, isNew, tags,
                rs.getString("image_url"), rs.getString("thumb_url"), rs.getBoolean("active"), withHidden && rs.getBoolean("hidden"),
                withHidden && rs.getBoolean("showcase"), rs.getLong("representative_id"), (Integer) rs.getObject("delivery_days"),
                rs.getBoolean("auto_showcase"), rs.getBoolean("customer_allowed"));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private static String blank(String s) {
        return s == null || s.trim().isEmpty() ? null : s.trim();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private static String blankToDash(String s) {
        return s == null || s.isBlank() ? "Sem bairro" : s;
    }

    private static String firstName(String name) {
        return name == null ? "" : name.trim().split("\\s+")[0];
    }

    static String label(String status) {
        return switch (status) {
            case "PENDING" -> "pendente";
            case "PREPARING" -> "em preparação";
            case "SHIPPED" -> "enviado";
            case "DELIVERED" -> "entregue";
            case "CANCELED" -> "cancelado";
            default -> status;
        };
    }
}
