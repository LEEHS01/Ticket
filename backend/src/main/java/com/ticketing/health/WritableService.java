package com.ticketing.health;

import java.time.Duration;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicReference;

import javax.sql.DataSource;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * GET /api/health/writable 판단: 이 사이트의 DB가 지금 쓰기를 받는가.
 * DNS 장애 조치(Route 53 상태 확인)용이다. AWS와 Azure가 같은 이미지를 쓰므로 양쪽을 같은 기준으로 판정한다.
 * - DB에 연결되고 @@global.read_only = 0 이면 WRITABLE
 * - 연결은 되지만 read_only = 1 이면 READ_ONLY (승격 전의 대기 사이트, 복귀 점검 중인 사이트)
 * - 2초 안에 답을 못 얻으면 UNREACHABLE
 * /readyz와 일부러 나눴다. 대기 사이트의 파드는 read_only여도 준비 상태로 떠 있어야 하므로
 * 이 판단을 쿠버네티스 프로브에 걸면 안 된다.
 */
@Service
public class WritableService {

    public enum State {
        WRITABLE, READ_ONLY, UNREACHABLE
    }

    static final Duration LIMIT = Duration.ofSeconds(2);

    private static final Logger log = LoggerFactory.getLogger(WritableService.class);

    private final Callable<Boolean> readOnlyQuery;
    private final Duration limit;
    private final AtomicReference<State> last = new AtomicReference<>();

    /**
     * 확인 전용 스레드 최대 2개, 대기열 없음. 커넥션 풀 대기(최대 3초)까지 포함해 2초로 끊으려면 다른 스레드에서 돌려야 한다.
     * DB가 멈춰 두 스레드가 모두 묶여 있으면 새 확인은 기다리지 않고 바로 UNREACHABLE이 된다(확인 요청이 쌓이지 않는다).
     */
    private final ExecutorService executor = new ThreadPoolExecutor(0, 2, 30, TimeUnit.SECONDS,
            new SynchronousQueue<>(), r -> {
                Thread t = new Thread(r, "health-writable");
                t.setDaemon(true);
                return t;
            });

    @Autowired
    public WritableService(DataSource dataSource) {
        this(globalReadOnly(dataSource), LIMIT);
    }

    WritableService(Callable<Boolean> readOnlyQuery, Duration limit) {
        this.readOnlyQuery = readOnlyQuery;
        this.limit = limit;
    }

    private static Callable<Boolean> globalReadOnly(DataSource dataSource) {
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.setQueryTimeout((int) LIMIT.toSeconds());
        return () -> {
            Integer readOnly = jdbc.queryForObject("SELECT @@global.read_only", Integer.class);
            return readOnly == null || readOnly != 0;
        };
    }

    public State check() {
        State state = query();
        State previous = last.getAndSet(state);
        if (previous != state) {
            if (state == State.WRITABLE) {
                log.info("DB 쓰기 가능 확인: 정상(read_only=0)");
            } else {
                log.warn("DB 쓰기 가능 확인: {} (/api/health/writable 은 503)", state);
            }
        }
        return state;
    }

    private State query() {
        Future<Boolean> future;
        try {
            future = executor.submit(readOnlyQuery);
        } catch (RejectedExecutionException e) {
            return State.UNREACHABLE;
        }
        try {
            return future.get(limit.toMillis(), TimeUnit.MILLISECONDS) ? State.READ_ONLY : State.WRITABLE;
        } catch (TimeoutException e) {
            future.cancel(true);
            return State.UNREACHABLE;
        } catch (ExecutionException e) {
            return State.UNREACHABLE;
        } catch (InterruptedException e) {
            future.cancel(true);
            Thread.currentThread().interrupt();
            return State.UNREACHABLE;
        }
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }
}
