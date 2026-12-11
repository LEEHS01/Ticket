package com.ticketing.show;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.ticketing.common.Lang;

/** 모든 쿼리는 고정 SQL + 이름 있는 매개변수 바인딩만 사용한다(검색어 LIKE도 바인딩). */
@Repository
public class JdbcShowRepository implements ShowRepository {

    private static final TypeReference<List<String>> STRINGS = new TypeReference<>() { };
    private static final TypeReference<List<Integer>> INTS = new TypeReference<>() { };

    /** 요청 언어의 번역 열(없으면 NULL). mapShow가 NULL·빈 값이면 원문을 쓴다. */
    private static final String T_COLUMNS = """
            t.title AS t_title, t.tagline AS t_tagline, t.venue AS t_venue, t.age_rating AS t_age_rating,
                               t.cast_members AS t_cast_members, t.description AS t_description, t.notices AS t_notices
            """;

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public JdbcShowRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @Override
    public List<ShowRow> findAll(Genre genre, String likePattern, String region) {
        return jdbc.sql("""
                        SELECT s.*, """ + T_COLUMNS + """
                          FROM shows s
                          LEFT JOIN show_translations t ON t.show_id = s.id AND t.lang = :lang
                         WHERE (:genre IS NULL OR s.genre = :genre)
                           AND (:region IS NULL OR s.region = :region)
                           AND (:pattern IS NULL
                                OR s.title LIKE :pattern ESCAPE '\\\\'
                                OR s.venue LIKE :pattern ESCAPE '\\\\'
                                OR t.title LIKE :pattern ESCAPE '\\\\'
                                OR t.venue LIKE :pattern ESCAPE '\\\\')
                         ORDER BY s.id
                        """)
                .param("lang", Lang.current().code())
                .param("genre", genre == null ? null : genre.name())
                .param("pattern", likePattern)
                .param("region", region)
                .query(this::mapShow)
                .list();
    }

    @Override
    public Optional<ShowRow> findById(long id) {
        return jdbc.sql("""
                        SELECT s.*, """ + T_COLUMNS + """
                          FROM shows s
                          LEFT JOIN show_translations t ON t.show_id = s.id AND t.lang = :lang
                         WHERE s.id = :id
                        """)
                .param("lang", Lang.current().code())
                .param("id", id).query(this::mapShow).optional();
    }

