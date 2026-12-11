import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { api, toApiError, type ApiError, type PaymentMethod, type ShowDetail } from '../api';
import { useAuth } from '../auth';
import { clearBooking, getBooking, setHold, type BookingSession } from '../booking';
import { invalidate, useResource } from '../data';
import { clock, fullDateTime, gradeLabel, paymentLabel, seatLabel, spokenDuration, won } from '../format';
import { useBookingChrome, usePageTitle } from '../shell';
import { Badge, Notice, retryWaitSec, Spinner, useCountdown, useSecondsUntil } from '../components/bits';
import { Icon } from '../components/Icon';
import { Dialog } from '../components/overlay';
import { PosterArt } from '../components/PosterArt';
import { uuidv4 } from '../uuid';
import { t } from '../i18n';

export function ConfirmPage() {
  const { performanceId: pid } = useParams();
  const perfId = Number(pid);
  usePageTitle(t().confirm.title);
  // sessionStorage는 처음 한 번만 읽는다(확정 직후 clearBooking 뒤 다시 렌더될 때 예외가 나지 않게)
  const [s] = useState(() => getBooking(perfId));
  if (!s) return <Navigate to={`/book/${perfId}/queue`} replace />;
  if (!s.hold || Date.parse(s.hold.expiresAt) <= Date.now()) {
    return (
      <Navigate
        to={`/book/${perfId}/seats`}
        replace
        state={s.hold ? { notice: { tone: 'warn', title: t().confirm.holdExpired, message: t().confirm.pickAgainMsg } } : undefined}
      />
    );
  }
  return <ConfirmView perfId={perfId} session={s} hold={s.hold} />;
}

const METHODS: PaymentMethod[] = ['CARD', 'EASY_PAY', 'BANK_TRANSFER'];

/** 이메일 가리기(화면 표시용): ab***@example.com */
function maskEmail(email: string) {
  const [l = '', d = ''] = email.split('@');
  return `${l.slice(0, Math.min(2, l.length))}***@${d}`;
}

/**
 * 예매 확인·결제(03 문서 4.9, 5.1).
 * 예매 정보 → 예매자(계정) → 티켓 수령(모바일 티켓) → 모의 결제 수단(입력칸 없음) → 동의 → 결제하고 예매 완료.
 * 실제 결제는 없다. 고른 수단 이름만 예매에 기록된다(계약 v4 paymentMethod).
 */
