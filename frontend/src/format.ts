// 시각은 서버가 UTC ISO 문자열로 주고, 화면은 한국 시간으로 보여 준다(언어를 바꿔도 시간대는 한국 시간 그대로).
// 표기 규칙: docs/next/benchmark/02-design-basis.md 1.3 (가격 154,000원, 기간 2026.12.03 ~ 12.21, 오픈 11.28(금) 20:00)
// 언어별 차이(요일 이름, 날짜 순서, 12·24시간, 통화 표기)는 i18n 사전의 fmt 항목과 Intl이 정한다. 통화는 어느 언어에서나 원화.
import type { Genre, PaymentMethod, SaleStatus } from './api';
import { getLang, t } from './i18n';

const TZ = 'Asia/Seoul';

// 날짜 계산용(연·월·일 숫자): 언어와 무관하게 한 번만 만든다
const fmtYmd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric' });

// 표시용 Intl 객체는 언어별로 한 번씩만 만든다
type Fmts = { weekday: Intl.DateTimeFormat; weekdayLong: Intl.DateTimeFormat; month: Intl.DateTimeFormat; hm: Intl.DateTimeFormat; num: Intl.NumberFormat };
const fmtCache = new Map<string, Fmts>();
function fmts(): Fmts {
  const lang = getLang();
  let f = fmtCache.get(lang);
  if (!f) {
    const { locale, fmt } = t();
    f = {
      weekday: new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: 'short' }),
      weekdayLong: new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: 'long' }),
      month: new Intl.DateTimeFormat(locale, { timeZone: TZ, month: 'short' }),
      hm: fmt.hour12
        ? new Intl.DateTimeFormat(locale, { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true })
        : new Intl.DateTimeFormat(locale, { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      num: new Intl.NumberFormat(locale),
    };
    fmtCache.set(lang, f);
  }
  return f;
}

export function dateParts(iso: string | number) {
  const date = new Date(iso);
  const p = fmtYmd.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => p.find((x) => x.type === type)?.value ?? '';
  return { year: Number(pick('year')), month: Number(pick('month')), day: Number(pick('day')), weekday: fmts().weekday.format(date) };
}

const pad = (n: number) => String(n).padStart(2, '0');
const mdy = () => t().fmt.dateStyle === 'mdy';
const monthName = (iso: string | number) => fmts().month.format(new Date(iso));

/** 천 단위 구분 숫자 */
export function num(n: number) {
  return fmts().num.format(n);
}

/** 요일 전체 이름(화면 낭독용): 수요일 / Wednesday */
export function weekdayLong(iso: string | number) {
  return fmts().weekdayLong.format(new Date(iso));
}

