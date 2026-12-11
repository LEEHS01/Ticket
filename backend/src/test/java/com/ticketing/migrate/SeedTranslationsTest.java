package com.ticketing.migrate;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * 시드 번역문 검증(DB 없이). 빠진 공연·배너·공지, 출연진 수 불일치, 번역 표(V6) 열 길이 초과, 남은 한글,
 * 틀의 자리표시를 migrate 전에 잡는다.
 */
class SeedTranslationsTest {

    private static final Pattern HANGUL = Pattern.compile("[\\uAC00-\\uD7A3]");

    @ParameterizedTest
    @ValueSource(strings = {"en", "ja", "zh"})
    void 모든_공연에_번역이_있고_길이가_열에_맞는다(String lang) {
        SeedTranslations tr = SeedTranslations.of(lang);
        assertThat(tr.shows().keySet()).containsExactlyInAnyOrderElementsOf(
                Seeder.SHOWS.stream().map(Seeder.SeedShow::slug).toList());
        for (Seeder.SeedShow s : Seeder.SHOWS) {
            SeedTranslations.Show t = tr.shows().get(s.slug());
            assertThat(t.title()).as("%s title", s.slug()).isNotBlank().hasSizeLessThanOrEqualTo(150);
            assertThat(t.tagline()).as("%s tagline", s.slug()).isNotBlank().hasSizeLessThanOrEqualTo(80);
            assertThat(t.description()).as("%s description", s.slug()).isNotBlank();
            assertThat(t.cast()).as("%s cast", s.slug()).hasSameSizeAs(s.cast()).allSatisfy(c -> assertThat(c).isNotBlank());
            assertThat(tr.venues()).as("%s venue", s.slug()).containsKey(s.venue());
            assertThat(tr.ageRatings()).as("%s age", s.slug()).containsKey(s.ageRating());
            assertNoHangul(s.slug(), t.title(), t.tagline(), t.description(), String.join(" ", t.cast()),
                    tr.venue(s.venue()), tr.ageRating(s.ageRating()));
        }
        assertThat(tr.venues().values()).allSatisfy(v -> assertThat(v).isNotBlank().hasSizeLessThanOrEqualTo(100));
        assertThat(tr.venues().values()).doesNotHaveDuplicates();
        assertThat(tr.ageRatings().values()).allSatisfy(v -> assertThat(v).isNotBlank().hasSizeLessThanOrEqualTo(40));
        assertThat(tr.showNotices()).hasSize(4);
        assertNoHangul("showNotices", String.join(" ", tr.showNotices()));
        assertThat(tr.shows().values()).extracting(SeedTranslations.Show::title).doesNotHaveDuplicates();
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "ja", "zh"})
    void 배너와_공지에_번역이_있고_틀의_자리표시가_모두_채워진다(String lang) {
        SeedTranslations tr = SeedTranslations.of(lang);
        assertThat(tr.banners().keySet()).containsExactlyInAnyOrderElementsOf(
                ContentSeed.BANNERS.stream().map(ContentSeed.SeedBanner::showSlug).toList());
        tr.banners().forEach((slug, b) -> {
            assertThat(b.eyebrow()).as("%s eyebrow", slug).isNotBlank().hasSizeLessThanOrEqualTo(24);
            assertThat(b.title()).as("%s title", slug).isNotBlank().hasSizeLessThanOrEqualTo(60);
            assertThat(b.subtitle()).as("%s subtitle", slug).isNotBlank().hasSizeLessThanOrEqualTo(90);
            assertNoHangul(slug, b.eyebrow(), b.title(), b.subtitle());
        });
        assertThat(tr.notices().keySet()).containsExactlyInAnyOrderElementsOf(
                ContentSeed.SERVICE_NOTICES.stream().map(ContentSeed.SeedNotice::slug).toList());
        tr.notices().forEach((slug, n) -> {
            assertThat(n.title()).as("%s title", slug).isNotBlank().hasSizeLessThanOrEqualTo(200);
            assertThat(n.body()).as("%s body", slug).isNotBlank();
            assertNoHangul(slug, n.title(), n.body());
        });

        Seeder.SeedShow s = Seeder.SHOWS.get(0);
        SeedTranslations.Show t = tr.shows().get(s.slug());
        String title = tr.ticketOpenTitle(t.title());
        String body = tr.ticketOpenBody(lang, t.title(), tr.venue(s.venue()), tr.ageRating(s.ageRating()),
                Instant.parse("2026-12-24T05:00:00Z"));
        assertThat(title).contains(t.title()).hasSizeLessThanOrEqualTo(200);
        assertThat(body).contains(t.title(), tr.venue(s.venue()), tr.ageRating(s.ageRating()), "14:00")
                .doesNotContain("{", "}");
        assertNoHangul("ticketOpen", title, body);
    }

    private static void assertNoHangul(String where, String... texts) {
        for (String text : List.of(texts)) {
            assertThat(HANGUL.matcher(text).find()).as("%s: 한글이 남아 있음 — %s", where, text).isFalse();
        }
    }
}
