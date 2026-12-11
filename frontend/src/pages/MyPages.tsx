import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { api, toApiError, type ApiError, type Reservation, type ShowSummary } from '../api';
import { useAuth } from '../auth';
import { invalidate, useShowList } from '../data';
import { dotDate, fullDateTime, gradeName, groupCode, paymentMock, seatLabel, shortDateTime, won } from '../format';
import { usePageTitle } from '../shell';
import { Badge, EmptyState, LoadError, Notice, Spinner, useCountdown } from '../components/bits';
import { Icon, type IconName } from '../components/Icon';
import { Dialog, useToast } from '../components/overlay';
import { PosterArt } from '../components/PosterArt';
import { t, useLang } from '../i18n';

/** 마이 영역 틀: PC는 왼쪽 메뉴 200 + 내용 960, 모바일은 내용만 */
function MyLayout({ children }: { children: ReactNode }) {
  const { logout } = useAuth();
  return (
    <div className="page page--my">
      <div className="wrap my">
        <nav className="my__nav" aria-label={t().my.menu}>
          <p className="my__nav-title">{t().my.title}</p>
          <ul>
            <li><NavLink to="/my/reservations" className="my__link">{t().my.bookings}</NavLink></li>
            <li><NavLink to="/my" end className="my__link">{t().my.account}</NavLink></li>
            <li><button type="button" className="my__link" onClick={() => void logout()}>{t().nav.logout}</button></li>
          </ul>
        </nav>
        <div className="my__body">{children}</div>
      </div>
    </div>
  );
}

