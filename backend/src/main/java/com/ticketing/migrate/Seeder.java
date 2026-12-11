package com.ticketing.migrate;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Random;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import org.springframework.beans.factory.annotation.Value;

import com.ticketing.TicketingApplication;
import com.ticketing.auth.AuthService;
import com.ticketing.common.Transactions;
import com.ticketing.reservation.EmailPrivacy;
import com.ticketing.reservation.ReservationCodeGenerator;
import com.ticketing.seat.SeatService;
import com.ticketing.show.Genre;

/**
 * 시드 데이터(ARCHITECTURE.md 4.4). 공연명·출연진·장소는 모두 지어낸 것이다.
 * 실행 시각 기준 상대 날짜(KST)라 언제 돌려도 판매 중·오픈 예정·매진·종료가 섞인다.
 * <p>재실행 안전:
 * <ul>
 *   <li>공연은 slug, 회차는 (공연, 회차 번호)로 upsert → 중복 없이 날짜만 현재 기준으로 갱신.
 *       공연은 "조회 → UPDATE 또는 INSERT"라 갱신 때 id(AUTO_INCREMENT)를 소모하지 않는다 → 새 공연 id가 연속</li>
 *   <li>좌석과 "미리 판매된 좌석"은 회차에 좌석이 하나도 없을 때(처음 만들 때)만 넣는다 → 실제 예매는 보존</li>
 * </ul>
 */
@Component
@Profile(TicketingApplication.MIGRATE_PROFILE)
public class Seeder {

    private static final Logger log = LoggerFactory.getLogger(Seeder.class);
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final String SEED_EMAIL = "seed-system@ticketing.invalid";
    private static final String SEED_NAME = "시드 예매";

    record SeedGrade(String code, String name, int price, int rows) {
    }

    record SeedPerf(int day, LocalTime time, double soldRatio) {
    }

    record SeedShow(String slug, String title, Genre genre, String venue, int saleOpensDay, LocalTime saleOpensTime,
                    String ageRating, int runningMinutes, List<String> cast, String description,
                    VenueLayout layout, List<SeedGrade> grades,
                    List<SeedPerf> performances, int hue) {
    }

    private static final List<String> COMMON_NOTICES = List.of(
            "1인 1회 최대 4매까지 예매할 수 있습니다.",
            "좌석 선택 후 제한 시간 안에 예매를 완료하지 않으면 선택이 자동으로 해제됩니다.",
            "공연 시작 이후에는 예매를 취소할 수 없습니다.",
            "공연 시작 후에는 입장이 제한될 수 있습니다.");

    private static LocalTime t(int h, int m) {
        return LocalTime.of(h, m);
    }

