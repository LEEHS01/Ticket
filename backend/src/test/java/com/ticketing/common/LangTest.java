package com.ticketing.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class LangTest {

    @Test
    void 헤더의_첫_지원_언어를_쓰고_지역_부분은_무시한다() {
        assertThat(Lang.parse("en")).isEqualTo(Lang.EN);
        assertThat(Lang.parse("ja-JP,ja;q=0.9,en;q=0.8")).isEqualTo(Lang.JA);
        assertThat(Lang.parse("zh-CN")).isEqualTo(Lang.ZH);
        assertThat(Lang.parse("ZH-hant-TW")).isEqualTo(Lang.ZH);
        assertThat(Lang.parse("fr-FR, en-US;q=0.5")).isEqualTo(Lang.EN);
        assertThat(Lang.parse("ko-KR,en;q=0.9")).isEqualTo(Lang.KO);
    }

    @Test
    void 헤더가_없거나_지원하지_않는_언어면_한국어() {
        assertThat(Lang.parse(null)).isEqualTo(Lang.KO);
        assertThat(Lang.parse("")).isEqualTo(Lang.KO);
        assertThat(Lang.parse("fr, de;q=0.8")).isEqualTo(Lang.KO);
        assertThat(Lang.parse("*")).isEqualTo(Lang.KO);
        assertThat(Lang.parse("x".repeat(201))).isEqualTo(Lang.KO);
    }

    @Test
    void 요청_밖에서는_한국어이고_번역_표의_값은_소문자() {
        assertThat(Lang.current()).isEqualTo(Lang.KO);
        assertThat(Lang.ZH.code()).isEqualTo("zh");
    }
}