/** 한국 시간 날짜 키 "2026-11-21" */
export function dayKey(iso: string | number) {
  const d = dateParts(iso);
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

/** 19:30 / 7:30 PM */
export function hm(iso: string) {
  return fmts().hm.format(new Date(iso));
}

/** 12.03 / Dec 3 */
function monthDay(iso: string | number) {
  const d = dateParts(iso);
  return mdy() ? `${monthName(iso)} ${d.day}` : `${pad(d.month)}${t().fmt.dateSep}${pad(d.day)}`;
}

/** 2026.11.20 / Nov 20, 2026 */
export function dotDate(iso: string | number) {
  const d = dateParts(iso);
  return mdy() ? `${monthDay(iso)}, ${d.year}` : `${d.year}${t().fmt.dateSep}${monthDay(iso)}`;
}

/** 12.03(수) / Wed, Dec 3 */
export function shortDate(iso: string) {
  const d = dateParts(iso);
  return mdy() ? `${d.weekday}, ${monthDay(iso)}` : `${monthDay(iso)}(${d.weekday})`;
}

/** 12.03(수) 19:30 / Wed, Dec 3, 7:30 PM */
export function shortDateTime(iso: string) {
  return mdy() ? `${shortDate(iso)}, ${hm(iso)}` : `${shortDate(iso)} ${hm(iso)}`;
}

/** 2026.12.03(수) 19:30 / Wed, Dec 3, 2026, 7:30 PM */
export function fullDateTime(iso: string) {
  const d = dateParts(iso);
  return mdy() ? `${d.weekday}, ${dotDate(iso)}, ${hm(iso)}` : `${dotDate(iso)}(${d.weekday}) ${hm(iso)}`;
}

/** 12월 3일 (수) / Wed, Dec 3 */
export function koreanDay(iso: string) {
  const d = dateParts(iso);
  return t().fmt.monthDay(d.month, d.day, d.weekday);
}

/** 공연 기간. 2026.12.03 ~ 12.21, 해가 바뀌면 2026.12.28 ~ 2027.01.04, 같은 날이면 하나만. 영어: Dec 3 – Dec 21, 2026 */
export function periodLabel(first: string, last: string) {
  const a = dateParts(first);
  const b = dateParts(last);
  if (dayKey(first) === dayKey(last)) return dotDate(first);
  if (mdy()) return a.year === b.year ? `${monthDay(first)} – ${dotDate(last)}` : `${dotDate(first)} – ${dotDate(last)}`;
  return `${dotDate(first)} ~ ${a.year === b.year ? monthDay(last) : dotDate(last)}`;
}

/** 짧은 기간(모바일 배너): 12.02 ~ 12.05 / Dec 2 – Dec 5 */
export function shortPeriod(first: string, last: string) {
  if (dayKey(first) === dayKey(last)) return monthDay(first);
  return `${monthDay(first)} ${mdy() ? '–' : '~'} ${monthDay(last)}`;
}

/** 오늘(한국 시간)부터 남은 날 수. 0이면 오늘, 음수면 지난 날 */
export function daysUntil(iso: string, now = Date.now()) {
  const [y1, m1, d1] = dayKey(now).split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = dayKey(iso).split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** 오픈 일시: 오늘 14:00 / 내일 11:00 / 11.28(금) 20:00 */
export function openLabel(iso: string, now = Date.now()) {
  const n = daysUntil(iso, now);
  if (n === 0) return t().fmt.today(hm(iso));
  if (n === 1) return t().fmt.tomorrow(hm(iso));
  return shortDateTime(iso);
}

/** 오픈까지 남은 날 표시: D-3, D-1, 오늘 오픈. 4일 이상이면 null(머리표는 '오픈 예정') */
export function dDayLabel(iso: string, now = Date.now()): string | null {
  const n = daysUntil(iso, now);
  if (n <= 0) return t().fmt.opensToday;
  if (n <= 3) return `D-${n}`;
  return null;
}

/** 큰 D-n 표시(강조 카드): D-12, D-DAY */
export function dDayShort(iso: string, now = Date.now()) {
  const n = daysUntil(iso, now);
  return n <= 0 ? 'D-DAY' : `D-${n}`;
}

/** 남은 시간: 2일 03:12:45 / 03:12:45 */
export function longCountdown(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const c = `${pad(h)}:${pad(m)}:${pad(r)}`;
  return d > 0 ? t().fmt.daysAnd(d, c) : c;
}

export function won(n: number) {
  return t().fmt.won(num(n));
}

/** 예매번호를 4자씩 끊어 읽기 쉽게(복사 값은 원본 그대로) */
export function groupCode(code: string) {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

/** mm:ss */
export function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** 화면 낭독용: 4분 12초 */
export function spokenDuration(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return t().fmt.duration(m, s % 60);
}

/** 판매 상태 이름 */
export const statusLabel = (s: SaleStatus) => t().status[s];

/** 장르 이름 */
export const genreLabel = (g: Genre) => t().genre[g];

export const GENRES: Genre[] = ['CONCERT', 'MUSICAL', 'PLAY', 'CLASSIC'];

/** 주소용 장르 이름: /genre/musical */
export const GENRE_SLUG: Record<Genre, string> = {
  CONCERT: 'concert',
  MUSICAL: 'musical',
  PLAY: 'play',
  CLASSIC: 'classic',
};

export function genreFromSlug(slug: string | null | undefined): Genre | null {
  if (!slug) return null;
  const v = slug.toLowerCase();
  return GENRES.find((g) => GENRE_SLUG[g] === v || g === slug.toUpperCase()) ?? null;
}

/** 결제 수단 이름 */
export const paymentLabel = (m: PaymentMethod) => t().pay[m];
/** 결제 수단 이름 + (모의) */
export const paymentMock = (m: PaymentMethod) => t().pay.mock(t().pay[m]);

export function seatLabel(s: { row: string; number: number }) {
  return t().fmt.seat(s.row, s.number);
}

/** 등급 이름: 계약의 Grade.name이 있으면 그것, 없으면 코드 + 석 */
/**
 * 좌석 등급 이름. 서버는 "VIP석"처럼 한국어 이름을 주는데, 종류가 정해진 값이라 화면 사전(gradeNames)에서 바꾼다.
 * 사전에 없는 이름은 받은 그대로 보여 준다.
 */
export function gradeLabel(name: string) {
  return t().gradeNames[name] ?? name;
}

export function gradeName(code: string, grades?: { code: string; name: string }[]) {
  const name = grades?.find((g) => g.code === code)?.name;
  return name ? gradeLabel(name) : t().fmt.gradeFallback(code);
}

/** 공연장 지역("서울"). 서버 값은 검색 조건으로도 쓰는 키라 그대로 두고, 보여 줄 때만 사전(regions)에서 바꾼다. */
export function regionLabel(region: string) {
  return t().regions[region] ?? region;
}

/** 줄바꿈이 있는 글의 첫 줄 */
export function firstLine(text: string) {
  return text.split('\n')[0]?.trim() ?? '';
}