    /** 처음 18개(1~18번). 순서·내용을 바꾸지 않는다. */
    private static final List<SeedShow> FIRST_18 = List.of(
            // ---- CONCERT ----
            new SeedShow("dawnlight-blue-frequency", "새벽빛 밴드 단독 콘서트 〈푸른 주파수〉", Genre.CONCERT, "누리 아트홀",
                    -10, t(20, 0), "8세 이상", 150, List.of("새벽빛 밴드"),
                    "데뷔 5주년을 맞은 새벽빛 밴드의 단독 공연.\n새 앨범 수록곡과 대표곡을 밴드 편곡으로 들려줍니다.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("VIP", "VIP석", 154_000, 2), new SeedGrade("R", "R석", 132_000, 4),
                            new SeedGrade("S", "S석", 99_000, 0)),
                    List.of(new SeedPerf(3, t(19, 30), 1.0), new SeedPerf(4, t(18, 0), 0.6),
                            new SeedPerf(5, t(17, 0), 0.35)), 210),
            new SeedShow("citypop-summer-night", "한여름 시티팝 나이트", Genre.CONCERT, "별무리 라이브홀",
                    -5, t(14, 0), "만 7세 이상", 120, List.of("솔바람 트리오", "모래시계 세션"),
                    "도시의 밤을 닮은 시티팝 무대.\n두 팀이 번갈아 무대에 오르고 마지막 곡은 함께 부릅니다.",
                    VenueLayout.SMALL,
                    List.of(new SeedGrade("R", "R석", 110_000, 3), new SeedGrade("S", "S석", 88_000, 0)),
                    List.of(new SeedPerf(9, t(19, 0), 0.2), new SeedPerf(10, t(19, 0), 0.1)), 30),
            new SeedShow("mulgyeol-indie-fest-2026", "물결 인디 페스티벌 2026", Genre.CONCERT, "물결 야외극장",
                    -40, t(12, 0), "전체 관람가", 240, List.of("달무리 밴드", "종이비행기", "늦은 오후"),
                    "강가 야외무대에서 열리는 이틀간의 인디 음악 축제.",
                    VenueLayout.MEDIUM,
                    List.of(new SeedGrade("R", "R석", 99_000, 5), new SeedGrade("S", "S석", 77_000, 0)),
                    List.of(new SeedPerf(-3, t(15, 0), 0.7), new SeedPerf(-2, t(15, 0), 0.5)), 140),
            // ---- MUSICAL ----
            new SeedShow("girl-who-folds-time", "뮤지컬 〈시간을 접는 소녀〉", Genre.MUSICAL, "온새미로 극장",
                    -14, t(14, 0), "8세 이상", 160, List.of("한소담", "도경민", "서하린", "류시온"),
                    "접힌 종이 한 장으로 하루를 되돌리는 소녀의 이야기.\n2막 구성, 인터미션 20분.",
                    VenueLayout.MEDIUM,
                    List.of(new SeedGrade("VIP", "VIP석", 160_000, 3), new SeedGrade("R", "R석", 140_000, 4),
                            new SeedGrade("S", "S석", 110_000, 0)),
                    List.of(new SeedPerf(6, t(19, 30), 0.45), new SeedPerf(7, t(14, 0), 0.55),
                            new SeedPerf(7, t(19, 0), 0.3), new SeedPerf(8, t(15, 0), 0.25)), 300),
            new SeedShow("lighthouse-keeper-song", "뮤지컬 〈등대지기의 노래〉", Genre.MUSICAL, "다온 아트센터 대극장",
                    -7, t(14, 0), "만 7세 이상", 150, List.of("윤재하", "백소담", "권도율"),
                    "외딴섬 등대를 지키는 사람들의 사계절을 노래로 엮은 창작 뮤지컬.",
                    VenueLayout.CUT_CORNERS,
                    List.of(new SeedGrade("VIP", "VIP석", 150_000, 2), new SeedGrade("R", "R석", 130_000, 4),
                            new SeedGrade("S", "S석", 90_000, 0)),
                    List.of(new SeedPerf(12, t(19, 30), 0.15), new SeedPerf(13, t(14, 0), 0.1),
                            new SeedPerf(13, t(19, 0), 0.05)), 190),
            new SeedShow("cloud-station", "뮤지컬 〈구름 정거장〉", Genre.MUSICAL, "별빛 씨어터",
                    2, t(14, 0), "전체 관람가", 100, List.of("나은솔", "차민결"),
                    "구름 위 작은 정거장에서 길 잃은 기차를 기다리는 가족 뮤지컬.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("VIP", "VIP석", 120_000, 2), new SeedGrade("R", "R석", 100_000, 3),
                            new SeedGrade("S", "S석", 70_000, 0)),
                    List.of(new SeedPerf(20, t(19, 30), 0), new SeedPerf(21, t(14, 0), 0)), 260),
            // ---- PLAY ----
            new SeedShow("last-letter-thursday", "연극 〈마지막 편지는 목요일에〉", Genre.PLAY, "소금꽃 소극장",
                    -12, t(14, 0), "13세 이상", 100, List.of("임하늘", "정새온"),
                    "매주 목요일 도착하는 편지와, 그 편지를 기다리는 두 사람의 이야기.",
                    VenueLayout.SMALL,
                    List.of(new SeedGrade("R", "R석", 55_000, 3), new SeedGrade("S", "S석", 45_000, 0)),
                    List.of(new SeedPerf(2, t(20, 0), 1.0)), 15),
            new SeedShow("rooftop-observatory", "연극 〈옥탑방 천문대〉", Genre.PLAY, "나래 소극장",
                    -6, t(14, 0), "13세 이상", 110, List.of("조윤새", "남궁현", "오세린"),
                    "옥탑방에 망원경을 들여놓은 세 친구의 좌충우돌 코미디.",
                    VenueLayout.SMALL,
                    List.of(new SeedGrade("R", "R석", 50_000, 4), new SeedGrade("S", "S석", 40_000, 0)),
                    List.of(new SeedPerf(4, t(20, 0), 0.4), new SeedPerf(5, t(16, 0), 0.2),
                            new SeedPerf(5, t(19, 30), 0.3)), 50),
            new SeedShow("second-move", "연극 〈두 번째 이사〉", Genre.PLAY, "모퉁이 극장",
                    12, t(14, 0), "15세 이상", 95, List.of("배다온", "모하담"),
                    "같은 집으로 두 번 이사 온 사람과, 그 집에 남아 있던 기억들.",
                    VenueLayout.CUT_CORNERS,
                    List.of(new SeedGrade("R", "R석", 60_000, 3), new SeedGrade("S", "S석", 45_000, 0)),
                    List.of(new SeedPerf(30, t(19, 30), 0)), 95),
            // ---- CLASSIC ----
            new SeedShow("autumn-chamber-night", "가을 실내악의 밤", Genre.CLASSIC, "하늘결 체임버홀",
                    -8, t(10, 0), "8세 이상", 110, List.of("하늘결 현악 사중주"),
                    "현악 사중주로 듣는 가을 밤의 실내악 프로그램.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("R", "R석", 80_000, 3), new SeedGrade("S", "S석", 60_000, 4),
                            new SeedGrade("A", "A석", 40_000, 0)),
                    List.of(new SeedPerf(10, t(19, 30), 0.3)), 25),
            new SeedShow("mirinae-youth-orchestra", "미리내 청년 오케스트라 정기 연주회", Genre.CLASSIC, "미리내 콘서트홀",
                    6, t(10, 0), "8세 이상", 120, List.of("미리내 청년 오케스트라", "지휘 한소율"),
                    "청년 연주자 80명이 들려주는 교향곡의 밤.",
                    VenueLayout.MEDIUM,
                    List.of(new SeedGrade("R", "R석", 70_000, 4), new SeedGrade("S", "S석", 50_000, 4),
                            new SeedGrade("A", "A석", 30_000, 0)),
                    List.of(new SeedPerf(25, t(19, 30), 0), new SeedPerf(26, t(17, 0), 0)), 220),
            new SeedShow("piano-memory-of-water", "피아노 리사이틀 〈물의 기억〉", Genre.CLASSIC, "하늘결 체임버홀",
                    -3, t(10, 0), "8세 이상", 90, List.of("피아니스트 서윤슬"),
                    "물을 주제로 고른 소품들로 꾸민 피아노 독주회.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("R", "R석", 70_000, 4), new SeedGrade("S", "S석", 50_000, 0)),
                    List.of(new SeedPerf(15, t(19, 30), 0.12)), 175),

            // ---- 추가 공연(13~18) — 반드시 목록 맨 끝에 붙인다. 새 DB에서 id 13~18이 이 순서로 매겨져
            //      frontend/public/posters/{id}.webp 와 맞아야 하므로 앞 12개의 순서·위치를 바꾸지 않는다. ----
            new SeedShow("sunset-jazz-eleven-pm", "노을빛 재즈 쿼텟 〈밤 열한 시〉", Genre.CONCERT, "별무리 라이브홀",
                    -6, t(14, 0), "8세 이상", 110, List.of("노을빛 재즈 쿼텟"),
                    "늦은 밤에 어울리는 곡들로 꾸민 재즈 쿼텟의 라이브. 스탠더드와 자작곡을 번갈아 연주합니다.",
                    VenueLayout.SMALL,
                    List.of(new SeedGrade("R", "R석", 77_000, 3), new SeedGrade("S", "S석", 55_000, 0)),
                    List.of(new SeedPerf(1, t(20, 0), 0.45), new SeedPerf(2, t(20, 0), 0.3)), 245),
            new SeedShow("first-snow-folk-concert", "겨울맞이 포크 콘서트 〈첫눈 오는 날〉", Genre.CONCERT, "누리 아트홀",
                    -9, t(10, 0), "8세 이상", 120, List.of("한낮의 기타", "은하수 듀오"),
                    "통기타와 목소리만으로 채우는 겨울맞이 포크 무대.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("VIP", "VIP석", 99_000, 2), new SeedGrade("R", "R석", 88_000, 4),
                            new SeedGrade("S", "S석", 66_000, 0)),
                    List.of(new SeedPerf(11, t(18, 0), 0.25), new SeedPerf(12, t(19, 30), 0.15)), 200),
            new SeedShow("moonlight-laundry", "뮤지컬 〈달빛 세탁소〉", Genre.MUSICAL, "온새미로 극장",
                    -8, t(14, 0), "8세 이상", 155, List.of("강이든", "문가람", "설나래"),
                    "밤에만 문을 여는 세탁소에 저마다의 사연이 담긴 빨래가 모여드는 창작 뮤지컬.\n2막 구성, 인터미션 15분.",
                    VenueLayout.MEDIUM,
                    List.of(new SeedGrade("VIP", "VIP석", 150_000, 3), new SeedGrade("R", "R석", 130_000, 4),
                            new SeedGrade("S", "S석", 99_000, 0)),
                    List.of(new SeedPerf(8, t(19, 30), 0.5), new SeedPerf(9, t(14, 0), 0.65),
                            new SeedPerf(9, t(19, 0), 0.4), new SeedPerf(10, t(15, 0), 0.2)), 330),
            new SeedShow("bus-leaves-at-eight", "연극 〈버스는 여덟 시에 떠난다〉", Genre.PLAY, "모퉁이 극장",
                    -5, t(14, 0), "13세 이상", 100, List.of("진서우", "하도윤", "민채아"),
                    "막차를 기다리는 시골 정류장에서 처음 만난 세 사람의 하룻밤.",
                    VenueLayout.CUT_CORNERS,
                    List.of(new SeedGrade("R", "R석", 55_000, 4), new SeedGrade("S", "S석", 44_000, 0)),
                    List.of(new SeedPerf(0, t(20, 0), 0.7), new SeedPerf(1, t(20, 0), 0.35),
                            new SeedPerf(2, t(16, 0), 0.1)), 70),
            new SeedShow("long-winter-cello", "첼로와 피아노의 밤 〈긴 겨울의 노래〉", Genre.CLASSIC, "하늘결 체임버홀",
                    -4, t(10, 0), "8세 이상", 100, List.of("첼리스트 하온결", "피아니스트 길한별"),
                    "첼로와 피아노로 듣는 겨울의 소나타와 소품.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("R", "R석", 70_000, 3), new SeedGrade("S", "S석", 50_000, 4),
                            new SeedGrade("A", "A석", 30_000, 0)),
                    List.of(new SeedPerf(11, t(17, 0), 0.15)), 160),
            new SeedShow("cat-postman", "뮤지컬 〈고양이 우체부〉", Genre.MUSICAL, "별빛 씨어터",
                    -7, t(14, 0), "36개월 이상", 80, List.of("봉하람", "채도담"),
                    "편지를 배달하는 고양이와 동네 아이들의 모험을 그린 가족 뮤지컬.",
                    VenueLayout.FAN,
                    List.of(new SeedGrade("VIP", "VIP석", 80_000, 2), new SeedGrade("R", "R석", 66_000, 3),
                            new SeedGrade("S", "S석", 44_000, 0)),
                    List.of(new SeedPerf(5, t(14, 0), 0.55), new SeedPerf(6, t(11, 0), 0.3),
                            new SeedPerf(6, t(14, 0), 0.6)), 110));

    /**
     * 시드 공연 전체 = 처음 18개 + 추가 50개(19~68번, {@link AddedShows}). 새 공연은 반드시 맨 끝에 붙인다
     * (새 DB에서 id가 이 순서대로 1부터 매겨지고, 포스터 파일 posters/{id}.webp와 맞아야 한다).
     */
    static final List<SeedShow> SHOWS = java.util.stream.Stream.concat(FIRST_18.stream(), AddedShows.SHOWS.stream()).toList();

    public record Result(int shows, int performances, int newSeats, int newSeedReservations, boolean demoAccount,
                         int banners, int notices) {
    }

    /** V2 마이그레이션이 만든 로그인 불가 시드 계정. 미리 판매된 좌석은 이 계정 소유다. */
    static final String SEED_ACCOUNT_EMAIL = "seed-system@ticketing.invalid";

    private final JdbcClient jdbc;
    private final NamedParameterJdbcTemplate named;
    private final Transactions tx;
    private final ObjectMapper json;
    private final AuthService auth;
    private final String demoEmail;
    private final String demoPassword;
    private final String demoName;
    private long seedUserId;

    public Seeder(JdbcClient jdbc, NamedParameterJdbcTemplate named, Transactions tx, ObjectMapper json,
            AuthService auth,
            @Value("${app.seed.demo-email:}") String demoEmail,
            @Value("${app.seed.demo-password:}") String demoPassword,
            @Value("${app.seed.demo-name:시연 사용자}") String demoName) {
        this.jdbc = jdbc;
        this.named = named;
        this.tx = tx;
        this.json = json;
        this.auth = auth;
        this.demoEmail = demoEmail;
        this.demoPassword = demoPassword;
        this.demoName = demoName;
    }

    public Result seed(Instant now) {
        seedUserId = jdbc.sql("SELECT id FROM users WHERE email = :e").param("e", SEED_ACCOUNT_EMAIL)
                .query(Long.class).single();
        // 시연 계정: SEED_DEMO_EMAIL·SEED_DEMO_PASSWORD 둘 다 있을 때만. 비밀번호는 로그에 남기지 않는다.
        boolean demo = !demoEmail.isBlank() && !demoPassword.isBlank();
        if (demo) {
            auth.upsertDemoAccount(demoEmail, demoPassword, demoName);
        }
        resetShowIdCounter(); // 새 공연 id가 기존 최대 id 다음 번호가 되도록(트랜잭션 밖에서)
        LocalDate today = now.atZone(KST).toLocalDate();
        int performances = 0;
        int newSeats = 0;
        int newReservations = 0;
        for (int i = 0; i < SHOWS.size(); i++) {
            SeedShow show = SHOWS.get(i);
            int showIndex = i;
            int[] counts = tx.inTransaction(() -> seedShow(showIndex, show, today, now));
            performances += show.performances().size();
            newSeats += counts[0];
            newReservations += counts[1];
        }
        int[] content = tx.inTransaction(() -> seedContent(today, now));
        return new Result(SHOWS.size(), performances, newSeats, newReservations, demo, content[0], content[1]);
    }

    /**
     * 공연 upsert. "slug로 조회 → 있으면 UPDATE, 없으면 INSERT".
     * INSERT ... ON DUPLICATE KEY UPDATE는 갱신만 해도 InnoDB AUTO_INCREMENT 값을 하나씩 소모한다
     * → migrate를 여러 번 돌린 DB에 새 공연을 넣으면 id가 13이 아니라 훨씬 큰 값이 되어 포스터 파일(posters/{id}.webp)과 어긋났다.
     * 좌석 배치(seat_rows·seats_per_row·aisle_after)는 이미 만든 좌석과 맞아야 하므로 갱신하지 않는다(INSERT 때만).
     */
    private long upsertShow(int showIndex, SeedShow s, Instant saleOpensAt) {
        Optional<Long> existing = jdbc.sql("SELECT id FROM shows WHERE slug = :slug").param("slug", s.slug())
                .query(Long.class).optional();
        if (existing.isPresent()) {
            updateShow(existing.get(), showIndex, s, saleOpensAt);
            return existing.get();
        }
        try {
            KeyHolder keys = new GeneratedKeyHolder();
            showParams(jdbc.sql("""
                            INSERT INTO shows (slug, title, tagline, genre, venue, region, sale_opens_at, age_rating, running_minutes,
                                               cast_members, description, notices, poster_seed, poster_hue,
                                               seat_rows, seats_per_row, aisle_after)
                            VALUES (:slug, :title, :tagline, :genre, :venue, :region, :opens, :age, :running,
                                    :cast, :description, :notices, :seed, :hue, :rows, :perRow, :aisle)
                            """), showIndex, s, saleOpensAt)
                    .param("slug", s.slug())
                    .param("rows", s.layout().rows()).param("perRow", s.layout().seatsPerRow())
                    .param("aisle", toJson(s.layout().aisleAfter()))
                    .update(keys);
            return keys.getKey().longValue();
        } catch (DuplicateKeyException e) {
            // 다른 migrate가 같은 순간 먼저 넣었다(Job 중복 실행 등) → 그 행을 갱신
            long id = jdbc.sql("SELECT id FROM shows WHERE slug = :slug").param("slug", s.slug())
                    .query(Long.class).single();
            updateShow(id, showIndex, s, saleOpensAt);
            return id;
        }
    }

    private void updateShow(long id, int showIndex, SeedShow s, Instant saleOpensAt) {
        showParams(jdbc.sql("""
                        UPDATE shows
                           SET title = :title, tagline = :tagline, genre = :genre, venue = :venue, region = :region,
                               sale_opens_at = :opens,
                               age_rating = :age, running_minutes = :running, cast_members = :cast,
                               description = :description, notices = :notices, poster_seed = :seed, poster_hue = :hue
                         WHERE id = :id
                        """), showIndex, s, saleOpensAt)
                .param("id", id)
                .update();
    }

    /** 번역 표(V6): 언어별 한 행. 번역문이 없는 공연·언어는 건너뛴다(API가 원문으로 돌아간다). */
    private void upsertShowTranslations(long showId, SeedShow s) {
        for (String lang : SeedTranslations.LANGS) {
            SeedTranslations tr = SeedTranslations.of(lang);
            SeedTranslations.Show t = tr.shows().get(s.slug());
            if (t == null) {
                continue;
            }
            jdbc.sql("""
                            INSERT INTO show_translations (show_id, lang, title, tagline, venue, age_rating, cast_members,
                                                           description, notices)
                            VALUES (:show, :lang, :title, :tagline, :venue, :age, :cast, :description, :notices) AS new
                            ON DUPLICATE KEY UPDATE title = new.title, tagline = new.tagline, venue = new.venue,
                                age_rating = new.age_rating, cast_members = new.cast_members,
                                description = new.description, notices = new.notices
                            """)
                    .param("show", showId).param("lang", lang).param("title", t.title()).param("tagline", t.tagline())
                    .param("venue", tr.venue(s.venue())).param("age", tr.ageRating(s.ageRating()))
                    .param("cast", toJson(t.cast())).param("description", t.description())
                    .param("notices", toJson(tr.showNotices())).update();
        }
    }

    private JdbcClient.StatementSpec showParams(JdbcClient.StatementSpec spec, int showIndex, SeedShow s,
            Instant saleOpensAt) {
        return spec.param("title", s.title()).param("genre", s.genre().name())
                .param("tagline", ContentSeed.TAGLINES.getOrDefault(s.slug(), ""))
                .param("region", ContentSeed.region(s.venue()))
                .param("venue", s.venue()).param("opens", Timestamp.from(saleOpensAt)).param("age", s.ageRating())
                .param("running", s.runningMinutes()).param("cast", toJson(s.cast()))
                .param("description", s.description()).param("notices", toJson(COMMON_NOTICES))
                .param("seed", 1000 + showIndex * 37).param("hue", s.hue());
    }

    /**
     * 이미 카운터가 올라간 기존 DB(예전 ON DUPLICATE KEY UPDATE 방식으로 migrate를 여러 번 돌린 DB)를 위해
     * 공연 테이블의 AUTO_INCREMENT를 "현재 최대 id + 1"로 되돌린다. 필요할 때만 실행한다.
     * - migrate는 소유자 계정으로 돌아 ALTER 권한이 있다. API 서버는 공연을 INSERT하지 않으므로 그사이 끼어드는 INSERT가 없다.
     * - DDL은 매개변수를 바인딩할 수 없어 숫자를 문자열로 붙인다. 값은 사용자 입력이 아니라 DB에서 읽은 long이다.
     * - ALTER는 암묵적으로 커밋하므로 트랜잭션 밖(시드 시작 시)에서 한 번 실행한다.
     */
    long resetShowIdCounter() {
        long next = jdbc.sql("SELECT COALESCE(MAX(id), 0) + 1 FROM shows").query(Long.class).single();
        // information_schema의 통계 캐시(기본 24시간)를 쓰지 않고 실제 값을 읽는다.
        // SET SESSION과 SELECT가 같은 커넥션에서 실행되도록 한 트랜잭션으로 묶는다.
        Long current = tx.inTransaction(() -> {
            jdbc.sql("SET SESSION information_schema_stats_expiry = 0").update();
            return jdbc.sql("""
                            SELECT AUTO_INCREMENT FROM information_schema.TABLES
                             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'shows'
                            """)
                    .query(Long.class).optional().orElse(null);
        });
        if (current != null && current > next) {
            jdbc.sql("ALTER TABLE shows AUTO_INCREMENT = " + next).update();
            log.info("공연 id 카운터를 {} → {}로 되돌림", current, next);
        }
        return next;
    }

    private int[] seedShow(int showIndex, SeedShow s, LocalDate today, Instant now) {
        Instant saleOpensAt = at(today, s.saleOpensDay(), s.saleOpensTime());
        long showId = upsertShow(showIndex, s, saleOpensAt);
        upsertShowTranslations(showId, s);

        for (int g = 0; g < s.grades().size(); g++) {
            SeedGrade grade = s.grades().get(g);
            jdbc.sql("""
                            INSERT INTO grades (show_id, code, name, price, sort_order) VALUES (:show, :code, :name, :price, :ord) AS new
                            ON DUPLICATE KEY UPDATE name = new.name, price = new.price, sort_order = new.sort_order
                            """)
                    .param("show", showId).param("code", grade.code()).param("name", grade.name())
                    .param("price", grade.price()).param("ord", g).update();
        }

        int newSeats = 0;
        int newReservations = 0;
        for (int p = 0; p < s.performances().size(); p++) {
            SeedPerf perf = s.performances().get(p);
            jdbc.sql("""
                            INSERT INTO performances (show_id, seq, starts_at) VALUES (:show, :seq, :starts) AS new
                            ON DUPLICATE KEY UPDATE starts_at = new.starts_at
                            """)
                    .param("show", showId).param("seq", p + 1)
                    .param("starts", Timestamp.from(at(today, perf.day(), perf.time()))).update();
            long perfId = jdbc.sql("SELECT id FROM performances WHERE show_id = :show AND seq = :seq")
                    .param("show", showId).param("seq", p + 1).query(Long.class).single();

            int existing = jdbc.sql("SELECT COUNT(*) FROM seats WHERE performance_id = :p").param("p", perfId)
                    .query(Integer.class).single();
            if (existing > 0) {
                continue; // 이미 만든 회차: 좌석·판매 상태(실제 예매 포함)를 건드리지 않는다
            }
            newSeats += insertSeats(perfId, s);
            newReservations += preSell(showIndex, p, perfId, showId, perf.soldRatio(), saleOpensAt, now);
        }
        return new int[] {newSeats, newReservations};
    }

    /**
     * 공연장 템플릿의 격자를 돌며 실제 좌석이 있는 칸만 만든다. 좌석 번호 = 격자의 열 위치(빈칸이 있으면 번호가 건너뜀).
     * 등급은 앞쪽 행부터 높은 등급. rows=0인 마지막 등급이 나머지 행을 모두 가진다.
     */
    private int insertSeats(long perfId, SeedShow s) {
        VenueLayout layout = s.layout();
        List<MapSqlParameterSource> batch = new ArrayList<>();
        int row = 0;
        for (SeedGrade grade : s.grades()) {
            int rowsForGrade = grade.rows() == 0 ? layout.rows() - row : grade.rows();
            for (int r = 0; r < rowsForGrade && row < layout.rows(); r++, row++) {
                for (int n = 1; n <= layout.seatsPerRow(); n++) {
                    if (!layout.exists(row, n)) {
                        continue; // 자리가 없는 칸
                    }
                    batch.add(new MapSqlParameterSource().addValue("p", perfId)
                            .addValue("row", SeatService.rowLabel(row)).addValue("n", n).addValue("g", grade.code()));
                }
            }
        }
        named.batchUpdate("""
                INSERT INTO seats (performance_id, row_label, seat_number, grade_code, status)
                VALUES (:p, :row, :n, :g, 'AVAILABLE')
                """, batch.toArray(MapSqlParameterSource[]::new));
        return batch.size();
    }

    /** 랭킹·매진 상태가 비지 않도록 일부 좌석을 시드 예매(최대 4석씩)로 판매 처리. 결정적 난수라 매번 같은 좌석. */
    private int preSell(int showIndex, int perfIndex, long perfId, long showId, double ratio, Instant saleOpensAt,
            Instant now) {
        if (ratio <= 0) {
            return 0;
        }
        List<long[]> seats = jdbc.sql("""
                        SELECT s.id, g.price FROM seats s
                          JOIN grades g ON g.show_id = :show AND g.code = s.grade_code
                         WHERE s.performance_id = :p ORDER BY s.id
                        """)
                .param("show", showId).param("p", perfId)
                .query((rs, n) -> new long[] {rs.getLong("id"), rs.getLong("price")}).list();
        List<long[]> shuffled = new ArrayList<>(seats);
        Collections.shuffle(shuffled, new Random(showIndex * 100L + perfIndex));
        int toSell = (int) Math.round(seats.size() * Math.min(1.0, ratio));
        List<long[]> sold = shuffled.subList(0, toSell);

        Random times = new Random(showIndex * 1_000L + perfIndex * 10L + 7);
        int reservationsMade = 0;
        for (int i = 0; i < sold.size(); i += 4) {
            Instant createdAt = spreadCreatedAt(showIndex, saleOpensAt, now, times);
            List<long[]> group = sold.subList(i, Math.min(i + 4, sold.size()));
            String code = seedCode(showIndex, perfIndex, reservationsMade);
            int total = group.stream().mapToInt(x -> (int) x[1]).sum();
            jdbc.sql("""
                            INSERT INTO reservations (code, performance_id, user_id, total_price, name, email_hash, email_masked,
                                                      status, created_at)
                            VALUES (:code, :p, :uid, :total, :name, :hash, :masked, 'CONFIRMED', :at)
                            """)
                    .param("code", code).param("p", perfId).param("uid", seedUserId).param("total", total).param("name", SEED_NAME)
                    .param("hash", EmailPrivacy.hash(SEED_EMAIL)).param("masked", EmailPrivacy.mask(SEED_EMAIL))
                    .param("at", Timestamp.from(createdAt)).update();
            long rid = jdbc.sql("SELECT id FROM reservations WHERE code = :code").param("code", code)
                    .query(Long.class).single();
            List<Long> ids = group.stream().map(x -> x[0]).toList();
            jdbc.sql("UPDATE seats SET status = 'SOLD', reservation_id = :r WHERE id IN (:ids)")
                    .param("r", rid).param("ids", ids).update();
            named.batchUpdate("INSERT INTO reservation_seats (reservation_id, seat_id, price) VALUES (:r, :s, :price)",
                    group.stream().map(x -> new MapSqlParameterSource().addValue("r", rid).addValue("s", x[0])
                            .addValue("price", x[1])).toArray(MapSqlParameterSource[]::new));
            reservationsMade++;
        }
        return reservationsMade;
    }

    /**
     * v4: 시드 예매 시각을 "판매 시작 ~ 지금"(최대 14일)에 흩어 놓는다 → 랭킹이 기간(24시간·7일·전체)에 따라 달라진다.
     * 공연마다 최근에 몰리는 정도(지수 k)를 다르게 해 순위가 바뀌게 한다. 결정적 난수라 새 DB마다 같은 결과.
     * 이미 좌석이 있는 회차(기존 DB)에는 시드 예매를 새로 만들지 않으므로 기존 시드 예매 시각은 바뀌지 않는다.
     */
    static Instant spreadCreatedAt(int showIndex, Instant saleOpensAt, Instant now, Random rnd) {
        Instant from = saleOpensAt.isAfter(now.minus(Duration.ofDays(14))) ? saleOpensAt : now.minus(Duration.ofDays(14));
        long span = Math.max(0, Duration.between(from, now.minusSeconds(60)).toSeconds());
        double k = 0.35 + (showIndex * 7 % 10) * 0.3; // 0.35(오래전에 몰림) ~ 3.05(최근에 몰림)
        double age = Math.pow(rnd.nextDouble(), k) * span;
        return now.minusSeconds(60 + (long) age);
    }

    /**
     * v4 배너·공지 upsert(slug 기준, 재실행해도 중복 없음). 시각은 실행 시각 기준이라 다시 돌리면 함께 갱신된다.
     * 배너 노출 기간: 시작 제한 없음 ~ 그 공연의 마지막 회차 시작까지. 반환: {배너 수, 공지 수}
     */
    private int[] seedContent(LocalDate today, Instant now) {
        int banners = 0;
        for (int i = 0; i < ContentSeed.BANNERS.size(); i++) {
            ContentSeed.SeedBanner b = ContentSeed.BANNERS.get(i);
            long showId = showIdOf(b.showSlug());
            Instant endsAt = lastPerformanceAt(b.showSlug(), today);
            jdbc.sql("""
                            INSERT INTO banners (slug, show_id, eyebrow, title, subtitle, image_url, mobile_image_url,
                                                 sort_order, starts_at, ends_at)
                            VALUES (:slug, :show, :eyebrow, :title, :subtitle, :image, NULL, :ord, NULL, :ends) AS new
                            ON DUPLICATE KEY UPDATE show_id = new.show_id, eyebrow = new.eyebrow, title = new.title,
                                subtitle = new.subtitle, image_url = new.image_url, sort_order = new.sort_order,
                                starts_at = new.starts_at, ends_at = new.ends_at
                            """)
                    .param("slug", "seed-" + b.showSlug()).param("show", showId).param("eyebrow", b.eyebrow())
                    .param("title", b.title()).param("subtitle", b.subtitle())
                    .param("image", "/banners/banner-" + showId + ".webp").param("ord", i)
                    .param("ends", endsAt == null ? null : Timestamp.from(endsAt)).update();
            long bannerId = jdbc.sql("SELECT id FROM banners WHERE slug = :slug").param("slug", "seed-" + b.showSlug())
                    .query(Long.class).single();
            for (String lang : SeedTranslations.LANGS) {
                SeedTranslations.Banner t = SeedTranslations.of(lang).banners().get(b.showSlug());
                if (t == null) {
                    continue;
                }
                jdbc.sql("""
                                INSERT INTO banner_translations (banner_id, lang, eyebrow, title, subtitle)
                                VALUES (:banner, :lang, :eyebrow, :title, :subtitle) AS new
                                ON DUPLICATE KEY UPDATE eyebrow = new.eyebrow, title = new.title, subtitle = new.subtitle
                                """)
                        .param("banner", bannerId).param("lang", lang).param("eyebrow", t.eyebrow())
                        .param("title", t.title()).param("subtitle", t.subtitle()).update();
            }
            banners++;
        }
        int notices = 0;
        for (int i = 0; i < SHOWS.size(); i++) {
            SeedShow s = SHOWS.get(i);
            if (s.saleOpensDay() <= 0) {
                continue; // 오픈 예정 공연만
            }
            Instant opensAt = at(today, s.saleOpensDay(), s.saleOpensTime());
            upsertNotice("ticket-open-" + s.slug(), "TICKET_OPEN", ContentSeed.ticketOpenTitle(s.title()),
                    ContentSeed.ticketOpenBody(s.title(), s.venue(), s.ageRating(), opensAt), false,
                    now.minus(Duration.ofHours(6 + i)), opensAt, showIdOf(s.slug()));
            for (String lang : SeedTranslations.LANGS) {
                SeedTranslations tr = SeedTranslations.of(lang);
                SeedTranslations.Show t = tr.shows().get(s.slug());
                if (t == null) {
                    continue;
                }
                upsertNoticeTranslation("ticket-open-" + s.slug(), lang, tr.ticketOpenTitle(t.title()),
                        tr.ticketOpenBody(lang, t.title(), tr.venue(s.venue()), tr.ageRating(s.ageRating()), opensAt));
            }
            notices++;
        }
        for (ContentSeed.SeedNotice n : ContentSeed.SERVICE_NOTICES) {
            upsertNotice(n.slug(), "SERVICE", n.title(), n.body(), n.pinned(),
                    now.minus(Duration.ofDays(n.publishedDaysAgo())), null, null);
            for (String lang : SeedTranslations.LANGS) {
                SeedTranslations.Notice t = SeedTranslations.of(lang).notices().get(n.slug());
                if (t != null) {
                    upsertNoticeTranslation(n.slug(), lang, t.title(), t.body());
                }
            }
            notices++;
        }
        return new int[] {banners, notices};
    }

    private void upsertNotice(String slug, String category, String title, String body, boolean pinned,
            Instant publishedAt, Instant ticketOpenAt, Long showId) {
        jdbc.sql("""
                        INSERT INTO notices (slug, category, title, body, pinned, published_at, ticket_open_at, show_id)
                        VALUES (:slug, :category, :title, :body, :pinned, :published, :open, :show) AS new
                        ON DUPLICATE KEY UPDATE category = new.category, title = new.title, body = new.body,
                            pinned = new.pinned, published_at = new.published_at, ticket_open_at = new.ticket_open_at,
                            show_id = new.show_id
                        """)
                .param("slug", slug).param("category", category).param("title", title).param("body", body)
                .param("pinned", pinned).param("published", Timestamp.from(publishedAt))
                .param("open", ticketOpenAt == null ? null : Timestamp.from(ticketOpenAt)).param("show", showId)
                .update();
    }

    private void upsertNoticeTranslation(String noticeSlug, String lang, String title, String body) {
        long noticeId = jdbc.sql("SELECT id FROM notices WHERE slug = :slug").param("slug", noticeSlug)
                .query(Long.class).single();
        jdbc.sql("""
                        INSERT INTO notice_translations (notice_id, lang, title, body)
                        VALUES (:notice, :lang, :title, :body) AS new
                        ON DUPLICATE KEY UPDATE title = new.title, body = new.body
                        """)
                .param("notice", noticeId).param("lang", lang).param("title", title).param("body", body).update();
    }

    private long showIdOf(String slug) {
        return jdbc.sql("SELECT id FROM shows WHERE slug = :s").param("s", slug).query(Long.class).single();
    }

    private Instant lastPerformanceAt(String slug, LocalDate today) {
        return SHOWS.stream().filter(s -> s.slug().equals(slug)).findFirst()
                .flatMap(s -> s.performances().stream().map(p -> at(today, p.day(), p.time())).max(Instant::compareTo))
                .orElse(null);
    }

    private static Instant at(LocalDate today, int dayOffset, LocalTime time) {
        return today.plusDays(dayOffset).atTime(time).atZone(KST).toInstant();
    }

    /** "SEED" + 8자리(예매번호 알파벳). 무작위 예매번호와 같은 형식이다. */
    static String seedCode(int showIndex, int perfIndex, int seq) {
        String alphabet = ReservationCodeGenerator.ALPHABET;
        long n = showIndex * 100_000L + perfIndex * 1_000L + seq;
        char[] out = new char[8];
        for (int i = 7; i >= 0; i--) {
            out[i] = alphabet.charAt((int) (n % alphabet.length()));
            n /= alphabet.length();
        }
        return "SEED" + new String(out);
    }

    private String toJson(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
