// API 호출은 전부 이 모듈을 거친다.
// 자료형은 docs/ARCHITECTURE.md 4장(v3)과 docs/next/API-v4.md(v4 추가·변경)에 1:1로 맞춘다.
// v3 백엔드에 붙어도 화면이 깨지지 않도록, v4에서 생긴 필드가 응답에 없으면 여기서 기본값을 채운다(normalize*).

import { getLang, t } from './i18n';

export type Genre = 'CONCERT' | 'MUSICAL' | 'PLAY' | 'CLASSIC';
export type SaleStatus = 'UPCOMING' | 'ON_SALE' | 'SOLD_OUT' | 'CLOSED';

export type Grade = { code: string; name: string; price: number };
export type Poster = { seed: number; hue: number };

export type ShowSummary = {
  id: number;
  title: string;
  genre: Genre;
  venue: string;
  firstStartsAt: string;
  lastStartsAt: string;
  saleOpensAt: string;
  minPrice: number;
  maxPrice: number;
  status: SaleStatus;
  remainingSeats: number;
  totalSeats: number;
  rank: number | null;
  poster: Poster;
  // v4
  /** 한 줄 소개(30자 이내). v3 응답이면 '' */
  tagline: string;
  /** 공연장 지역. v3 응답이면 '' */
  region: string;
  /** 공연 등록 시각. v3 응답이면 saleOpensAt */
  createdAt: string;
};

export type PerformanceSummary = {
  id: number;
  startsAt: string;
  status: SaleStatus;
  remainingByGrade: { grade: string; remaining: number; total: number }[];
};

export type VenueInfo = { name: string; region: string; seatCount: number };

export type ShowDetail = ShowSummary & {
  ageRating: string;
  runningMinutes: number;
  cast: string[];
  description: string;
  notices: string[];
  maxSeatsPerBooking: number;
  grades: Grade[];
  performances: PerformanceSummary[];
  // v4. v3 응답이면 이름은 venue, 지역은 '', 좌석 수는 회차 하나의 등급별 좌석 합으로 채운다
  venueInfo: VenueInfo;
};

export type QueueState = {
  queueToken?: string;
  status: 'WAITING' | 'ADMITTED';
  position: number;
  admittedUntil: string | null;
  pollAfterSeconds: number;
};

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'SOLD' | 'MINE';

export type Seat = { id: number; row: string; number: number; grade: string; status: SeatStatus };

export type Hold = { holdId: string; seatIds: number[]; totalPrice: number; expiresAt: string };

export type PerformanceInfo = { id: number; showId: number; showTitle: string; venue: string; startsAt: string };

export type SeatMap = {
  performance: PerformanceInfo;
  grades: Grade[];
  rows: string[];
  seatsPerRow: number;
  aisleAfter: number[];
  seats: Seat[];
  myHold: Hold | null;
};

// v4: 좌석 상태가 없는 배치 정보(상세 화면 미리보기)
export type SeatLayout = {
  performance: PerformanceInfo;
  grades: Grade[];
  rows: string[];
  seatsPerRow: number;
  aisleAfter: number[];
  seats: { row: string; number: number; grade: string }[];
};

export type PaymentMethod = 'CARD' | 'EASY_PAY' | 'BANK_TRANSFER';

export type Reservation = {
  code: string;
  show: { id: number; title: string; venue: string };
  performance: { id: number; startsAt: string };
  seats: { row: string; number: number; grade: string; price: number }[];
  totalPrice: number;
  name: string;
  emailMasked: string;
  status: 'CONFIRMED' | 'CANCELLED';
  createdAt: string;
  cancelledAt: string | null;
  /** v4. v3에서 만든 예매는 CARD로 본다 */
  paymentMethod: PaymentMethod;
};

// v4: 배너·공지·랭킹
export type Banner = {
  id: number;
  showId: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  mobileImageUrl: string | null;
};

export type NoticeCategory = 'TICKET_OPEN' | 'SERVICE';
export type NoticeSummary = {
  id: number;
  category: NoticeCategory;
  title: string;
  pinned: boolean;
  publishedAt: string;
  ticketOpenAt: string | null;
  showId: number | null;
};
export type Notice = NoticeSummary & { body: string };
export type NoticePage = { notices: NoticeSummary[]; page: number; totalPages: number; totalCount: number };

