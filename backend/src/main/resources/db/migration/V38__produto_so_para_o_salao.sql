-- O representante pode deixar um produto só para uso do salão: nunca aparece para as clientes finais.
ALTER TABLE shop_product ADD COLUMN customer_allowed BOOLEAN NOT NULL DEFAULT TRUE;
