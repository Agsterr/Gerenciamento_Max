-- Prazo de entrega do produto em dias (0 = entrega no dia; nulo = a combinar) e a data prevista de entrega do pedido,
-- calculada pelos produtos e ajustável pelo representante.
ALTER TABLE shop_product ADD COLUMN delivery_days INT;
ALTER TABLE shop_product ADD CONSTRAINT ck_shop_product_delivery_days CHECK (delivery_days IS NULL OR delivery_days BETWEEN 0 AND 90);
ALTER TABLE shop_order ADD COLUMN delivery_date DATE;
