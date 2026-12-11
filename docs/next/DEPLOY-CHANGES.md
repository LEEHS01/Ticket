# 배포 구성에서 바뀌어야 할 것 (next)

`next`의 코드 변경에 맞춰 배포 구성에서 고쳐야 할 곳을 모았다. `k8s/`와 `infra/`는 이번에 고치지 않고 목록만 둔다(과제 제출본과 태그 `v3.0-improved`의 구성이 그대로 남아 있어야 하고, 클라우드에 다시 올릴 때 한꺼번에 고친다).

## 1. DB 계정 권한

세션을 MySQL에 두면서 앱 계정(`ticketing_app`)이 세션 행을 지울 수 있어야 한다(로그아웃, 만료 정리).
권한은 세션 테이블 두 개에만 준다. 예매·좌석·회원 테이블에는 DELETE를 열지 않는다.

MySQL은 아직 없는 테이블에 `GRANT DELETE`만 주면 거부한다(ERROR 1146). 테이블 단위 권한을 미리 주려면 `CREATE`를 함께 줘야 한다. `CREATE`는 그 이름의 테이블을 만드는 권한일 뿐 DROP·ALTER는 포함하지 않는다.

초기화 스크립트(migrate 전에 실행):

```sql
GRANT SELECT, INSERT, UPDATE ON ticketing.* TO 'ticketing_app'@'%';
GRANT DELETE, CREATE ON ticketing.SPRING_SESSION            TO 'ticketing_app'@'%';
GRANT DELETE, CREATE ON ticketing.SPRING_SESSION_ATTRIBUTES TO 'ticketing_app'@'%';
```

이미 migrate까지 끝난 DB(예: 만들어 둔 RDS):

```sql
GRANT DELETE ON ticketing.SPRING_SESSION            TO 'ticketing_app'@'%';
GRANT DELETE ON ticketing.SPRING_SESSION_ATTRIBUTES TO 'ticketing_app'@'%';
```

| 파일 | 고칠 곳 |
|---|---|
| `k8s/base/mysql-init.yaml` | 앱 계정 GRANT를 위 "초기화 스크립트" 내용으로 |
| `infra/eks/rds-init-users.sh` | 같은 내용. 이미 만들어진 RDS에는 아래쪽 SQL을 한 번 실행 |
| `backend/docker/mysql-init/01-init.sh`, `local/init-db.sh` | 반영됨(커밋 1970aea) |

권한이 없으면 로그아웃과 만료 세션 삭제가 권한 오류로 실패한다.
백엔드 세션이 새 DB로 확인했다: 초기화 → migrate → 가입·로그아웃·만료 정리에 권한 오류가 없고, 앱 계정의 예매·좌석·회원 테이블 DELETE와 세션 테이블 DROP·ALTER는 거부된다.

## 2. 준비 상태 확인(readiness)

`/readyz`는 MySQL만 기준으로 판단한다. Redis가 죽어도 200을 주고 본문에 `redis: "down"`을 담는다.

| 파일 | 고칠 곳 |
|---|---|
| `k8s/base/backend-deployment.yaml` | readinessProbe 설명 주석("MySQL과 Redis") 수정. 설정값은 그대로 |
| 모니터링(나중) | Redis 장애는 readiness로 드러나지 않으므로 `/readyz` 본문이나 로그로 따로 감시해야 한다 |

## 3. 설명 주석

| 파일 | 고칠 곳 |
|---|---|
| `k8s/base/backend-deployment.yaml` | "세션이 Redis" → MySQL, "SELECT, INSERT, UPDATE만" → 세션 테이블 DELETE 포함 |
| `k8s/base/redis-deployment.yaml` | Redis의 역할에서 "로그인 세션" 삭제 |

## 4. 환경변수

| 이름 | 기본값 | 설명 | 넣을 곳 |
|---|---|---|---|
| `REDIS_TIMEOUT_MS` | 500 | Redis 명령·연결 시간 초과 | 선택. `k8s/base/config.yaml` |
| `SESSION_TOUCH_SECONDS` | 60 | 세션 마지막 접근 시각 갱신 간격 | 선택 |
| `SESSION_CLEANUP_SECONDS` | 300 | 만료 세션 정리 간격 | 선택 |
| `SITE_NAME` | local | 이 백엔드가 어느 사이트인지(예: `aws-seoul`, `azure-koreacentral`). `GET /api/version`과 화면 하단에 나온다 | 선택. `k8s/base/config.yaml`(클러스터별 overlay에서 덮어쓴다), compose의 backend |

이미지 빌드 인자(실행 환경 변수가 아니다. 주지 않아도 빌드된다):

| 이름 | 이미지 | 기본값 | 설명 |
|---|---|---|---|
| `APP_VERSION` | 백엔드, 프론트 | dev | 버전. 원래 있던 인자 |
| `APP_COMMIT` | 백엔드, 프론트 | dev | git 커밋 짧은 해시. `git rev-parse --short HEAD` |
| `BUILD_TIME` | 프론트 | 빌드한 시각 | 빌드 시각(ISO 8601, UTC). `date -u +%Y-%m-%dT%H:%M:%SZ` |

