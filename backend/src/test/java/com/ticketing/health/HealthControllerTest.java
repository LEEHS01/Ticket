package com.ticketing.health;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** GET /api/version: 버전·커밋·사이트 이름. 값이 비어 있으면 기본값(dev, dev, local). GET /api/health/writable: 상태 코드와 본문. */
class HealthControllerTest {

    @Test
    void versionReturnsBuildAndSiteInfo() {
        HealthController c = new HealthController(null, null, "3.1", "a1b2c3d", "aws-seoul");

        assertThat(c.version())
                .containsEntry("version", "3.1")
                .containsEntry("commit", "a1b2c3d")
                .containsEntry("site", "aws-seoul")
                .hasSize(3);
    }

    @Test
    void blankValuesFallBackToDefaults() {
        HealthController c = new HealthController(null, null, "", " ", null);

        assertThat(c.version())
                .containsEntry("version", "dev")
                .containsEntry("commit", "dev")
                .containsEntry("site", "local");
    }

    @Test
    void writableIs200OnlyWhenDbAcceptsWrites() {
        assertThat(writableResponse(() -> false).getStatusCode().value()).isEqualTo(200);
        assertThat(writableResponse(() -> false).getBody()).containsEntry("status", "writable");
    }

    @Test
    void writableIs503WhenReadOnlyOrDbFails() {
        assertThat(writableResponse(() -> true).getStatusCode().value()).isEqualTo(503);
        assertThat(writableResponse(() -> true).getBody()).containsEntry("status", "read_only");

        var failed = writableResponse(() -> {
            throw new IllegalStateException("db down");
        });
        assertThat(failed.getStatusCode().value()).isEqualTo(503);
        assertThat(failed.getBody()).containsEntry("status", "unavailable");
        assertThat(failed.getHeaders().getCacheControl()).isEqualTo("no-store");
    }

    private static org.springframework.http.ResponseEntity<java.util.Map<String, String>> writableResponse(
            java.util.concurrent.Callable<Boolean> readOnlyQuery) {
        WritableService service = new WritableService(readOnlyQuery, java.time.Duration.ofSeconds(2));
        return new HealthController(null, service, "3.1", "a1b2c3d", "aws-seoul").writable();
    }
}
