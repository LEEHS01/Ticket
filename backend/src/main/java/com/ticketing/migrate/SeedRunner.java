package com.ticketing.migrate;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import com.ticketing.TicketingApplication;

/** migrate 모드: Flyway(컨텍스트 기동 중 자동 실행)가 끝난 뒤 시드를 넣는다. 끝나면 main이 프로세스를 종료한다. */
@Component
@Profile(TicketingApplication.MIGRATE_PROFILE)
public class SeedRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SeedRunner.class);
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final Seeder seeder;
    private final Clock clock;
    private final String baseDate;

    public SeedRunner(Seeder seeder, Clock clock, @Value("${app.seed.base-date:}") String baseDate) {
        this.seeder = seeder;
        this.clock = clock;
        this.baseDate = baseDate;
    }

    @Override
    public void run(ApplicationArguments args) {
        Instant now = seedNow(baseDate, clock);
        log.info("시드 기준일: {} ({})", now.atZone(KST).toLocalDate(),
                baseDate == null || baseDate.isBlank() ? "실행한 날" : "SEED_BASE_DATE로 고정");
        Seeder.Result result = seeder.seed(now);
        log.info("마이그레이션·시드 완료: 공연 {}개·회차 {}개 upsert, 새 좌석 {}석, 새 시드 예매 {}건, 배너 {}개·공지 {}건 upsert, 시연 계정 {}",
                result.shows(), result.performances(), result.newSeats(), result.newSeedReservations(),
                result.banners(), result.notices(),
                result.demoAccount() ? "생성·갱신" : "건너뜀(SEED_DEMO_EMAIL·SEED_DEMO_PASSWORD 없음)");
    }

    /**
     * 시드가 "오늘"로 삼을 시각. 공연 날짜는 이 날짜 기준 상대 날짜로 계산된다.
     * SEED_BASE_DATE가 비어 있으면 실행한 시각이고, 있으면 그 날짜의 정오(KST)다.
     * 기준일을 고정하면 migrate를 언제 몇 번 돌려도 같은 날짜가 나온다(DR 테스트처럼 여러 날에 걸쳐 조건을 맞춰야 할 때).
     */
    static Instant seedNow(String baseDate, Clock clock) {
        if (baseDate == null || baseDate.isBlank()) {
            return clock.instant();
        }
        try {
            return LocalDate.parse(baseDate.trim()).atTime(LocalTime.NOON).atZone(KST).toInstant();
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("SEED_BASE_DATE는 2026-12-19 같은 날짜여야 합니다: " + baseDate, e);
        }
    }
}
