package com.max.salao.shared;

/** Regra de negócio violada (ex.: horário ocupado). Vira HTTP 422. */
public class BusinessException extends RuntimeException {

    /** Código para o app tratar o caso (vai no campo {@code code} da resposta); nulo na maioria dos erros. */
    private final String code;

    public BusinessException(String message) {
        this(message, null);
    }

    public BusinessException(String message, String code) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