export type RankingPeriod = 'DAILY' | 'WEEKLY' | 'ALL';
export type RankingItem = { rank: number; show: ShowSummary; share: number };
export type Rankings = { rankedAt: string; period: RankingPeriod; items: RankingItem[] };

export type ApiErrorBody = {
  error: { code: string; message: string; requestId: string; details?: unknown };
};

export type ShowQuery = {
  genre?: Genre;
  q?: string;
  status?: SaleStatus;
  sort?: 'date' | 'ranking' | 'opening';
  region?: string;
};

/** GET /api/version: 지금 응답한 백엔드의 버전·커밋·사이트 이름. 예전 백엔드는 version만 준다 */
export type BackendVersion = { version: string; commit: string; site: string };

// v3: 계정과 로그인 상태
export type User = { id: number; email: string; name: string };
export type AuthState = { user: User | null; csrfToken: string };

/** 계약의 오류 코드 + 프론트 전용 NETWORK_ERROR / BAD_RESPONSE */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'SHOW_NOT_FOUND'
  | 'PERFORMANCE_NOT_FOUND'
  | 'NOTICE_NOT_FOUND'
  | 'NOT_ON_SALE'
  | 'SOLD_OUT'
  | 'QUEUE_TOKEN_INVALID'
  | 'QUEUE_NOT_ADMITTED'
  | 'SEAT_TAKEN'
  | 'HOLD_NOT_FOUND'
  | 'HOLD_EXPIRED'
  | 'RESERVATION_NOT_FOUND'
  | 'UNAUTHENTICATED'
  | 'CSRF_INVALID'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'EMAIL_TAKEN'
  | 'BOOKING_LIMIT_EXCEEDED'
  | 'ALREADY_CANCELLED'
  | 'PERFORMANCE_CLOSED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'BAD_RESPONSE'
  | (string & {});

type ClientError = 'unknown' | 'timeout' | 'offline' | 'unreadable' | 'tooMany' | 'server' | 'http';

/**
 * 오류 문구를 지금 화면 언어로.
 * 백엔드의 오류 문구는 한국어로 고정돼 있다. 한국어 화면은 그 문구를 그대로 쓰고(상황별 세부 문구 유지),
 * 다른 언어에서는 오류 코드로 사전의 문구를 고른다. 사전에 없는 코드는 상태 코드에 맞는 일반 문구로 대신한다.
 */
function localizedMessage(code: string, status: number, server: string | undefined, client: ClientError | undefined): string {
  const e = t().err;
  if (client) return client === 'http' ? e.http(status) : e[client];
  if (getLang() === 'ko' && server) return server;
  return e.code[code] ?? (status === 429 ? e.tooMany : status >= 500 ? e.server : e.http(status));
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string | null;
  readonly retryAfterSec: number | null;
  readonly details: unknown;

  constructor(opts: {
    code: ErrorCode;
    /** 서버가 준 문구(한국어 고정). 한국어 화면에서만 그대로 쓴다 */
    message?: string;
    /** 서버 응답 없이 화면에서 만든 오류의 종류 */
    client?: ClientError;
    status: number;
    requestId?: string | null;
    retryAfterSec?: number | null;
    details?: unknown;
  }) {
    super(opts.message ?? '');
    this.name = 'ApiError';
    this.code = opts.code;
    this.status = opts.status;
    this.requestId = opts.requestId ?? null;
    this.retryAfterSec = opts.retryAfterSec ?? null;
    this.details = opts.details;
    // message는 읽을 때마다 지금 화면 언어로 만든다(언어를 바꾸면 이미 떠 있는 오류 문구도 따라 바뀐다)
    const server = opts.message;
    const client = opts.client;
    Object.defineProperty(this, 'message', {
      configurable: true,
      get: () => localizedMessage(this.code, this.status, server, client),
    });
  }

  /** 서버가 처리했는지 확정할 수 없는 실패 → 예매 확정은 같은 Idempotency-Key로 재시도 */
  get isRetryable(): boolean {
    return this.code === 'NETWORK_ERROR' || this.code === 'RATE_LIMITED' || this.status >= 500;
  }

  /**
   * 서버 쪽 일시 장애(5xx). 예매 진행 요청은 임시 저장소 장애 때 503을 준다.
   * 코드 이름에 기대지 않고 상태 코드로 판단하고, 문구는 서버 message를 그대로 쓴다.
   */
  get isServerTrouble(): boolean {
    return this.status >= 500;
  }

  /** v4 엔드포인트가 없는 백엔드(v3)에 붙었을 때의 404 */
  get isMissingEndpoint(): boolean {
    return this.status === 404 || this.status === 405;
  }

  /** 문의용 요청 ID: 서버 오류(5xx)일 때만 화면에 보여 준다 */
  get supportId(): string | null {
    return this.status >= 500 ? this.requestId : null;
  }

  /** SEAT_TAKEN의 details.seatIds */
  get takenSeatIds(): number[] {
    const d = this.details as { seatIds?: unknown } | undefined;
    return Array.isArray(d?.seatIds) ? d.seatIds.filter((x): x is number => typeof x === 'number') : [];
  }
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  return new ApiError({ code: 'BAD_RESPONSE', status: 0, client: 'unknown' });
}

