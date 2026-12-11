package com.ticketing.health;

import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** K8s 프로브용. liveness=/healthz(프로세스 생존만), readiness=/readyz(MySQL 확인, Redis는 참고 항목). /api/version은 배포된 이미지 버전·커밋과 응답한 사이트 확인용. */
@RestController
public class HealthController {

    private final ReadinessService readiness;
    private final Map<String, String> versionInfo;

    public HealthController(ReadinessService readiness,
            @Value("${APP_VERSION:dev}") String version,
            @Value("${APP_COMMIT:dev}") String commit,
            @Value("${SITE_NAME:local}") String site) {
        this.readiness = readiness;
        this.versionInfo = Map.of(
                "version", orDefault(version, "dev"),
                "commit", orDefault(commit, "dev"),
                "site", orDefault(site, "local"));
    }

    /** 환경 변수가 빈 문자열로 들어와도(compose의 ${VAR:-} 등) 기본값을 쓴다. */
    private static String orDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    /**
     * 이미지를 빌드할 때 넣은 버전(APP_VERSION)·커밋(APP_COMMIT)과, 실행할 때 주는 사이트 이름(SITE_NAME: aws-seoul, azure-koreacentral 등).
     * 롤링 업데이트 중 어느 버전이, 멀티클라우드에서 어느 쪽이 응답하는지 확인한다. 화면 하단의 버전 표시가 이 값을 보여 준다.
     */
    @GetMapping("/api/version")
    public Map<String, String> version() {
        return versionInfo;
    }

    @GetMapping("/healthz")
    public Map<String, String> healthz() {
        return Map.of("status", "ok");
    }

    /**
     * 준비 여부는 MySQL 기준(200 ready / 503 unavailable). next: "redis"(up|down)는 참고용 항목이고 판단에 쓰지 않는다.
     */
    @GetMapping("/readyz")
    public ResponseEntity<Map<String, String>> readyz() {
        ReadinessService.Readiness r = readiness.check();
        String redis = r.redisUp() ? "up" : "down";
        if (r.ready()) {
            return ResponseEntity.ok(Map.of("status", "ready", "redis", redis));
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("status", "unavailable", "redis", redis));
    }
}