function ConfirmView({ perfId, session, hold }: { perfId: number; session: BookingSession; hold: NonNullable<BookingSession['hold']> }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const left = useSecondsUntil(hold.expiresAt) ?? 0;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('CARD');
  const [agree, setAgree] = useState({ cancel: false, share: false });
  const [policy, setPolicy] = useState(false);
  const [expired, setExpired] = useState(false);
  const keyRef = useRef<string | null>(null);
  const inFlight = useRef(false);
  const finished = useRef(false); // 화면을 떠나는 중이면 더는 상태를 바꾸지 않는다
  const wait = useCountdown(retryWaitSec(error), error);
  useBookingChrome('confirm', t().confirm.title, hold.expiresAt, t().confirm.holdTimeLeft);

  // 포스터용 공연 정보(실패해도 예매에는 영향 없음)
  const [show] = useResource<ShowDetail>(session.showId ? `show:${session.showId}` : null, (signal) => api.getShow(session.showId!, signal));
  const s = show.kind === 'ready' ? show.data : null;

  const backToSeats = (title: string, message: string) => {
    finished.current = true;
    navigate(`/book/${perfId}/seats`, { replace: true, state: { notice: { tone: 'warn', title, message } } });
  };

  useEffect(() => {
    if (left > 0 || inFlight.current || finished.current) return;
    setHold(perfId, null);
    setExpired(true);
  }, [left, perfId]);

  const allAgreed = agree.cancel && agree.share;

  async function confirm() {
    if (inFlight.current || wait > 0 || !allAgreed) return;
    // 같은 선점(holdId)을 다시 확정하는 것은 같은 제출의 재시도 → 같은 멱등키
    if (!keyRef.current) keyRef.current = uuidv4();
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const reservation = await api.createReservation(hold.holdId, session.queueToken, keyRef.current, method);
      finished.current = true;
      clearBooking();
      invalidate('show'); // 잔여석이 바뀌었다
      invalidate('rank');
      navigate('/complete', { replace: true, state: { reservation } });
      return;
    } catch (err) {
      const e = toApiError(err);
      if (!e.isRetryable) keyRef.current = null;
      switch (e.code) {
        case 'UNAUTHENTICATED':
          finished.current = true; // 로그인 화면으로 보내는 일은 AuthProvider가 한다
          return;
        case 'HOLD_EXPIRED':
          setHold(perfId, null);
          backToSeats(t().confirm.holdLost, e.message);
          return;
        case 'SEAT_TAKEN':
          setHold(perfId, null);
          backToSeats(t().confirm.alreadySold, e.message);
          return;
        case 'QUEUE_TOKEN_INVALID':
          finished.current = true;
          clearBooking();
          navigate(`/book/${perfId}/queue`, {
            replace: true,
            state: { showId: session.showId, notice: { tone: 'warn', title: t().confirm.requeuedTitle, message: t().confirm.requeuedBody } },
          });
          return;
        case 'QUEUE_NOT_ADMITTED':
          finished.current = true;
          navigate(`/book/${perfId}/queue`, { replace: true });
          return;
        default:
          setError(e);
      }
    } finally {
      inFlight.current = false;
      if (!finished.current) setPending(false);
    }
  }

  const urgent = left < 60;
  const meta = session.meta;
  const retrying = !!error?.isRetryable && keyRef.current !== null;
  const cta = pending ? (
    <><Spinner /> {t().confirm.booking}</>
  ) : wait > 0 ? (
    t().common.retryIn(wait)
  ) : retrying ? (
    t().common.retry
  ) : (
    t().confirm.submit
  );
  const ctaDisabled = pending || wait > 0 || !allAgreed;

  return (
    <div className="page page--confirm">
      <div className="wrap confirm">
        <h1 className="sr-only" tabIndex={-1}>{t().confirm.title}</h1>
        <p className="sr-only" aria-live="assertive">
          {left === 60 ? t().confirm.oneMinute : left === 10 ? t().confirm.tenSeconds : ''}
        </p>
        <div className="confirm__main">
          <section className="csec" aria-labelledby="c1">
            <h2 id="c1" className="csec__title">{t().confirm.sec1}</h2>
            <div className="cbox">
              <div className="cbox__show">
                <span className="thumb thumb--72" aria-hidden="true">
                  {s && <PosterArt showId={s.id} poster={s.poster} title={s.title} genre={s.genre} eager />}
                </span>
                <div>
                  <p className="cbox__title">{s?.title ?? meta?.showTitle}</p>
                  {meta && <p className="cbox__meta">{fullDateTime(meta.startsAt)} · {s?.venue ?? meta.venue}</p>}
                </div>
              </div>
              <dl className="cbox__seats">
                <dt>{t().common.seats}</dt>
                <dd>
                  <ul>
                    {session.heldSeats.map((st) => (
                      <li key={st.id}>
                        <span className="cbox__pos">{seatLabel(st)}</span>
                        <span className="cbox__grade">{gradeLabel(st.gradeName)}</span>
                        <span className="cbox__price">{won(st.price)}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </dl>
              <Link className="text-btn cbox__again" to={`/book/${perfId}/seats`}>{t().confirm.pickAgain}</Link>
            </div>
          </section>

          <section className="csec" aria-labelledby="c2">
            <div className="csec__head">
              <h2 id="c2" className="csec__title">{t().confirm.sec2}</h2>
              <span className="csec__aside">{t().confirm.byAccount}</span>
            </div>
            {user && (
              <dl className="buyer">
                <div><dt>{t().common.name}</dt><dd>{user.name}</dd></div>
                <div><dt>{t().common.email}</dt><dd>{maskEmail(user.email)}</dd></div>
              </dl>
            )}
          </section>

          <section className="csec" aria-labelledby="c3">
            <h2 id="c3" className="csec__title">{t().confirm.sec3}</h2>
            <label className="rcard rcard--wide">
              <input type="radio" className="radio-dot" name="delivery" checked readOnly />
              <span className="rcard__name">{t().confirm.mobileTicket}</span>
              <span className="rcard__aux">{t().confirm.seeInMy}</span>
            </label>
          </section>

          <section className="csec" aria-labelledby="c4">
            <div className="csec__head">
              <h2 id="c4" className="csec__title">{t().confirm.sec4}</h2>
              <Badge kind="mock">{t().confirm.mockPay}</Badge>
            </div>
            <fieldset className="paygrid">
              <legend className="sr-only">{t().confirm.payMethod}</legend>
              {METHODS.map((m) => (
                <label key={m} className="rcard">
                  <input type="radio" className="radio-dot" name="pay" value={m} checked={method === m} onChange={() => setMethod(m)} />
                  <span className="rcard__name">{paymentLabel(m)}</span>
                </label>
              ))}
            </fieldset>
            <p className="csec__note">{t().confirm.payNote}</p>
          </section>

          <section className="csec" aria-labelledby="c5">
            <h2 id="c5" className="csec__title">{t().confirm.sec5}</h2>
            <div className="agree">
              <label className="check check--all">
                <input
                  type="checkbox"
                  checked={allAgreed}
                  onChange={(e) => setAgree({ cancel: e.target.checked, share: e.target.checked })}
                />
                <span className="check__text">{t().common.agreeAll}</span>
              </label>
              <div className="agree__items">
                <div className="agree__row">
                  <label className="check">
                    <input type="checkbox" checked={agree.cancel} onChange={(e) => setAgree((a) => ({ ...a, cancel: e.target.checked }))} />
                    <span className="check__text"><span className="check__req">{t().common.required}</span>{t().confirm.agreeCancel}</span>
                  </label>
                  <button type="button" className="text-btn" onClick={() => setPolicy(true)}>
                    {t().common.view} <Icon name="right" size={14} />
                  </button>
                </div>
                <label className="check">
                  <input type="checkbox" checked={agree.share} onChange={(e) => setAgree((a) => ({ ...a, share: e.target.checked }))} />
                  <span className="check__text"><span className="check__req">{t().common.required}</span>{t().confirm.agreeShare}</span>
                </label>
              </div>
            </div>
          </section>

          {error && <div className="confirm__error"><ConfirmError error={error} showId={session.showId} /></div>}
        </div>

        <aside className="paybox" aria-labelledby="paybox-h">
          <h2 id="paybox-h" className="sr-only">{t().confirm.amount}</h2>
          <p className={`paybox__timer${urgent ? ' is-urgent' : ''}`}>
            <span>{t().confirm.holdTimeLeft}</span>
            <span className="paybox__clock" role="timer" aria-label={`${t().confirm.holdTimeLeft} ${spokenDuration(left)}`}>
              <span aria-hidden="true">{clock(left)}</span>
            </span>
          </p>
          <hr className="paybox__line" />
          <dl className="paybox__rows">
            <div><dt>{t().confirm.ticketPrice}</dt><dd>{won(hold.totalPrice)}</dd></div>
            <div><dt>{t().confirm.fee}</dt><dd>{won(0)}</dd></div>
          </dl>
          <hr className="paybox__line" />
          <p className="paybox__total">
            <span>{t().confirm.total}</span>
            <strong>{won(hold.totalPrice)}</strong>
          </p>
          <button type="button" className="btn btn--primary btn--l btn--block paybox__cta" onClick={() => void confirm()} disabled={ctaDisabled}>
            {cta}
          </button>
          {!allAgreed && <p className="paybox__hint">{t().confirm.agreeHint}</p>}
          <p className="paybox__note">{t().confirm.noRealPay}</p>
        </aside>
      </div>

      {/* 모바일 하단 고정 막대 76 */}
      <div className="paybar">
        <p className="paybar__total">
          <span className="sr-only">{t().confirm.total} </span><span aria-hidden="true">{t().confirm.totalShort} </span><strong className="tnum">{won(hold.totalPrice)}</strong>
        </p>
        <button type="button" className="btn btn--primary btn--l paybar__cta" onClick={() => void confirm()} disabled={ctaDisabled}>
          {cta}
        </button>
      </div>

      <Dialog
        open={policy}
        onClose={() => setPolicy(false)}
        title={t().confirm.policyTitle}
        actions={<button type="button" className="btn btn--primary btn--m" onClick={() => setPolicy(false)}>{t().common.ok}</button>}
      >
        <table className="ctable ctable--dialog">
          <caption className="sr-only">{t().confirm.policyTitle}</caption>
          <thead><tr><th scope="col">{t().cancelTable.when}</th><th scope="col">{t().cancelTable.fee}</th></tr></thead>
          <tbody>
            <tr><td>{t().cancelTable.before}</td><td>{t().cancelTable.none}</td></tr>
            <tr><td>{t().cancelTable.after}</td><td>{t().cancelTable.impossible}</td></tr>
          </tbody>
        </table>
        <p>{t().confirm.policyNote}</p>
      </Dialog>

      <Dialog
        open={expired}
        onClose={() => undefined}
        backdropClose={false}
        title={t().confirm.holdExpired}
        actions={
          <button
            type="button"
            className="btn btn--primary btn--m"
            onClick={() => backToSeats(t().confirm.holdExpired, t().confirm.expiredRetry)}
          >
            {t().confirm.pickAgain}
          </button>
        }
      >
        <p>{t().confirm.expiredBody}</p>
      </Dialog>
    </div>
  );
}

function ConfirmError({ error, showId }: { error: ApiError; showId: number | null }) {
  switch (error.code) {
    case 'NETWORK_ERROR':
      return (
        <Notice tone="error" title={t().confirm.unknownResult}>
          <p>{error.message}</p>
          <p>{t().confirm.idempotent}</p>
        </Notice>
      );
    case 'RATE_LIMITED':
      return <Notice tone="warn" title={t().common.blocked}><p>{error.message}</p></Notice>;
    case 'BOOKING_LIMIT_EXCEEDED':
      return (
        <Notice tone="warn" title={t().confirm.limitTitle} actions={<Link className="btn btn--line btn--s" to="/my/reservations">{t().common.viewMyBookings}</Link>}>
          <p>{error.message}</p>
          <p>{t().confirm.limitBody}</p>
        </Notice>
      );
    case 'NOT_ON_SALE':
      return (
        <Notice tone="warn" title={t().confirm.notOnSale} actions={showId ? <Link className="btn btn--line btn--s" to={`/shows/${showId}`}>{t().confirm.otherTimes}</Link> : undefined}>
          <p>{error.message}</p>
        </Notice>
      );
    default:
      return (
        <Notice tone="error" title={error.isServerTrouble ? t().common.tryLater : t().confirm.failed} requestId={error.supportId}>
          <p>{error.message}</p>
          {error.isRetryable && <p>{t().confirm.retryHint}</p>}
        </Notice>
      );
  }
}
