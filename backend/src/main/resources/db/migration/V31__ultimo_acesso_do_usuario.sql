-- Última vez que o usuário (dono, equipe ou representante) usou o painel ou o app.
ALTER TABLE app_user ADD COLUMN last_seen_at TIMESTAMP;
