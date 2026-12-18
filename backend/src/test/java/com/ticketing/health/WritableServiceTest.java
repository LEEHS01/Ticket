package com.ticketing.health;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

import com.ticketing.health.WritableService.State;

/** /api/health/writable 판단: read_only=0 만 WRITABLE, 그 밖(읽기 전용, 오류, 시간 초과)은 모두 503이 되는 상태. */
class WritableServiceTest {

    private static final Duration SHORT = Duration.ofMillis(200);

    @Test
    void readOnlyOffIsWritable() {
        assertThat(new WritableService(() -> false, SHORT).check()).isEqualTo(State.WRITABLE);
    }

    @Test
    void readOnlyOnIsReadOnly() {
        assertThat(new WritableService(() -> true, SHORT).check()).isEqualTo(State.READ_ONLY);
    }

    @Test
    void queryFailureIsUnreachable() {
        WritableService service = new WritableService(() -> {
            throw new IllegalStateException("connection refused");
        }, SHORT);

        assertThat(service.check()).isEqualTo(State.UNREACHABLE);
    }

    @Test
    void slowDbIsCutOffAtTheLimit() throws Exception {
        CountDownLatch release = new CountDownLatch(1);
        WritableService service = new WritableService(() -> {
            release.await(10, TimeUnit.SECONDS);
            return false;
        }, SHORT);

        long start = System.nanoTime();
        State state = service.check();
        long ms = (System.nanoTime() - start) / 1_000_000;
        release.countDown();

        assertThat(state).isEqualTo(State.UNREACHABLE);
        assertThat(ms).isLessThan(2_000);
    }

    @Test
    void stuckChecksDoNotPileUp() throws Exception {
        CountDownLatch release = new CountDownLatch(1);
        WritableService service = new WritableService(() -> {
            // 인터럽트를 무시하는 멈춘 DB 호출을 흉내 낸다
            while (release.getCount() > 0) {
                try {
                    release.await(10, TimeUnit.SECONDS);
                } catch (InterruptedException ignored) {
                }
            }
            return false;
        }, SHORT);

        service.check();
        service.check();
        long start = System.nanoTime();
        State third = service.check();
        long ms = (System.nanoTime() - start) / 1_000_000;
        release.countDown();

        assertThat(third).isEqualTo(State.UNREACHABLE);
        assertThat(ms).isLessThan(100);
    }

    @Test
    void recoversAfterFailure() {
        boolean[] down = { true };
        WritableService service = new WritableService(() -> {
            if (down[0]) {
                throw new IllegalStateException("down");
            }
            return false;
        }, SHORT);

        assertThat(service.check()).isEqualTo(State.UNREACHABLE);
        down[0] = false;
        assertThat(service.check()).isEqualTo(State.WRITABLE);
    }
}
