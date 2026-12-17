package com.ticketing.migrate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

/** SEED_BASE_DATE: 시드 기준일을 고정한다. 비어 있으면 실행한 시각 그대로다. */
class SeedBaseDateTest {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-20T03:00:00Z"), ZoneOffset.UTC);

    @Test
    void 비어_있으면_실행한_시각을_쓴다() {
        assertThat(SeedRunner.seedNow("", CLOCK)).isEqualTo(CLOCK.instant());
        assertThat(SeedRunner.seedNow("  ", CLOCK)).isEqualTo(CLOCK.instant());
        assertThat(SeedRunner.seedNow(null, CLOCK)).isEqualTo(CLOCK.instant());
    }

    @Test
    void 날짜를_주면_실행한_날과_상관없이_그_날짜의_정오다() {
        Instant now = SeedRunner.seedNow("2026-12-19", CLOCK);
        assertThat(now.atZone(KST).toLocalDate()).hasToString("2026-12-19");
        assertThat(now.atZone(KST).getHour()).isEqualTo(12);
        Clock later = Clock.fixed(Instant.parse("2026-12-27T15:00:00Z"), ZoneOffset.UTC);
        assertThat(SeedRunner.seedNow(" 2026-12-19 ", later)).isEqualTo(now);
    }

    @Test
    void 날짜_형식이_아니면_어떤_값이_잘못됐는지_알려_준다() {
        assertThatThrownBy(() -> SeedRunner.seedNow("12/19", CLOCK))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("SEED_BASE_DATE").hasMessageContaining("12/19");
    }
}
