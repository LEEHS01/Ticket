package com.ticketing.common;

import java.util.Locale;

import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 응답에 쓸 내용 언어. 요청의 {@code Accept-Language} 헤더로 정한다(쿼리 파라미터는 쓰지 않는다:
 * 목록 API가 정의되지 않은 쿼리를 거부하고, 언어는 자원을 고르는 조건이 아니라 표현 방식이기 때문).
 * <ul>
 *   <li>헤더에 적힌 순서대로 보며 처음 나온 지원 언어를 쓴다(q 값은 보지 않는다. 화면은 언어 하나만 보낸다).</li>
 *   <li>헤더가 없거나 지원 언어가 없으면 한국어(원문).</li>
 *   <li>요청 밖(시드, 예약 작업)에서는 한국어.</li>
 * </ul>
 * 번역은 DB의 번역 표(V6)에 있고, 저장소(Jdbc*Repository)가 이 값으로 LEFT JOIN 한다. 번역 행이 없으면 원문이 나간다.
 */
public enum Lang {
    KO, EN, JA, ZH;

    public static final String HEADER = "Accept-Language";

    /** 번역 표의 lang 값(소문자). */
    public String code() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static Lang current() {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes servlet) {
            return parse(servlet.getRequest().getHeader(HEADER));
        }
        return KO;
    }

    public static Lang parse(String header) {
        if (header == null || header.length() > 200) {
            return KO;
        }
        for (String part : header.split(",")) {
            String tag = part.trim();
            int semi = tag.indexOf(';');
            if (semi >= 0) {
                tag = tag.substring(0, semi).trim();
            }
            int dash = tag.indexOf('-');
            String primary = (dash >= 0 ? tag.substring(0, dash) : tag).toLowerCase(Locale.ROOT);
            for (Lang lang : values()) {
                if (lang.code().equals(primary)) {
                    return lang;
                }
            }
        }
        return KO;
    }
}
