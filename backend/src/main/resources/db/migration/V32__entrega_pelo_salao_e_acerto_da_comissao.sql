-- Pedido de cliente do salão (vitrine): o representante entrega direto à cliente (DIRECT) ou deixa no salão (SALON).
-- DIRECT: a cliente paga o representante, que acerta a comissão do salão em dinheiro (CASH) ou abatendo do que o salão
-- deve (DISCOUNT). SALON: a cabeleireira cobra a cliente, fica com a comissão (RETAINED) e repassa só o valor do representante.
ALTER TABLE shop_order ADD COLUMN delivery VARCHAR(10) NOT NULL DEFAULT 'DIRECT';
ALTER TABLE shop_order ADD CONSTRAINT ck_shop_order_delivery CHECK (delivery IN ('DIRECT', 'SALON'));
ALTER TABLE shop_order ADD COLUMN commission_method VARCHAR(10);
ALTER TABLE shop_order ADD CONSTRAINT ck_shop_order_commission_method CHECK (commission_method IN ('CASH', 'DISCOUNT', 'RETAINED'));
UPDATE shop_order SET commission_method = 'CASH' WHERE commission_settled = TRUE;