없어진 환경변수는 없다. `REDIS_*`는 그대로 필요하다.

## 5. compose

backend의 `depends_on: redis`는 기동 순서만 정하고, 실행 중 Redis 장애는 애플리케이션이 견딘다.

(2026-12-11) 버전 표시용으로 빌드 인자 `APP_COMMIT`(백엔드·프론트), `BUILD_TIME`(프론트)과 backend 환경 변수 `SITE_NAME`을 더했다. 모두 기본값이 있어 주지 않아도 그대로 뜬다.

```bash
export APP_VERSION=v2 APP_COMMIT=$(git rev-parse --short HEAD) BUILD_TIME=$(date -u +%Y-%m-%dT%H:%M:%SZ) SITE_NAME=local
docker compose up -d --build
```

## 5-1. 화면 하단의 버전 표시 (2026-12-11)

모든 화면의 맨 아래에 두 줄이 나온다. 무중단 교체와 사이트 전환을 화면으로 확인하는 용도다.

```
화면 v2 · a1b2c3d · 빌드 2026.12.11 14:02      ← 프론트 이미지에 빌드할 때 들어간 값(새로 고쳐야 바뀐다)
서버 v2 · a1b2c3d · 사이트 aws-seoul            ← GET /api/version. 화면을 옮길 때와 30초마다 다시 묻는다
```

- 클러스터마다 `SITE_NAME`을 다르게 준다. 예: overlay의 ConfigMap 패치

  ```yaml
  # k8s/overlays/<클러스터>/kustomization.yaml
  patches:
  - target: { kind: ConfigMap, name: ticketing-config }
    patch: |-
      - op: replace
        path: /data/SITE_NAME
        value: aws-seoul
  ```

- "서버" 줄은 그 요청을 받은 백엔드 Pod 하나의 값이다. 교체 중에는 요청마다 옛 버전과 새 버전이 번갈아 나올 수 있다.
- "화면" 줄은 정적 파일에 들어 있는 값이라 프론트가 어느 사이트에서 왔는지는 알려 주지 않는다. 사이트 구분은 "서버" 줄로 한다.
- 백엔드 호출이 실패하면 화면은 그대로 뜨고 "서버" 줄만 "알 수 없음"으로 나온다.

## 5-2. 번역 표 (V6, 2026-12-11)

- 새 마이그레이션 `V6__content_translations.sql`이 표 세 개를 만든다: `show_translations`, `banner_translations`, `notice_translations`. 기존 표의 열은 바꾸지 않는다.
- 지금까지와 같이 `migrate` 실행 모드(소유자 계정)에서만 적용되고, 같은 실행에서 시드가 영어·일본어·중국어(간체) 번역문을 넣는다. 번역문은 이미지 안의 `seed/i18n/{en,ja,zh}.json`에 있다. 다시 돌려도 행이 늘지 않는다(공연 68 × 3, 배너 16 × 3, 공지 20 × 3).
- 권한 변경은 없다. 앱 계정의 `GRANT SELECT, INSERT, UPDATE ON ticketing.*`가 새 표에도 그대로 적용된다. 서버는 이 표를 읽기만 한다.
- 새 환경 변수는 없다. 언어는 요청 헤더 `Accept-Language`로 받는다(`API-v4.md`의 "내용 언어").
- 프록시나 CDN이 `/api` 응답을 캐시하게 만들 경우 `Vary: Accept-Language`를 지켜야 한다(지금은 `no-store`라 캐시하지 않는다).
- 배포 순서: migrate(V6 + 시드) → backend → frontend. 옛 backend는 새 표를 보지 않으므로 migrate를 먼저 돌려도 안전하다. 새 frontend가 옛 backend에 붙으면 헤더가 무시되어 한국어 원문이 나온다.
- 확인(2026-12-11, 로컬 Docker의 MySQL 8.4): 빈 DB에 V1~V6 적용과 시드 성공, 두 번째 실행도 성공하고 행 수 동일, 앱 계정으로 번역 표 조회 가능(`DELETE`는 ERROR 1142로 거부), 앱 계정으로 띄운 서버가 언어별 응답을 줌.

## 6. 클라우드에 올릴 때 정할 것 (이번 범위 밖)

- Redis: 클라우드마다 따로, 다중 가용 영역 구성(주 서버 + 대기 서버, 자동 전환). 클라우드 사이 복제는 하지 않는다.
- MySQL: 클라우드 사이 복제(binlog 방식). 세션 테이블도 함께 복제되어 장애 전환 뒤 로그인이 유지된다.
- 요청 제한의 전체 한도는 로드밸런서·WAF에서 건다.
- 정적 파일과 포스터·배너는 CDN으로 서빙한다.
