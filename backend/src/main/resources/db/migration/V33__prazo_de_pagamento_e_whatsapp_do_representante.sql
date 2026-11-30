-- Prazo de pagamento de cada pedido, definido pelo representante (ex.: 20, 30 ou 60 dias; não é fixo).
ALTER TABLE shop_order ADD COLUMN due_date DATE;
-- WhatsApp do representante, para o salão falar com ele pelo acerto.
ALTER TABLE representative ADD COLUMN phone VARCHAR(30);
