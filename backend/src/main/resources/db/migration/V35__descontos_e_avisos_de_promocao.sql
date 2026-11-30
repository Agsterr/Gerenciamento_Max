-- Descontos dados pelo representante: por unidade em cada item e no total do pedido.
ALTER TABLE shop_order_item ADD COLUMN discount_cents INT NOT NULL DEFAULT 0;
ALTER TABLE shop_order ADD COLUMN discount_cents BIGINT NOT NULL DEFAULT 0;
-- Avisos de promoção: quando o representante avisou os salões e quando o salão avisou as clientes de cada produto.
CREATE TABLE shop_promo_notice (
    id          BIGSERIAL PRIMARY KEY,
    product_id  BIGINT      NOT NULL REFERENCES shop_product (id) ON DELETE CASCADE,
    salon_id    BIGINT      REFERENCES salon (id) ON DELETE CASCADE,
    audience    VARCHAR(10) NOT NULL CHECK (audience IN ('SALONS', 'CUSTOMERS')),
    created_at  TIMESTAMP   NOT NULL DEFAULT now()
);
CREATE INDEX ix_shop_promo_notice_product ON shop_promo_notice (product_id, audience, created_at);
