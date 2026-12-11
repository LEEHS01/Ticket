package com.ticketing.migrate;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 시드 문구의 번역문(en·ja·zh). {@code src/main/resources/seed/i18n/{lang}.json}에서 읽는다.
 * 공연·공연장·인물이 모두 지어낸 것이라 번역문도 이 프로젝트를 위해 새로 썼다.
 * <p>
 * 원문(한국어)은 Seeder·AddedShows·ContentSeed에 그대로 있고, 여기는 번역 표(V6)에 넣을 값만 다룬다.
 * 공연장·관람 등급·공통 유의사항은 공연마다 되풀이되므로 파일에는 한 번만 적고 공연별 행을 만들 때 풀어 쓴다.
 * 파일에 없는 항목은 번역 행을 만들지 않는다 → API가 원문으로 돌아간다.
 */
record SeedTranslations(
        Map<String, String> venues,
        Map<String, String> ageRatings,
        List<String> showNotices,
        Template ticketOpen,
        Map<String, Show> shows,
        Map<String, Banner> banners,
        Map<String, Notice> notices) {

    /** 번역 표의 lang 값. Lang(com.ticketing.common)의 KO를 뺀 나머지와 같다. */
    static final List<String> LANGS = List.of("en", "ja", "zh");

    record Template(String title, String body) {
    }

    record Show(String title, String tagline, List<String> cast, String description) {
    }

    record Banner(String eyebrow, String title, String subtitle) {
    }

    record Notice(String title, String body) {
    }

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    /** 티켓 오픈 공지 본문의 오픈 일시 표기(한국 시간). */
    private static final Map<String, DateTimeFormatter> OPEN_AT = Map.of(
            "en", DateTimeFormatter.ofPattern("EEE, MMM d, yyyy, HH:mm 'KST'", Locale.ENGLISH).withZone(KST),
            "ja", DateTimeFormatter.ofPattern("yyyy年M月d日(E) HH:mm", Locale.JAPANESE).withZone(KST),
            "zh", DateTimeFormatter.ofPattern("yyyy年M月d日(E) HH:mm", Locale.SIMPLIFIED_CHINESE).withZone(KST));

    private static final Map<String, SeedTranslations> CACHE = new LinkedHashMap<>();

    static synchronized SeedTranslations of(String lang) {
        return CACHE.computeIfAbsent(lang, SeedTranslations::load);
    }

    private static SeedTranslations load(String lang) {
        String path = "/seed/i18n/" + lang + ".json";
        try (InputStream in = SeedTranslations.class.getResourceAsStream(path)) {
            if (in == null) {
                throw new IllegalStateException("번역 파일이 없습니다: " + path);
            }
            return new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, true)
                    .readValue(in, SeedTranslations.class);
        } catch (IOException e) {
            throw new IllegalStateException("번역 파일을 읽을 수 없습니다: " + path, e);
        }
    }

    String venue(String korean) {
        return venues.getOrDefault(korean, korean);
    }

    String ageRating(String korean) {
        return ageRatings.getOrDefault(korean, korean);
    }

    String ticketOpenTitle(String showTitle) {
        return ticketOpen.title().replace("{title}", showTitle);
    }

    String ticketOpenBody(String lang, String showTitle, String venue, String ageRating, Instant opensAt) {
        return ticketOpen.body().replace("{title}", showTitle).replace("{openAt}", OPEN_AT.get(lang).format(opensAt))
                .replace("{venue}", venue).replace("{ageRating}", ageRating);
    }
}
