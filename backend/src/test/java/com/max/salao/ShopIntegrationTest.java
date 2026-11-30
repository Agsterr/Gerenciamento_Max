package com.max.salao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultMatcher;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Loja do representante: catálogo, vitrine do salão, pedidos, status, confirmação de recebimento e baixas (PostgreSQL real). */
@SpringBootTest(properties = "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/salao_test}")
@AutoConfigureMockMvc
class ShopIntegrationTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;
    @Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired
    com.max.salao.shop.ShopDueJob dueJob;

    private record Rep(String token, String code) {
    }

    private record Salon(String token, String slug) {
    }

    @Test
    void catalogOrdersStatusReceiptAndPayments() throws Exception {
        Rep rep = representative("Paulo Vendas");
        Rep other = representative("Outra Vendedora");
        Salon salon = salon(rep.code());
        Salon stranger = salon(null);

        // produtos: valor dele, preço sugerido, promoção e foto opcional
        JsonNode shampoo = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Shampoo Pro 1L", "kind", "PRODUCT",
                "category", "Cabelo", "costCents", 3000, "suggestedCents", 4500, "active", true), status().isCreated());
        assertThat(shampoo.get("priceCents").asInt()).isEqualTo(3000);
        assertThat(shampoo.get("gainCents").asInt()).isEqualTo(1500);
        assertThat(shampoo.get("tags").toString()).contains("NOVO");
        JsonNode dryer = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Secador 2000W", "kind", "EQUIPMENT",
                "category", "Equipamentos", "costCents", 20000, "suggestedCents", 30000, "promoCents", 18000,
                "promoUntil", LocalDate.now().plusDays(5).toString(), "active", true), status().isCreated());
        assertThat(dryer.get("onPromo").asBoolean()).isTrue();
        assertThat(dryer.get("priceCents").asInt()).isEqualTo(18000);
        assertThat(dryer.get("tags").toString()).contains("PROMOCAO", "EQUIPAMENTO");
        // promoção vencida volta ao valor normal
        JsonNode expired = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Chapinha", "kind", "EQUIPMENT",
                "costCents", 15000, "suggestedCents", 22000, "promoCents", 12000,
                "promoUntil", LocalDate.now().minusDays(1).toString(), "active", true), status().isCreated());
        assertThat(expired.get("onPromo").asBoolean()).isFalse();
        assertThat(expired.get("priceCents").asInt()).isEqualTo(15000);
        call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Escondido", "costCents", 100, "suggestedCents", 200,
                "active", false), status().isCreated());
        // validações
        call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "", "costCents", 1, "suggestedCents", 2), status().isUnprocessableEntity());
        call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "X", "costCents", 100, "suggestedCents", 200,
                "promoCents", 100), status().isUnprocessableEntity());

        // o salão vê só os produtos ativos do representante dele; quem não tem representante não tem loja
        JsonNode catalog = call(salon.token(), get("/api/shop/catalog"), null, status().isOk());
        assertThat(catalog.get("available").asBoolean()).isTrue();
        assertThat(catalog.at("/vendors/0/name").asText()).isEqualTo("Paulo");
        assertThat(catalog.at("/vendors/0/products")).hasSize(3);
        assertThat(catalog.at("/vendors/0/categories").toString()).contains("Cabelo", "Equipamentos");
        assertThat(call(stranger.token(), get("/api/shop/catalog"), null, status().isOk()).get("available").asBoolean()).isFalse();
        call(stranger.token(), post("/api/shop/orders"), order(shampoo.get("id").asLong(), 1, "Centro"), status().isUnprocessableEntity());

        // escolher o que mostra na vitrine
        call(salon.token(), put("/api/shop/products/" + expired.get("id").asLong() + "/visible"), Map.of("visible", false), status().isNoContent());
        JsonNode hidden = call(salon.token(), get("/api/shop/catalog"), null, status().isOk());
        assertThat(hidden.at("/vendors/0/products").findValues("hidden").stream().filter(JsonNode::asBoolean).count()).isEqualTo(1);
        call(stranger.token(), put("/api/shop/products/" + expired.get("id").asLong() + "/visible"), Map.of("visible", false), status().isNotFound());

        // pedido: preço da promoção, total e ganho do salão se vender pelo sugerido
        call(salon.token(), post("/api/shop/orders"), Map.of("items", List.of(Map.of("productId", shampoo.get("id").asLong(), "quantity", 4),
                Map.of("productId", dryer.get("id").asLong(), "quantity", 1)), "contactName", "", "neighborhood", "Centro"), status().isUnprocessableEntity());
        call(salon.token(), post("/api/shop/orders"), order(shampoo.get("id").asLong(), 1, ""), status().isUnprocessableEntity());
        JsonNode created = call(salon.token(), post("/api/shop/orders"), Map.of("items", List.of(
                Map.of("productId", shampoo.get("id").asLong(), "quantity", 4), Map.of("productId", dryer.get("id").asLong(), "quantity", 1)),
                "contactName", "Dona Rita", "phone", "11999990000", "address", "Rua A, 10", "neighborhood", "Jardim das Flores",
                "city", "Santos", "note", "Entregar de manhã"), status().isCreated()).get(0);
        long orderId = created.get("id").asLong();
        assertThat(created.get("status").asText()).isEqualTo("PENDING");
        assertThat(created.get("totalCents").asLong()).isEqualTo(4 * 3000 + 18000);
        assertThat(created.get("gainCents").asLong()).isEqualTo(4 * 1500 + 12000);
        assertThat(created.get("items")).hasSize(2);
        // o endereço fica guardado no salão para o próximo pedido
        assertThat(call(salon.token(), get("/api/shop/address"), null, status().isOk()).get("neighborhood").asText()).isEqualTo("Jardim das Flores");
        // produto de outro representante / inativo não entra no pedido
        long outroProduto = call(other.token(), post("/api/representative/shop/products"), Map.of("name", "Alheio", "costCents", 10,
                "suggestedCents", 20, "active", true), status().isCreated()).get("id").asLong();
        call(salon.token(), post("/api/shop/orders"), order(outroProduto, 1, "Centro"), status().isUnprocessableEntity());

        // segundo pedido em outro bairro; o representante vê tudo agrupado por bairro e o que tem a receber
        call(salon.token(), post("/api/shop/orders"), order(shampoo.get("id").asLong(), 2, "Boqueirão"), status().isCreated());
        JsonNode orders = call(rep.token(), get("/api/representative/shop/orders"), null, status().isOk());
        assertThat(orders).hasSize(2);
        assertThat(orders.get(0).get("neighborhood").asText()).isEqualTo("Boqueirão");
        JsonNode summary = call(rep.token(), get("/api/representative/shop/summary"), null, status().isOk());
        assertThat(summary.get("toReceiveCents").asLong()).isEqualTo(30000 + 6000);
        assertThat(summary.get("openOrders").asInt()).isEqualTo(2);
        assertThat(summary.get("deliveries")).hasSize(2);
        // outro representante não vê nem mexe
        assertThat(call(other.token(), get("/api/representative/shop/orders"), null, status().isOk())).isEmpty();
        call(other.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "PREPARING"), status().isNotFound());

        // fluxo de status: pendente → em preparação → enviado → (salão confirma) entregue
        call(salon.token(), post("/api/shop/orders/" + orderId + "/received"), null, status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "DELIVERED"), status().isUnprocessableEntity());
        assertThat(call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "PREPARING"), status().isOk())
                .get("status").asText()).isEqualTo("PREPARING");
        call(salon.token(), post("/api/shop/orders/" + orderId + "/cancel"), null, status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        assertThat(call(salon.token(), post("/api/shop/orders/" + orderId + "/received"), null, status().isOk())
                .get("status").asText()).isEqualTo("DELIVERED");
        call(stranger.token(), post("/api/shop/orders/" + orderId + "/received"), null, status().isNotFound());

        // baixas: parcial, depois o resto; não passa do que falta
        call(rep.token(), post("/api/representative/shop/orders/" + orderId + "/payments"), Map.of("amountCents", 40000, "method", "Pix"), status().isUnprocessableEntity());
        JsonNode half = call(rep.token(), post("/api/representative/shop/orders/" + orderId + "/payments"),
                Map.of("amountCents", 10000, "method", "Pix", "note", "sinal"), status().isCreated());
        assertThat(half.get("paidCents").asLong()).isEqualTo(10000);
        assertThat(half.get("balanceCents").asLong()).isEqualTo(20000);
        assertThat(call(salon.token(), get("/api/shop/balance"), null, status().isOk()).get("owedCents").asLong()).isEqualTo(20000 + 6000);

        // cancelar o pendente pelo próprio salão tira da conta
        long second = call(salon.token(), get("/api/shop/orders"), null, status().isOk()).get(0).get("id").asLong();
        call(salon.token(), post("/api/shop/orders/" + second + "/cancel"), null, status().isOk());
        assertThat(call(salon.token(), get("/api/shop/balance"), null, status().isOk()).get("owedCents").asLong()).isEqualTo(20000);
        call(rep.token(), post("/api/representative/shop/orders/" + second + "/payments"), Map.of("amountCents", 100, "method", "Pix"), status().isUnprocessableEntity());

        // editar e apagar produto
        call(rep.token(), put("/api/representative/shop/products/" + shampoo.get("id").asLong()), Map.of("name", "Shampoo Pro 1L", "kind", "PRODUCT",
                "costCents", 3200, "suggestedCents", 4800, "active", true), status().isOk());
        call(rep.token(), delete("/api/representative/shop/products/" + dryer.get("id").asLong()), null, status().isNoContent());
        assertThat(call(rep.token(), get("/api/representative/shop/orders"), null, status().isOk()).findValuesAsText("name").toString()).contains("Secador 2000W");

        // papéis: representante não acessa a loja do salão e o salão não acessa a do representante
        call(rep.token(), get("/api/shop/catalog"), null, status().isForbidden());
        call(salon.token(), get("/api/representative/shop/products"), null, status().isForbidden());
    }

    @Test
    void customersOfTheSalonOrderRepresentativeProductsAndSalonEarnsCommission() throws Exception {
        Rep rep = representative("Marcos Vendas");
        Salon salon = salon(rep.code());
        Salon stranger = salon(null);
        long shampoo = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Shampoo Pro", "costCents", 3000,
                "suggestedCents", 4500, "active", true), status().isCreated()).get("id").asLong();
        long mask = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Máscara", "costCents", 4000,
                "suggestedCents", 6000, "promoCents", 3500, "promoUntil", LocalDate.now().plusDays(3).toString(), "active", true),
                status().isCreated()).get("id").asLong();
        long other = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Não marcado", "costCents", 100,
                "suggestedCents", 200, "active", true), status().isCreated()).get("id").asLong();

        // só o que o salão marcou aparece para as clientes, pelo preço sugerido; quem não tem representante não tem vitrine
        String base = "/api/public/salons/" + salon.slug();
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk())).isEmpty();
        call(salon.token(), put("/api/shop/products/" + shampoo + "/showcase"), Map.of("on", true), status().isNoContent());
        call(salon.token(), put("/api/shop/products/" + mask + "/showcase"), Map.of("on", true), status().isNoContent());
        call(stranger.token(), put("/api/shop/products/" + shampoo + "/showcase"), Map.of("on", true), status().isNotFound());
        JsonNode shown = call(null, get(base + "/shop-products"), null, status().isOk());
        assertThat(shown).hasSize(2);
        assertThat(shown.findValuesAsText("name")).containsExactlyInAnyOrder("Shampoo Pro", "Máscara");
        assertThat(shown.toString()).contains("4500", "6000").doesNotContain("costCents");
        assertThat(call(null, get("/api/public/salons/" + stranger.slug() + "/shop-products"), null, status().isOk())).isEmpty();

        // a cliente pede: valida dados, produto marcado e quantidade
        Map<String, Object> ok = Map.of("items", List.of(Map.of("productId", shampoo, "quantity", 2), Map.of("productId", mask, "quantity", 1)),
                "name", "Ana Cliente", "phone", "11988887777", "address", "Rua B, 5", "neighborhood", "Vila Nova", "city", "Santos");
        call(null, post(base + "/shop-orders"), Map.of("items", List.of(Map.of("productId", shampoo, "quantity", 1)), "name", "Ana"), status().isUnprocessableEntity());
        call(null, post(base + "/shop-orders"), Map.of("items", List.of(Map.of("productId", other, "quantity", 1)), "name", "Ana",
                "phone", "11988887777", "neighborhood", "Vila Nova"), status().isUnprocessableEntity());
        call(null, post("/api/public/salons/" + stranger.slug() + "/shop-orders"), ok, status().isNotFound());
        JsonNode receipt = call(null, post(base + "/shop-orders"), ok, status().isCreated());
        long orderId = receipt.at("/ids/0").asLong();
        assertThat(receipt.get("totalCents").asLong()).isEqualTo(2 * 4500 + 6000);
        assertThat(receipt.at("/vendors/0").asText()).isEqualTo("Marcos");

        // vai direto ao representante, com a comissão do salão (preço sugerido menos o valor do salão, com a promoção)
        JsonNode orders = call(rep.token(), get("/api/representative/shop/orders"), null, status().isOk());
        assertThat(orders).hasSize(1);
        JsonNode o = orders.get(0);
        assertThat(o.get("origin").asText()).isEqualTo("CUSTOMER");
        assertThat(o.get("contactName").asText()).isEqualTo("Ana Cliente");
        assertThat(o.get("neighborhood").asText()).isEqualTo("Vila Nova");
        assertThat(o.get("commissionCents").asLong()).isEqualTo(2 * 1500 + 2500);
        assertThat(o.get("netCents").asLong()).isEqualTo(15000 - 5500);

        // não entra nas compras do salão nem na dívida dele; aparece nas vendas às clientes
        assertThat(call(salon.token(), get("/api/shop/orders"), null, status().isOk())).isEmpty();
        assertThat(call(salon.token(), get("/api/shop/balance"), null, status().isOk()).get("owedCents").asLong()).isZero();
        assertThat(call(salon.token(), get("/api/shop/customer-orders"), null, status().isOk())).hasSize(1);
        call(salon.token(), post("/api/shop/orders/" + orderId + "/cancel"), null, status().isNotFound());

        // o representante entrega; a comissão só é devida depois da entrega e é repassada uma vez
        call(rep.token(), post("/api/representative/shop/orders/" + orderId + "/commission"), null, status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "DELIVERED"), status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        assertThat(call(rep.token(), get("/api/representative/shop/summary"), null, status().isOk()).get("commissionOwedCents").asLong()).isZero();
        assertThat(call(rep.token(), put("/api/representative/shop/orders/" + orderId + "/status"), Map.of("status", "DELIVERED"), status().isOk())
                .get("status").asText()).isEqualTo("DELIVERED");
        assertThat(call(rep.token(), get("/api/representative/shop/summary"), null, status().isOk()).get("commissionOwedCents").asLong()).isEqualTo(5500);
        assertThat(call(rep.token(), post("/api/representative/shop/orders/" + orderId + "/commission"), null, status().isOk())
                .get("commissionSettled").asBoolean()).isTrue();
        call(rep.token(), post("/api/representative/shop/orders/" + orderId + "/commission"), null, status().isUnprocessableEntity());
        assertThat(call(rep.token(), get("/api/representative/shop/summary"), null, status().isOk()).get("commissionOwedCents").asLong()).isZero();

        // desmarcar tira da vitrine
        call(salon.token(), put("/api/shop/products/" + shampoo + "/showcase"), Map.of("on", false), status().isNoContent());
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk())).hasSize(1);
    }

    @Test
    void customerOrderDeliveredAtTheSalonOrDirectWithCommissionInCashOrDiscounted() throws Exception {
        Rep rep = representative("Lia Vendas");
        Salon salon = salon(rep.code());
        long serum = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Sérum", "costCents", 6000,
                "suggestedCents", 10000, "active", true), status().isCreated()).get("id").asLong();
        call(salon.token(), put("/api/shop/products/" + serum + "/showcase"), Map.of("on", true), status().isNoContent());
        String base = "/api/public/salons/" + salon.slug();
        Map<String, Object> buy = Map.of("items", List.of(Map.of("productId", serum, "quantity", 1)), "name", "Bia Cliente",
                "phone", "11977776666", "neighborhood", "Centro");

        // 1) entrega no salão: a cabeleireira cobra R$ 100, fica com R$ 40 e deve R$ 60 ao representante
        long viaSalon = call(null, post(base + "/shop-orders"), buy, status().isCreated()).at("/ids/0").asLong();
        String path = "/api/representative/shop/orders/" + viaSalon;
        JsonNode o = call(rep.token(), put(path + "/delivery"), Map.of("delivery", "SALON"), status().isOk());
        assertThat(o.get("dueCents").asLong()).isEqualTo(6000);
        assertThat(o.get("balanceCents").asLong()).isEqualTo(6000);
        call(rep.token(), put(path + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        o = call(rep.token(), put(path + "/status"), Map.of("status", "DELIVERED"), status().isOk());
        assertThat(o.get("commissionSettled").asBoolean()).isTrue();
        assertThat(o.get("commissionMethod").asText()).isEqualTo("RETAINED");
        call(rep.token(), put(path + "/delivery"), Map.of("delivery", "DIRECT"), status().isUnprocessableEntity());
        call(rep.token(), post(path + "/commission"), Map.of("method", "CASH"), status().isUnprocessableEntity());
        assertThat(call(salon.token(), get("/api/shop/balance"), null, status().isOk()).get("owedCents").asLong()).isEqualTo(6000);
        assertThat(call(rep.token(), get("/api/representative/shop/summary"), null, status().isOk()).get("commissionOwedCents").asLong()).isZero();

        // 2) entrega direto à cliente: o representante recebe os R$ 100 e abate os R$ 40 do que o salão deve
        long direct = call(null, post(base + "/shop-orders"), buy, status().isCreated()).at("/ids/0").asLong();
        String dpath = "/api/representative/shop/orders/" + direct;
        assertThat(call(rep.token(), get(dpath.replace("/orders/" + direct, "/orders")), null, status().isOk())).hasSize(2);
        call(rep.token(), put(dpath + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        call(rep.token(), put(dpath + "/status"), Map.of("status", "DELIVERED"), status().isOk());
        call(rep.token(), post(dpath + "/payments"), Map.of("amountCents", 10000, "method", "Pix"), status().isCreated());
        long salonId = jdbc.queryForObject("select id from salon where slug = ?", Long.class, salon.slug());
        assertThat(call(rep.token(), get("/api/representative/shop/salons/" + salonId + "/debt"), null, status().isOk())
                .get("owedCents").asLong()).isEqualTo(6000);
        o = call(rep.token(), post(dpath + "/commission"), Map.of("method", "DISCOUNT"), status().isOk());
        assertThat(o.get("commissionMethod").asText()).isEqualTo("DISCOUNT");
        assertThat(call(salon.token(), get("/api/shop/balance"), null, status().isOk()).get("owedCents").asLong()).isEqualTo(2000);
        assertThat(call(rep.token(), get("/api/representative/shop/orders"), null, status().isOk()).toString()).contains("Abatimento de comissão");

        // 3) mais uma venda direta: a dívida (R$ 20) é menor que a comissão (R$ 40) → só em dinheiro
        long third = call(null, post(base + "/shop-orders"), buy, status().isCreated()).at("/ids/0").asLong();
        String tpath = "/api/representative/shop/orders/" + third;
        call(rep.token(), put(tpath + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        call(rep.token(), put(tpath + "/status"), Map.of("status", "DELIVERED"), status().isOk());
        call(rep.token(), post(tpath + "/commission"), Map.of("method", "DISCOUNT"), status().isUnprocessableEntity());
        assertThat(call(rep.token(), post(tpath + "/commission"), Map.of("method", "CASH"), status().isOk())
                .get("commissionMethod").asText()).isEqualTo("CASH");

        // relatório do mês: consumo do salão, vendas às clientes, comissões por forma de acerto, recebido, abatido e saldo
        call(salon.token(), post("/api/shop/orders"), order(serum, 2, "Centro"), status().isCreated());
        JsonNode report = call(rep.token(), get("/api/representative/shop/report"), null, status().isOk());
        JsonNode t = report.get("totals");
        assertThat(t.get("ownOrders").asInt()).isEqualTo(1);
        assertThat(t.get("ownTotalCents").asLong()).isEqualTo(12000);
        assertThat(t.get("customerOrders").asInt()).isEqualTo(3);
        assertThat(t.get("customerTotalCents").asLong()).isEqualTo(30000);
        assertThat(t.get("commissionCents").asLong()).isEqualTo(12000);
        assertThat(t.get("commissionRetainedCents").asLong()).isEqualTo(4000);
        assertThat(t.get("commissionDiscountCents").asLong()).isEqualTo(4000);
        assertThat(t.get("commissionCashCents").asLong()).isEqualTo(4000);
        assertThat(t.get("receivedCents").asLong()).isEqualTo(10000);
        assertThat(t.get("discountedCents").asLong()).isEqualTo(4000);
        assertThat(t.get("owedNowCents").asLong()).isEqualTo(2000 + 12000);
        assertThat(report.get("salons")).hasSize(1);
        assertThat(report.at("/products/0/name").asText()).isEqualTo("Sérum");
        assertThat(report.at("/products/0/quantity").asLong()).isEqualTo(5);
        call(rep.token(), get("/api/representative/shop/report?from=2026-12-10&to=2026-12-01"), null, status().isUnprocessableEntity());

        // o salão vê o mesmo, por vendedor: o que comprou, vendeu, a comissão e quanto deve
        JsonNode mine = call(salon.token(), get("/api/shop/report"), null, status().isOk());
        assertThat(mine.at("/salons/0/salonName").asText()).isEqualTo("Lia");
        assertThat(mine.at("/totals/ownTotalCents").asLong()).isEqualTo(12000);
        assertThat(mine.at("/totals/commissionCents").asLong()).isEqualTo(12000);
        assertThat(mine.at("/totals/owedNowCents").asLong()).isEqualTo(14000);
        // o Pix que a cliente fez ao vendedor não conta como pagamento do salão; o abatimento conta
        assertThat(mine.at("/totals/receivedCents").asLong()).isZero();
        assertThat(mine.at("/totals/discountedCents").asLong()).isEqualTo(4000);
        call(rep.token(), get("/api/shop/report"), null, status().isForbidden());

        // gráfico mês a mês: 6 meses, o atual por último com o consumo e as vendas do mês
        JsonNode months = call(rep.token(), get("/api/representative/shop/report/monthly"), null, status().isOk());
        assertThat(months).hasSize(6);
        assertThat(months.get(5).get("month").asText()).isEqualTo(java.time.YearMonth.now().toString());
        assertThat(months.get(5).get("ownCents").asLong()).isEqualTo(12000);
        assertThat(months.get(5).get("customerCents").asLong()).isEqualTo(30000);
        assertThat(call(salon.token(), get("/api/shop/report/monthly?months=3"), null, status().isOk())).hasSize(3);
    }

    @Test
    void accountsShowWhatEachSalonOwesAndOffsetCommissionsAndReceiveOnePayment() throws Exception {
        Rep rep = representative("Rui Vendas");
        Salon salon = salon(rep.code());
        long kit = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Kit", "costCents", 5000,
                "suggestedCents", 8000, "active", true), status().isCreated()).get("id").asLong();
        call(salon.token(), put("/api/shop/products/" + kit + "/showcase"), Map.of("on", true), status().isNoContent());
        // o salão compra 2 kits para consumo (deve R$ 100) e vende 1 à cliente, entregue direto (comissão R$ 30)
        call(salon.token(), post("/api/shop/orders"), order(kit, 2, "Centro"), status().isCreated());
        long sale = call(null, post("/api/public/salons/" + salon.slug() + "/shop-orders"), Map.of("items",
                List.of(Map.of("productId", kit, "quantity", 1)), "name", "Cris", "phone", "11966665555", "neighborhood", "Centro"),
                status().isCreated()).at("/ids/0").asLong();
        call(rep.token(), put("/api/representative/shop/orders/" + sale + "/status"), Map.of("status", "SHIPPED"), status().isOk());
        call(rep.token(), put("/api/representative/shop/orders/" + sale + "/status"), Map.of("status", "DELIVERED"), status().isOk());

        JsonNode acc = call(rep.token(), get("/api/representative/shop/accounts"), null, status().isOk()).get(0);
        assertThat(acc.get("owesYouCents").asLong()).isEqualTo(10000);
        assertThat(acc.get("youOweCents").asLong()).isEqualTo(3000);
        assertThat(acc.get("netCents").asLong()).isEqualTo(7000);
        assertThat(acc.get("debts")).hasSize(1);
        assertThat(acc.get("commissions")).hasSize(1);
        long salonId = acc.get("salonId").asLong();

        // o salão vê o mesmo acerto, do lado dele
        JsonNode mine = call(salon.token(), get("/api/shop/accounts"), null, status().isOk()).get(0);
        assertThat(mine.get("salonName").asText()).isEqualTo("Rui");
        assertThat(mine.get("netCents").asLong()).isEqualTo(7000);

        // abater as comissões: sobra R$ 70 para o salão pagar
        acc = call(rep.token(), post("/api/representative/shop/accounts/" + salonId + "/offset"), null, status().isOk());
        assertThat(acc.get("owesYouCents").asLong()).isEqualTo(7000);
        assertThat(acc.get("youOweCents").asLong()).isZero();
        call(rep.token(), post("/api/representative/shop/accounts/" + salonId + "/offset"), null, status().isUnprocessableEntity());

        // um pagamento só zera o acerto; valor maior que a dívida é recusado
        call(rep.token(), post("/api/representative/shop/accounts/" + salonId + "/payments"), Map.of("amountCents", 9000, "method", "Pix"),
                status().isUnprocessableEntity());
        acc = call(rep.token(), post("/api/representative/shop/accounts/" + salonId + "/payments"), Map.of("amountCents", 7000, "method", "Pix"),
                status().isOk());
        assertThat(acc.get("netCents").asLong()).isZero();
        assertThat(call(rep.token(), get("/api/representative/shop/accounts"), null, status().isOk())).isEmpty();

        // prazo de pagamento do representante: em dias a partir do pedido ou numa data; aviso no dia para o salão
        long next = call(salon.token(), post("/api/shop/orders"), order(kit, 1, "Centro"), status().isCreated()).get(0).get("id").asLong();
        JsonNode due = call(rep.token(), put("/api/representative/shop/orders/" + next + "/due"), Map.of("days", 30), status().isOk());
        assertThat(due.get("dueDate").asText()).isEqualTo(LocalDate.now().plusDays(30).toString());
        call(rep.token(), put("/api/representative/shop/orders/" + sale + "/due"), Map.of("days", 30), status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + next + "/due"), Map.of("date", LocalDate.now().toString()), status().isOk());
        assertThat(call(salon.token(), get("/api/shop/accounts"), null, status().isOk()).get(0).get("nextDue").asText())
                .isEqualTo(LocalDate.now().toString());
        dueJob.run();
        dueJob.run(); // não repete
        JsonNode bell = call(salon.token(), get("/api/notifications"), null, status().isOk());
        assertThat(bell.toString()).contains("Pagamento da loja vence hoje");
        assertThat(bell.toString().split("Pagamento da loja vence hoje", -1).length - 1).isEqualTo(1);

        // WhatsApp do representante aparece para o salão no acerto
        call(rep.token(), put("/api/representative/phone"), Map.of("phone", "(11) 95555-4444"), status().isNoContent());
        assertThat(call(salon.token(), get("/api/shop/accounts"), null, status().isOk()).get(0).get("phone").asText())
                .isEqualTo("(11) 95555-4444");
    }

    @Test
    void productsHaveDeliveryTermAndOrdersGetTheExpectedDeliveryDate() throws Exception {
        Rep rep = representative("Tina Vendas");
        Salon salon = salon(rep.code());
        long sameDay = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Esmalte", "costCents", 500,
                "suggestedCents", 900, "active", true, "deliveryDays", 0), status().isCreated()).get("id").asLong();
        long week = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Cadeira", "costCents", 50000,
                "suggestedCents", 70000, "active", true, "deliveryDays", 7), status().isCreated()).get("id").asLong();
        call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "X", "costCents", 1, "suggestedCents", 2,
                "deliveryDays", 120), status().isUnprocessableEntity());
        assertThat(call(salon.token(), get("/api/shop/catalog"), null, status().isOk()).toString()).contains("\"deliveryDays\":7");

        // só produto "no dia": entrega hoje; com o de 7 dias junto, vale o maior prazo
        JsonNode today = call(salon.token(), post("/api/shop/orders"), order(sameDay, 2, "Centro"), status().isCreated()).get(0);
        assertThat(today.get("deliveryDate").asText()).isEqualTo(LocalDate.now().toString());
        JsonNode mixed = call(salon.token(), post("/api/shop/orders"), Map.of("items", List.of(Map.of("productId", sameDay, "quantity", 1),
                Map.of("productId", week, "quantity", 1)), "contactName", "Dona", "neighborhood", "Centro"), status().isCreated()).get(0);
        assertThat(mixed.get("deliveryDate").asText()).isEqualTo(LocalDate.now().plusDays(7).toString());

        // o representante muda a previsão (amanhã) ou deixa a combinar
        String path = "/api/representative/shop/orders/" + mixed.get("id").asLong() + "/delivery-date";
        assertThat(call(rep.token(), put(path), Map.of("days", 1), status().isOk()).get("deliveryDate").asText())
                .isEqualTo(LocalDate.now().plusDays(1).toString());
        assertThat(call(rep.token(), put(path), Map.of(), status().isOk()).get("deliveryDate").isNull()).isTrue();
    }

    @Test
    void discountsLastPurchaseAndPromotionNotices() throws Exception {
        Rep rep = representative("Bia Vendas");
        Salon salon = salon(rep.code());
        Salon quiet = salon(rep.code());
        long kit = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Kit Liso", "costCents", 5000,
                "suggestedCents", 8000, "active", true), status().isCreated()).get("id").asLong();

        // desconto: R$ 5 por unidade (2 un.) e mais R$ 10 no pedido → 100 - 10 - 10 = R$ 80
        JsonNode o = call(salon.token(), post("/api/shop/orders"), order(kit, 2, "Centro"), status().isCreated()).get(0);
        long itemId = o.at("/items/0/id").asLong();
        String path = "/api/representative/shop/orders/" + o.get("id").asLong() + "/discount";
        JsonNode d = call(rep.token(), put(path), Map.of("items", List.of(Map.of("itemId", itemId, "unitDiscountCents", 500)),
                "orderDiscountCents", 1000), status().isOk());
        assertThat(d.get("totalCents").asLong()).isEqualTo(8000);
        assertThat(d.get("discountCents").asLong()).isEqualTo(2000);
        assertThat(d.get("balanceCents").asLong()).isEqualTo(8000);
        call(rep.token(), put(path), Map.of("items", List.of(Map.of("itemId", itemId, "unitDiscountCents", 6000)), "orderDiscountCents", 0),
                status().isUnprocessableEntity());
        // tirar o desconto volta ao valor cheio; não pode ficar abaixo do que já foi pago
        assertThat(call(rep.token(), put(path), Map.of("items", List.of(), "orderDiscountCents", 0), status().isOk())
                .get("totalCents").asLong()).isEqualTo(10000);
        call(rep.token(), post("/api/representative/shop/orders/" + o.get("id").asLong() + "/payments"), Map.of("amountCents", 9500, "method", "Pix"),
                status().isCreated());
        call(rep.token(), put(path), Map.of("items", List.of(), "orderDiscountCents", 1000), status().isUnprocessableEntity());

        // última compra: quem nunca comprou aparece primeiro
        JsonNode customers = call(rep.token(), get("/api/representative/shop/customers"), null, status().isOk());
        assertThat(customers).hasSize(2);
        assertThat(customers.get(0).get("lastOrderAt").isNull()).isTrue();
        assertThat(customers.get(1).get("daysSince").asLong()).isZero();
        assertThat(customers.get(1).get("orders90").asInt()).isEqualTo(1);

        // aviso de promoção: só com promoção no produto; vai para o sino dos salões, uma vez por dia
        String announce = "/api/representative/shop/products/" + kit + "/announce";
        call(rep.token(), post(announce), null, status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/products/" + kit), Map.of("name", "Kit Liso", "costCents", 5000, "suggestedCents", 8000,
                "promoCents", 4000, "promoUntil", LocalDate.now().plusDays(5).toString(), "active", true), status().isOk());
        assertThat(call(rep.token(), post(announce), null, status().isOk()).get("salons").asInt()).isEqualTo(2);
        call(rep.token(), post(announce), null, status().isUnprocessableEntity());
        assertThat(call(quiet.token(), get("/api/notifications"), null, status().isOk()).toString()).contains("Promoção de Bia: Kit Liso");

        // a cabeleireira avisa as clientes: só produto da vitrine, uma vez por dia
        String toCustomers = "/api/shop/products/" + kit + "/announce-customers";
        call(salon.token(), post(toCustomers), null, status().isNotFound());
        call(salon.token(), put("/api/shop/products/" + kit + "/showcase"), Map.of("on", true), status().isNoContent());
        call(salon.token(), post(toCustomers), null, status().isOk());
        call(salon.token(), post(toCustomers), null, status().isUnprocessableEntity());
    }

    @Test
    void referralLinkVisitsAndHomeMetrics() throws Exception {
        Rep rep = representative("Vera Vendas");
        String visit = "/api/public/referral/" + rep.code() + "/visit";
        // a mesma pessoa no mesmo dia conta uma vez; outra pessoa conta de novo; código errado é ignorado
        mvc.perform(post(visit).header("User-Agent", "celular-A")).andExpect(status().isNoContent());
        mvc.perform(post(visit).header("User-Agent", "celular-A")).andExpect(status().isNoContent());
        mvc.perform(post(visit).header("User-Agent", "celular-B")).andExpect(status().isNoContent());
        mvc.perform(post("/api/public/referral/NAOEXISTE/visit")).andExpect(status().isNoContent());
        salon(rep.code());

        JsonNode m = call(rep.token(), get("/api/representative/metrics"), null, status().isOk());
        assertThat(m.get("visits30").asLong()).isEqualTo(2);
        assertThat(m.get("visitsByDay")).hasSize(14);
        assertThat(m.at("/visitsByDay/13").asLong()).isEqualTo(2);
        assertThat(m.get("signups30").asLong()).isEqualTo(1);
        assertThat(m.get("paying").asLong()).isZero();
        assertThat(m.get("commissionCents").asInt()).isEqualTo(1500);
    }

    @Test
    void autoShowcaseAndDeliveryChosenBySalonWithinVendorOptions() throws Exception {
        Rep rep = representative("Lu Vendas");
        Salon salon = salon(rep.code());
        String base = "/api/public/salons/" + salon.slug();
        // produto "na hora para as clientes": aparece na vitrine sem o salão marcar; o salão pode tirar
        long serum = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Sérum Auto", "costCents", 3000,
                "suggestedCents", 5000, "active", true, "autoShowcase", true), status().isCreated()).get("id").asLong();
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk()).toString()).contains("Sérum Auto");
        assertThat(call(salon.token(), get("/api/shop/catalog"), null, status().isOk()).at("/vendors/0/products/0/showcase").asBoolean()).isTrue();
        call(salon.token(), put("/api/shop/products/" + serum + "/showcase"), Map.of("on", false), status().isNoContent());
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk())).isEmpty();
        call(salon.token(), put("/api/shop/products/" + serum + "/showcase"), Map.of("on", true), status().isNoContent());

        // produto "só para o salão": não vai para as clientes, nem automático nem marcado pelo salão
        long pro = call(rep.token(), post("/api/representative/shop/products"), Map.of("name", "Descolorante Pro", "costCents", 2000,
                "suggestedCents", 3000, "active", true, "autoShowcase", true, "customerAllowed", false), status().isCreated()).get("id").asLong();
        call(salon.token(), put("/api/shop/products/" + pro + "/showcase"), Map.of("on", true), status().isUnprocessableEntity());
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk()).toString()).doesNotContain("Descolorante Pro");
        assertThat(call(salon.token(), get("/api/shop/catalog"), null, status().isOk()).toString()).contains("Descolorante Pro");

        // o salão escolhe receber e repassar: a venda já nasce "no salão" e a cliente retira lá (sem bairro)
        long repId = call(salon.token(), get("/api/shop/catalog"), null, status().isOk()).at("/vendors/0/id").asLong();
        call(salon.token(), put("/api/shop/vendors/" + repId + "/delivery"), Map.of("delivery", "SALON"), status().isOk());
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk()).at("/0/delivery").asText()).isEqualTo("SALON");
        long id = call(null, post(base + "/shop-orders"), Map.of("items", List.of(Map.of("productId", serum, "quantity", 1)),
                "name", "Ana", "phone", "11977776666"), status().isCreated()).at("/ids/0").asLong();
        JsonNode order = call(rep.token(), get("/api/representative/shop/orders"), null, status().isOk()).get(0);
        assertThat(order.get("id").asLong()).isEqualTo(id);
        assertThat(order.get("delivery").asText()).isEqualTo("SALON");

        // o representante só aceita entregar direto: a escolha do salão deixa de valer e o salão não consegue escolher "no salão"
        call(rep.token(), put("/api/representative/shop/settings"), Map.of("deliveryOptions", "DIRECT"), status().isOk());
        assertThat(call(null, get(base + "/shop-products"), null, status().isOk()).at("/0/delivery").asText()).isEqualTo("DIRECT");
        call(salon.token(), put("/api/shop/vendors/" + repId + "/delivery"), Map.of("delivery", "SALON"), status().isUnprocessableEntity());
        call(rep.token(), put("/api/representative/shop/orders/" + id + "/delivery"), Map.of("delivery", "SALON"), status().isUnprocessableEntity());
        // entrega direta pede o bairro
        call(null, post(base + "/shop-orders"), Map.of("items", List.of(Map.of("productId", serum, "quantity", 1)),
                "name", "Ana", "phone", "11977776666"), status().isUnprocessableEntity());
    }

    private Map<String, Object> order(long productId, int qty, String neighborhood) {
        return Map.of("items", List.of(Map.of("productId", productId, "quantity", qty)), "contactName", "Dona Rita", "neighborhood", neighborhood);
    }

    private Rep representative(String name) throws Exception {
        JsonNode res = call(null, post("/api/auth/register-representative"), Map.of("name", name, "email", "rep-" + UUID.randomUUID() + "@teste.com",
                "password", "123456"), status().isCreated());
        String token = res.get("token").asText();
        return new Rep(token, call(token, get("/api/representative/me"), null, status().isOk()).get("code").asText());
    }

    private Salon salon(String code) throws Exception {
        String slug = "salao-" + UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> body = new java.util.HashMap<>(Map.of("salonName", "Salão " + slug, "slug", slug, "ownerName", "Dona",
                "email", slug + "@teste.com", "password", "123456"));
        if (code != null) {
            body.put("referralCode", code);
        }
        return new Salon(call(null, post("/api/auth/register"), body, status().isCreated()).get("token").asText(), slug);
    }

    private JsonNode call(String token, MockHttpServletRequestBuilder req, Object body, ResultMatcher expected) throws Exception {
        if (token != null) {
            req.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        }
        String content = mvc.perform(req).andExpect(expected).andReturn().getResponse().getContentAsString();
        return content.isEmpty() ? null : json.readTree(content);
    }
}
