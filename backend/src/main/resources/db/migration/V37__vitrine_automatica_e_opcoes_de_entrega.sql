-- Produto que aparece na hora na vitrine das clientes de todos os salões do representante (o salão pode tirar).
ALTER TABLE shop_product ADD COLUMN auto_showcase BOOLEAN NOT NULL DEFAULT FALSE;
-- Escolha do salão na vitrine: visible = false tira um produto automático da vitrine dele.
ALTER TABLE shop_showcase ADD COLUMN visible BOOLEAN NOT NULL DEFAULT TRUE;
-- Opções de entrega que o representante aceita nas vendas às clientes dos salões: BOTH, DIRECT ou SALON.
ALTER TABLE representative ADD COLUMN delivery_options VARCHAR(10) NOT NULL DEFAULT 'BOTH';
ALTER TABLE representative ADD CONSTRAINT ck_representative_delivery_options CHECK (delivery_options IN ('BOTH', 'DIRECT', 'SALON'));
-- Escolha do salão para cada vendedor: DIRECT (o vendedor entrega à cliente) ou SALON (o salão recebe e repassa).
CREATE TABLE shop_salon_delivery (
    salon_id          BIGINT      NOT NULL REFERENCES salon (id) ON DELETE CASCADE,
    representative_id BIGINT      NOT NULL REFERENCES representative (id) ON DELETE CASCADE,
    delivery          VARCHAR(10) NOT NULL CHECK (delivery IN ('DIRECT', 'SALON')),
    PRIMARY KEY (salon_id, representative_id)
);
