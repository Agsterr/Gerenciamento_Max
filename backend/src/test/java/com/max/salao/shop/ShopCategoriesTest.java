package com.max.salao.shop;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class ShopCategoriesTest {

    @Test
    void sameCategoryWrittenDifferentlyBecomesOne() {
        assertThat(ShopCategories.canonical("  cabelo ", List.of())).isEqualTo("Cabelo");
        assertThat(ShopCategories.canonical("COLORACAO", List.of())).isEqualTo("Coloração");
        assertThat(ShopCategories.canonical("kits  promocionais", List.of("Kits promocionais"))).isEqualTo("Kits promocionais");
        assertThat(ShopCategories.canonical("perfumes", List.of())).isEqualTo("Perfumes");
        assertThat(ShopCategories.canonical("  ", List.of())).isNull();
        assertThat(ShopCategories.canonical(null, List.of())).isNull();
    }
}