export function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

const TIMEOUT_MS = 10_000;

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const sec = Number(value);
  if (Number.isFinite(sec) && sec >= 0) return Math.ceil(sec);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

function isApiErrorBody(v: unknown): v is ApiErrorBody {
  if (typeof v !== 'object' || v === null || !('error' in v)) return false;
  const e = (v as { error: unknown }).error;
  return (
    typeof e === 'object' && e !== null &&
    typeof (e as { code?: unknown }).code === 'string' &&
    typeof (e as { message?: unknown }).message === 'string'
  );
}

type Req = {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** 204처럼 본문 없는 성공을 허용 */
  allowEmpty?: boolean;
};

async function rawRequest<T>(path: string, init: Req = {}): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  const onAbort = () => controller.abort();
  init.signal?.addEventListener('abort', onAbort, { once: true });

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        // 공연·공지처럼 DB에 든 글을 고른 화면 언어로 받는다(번역이 없으면 서버가 한국어 원문을 준다)
        'Accept-Language': getLang(),
        ...(init.body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
        ...init.headers,
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    if (init.signal?.aborted && !timedOut) throw err; // 화면 이탈: 호출자가 무시
    throw new ApiError({
      code: 'NETWORK_ERROR',
      status: 0,
      client: timedOut ? 'timeout' : 'offline',
    });
  } finally {
    window.clearTimeout(timer);
    init.signal?.removeEventListener('abort', onAbort);
  }

  const text = await res.text().catch(() => '');
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (res.ok) {
    if (data === null && !init.allowEmpty) {
      throw new ApiError({ code: 'BAD_RESPONSE', status: res.status, client: 'unreadable' });
    }
    return data as T;
  }

  const retryAfterSec = parseRetryAfter(res.headers.get('Retry-After'));
  if (isApiErrorBody(data)) {
    throw new ApiError({
      code: data.error.code,
      message: data.error.message,
      status: res.status,
      requestId: typeof data.error.requestId === 'string' ? data.error.requestId : null,
      retryAfterSec,
      details: data.error.details,
    });
  }
  throw new ApiError({
    code: res.status === 429 ? 'RATE_LIMITED' : res.status >= 500 ? 'INTERNAL_ERROR' : 'BAD_RESPONSE',
    status: res.status,
    retryAfterSec,
    client: res.status === 429 ? 'tooMany' : res.status >= 500 ? 'server' : 'http',
  });
}

// ── 인증·CSRF (v3) ──
// 세션은 HttpOnly 쿠키라 자바스크립트로 읽지 않는다(같은 출처 fetch에 자동으로 붙음).
// csrfToken은 이 모듈의 메모리에만 둔다. 어떤 저장소에도 넣지 않는다.
let csrfToken: string | null = null;
let csrfLoading: Promise<void> | null = null;
let authListener: ((s: AuthState) => void) | null = null;
let unauthListener: ((e: ApiError) => void) | null = null;

/** 로그인 상태를 받을 때마다(me·login·signup) 알려 줄 곳 */
export function onAuthState(fn: ((s: AuthState) => void) | null) {
  authListener = fn;
}

/** 어디서든 401 UNAUTHENTICATED(세션 만료)를 받으면 알려 줄 곳 */
export function onUnauthenticated(fn: ((e: ApiError) => void) | null) {
  unauthListener = fn;
}

function acceptAuth(s: AuthState): AuthState {
  if (typeof s?.csrfToken === 'string') csrfToken = s.csrfToken;
  authListener?.(s);
  return s;
}