// ─────────────────────────── 회원 정보(/my) ───────────────────────────
export function AccountPage() {
  usePageTitle(t().my.title);
  const { user, logout } = useAuth();
  const menu: { to: string; label: string; icon: IconName }[] = [
    { to: '/my/reservations', label: t().my.bookings, icon: 'ticket' },
    { to: '/notices', label: t().nav.notices, icon: 'megaphone' },
    { to: '/help', label: t().my.helpFaq, icon: 'help' },
  ];
  return (
    <MyLayout>
      <h1 className="my__title" tabIndex={-1}>{t().my.account}</h1>
      {user && (
        <dl className="account">
          <div><dt>{t().common.name}</dt><dd>{user.name}</dd></div>
          <div><dt>{t().common.email}</dt><dd>{user.email}</dd></div>
        </dl>
      )}
      <p className="account__note">{t().my.accountNote}</p>
      <ul className="mmenu" aria-label={t().my.shortcuts}>
        {menu.map((m) => (
          <li key={m.to}>
            <Link to={m.to} className="mmenu__item">
              <Icon name={m.icon} size={22} />
              <span>{m.label}</span>
              <Icon name="right" size={18} className="mmenu__go" />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" className="mmenu__item" onClick={() => void logout()}>
            <Icon name="logout" size={22} />
            <span>{t().nav.logout}</span>
          </button>
        </li>
      </ul>
    </MyLayout>
  );
}

// ─────────────────────────── 내 예매(/my/reservations) ───────────────────────────
type Load = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'ready'; list: Reservation[] };
type Filter = 'all' | 'upcoming' | 'past' | 'cancelled';

const isCancelled = (r: Reservation) => r.status === 'CANCELLED';
const isStarted = (r: Reservation, now: number) => Date.parse(r.performance.startsAt) <= now;

export function MyReservationsPage() {
  usePageTitle(t().common.myBookings);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [shows] = useShowList();
  const lang = useLang();
  const posterOf = useMemo(() => new Map((shows.kind === 'ready' ? shows.data : []).map((s) => [s.id, s])), [shows]);

  useEffect(() => {
    const ac = new AbortController();
    setLoad({ kind: 'loading' });
    api.myReservations(ac.signal).then(
      (list) => setLoad({ kind: 'ready', list }),
      (err) => {
        if (!ac.signal.aborted) setLoad({ kind: 'error', error: toApiError(err) });
      },
    );
    return () => ac.abort();
  }, [attempt, lang]); // 언어를 바꾸면 공연명·공연장을 그 언어로 다시 받는다

  const replace = (r: Reservation) =>
    setLoad((l) => (l.kind === 'ready' ? { kind: 'ready', list: l.list.map((x) => (x.code === r.code ? r : x)) } : l));

  const now = Date.now();
  const list = load.kind === 'ready' ? load.list : [];
  const groups: Record<Filter, Reservation[]> = {
    all: list,
    upcoming: list.filter((r) => !isCancelled(r) && !isStarted(r, now)),
    past: list.filter((r) => !isCancelled(r) && isStarted(r, now)),
    cancelled: list.filter(isCancelled),
  };
  const TABS: { key: Filter; label: string }[] = [
    { key: 'all', label: t().my.tabs.all },
    { key: 'upcoming', label: t().my.tabs.upcoming },
    { key: 'past', label: t().my.tabs.past },
    { key: 'cancelled', label: t().my.tabs.cancelled },
  ];
  const shown = groups[filter];

  return (
    <MyLayout>
      <h1 className="my__title" tabIndex={-1}>{t().common.myBookings}</h1>
      <div className="tabs my__tabs" role="group" aria-label={t().my.statusGroup}>
        {TABS.map((t) => (
          <button key={t.key} type="button" className={`tab${filter === t.key ? ' is-active' : ''}`} aria-pressed={filter === t.key} onClick={() => setFilter(t.key)}>
            {t.label}
            {load.kind === 'ready' && <span className="tab__n">{groups[t.key].length}</span>}
          </button>
        ))}
      </div>

      {load.kind === 'loading' && (
        <div className="resv-list" aria-busy="true">
          <span className="sr-only" role="status">{t().my.loading}</span>
          <span className="skel skel--block resv-skel" aria-hidden="true" />
          <span className="skel skel--block resv-skel" aria-hidden="true" />
        </div>
      )}
      {load.kind === 'error' && load.error.code !== 'UNAUTHENTICATED' && (
        <div className="resv-list">
          <LoadError error={load.error} onRetry={() => setAttempt((n) => n + 1)} title={t().my.loadFailed} />
        </div>
      )}
      {load.kind === 'ready' &&
        (list.length === 0 ? (
          <EmptyState title={t().my.emptyTitle} icon="ticket" actions={<Link className="btn btn--primary btn--m" to="/">{t().common.browseShows}</Link>}>
            <p>{t().my.emptyBody}</p>
          </EmptyState>
        ) : shown.length === 0 ? (
          <p className="sec-empty resv-none">{t().my.noneInTab}</p>
        ) : (
          <ul className="resv-list">
            {shown.map((r, i) => (
              <li key={r.code}>
                <ResvCard r={r} show={posterOf.get(r.show.id) ?? null} onChange={replace} eager={i < 3} />
              </li>
            ))}
          </ul>
        ))}
    </MyLayout>
  );
}

function ResvCard({ r, show, onChange, eager }: { r: Reservation; show: ShowSummary | null; onChange: (r: Reservation) => void; eager: boolean }) {
  const cancelled = isCancelled(r);
  const started = isStarted(r, Date.now());
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const first = r.seats[0];
  const seatText = first ? `${gradeName(first.grade)} ${seatLabel(first)}${r.seats.length > 1 ? t().my.andMore(r.seats.length - 1) : ''}` : '';
  const detailId = `resv-d-${r.code}`;

  return (
    <article className={`resv${cancelled ? ' is-cancelled' : ''}`} aria-labelledby={`resv-${r.code}`}>
      <header className="resv__head">
        <p className="resv__when">
          {t().my.bookedOn(dotDate(r.createdAt))}<span className="tnum">{groupCode(r.code)}</span>
        </p>
        {cancelled ? <Badge kind="cancel">{t().my.badgeCancelled}</Badge> : started ? <Badge kind="past">{t().my.badgePast}</Badge> : <Badge kind="done">{t().my.badgeDone}</Badge>}
      </header>
      <div className="resv__body">
        <span className="thumb thumb--72" aria-hidden="true">
          {show && <PosterArt showId={show.id} poster={show.poster} title={show.title} genre={show.genre} eager={eager} />}
        </span>
        <div className="resv__info">
          <h2 id={`resv-${r.code}`} className="resv__title"><Link to={`/shows/${r.show.id}`}>{r.show.title}</Link></h2>
          <p className="resv__meta">{shortDateTime(r.performance.startsAt)} · {r.show.venue}</p>
          <p className="resv__seat">
            {seatText} · <strong className="tnum">{won(r.totalPrice)}</strong>
          </p>
        </div>
      </div>
      {open && (
        <dl className="resv__detail" id={detailId}>
          <div>
            <dt>{t().common.seats}</dt>
            <dd>
              <ul>
                {r.seats.map((s) => (
                  <li key={`${s.row}-${s.number}`}>{seatLabel(s)} · {gradeName(s.grade)} {won(s.price)}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div><dt>{t().my.payMethod}</dt><dd>{paymentMock(r.paymentMethod)}</dd></div>
          <div><dt>{t().my.bookedAt}</dt><dd>{fullDateTime(r.createdAt)}</dd></div>
          <div><dt>{t().common.booker}</dt><dd>{r.name} · {r.emailMasked}</dd></div>
          {cancelled && r.cancelledAt && <div><dt>{t().my.cancelledAt}</dt><dd>{fullDateTime(r.cancelledAt)}</dd></div>}
        </dl>
      )}
      <footer className="resv__foot">
        <p className="resv__deadline">
          {cancelled
            ? r.cancelledAt ? t().my.cancelledOn(shortDateTime(r.cancelledAt)) : t().my.cancelledPlain
            : started ? t().my.watched : t().my.cancelUntil(shortDateTime(r.performance.startsAt))}
        </p>
        <div className="resv__actions">
          <button type="button" className="btn btn--line btn--s" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen((v) => !v)}>
            {t().my.detail}
            <Icon name={open ? 'up' : 'down'} size={14} />
          </button>
          {!cancelled && !started && (
            <button type="button" className="text-btn text-btn--danger" onClick={() => setAsking(true)}>{t().my.cancel}</button>
          )}
        </div>
      </footer>
      {asking && <CancelDialog r={r} seatText={seatText} onClose={() => setAsking(false)} onCancelled={onChange} />}
    </article>
  );
}

function CancelDialog({ r, seatText, onClose, onCancelled }: { r: Reservation; seatText: string; onClose: () => void; onCancelled: (r: Reservation) => void }) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const inFlight = useRef(false);
  const wait = useCountdown(error?.code === 'RATE_LIMITED' ? (error.retryAfterSec ?? 10) : null, error);

  async function cancel() {
    if (inFlight.current || wait > 0) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const done = await api.cancelMyReservation(r.code);
      invalidate('show');
      invalidate('rank');
      onCancelled(done);
      toast(t().my.cancelToast);
      onClose();
    } catch (err) {
      const e = toApiError(err);
      if (e.code === 'UNAUTHENTICATED') return;
      setError(e);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog
      open
      onClose={() => !pending && onClose()}
      backdropClose={false}
      title={t().my.cancelAsk}
      actions={
        <>
          <button type="button" className="btn btn--line btn--m" onClick={onClose} disabled={pending}>{t().common.close}</button>
          <button type="button" className="btn btn--danger btn--m" onClick={() => void cancel()} disabled={pending || wait > 0}>
            {pending ? <><Spinner /> {t().my.cancelling}</> : wait > 0 ? t().common.retryIn(wait) : t().my.cancel}
          </button>
        </>
      }
    >
      <dl className="dsum">
        <div><dt>{t().my.show}</dt><dd>{r.show.title}</dd></div>
        <div><dt>{t().my.time}</dt><dd>{shortDateTime(r.performance.startsAt)}</dd></div>
        <div><dt>{t().common.seats}</dt><dd>{seatText}</dd></div>
        <div><dt>{t().my.amount}</dt><dd>{won(r.totalPrice)}</dd></div>
      </dl>
      <p>{t().my.cancelWarn}</p>
      {error && (
        <Notice
          tone={error.code === 'ALREADY_CANCELLED' || error.code === 'PERFORMANCE_CLOSED' || error.code === 'RATE_LIMITED' ? 'warn' : 'error'}
          className="dsum__err"
          title={
            error.code === 'ALREADY_CANCELLED'
              ? t().my.errAlready
              : error.code === 'PERFORMANCE_CLOSED'
                ? t().my.errStarted
                : error.code === 'RESERVATION_NOT_FOUND'
                  ? t().my.errNotFound
                  : error.isServerTrouble
                    ? t().common.tryLater
                    : t().my.errFailed
          }
          requestId={error.supportId}
        >
          <p>{error.message}</p>
        </Notice>
      )}
    </Dialog>
  );
}
