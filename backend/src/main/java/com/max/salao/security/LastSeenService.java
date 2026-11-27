package com.max.salao.security;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Anota o último uso de cada usuário (painel ou app). O app mantém a sessão aberta por dias, então a hora do login
 * não serve: vale a requisição autenticada. Grava no máximo uma vez a cada {@link #INTERVAL} por usuário.
 */
@Service
public class LastSeenService {

    private static final Duration INTERVAL = Duration.ofMinutes(5);
    private static final int MAX_ENTRIES = 5_000;

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final Map<Long, LocalDateTime> written = new ConcurrentHashMap<>();

    public LastSeenService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public void touch(Long userId) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime last = written.get(userId);
        if (last != null && now.isBefore(last.plus(INTERVAL))) {
            return;
        }
        if (written.size() >= MAX_ENTRIES) {
            written.clear();
        }
        written.put(userId, now);
        jdbc.update("UPDATE app_user SET last_seen_at = ? WHERE id = ?", Timestamp.valueOf(now), userId);
    }
}
