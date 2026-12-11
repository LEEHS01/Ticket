-- 화면 언어(en·ja·zh)별 번역문. 기존 표(shows·banners·notices)의 열은 바꾸지 않고 옆에 표를 둔다.
-- 원문(한국어)은 기존 표에 그대로 있고, 번역이 없는 언어·행은 API가 원문으로 돌아간다(LEFT JOIN + 없으면 원문).
-- lang은 화면이 보내는 언어 코드의 소문자 첫 부분(en, ja, zh). CHECK로 묶지 않아 언어를 더할 때 스키마를 안 바꿔도 된다.
-- 번역문은 원문보다 길어질 수 있어 열 길이를 넉넉히 잡았다. 시드(migrate)가 slug로 찾아 upsert한다.
-- 지역(region)과 좌석 등급 이름(grades.name)은 종류가 정해진 값이라 여기 두지 않고 화면 쪽 사전에서 바꾼다.

CREATE TABLE show_translations (
    show_id       BIGINT       NOT NULL,
    lang          VARCHAR(8)   CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    title         VARCHAR(150) NOT NULL,
    tagline       VARCHAR(80)  NOT NULL,
    venue         VARCHAR(100) NOT NULL,
    age_rating    VARCHAR(40)  NOT NULL,
    cast_members  JSON         NOT NULL, -- ["이름", ...] 원문과 같은 순서
    description   TEXT         NOT NULL,
    notices       JSON         NOT NULL, -- ["유의사항", ...]
    PRIMARY KEY (show_id, lang),
    CONSTRAINT fk_show_translations_show FOREIGN KEY (show_id) REFERENCES shows (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE banner_translations (
    banner_id  BIGINT      NOT NULL,
    lang       VARCHAR(8)  CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    eyebrow    VARCHAR(24) NOT NULL,
    title      VARCHAR(60) NOT NULL,
    subtitle   VARCHAR(90) NOT NULL,
    PRIMARY KEY (banner_id, lang),
    CONSTRAINT fk_banner_translations_banner FOREIGN KEY (banner_id) REFERENCES banners (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE notice_translations (
    notice_id  BIGINT       NOT NULL,
    lang       VARCHAR(8)   CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    title      VARCHAR(200) NOT NULL,
    body       TEXT         NOT NULL,
    PRIMARY KEY (notice_id, lang),
    CONSTRAINT fk_notice_translations_notice FOREIGN KEY (notice_id) REFERENCES notices (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
