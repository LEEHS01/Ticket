package com.ticketing.health;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** GET /api/version: 버전·커밋·사이트 이름. 값이 비어 있으면 기본값(dev, dev, local). */
class HealthControllerTest {

    @Test
    void versionReturnsBuildAndSiteInfo() {
        HealthController c = new HealthController(null, "3.1", "a1b2c3d", "aws-seoul");

        assertThat(c.version())
                .containsEntry("version", "3.1")
                .containsEntry("commit", "a1b2c3d")
                .containsEntry("site", "aws-seoul")
                .hasSize(3);
    }

    @Test
    void blankValuesFallBackToDefaults() {
        HealthController c = new HealthController(null, "", " ", null);

        assertThat(c.version())
                .containsEntry("version", "dev")
                .containsEntry("commit", "dev")
                .containsEntry("site", "local");
    }
}