    @Override
    public List<GradeRow> findGrades(Collection<Long> showIds) {
        if (showIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("""
                        SELECT show_id, code, name, price, sort_order FROM grades
                         WHERE show_id IN (:ids) ORDER BY show_id, sort_order
                        """)
                .param("ids", showIds)
                .query((rs, n) -> new GradeRow(rs.getLong("show_id"), rs.getString("code"), rs.getString("name"),
                        rs.getInt("price"), rs.getInt("sort_order")))
                .list();
    }

    @Override
    public List<PerformanceGradeStat> findPerformanceStats(Collection<Long> showIds) {
        if (showIds != null && showIds.isEmpty()) {
            return List.of();
        }
        String sql = showIds == null
                ? """
                  SELECT p.id, p.show_id, p.starts_at, s.grade_code,
                         COUNT(*) AS total, SUM(s.status = 'SOLD') AS sold
                    FROM performances p JOIN seats s ON s.performance_id = p.id
                   GROUP BY p.id, p.show_id, p.starts_at, s.grade_code
                  """
                : """
                  SELECT p.id, p.show_id, p.starts_at, s.grade_code,
                         COUNT(*) AS total, SUM(s.status = 'SOLD') AS sold
                    FROM performances p JOIN seats s ON s.performance_id = p.id
                   WHERE p.show_id IN (:ids)
                   GROUP BY p.id, p.show_id, p.starts_at, s.grade_code
                  """;
        JdbcClient.StatementSpec spec = jdbc.sql(sql);
        if (showIds != null) {
            spec = spec.param("ids", showIds);
        }
        return spec.query((rs, n) -> new PerformanceGradeStat(rs.getLong("id"), rs.getLong("show_id"),
                        rs.getTimestamp("starts_at").toInstant(), rs.getString("grade_code"),
                        rs.getInt("total"), rs.getInt("sold")))
                .list();
    }

    /**
     * v4 랭킹: 공연별 판매 좌석 수(확정 예매만, 취소 제외). since가 null이면 전체 기간.
     * reservations(status, created_at) 범위 → reservation_seats 개수 → 회차 → 공연(장르 조건).
     */
    @Override
    public Map<Long, Integer> findSoldSeats(Instant since, Genre genre) {
        Map<Long, Integer> out = new LinkedHashMap<>();
        jdbc.sql("""
                        SELECT p.show_id, COUNT(*) AS sold
                          FROM reservations r
                          JOIN reservation_seats rs ON rs.reservation_id = r.id
                          JOIN performances p ON p.id = r.performance_id
                          JOIN shows s ON s.id = p.show_id
                         WHERE r.status = 'CONFIRMED'
                           AND (:since IS NULL OR r.created_at >= :since)
                           AND (:genre IS NULL OR s.genre = :genre)
                         GROUP BY p.show_id
                        """)
                .param("since", since == null ? null : Timestamp.from(since))
                .param("genre", genre == null ? null : genre.name())
                .query((rs, n) -> {
                    out.put(rs.getLong("show_id"), rs.getInt("sold"));
                    return null;
                })
                .list();
        return out;
    }

    @Override
    public Optional<PerformanceInfo> findPerformance(long performanceId) {
        return jdbc.sql("""
                        SELECT p.id, p.show_id, p.starts_at,
                               COALESCE(NULLIF(t.title, ''), s.title) AS title,
                               COALESCE(NULLIF(t.venue, ''), s.venue) AS venue, s.sale_opens_at,
                               s.seat_rows, s.seats_per_row, s.aisle_after
                          FROM performances p JOIN shows s ON s.id = p.show_id
                          LEFT JOIN show_translations t ON t.show_id = s.id AND t.lang = :lang
                         WHERE p.id = :id
                        """)
                .param("lang", Lang.current().code())
                .param("id", performanceId)
                .query((rs, n) -> new PerformanceInfo(rs.getLong("id"), rs.getLong("show_id"), rs.getString("title"),
                        rs.getString("venue"), rs.getTimestamp("starts_at").toInstant(),
                        rs.getTimestamp("sale_opens_at").toInstant(), rs.getInt("seat_rows"),
                        rs.getInt("seats_per_row"), read(rs.getString("aisle_after"), INTS)))
                .optional();
    }

    private ShowRow mapShow(ResultSet rs, int rowNum) throws SQLException {
        return new ShowRow(
                rs.getLong("id"),
                text(rs, "title"),
                text(rs, "tagline"),
                Genre.valueOf(rs.getString("genre")),
                text(rs, "venue"),
                rs.getString("region"),
                rs.getTimestamp("sale_opens_at").toInstant(),
                text(rs, "age_rating"),
                rs.getInt("running_minutes"),
                read(text(rs, "cast_members"), STRINGS),
                text(rs, "description"),
                read(text(rs, "notices"), STRINGS),
                rs.getInt("poster_seed"),
                rs.getInt("poster_hue"),
                rs.getInt("seat_rows"),
                rs.getInt("seats_per_row"),
                read(rs.getString("aisle_after"), INTS),
                rs.getTimestamp("created_at").toInstant());
    }

    /** 번역 열(t_열이름)에 값이 있으면 그것을, 없으면 원문 열을 쓴다. */
    private static String text(ResultSet rs, String column) throws SQLException {
        String translated = rs.getString("t_" + column);
        return translated == null || translated.isBlank() ? rs.getString(column) : translated;
    }

    private <T> T read(String value, TypeReference<T> type) {
        try {
            return json.readValue(value, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("JSON 컬럼을 읽을 수 없습니다.", e);
        }
    }
}
