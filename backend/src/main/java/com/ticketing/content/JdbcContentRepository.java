package com.ticketing.content;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.ticketing.common.Lang;

/** 배너·공지(MySQL만). 고정 SQL + 이름 있는 매개변수 바인딩만 쓴다. */
@Repository
public class JdbcContentRepository implements ContentRepository {

    private final JdbcClient jdbc;

    public JdbcContentRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<ContentViews.Banner> findActiveBanners(Instant now, int limit) {
        return jdbc.sql("""
                        SELECT b.id, b.show_id,
                               COALESCE(NULLIF(t.eyebrow, ''), b.eyebrow) AS eyebrow,
                               COALESCE(NULLIF(t.title, ''), b.title) AS title,
                               COALESCE(NULLIF(t.subtitle, ''), b.subtitle) AS subtitle,
                               b.image_url, b.mobile_image_url
                          FROM banners b
                          LEFT JOIN banner_translations t ON t.banner_id = b.id AND t.lang = :lang
                         WHERE (b.starts_at IS NULL OR b.starts_at <= :now)
                           AND (b.ends_at IS NULL OR b.ends_at > :now)
                         ORDER BY b.sort_order, b.id
                         LIMIT :limit
                        """)
                .param("lang", Lang.current().code())
                .param("now", Timestamp.from(now)).param("limit", limit)
                .query((rs, n) -> new ContentViews.Banner(rs.getLong("id"), rs.getLong("show_id"), rs.getString("eyebrow"),
                        rs.getString("title"), rs.getString("subtitle"), rs.getString("image_url"),
                        rs.getString("mobile_image_url")))
                .list();
    }

    @Override
    public long countNotices(ContentViews.NoticeCategory category, Instant now) {
        return jdbc.sql("""
                        SELECT COUNT(*) FROM notices
                         WHERE (:category IS NULL OR category = :category) AND published_at <= :now
                        """)
                .param("category", category == null ? null : category.name()).param("now", Timestamp.from(now))
                .query(Long.class).single();
    }

    @Override
    public List<ContentViews.NoticeSummary> findNotices(ContentViews.NoticeCategory category, Instant now, int offset,
            int limit) {
        return jdbc.sql("""
                        SELECT n.id, n.category, COALESCE(NULLIF(t.title, ''), n.title) AS title, n.pinned,
                               n.published_at, n.ticket_open_at, n.show_id
                          FROM notices n
                          LEFT JOIN notice_translations t ON t.notice_id = n.id AND t.lang = :lang
                         WHERE (:category IS NULL OR n.category = :category) AND n.published_at <= :now
                         ORDER BY n.pinned DESC, n.published_at DESC, n.id DESC
                         LIMIT :limit OFFSET :offset
                        """)
                .param("lang", Lang.current().code())
                .param("category", category == null ? null : category.name()).param("now", Timestamp.from(now))
                .param("limit", limit).param("offset", offset)
                .query((rs, n) -> new ContentViews.NoticeSummary(rs.getLong("id"),
                        ContentViews.NoticeCategory.valueOf(rs.getString("category")), rs.getString("title"),
                        rs.getBoolean("pinned"), instant(rs, "published_at"), instant(rs, "ticket_open_at"),
                        nullableLong(rs, "show_id")))
                .list();
    }

    @Override
    public Optional<ContentViews.Notice> findNotice(long id, Instant now) {
        return jdbc.sql("""
                        SELECT n.id, n.category, COALESCE(NULLIF(t.title, ''), n.title) AS title, n.pinned,
                               n.published_at, n.ticket_open_at, n.show_id,
                               COALESCE(NULLIF(t.body, ''), n.body) AS body
                          FROM notices n
                          LEFT JOIN notice_translations t ON t.notice_id = n.id AND t.lang = :lang
                         WHERE n.id = :id AND n.published_at <= :now
                        """)
                .param("lang", Lang.current().code())
                .param("id", id).param("now", Timestamp.from(now))
                .query((rs, n) -> new ContentViews.Notice(rs.getLong("id"),
                        ContentViews.NoticeCategory.valueOf(rs.getString("category")), rs.getString("title"),
                        rs.getBoolean("pinned"), instant(rs, "published_at"), instant(rs, "ticket_open_at"),
                        nullableLong(rs, "show_id"), rs.getString("body")))
                .optional();
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    private static Long nullableLong(ResultSet rs, String column) throws SQLException {
        long v = rs.getLong(column);
        return rs.wasNull() ? null : v;
    }
}