/** GET /auth/me로 로그인 상태와 새 csrfToken을 받는다(동시에 여러 번 불려도 요청은 하나) */
function refreshAuth(): Promise<void> {
  if (!csrfLoading) {
    csrfLoading = rawRequest<AuthState>('/auth/me')
      .then((s) => void acceptAuth(s))
      .finally(() => {
        csrfLoading = null;
      });
  }
  return csrfLoading;
}

/**
 * 모든 API 요청의 입구.
 * - GET·HEAD 외에는 X-CSRF-Token을 붙인다(토큰이 아직 없으면 먼저 /auth/me).
 * - 403 CSRF_INVALID면 토큰을 다시 받아 한 번만 재시도한다.
 * - 401 UNAUTHENTICATED면 등록된 처리기(로그인 상태 비우기 + 로그인 화면)로 알린다.
 */
async function request<T>(path: string, init: Req = {}, retried = false): Promise<T> {
  const method = init.method ?? 'GET';
  const unsafe = method !== 'GET';
  if (unsafe && !csrfToken) await refreshAuth();
  try {
    return await rawRequest<T>(path, {
      ...init,
      headers: { ...init.headers, ...(unsafe && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}) },
    });
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.code === 'CSRF_INVALID' && unsafe && !retried) {
        await refreshAuth();
        return request<T>(path, init, true);
      }
      if (err.code === 'UNAUTHENTICATED') unauthListener?.(err);
    }
    throw err;
  }
}

const tokenHeader = (queueToken: string) => ({ 'X-Queue-Token': queueToken });
const enc = (v: string | number) => encodeURIComponent(String(v));

// ── v3 응답에 없는 v4 필드 채우기 ──
type Partially<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

function normalizeShow<T extends Partially<ShowSummary, 'tagline' | 'region' | 'createdAt'>>(s: T): T & ShowSummary {
  return {
    ...s,
    tagline: typeof s.tagline === 'string' ? s.tagline : '',
    region: typeof s.region === 'string' ? s.region : '',
    createdAt: typeof s.createdAt === 'string' ? s.createdAt : s.saleOpensAt,
  } as T & ShowSummary;
}

function normalizeDetail(d: Partially<ShowDetail, 'tagline' | 'region' | 'createdAt' | 'venueInfo'>): ShowDetail {
  const base = normalizeShow(d);
  const firstPerf = d.performances[0];
  const seatCount = firstPerf ? firstPerf.remainingByGrade.reduce((n, g) => n + g.total, 0) : 0;
  const info = d.venueInfo;
  return {
    ...base,
    venueInfo: {
      name: info?.name || d.venue,
      region: info?.region || base.region,
      seatCount: info?.seatCount || seatCount,
    },
  };
}

function normalizeReservation(r: Partially<Reservation, 'paymentMethod'>): Reservation {
  return { ...r, paymentMethod: r.paymentMethod ?? 'CARD' };
}

