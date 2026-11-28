package com.max.salao.shop;

import java.text.Normalizer;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * Categorias da loja: uma lista fixa para escolher e as que o representante criou.
 * "cabelo", "Cabelo " e "CABELO" viram a mesma categoria, para a vitrine não ficar com repetidas.
 */
public final class ShopCategories {

    /** Mesma lista do site (frontend/src/lib/format.ts, SHOP_CATEGORIES). */
    public static final List<String> DEFAULTS = List.of(
            "Cabelo", "Coloração", "Tratamento capilar", "Finalização", "Unhas", "Maquiagem", "Sobrancelha e cílios",
            "Barba", "Estética e pele", "Descartáveis", "Acessórios",
            "Secadores", "Chapinhas e babyliss", "Máquinas de corte", "Mobiliário", "Outros equipamentos");

    private ShopCategories() {
    }

    /** Chave de comparação: sem acento, minúscula e com espaços únicos. */
    static String key(String s) {
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return n.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    /**
     * Grafia oficial: a da lista fixa ou a que o representante já usa; nova categoria ganha a primeira letra maiúscula.
     * Vazio devolve nulo.
     */
    public static String canonical(String typed, Collection<String> existing) {
        if (typed == null || typed.isBlank()) {
            return null;
        }
        String k = key(typed);
        for (String d : DEFAULTS) {
            if (key(d).equals(k)) {
                return d;
            }
        }
        for (String e : existing) {
            if (e != null && key(e).equals(k)) {
                return e;
            }
        }
        String clean = typed.trim().replaceAll("\\s+", " ");
        return clean.substring(0, 1).toUpperCase(new Locale("pt", "BR")) + clean.substring(1);
    }
}
