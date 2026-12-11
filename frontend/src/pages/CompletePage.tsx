import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { api, type Reservation, type ShowDetail } from '../api';
import { useResource } from '../data';
import { fullDateTime, gradeName, groupCode, paymentMock, seatLabel, won } from '../format';
import { useBookingChrome, usePageTitle } from '../shell';
import { copyText } from '../components/bits';
import { Icon } from '../components/Icon';
import { PosterArt } from '../components/PosterArt';
import { t } from '../i18n';

function readReservation(state: unknown): Reservation | null {
  if (typeof state !== 'object' || state === null || !('reservation' in state)) return null;
  const r = (state as { reservation: unknown }).reservation;
  return typeof r === 'object' && r !== null && typeof (r as Reservation).code === 'string' ? (r as Reservation) : null;
}

/**
 * 예매 완료(03 문서 4.10). 예매 결과는 라우터 history state로만 넘겨받는다(URL·저장소에 남기지 않음).
 * 새로 고치거나 주소로 바로 들어오면 내용이 없으므로 내 예매로 보낸다.
 */
export function CompletePage() {
  const location = useLocation();
  const r = readReservation(location.state);
  usePageTitle(t().complete.title);
  useBookingChrome('complete', t().complete.title, null);
  if (!r) return <Navigate to="/my/reservations" replace />;
  return <Done r={r} />;
}

function Done({ r }: { r: Reservation }) {
  const [show] = useResource<ShowDetail>(`show:${r.show.id}`, (signal) => api.getShow(r.show.id, signal));
  const s = show.kind === 'ready' ? show.data : null;
  const [copied, setCopied] = useState<'idle' | 'done' | 'fail'>('idle');

  return (
    <div className="page page--complete">
      <div className="wrap done">
        <span className="done__check" aria-hidden="true"><Icon name="check" size={32} /></span>
        <h1 className="done__title" tabIndex={-1}>{t().complete.done}</h1>
        <p className="done__sub">{t().complete.sub}</p>

        <article className="tcard" aria-label={t().complete.card}>
          <div className="tcard__code">
            <span className="tcard__code-label" id={`code-${r.code}`}>{t().complete.code}</span>
            <span className="tcard__code-value" aria-labelledby={`code-${r.code}`}>
              <span aria-hidden="true">{groupCode(r.code)}</span>
              <span className="sr-only">{r.code.split('').join(' ')}</span>
            </span>
            {navigator.clipboard && (
              <button
                type="button"
                className="text-btn text-btn--brand"
                onClick={() => void copyText(r.code).then((ok) => setCopied(ok ? 'done' : 'fail'))}
              >
                <Icon name="copy" size={16} />
                {copied === 'done' ? t().complete.copied : t().complete.copy}
              </button>
            )}
            <span className="sr-only" role="status">
              {copied === 'done' ? t().complete.copiedLive : copied === 'fail' ? t().complete.copyFailLive : ''}
            </span>
          </div>
          <div className="tcard__body">
            <div className="tcard__show">
              <span className="thumb thumb--72" aria-hidden="true">
                {s && <PosterArt showId={s.id} poster={s.poster} title={s.title} genre={s.genre} eager />}
              </span>
              <div>
                <p className="tcard__title">{r.show.title}</p>
                <p className="tcard__meta">{fullDateTime(r.performance.startsAt)}</p>
                <p className="tcard__meta">{r.show.venue}</p>
              </div>
            </div>
            <dl className="tcard__rows">
              <div>
                <dt>{t().common.seats}</dt>
                <dd>{r.seats.map((x) => `${seatLabel(x)} ${gradeName(x.grade, s?.grades)}`).join(', ')}</dd>
              </div>
              <div>
                <dt>{t().complete.payment}</dt>
                <dd>{won(r.totalPrice)} · {paymentMock(r.paymentMethod)}</dd>
              </div>
              <div>
                <dt>{t().common.booker}</dt>
                <dd>{r.name} · {r.emailMasked}</dd>
              </div>
            </dl>
          </div>
        </article>

        <div className="done__actions">
          <Link className="btn btn--primary btn--m" to="/my/reservations">{t().common.viewMyBookings}</Link>
          <Link className="btn btn--line btn--m" to="/">{t().complete.otherShows}</Link>
        </div>
      </div>
    </div>
  );
}