export const api = {
  // 버전(푸터 표시용). 예전 백엔드처럼 commit·site가 없으면 '-'
  version(signal?: AbortSignal): Promise<BackendVersion> {
    const str = (v: unknown) => (typeof v === 'string' && v ? v : '-');
    return rawRequest<Partial<BackendVersion>>('/version', { signal }).then((v) => ({ version: str(v.version), commit: str(v.commit), site: str(v.site) }));
  },

  // 인증
  async me(): Promise<AuthState> {
    return acceptAuth(await rawRequest<AuthState>('/auth/me'));
  },
  async signup(body: { email: string; password: string; name: string }): Promise<AuthState> {
    return acceptAuth(await request<AuthState>('/auth/signup', { method: 'POST', body }));
  },
  async login(body: { email: string; password: string }): Promise<AuthState> {
    return acceptAuth(await request<AuthState>('/auth/login', { method: 'POST', body }));
  },
  async logout(): Promise<void> {
    await request<void>('/auth/logout', { method: 'POST', allowEmpty: true });
    csrfToken = null;
    await refreshAuth().catch(() => undefined); // 익명 세션의 새 토큰
  },

  // 내 예매
  myReservations(signal?: AbortSignal): Promise<Reservation[]> {
    return request<{ reservations: Reservation[] }>('/me/reservations', { signal }).then((r) => r.reservations.map(normalizeReservation));
  },
  cancelMyReservation(code: string): Promise<Reservation> {
    return request<Reservation>(`/me/reservations/${enc(code)}/cancel`, { method: 'POST' }).then(normalizeReservation);
  },

  // 공연
  listShows(query: ShowQuery, signal?: AbortSignal): Promise<ShowSummary[]> {
    const p = new URLSearchParams();
    if (query.genre) p.set('genre', query.genre);
    if (query.q) p.set('q', query.q);
    if (query.status) p.set('status', query.status);
    if (query.sort) p.set('sort', query.sort);
    if (query.region) p.set('region', query.region);
    const qs = p.toString();
    return request<{ shows: ShowSummary[] }>(`/shows${qs ? `?${qs}` : ''}`, { signal }).then((r) => r.shows.map(normalizeShow));
  },
  getShow(id: number, signal?: AbortSignal): Promise<ShowDetail> {
    return request<ShowDetail>(`/shows/${enc(id)}`, { signal }).then(normalizeDetail);
  },

  // v4: 메인 배너, 공지, 랭킹, 좌석 배치 미리보기 (토큰·로그인 불필요)
  banners(signal?: AbortSignal): Promise<Banner[]> {
    return request<{ banners: Banner[] }>('/banners', { signal }).then((r) => (Array.isArray(r.banners) ? r.banners.slice(0, 6) : []));
  },
  notices(query: { category?: NoticeCategory; page?: number; size?: number }, signal?: AbortSignal): Promise<NoticePage> {
    const p = new URLSearchParams();
    if (query.category) p.set('category', query.category);
    if (query.page) p.set('page', String(query.page));
    if (query.size) p.set('size', String(query.size));
    const qs = p.toString();
    return request<NoticePage>(`/notices${qs ? `?${qs}` : ''}`, { signal });
  },
  notice(id: number, signal?: AbortSignal): Promise<Notice> {
    return request<Notice>(`/notices/${enc(id)}`, { signal });
  },
  rankings(query: { genre?: Genre; period?: RankingPeriod }, signal?: AbortSignal): Promise<Rankings> {
    const p = new URLSearchParams();
    if (query.genre) p.set('genre', query.genre);
    if (query.period) p.set('period', query.period);
    const qs = p.toString();
    return request<Rankings>(`/rankings${qs ? `?${qs}` : ''}`, { signal }).then((r) => ({
      ...r,
      items: r.items.map((it) => ({ ...it, show: normalizeShow(it.show) })),
    }));
  },
  layout(performanceId: number, signal?: AbortSignal): Promise<SeatLayout> {
    return request<SeatLayout>(`/performances/${enc(performanceId)}/layout`, { signal });
  },

  // 대기열
  enterQueue(performanceId: number): Promise<QueueState> {
    return request<QueueState>('/queue/enter', { method: 'POST', body: { performanceId } });
  },
  queueStatus(queueToken: string, signal?: AbortSignal): Promise<QueueState> {
    return request<QueueState>('/queue/status', { headers: tokenHeader(queueToken), signal });
  },
  leaveQueue(queueToken: string): Promise<void> {
    return request<void>('/queue', { method: 'DELETE', headers: tokenHeader(queueToken), allowEmpty: true });
  },

  // 좌석
  getSeats(performanceId: number, queueToken: string, signal?: AbortSignal): Promise<SeatMap> {
    return request<SeatMap>(`/performances/${enc(performanceId)}/seats`, { headers: tokenHeader(queueToken), signal });
  },
  holdSeats(performanceId: number, seatIds: number[], queueToken: string): Promise<Hold> {
    return request<Hold>(`/performances/${enc(performanceId)}/holds`, {
      method: 'POST',
      body: { seatIds },
      headers: tokenHeader(queueToken),
    });
  },
  releaseHold(holdId: string, queueToken: string): Promise<void> {
    return request<void>(`/holds/${enc(holdId)}`, { method: 'DELETE', headers: tokenHeader(queueToken), allowEmpty: true });
  },

  // 예매
  createReservation(holdId: string, queueToken: string, idempotencyKey: string, paymentMethod: PaymentMethod): Promise<Reservation> {
    // 계약 v4: paymentMethod가 없으면 CARD. 기본값은 보내지 않아 정의 밖 필드를 거부하는 v3 백엔드와도 맞는다.
    return request<Reservation>('/reservations', {
      method: 'POST',
      body: paymentMethod === 'CARD' ? { holdId } : { holdId, paymentMethod },
      headers: { ...tokenHeader(queueToken), 'Idempotency-Key': idempotencyKey },
    }).then(normalizeReservation);
  },
};
