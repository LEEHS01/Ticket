import { Link, useParams, useSearchParams } from 'react-router';
import { api, type Notice as NoticeData, type NoticeCategory, type NoticeSummary } from '../api';
import { useNotices, useResource, useShowList } from '../data';
import { dotDate, periodLabel, shortDateTime } from '../format';
import { usePageTitle } from '../shell';
import { Badge, EmptyState, LoadError } from '../components/bits';
import { Icon } from '../components/Icon';
import { PosterArt } from '../components/PosterArt';
import { t } from '../i18n';

const PAGE_SIZE = 15;
const categoryLabel = (c: NoticeCategory) => (c === 'TICKET_OPEN' ? t().notices.catTicketOpen : t().notices.catService);
const CATS: { key: NoticeCategory | null; slug: string | null }[] = [
  { key: null, slug: null },
  { key: 'TICKET_OPEN', slug: 'ticket-open' },
  { key: 'SERVICE', slug: 'service' },
];
const catTabLabel = (key: NoticeCategory | null) => (key === null ? t().common.all : key === 'TICKET_OPEN' ? t().notices.catTicketOpen : t().notices.tabService);

function CategoryBadge({ n }: { n: NoticeSummary }) {
  if (n.pinned) return <Badge kind="dday">{t().notices.important}</Badge>;
  return n.category === 'TICKET_OPEN' ? <Badge kind="upcoming">{categoryLabel(n.category)}</Badge> : <Badge kind="notice">{categoryLabel(n.category)}</Badge>;
}

/** 공지사항 목록(03 문서 4.13). PC 표, 모바일 목록. 고정 공지는 맨 위 [중요]. 한 쪽 15개 */
export function NoticesPage() {
  usePageTitle(t().notices.title);
  const [params, setParams] = useSearchParams();
  const cat = CATS.find((c) => c.slug === params.get('category')) ?? CATS[0]!;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [res, retry] = useNotices(cat.key, page, PAGE_SIZE);

  const go = (next: { category?: string | null; page?: number }) => {
    const p = new URLSearchParams(params);
    if (next.category !== undefined) {
      if (next.category) p.set('category', next.category);
      else p.delete('category');
      p.delete('page');
    }
    if (next.page) {
      if (next.page > 1) p.set('page', String(next.page));
      else p.delete('page');
    }
    setParams(p);
    window.scrollTo(0, 0);
  };

  return (
    <div className="page page--notices">
      <div className="wrap">
        <div className="pagehead">
          <h1 className="pagehead__title" tabIndex={-1}>{t().notices.title}</h1>
          <p className="pagehead__sub">{t().notices.sub}</p>
        </div>
        <div className="tabs notices__tabs" role="group" aria-label={t().notices.tabsAria}>
          {CATS.map((c) => (
            <button key={c.slug ?? 'all'} type="button" className={`tab${cat.key === c.key ? ' is-active' : ''}`} aria-pressed={cat.key === c.key} onClick={() => go({ category: c.slug })}>
              {catTabLabel(c.key)}
            </button>
          ))}
        </div>

        {res.kind === 'loading' && (
          <div className="ntable-skel" aria-busy="true">
            <span className="sr-only" role="status">{t().common.loading}</span>
            {Array.from({ length: 5 }, (_, i) => <span key={i} className="skel ntable-skel__row" aria-hidden="true" />)}
          </div>
        )}
        {res.kind === 'error' && (
          <div className="notices__err">
            {res.error.isMissingEndpoint ? (
              <EmptyState title={t().notices.preparingTitle} icon="megaphone">
                <p>{t().notices.preparingBody}</p>
              </EmptyState>
            ) : (
              <LoadError error={res.error} onRetry={retry} title={t().notices.loadFailed} />
            )}
          </div>
        )}
        {res.kind === 'ready' &&
          (res.data.notices.length === 0 ? (
            <EmptyState title={t().notices.empty} icon="megaphone" />
          ) : (
            <>
              <table className="ntable">
                <caption className="sr-only">{t().notices.listCaption}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="ntable__cat">{t().notices.colCategory}</th>
                    <th scope="col">{t().notices.colTitle}</th>
                    <th scope="col" className="ntable__open">{t().notices.colOpen}</th>
                    <th scope="col" className="ntable__date">{t().notices.colDate}</th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.notices.map((n) => (
                    <tr key={n.id} className={n.pinned ? 'is-pinned' : ''}>
                      <td className="ntable__cat"><CategoryBadge n={n} /></td>
                      <td className="ntable__title"><Link to={`/notices/${n.id}`}>{n.title}</Link></td>
                      <td className="ntable__open">{n.ticketOpenAt ? shortDateTime(n.ticketOpenAt) : '–'}</td>
                      <td className="ntable__date">{dotDate(n.publishedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="nlist">
                {res.data.notices.map((n) => (
                  <li key={n.id}>
                    <Link to={`/notices/${n.id}`} className="nlist__item">
                      <CategoryBadge n={n} />
                      <span className="nlist__title">{n.title}</span>
                      <span className="nlist__date">{dotDate(n.publishedAt)}{n.ticketOpenAt ? ` · ${t().fmt.opensAt(shortDateTime(n.ticketOpenAt))}` : ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {res.data.totalPages > 1 && <Pager page={res.data.page} total={res.data.totalPages} onGo={(p) => go({ page: p })} />}
            </>
          ))}
      </div>
    </div>
  );
}

function Pager({ page, total, onGo }: { page: number; total: number; onGo: (p: number) => void }) {
  return (
    <nav className="pager" aria-label={t().notices.pager}>
      <button type="button" className="pager__btn" onClick={() => onGo(page - 1)} disabled={page <= 1} aria-label={t().notices.prevPage}>
        <Icon name="left" size={18} />
      </button>
      {Array.from({ length: total }, (_, i) => i + 1).map((p) => (
        <button key={p} type="button" className="pager__btn" aria-current={p === page ? 'page' : undefined} onClick={() => onGo(p)}>
          {p}
        </button>
      ))}
      <button type="button" className="pager__btn" onClick={() => onGo(page + 1)} disabled={page >= total} aria-label={t().notices.nextPage}>
        <Icon name="right" size={18} />
      </button>
    </nav>
  );
}

/** 공지 상세: 경로 → 머리표+제목 → 등록일 → 본문 → 관련 공연 → 이전 글/다음 글 → 목록 */
export function NoticeDetailPage() {
  const { id } = useParams();
  const noticeId = Number(id);
  const valid = Number.isInteger(noticeId) && noticeId > 0;
  const [res, retry] = useResource<NoticeData>(valid ? `notice:${noticeId}` : null, (signal) => api.notice(noticeId, signal));
  // 이전 글·다음 글은 목록(최대 50건)에서 찾는다
  const [around] = useNotices(null, 1, 50);
  const [shows] = useShowList();
  usePageTitle(res.kind === 'ready' ? res.data.title : t().notices.title);

  if (!valid || (res.kind === 'error' && (res.error.code === 'NOTICE_NOT_FOUND' || res.error.isMissingEndpoint))) {
    return (
      <div className="page">
        <EmptyState
          title={t().notices.notFoundTitle}
          headingLevel="h1"
          icon="megaphone"
          actions={<Link to="/notices" className="btn btn--line btn--m">{t().notices.toList}</Link>}
        >
          <p>{t().notices.notFoundBody}</p>
        </EmptyState>
      </div>
    );
  }

  const list = around.kind === 'ready' ? around.data.notices : [];
  const idx = list.findIndex((n) => n.id === noticeId);
  const newer = idx > 0 ? list[idx - 1] : undefined;
  const older = idx >= 0 ? list[idx + 1] : undefined;
  const n = res.kind === 'ready' ? res.data : null;
  const show = n?.showId && shows.kind === 'ready' ? shows.data.find((s) => s.id === n.showId) : undefined;

  return (
    <div className="page page--notice">
      <div className="wrap ndetail">
        <nav className="crumbs" aria-label={t().common.breadcrumb}>
          <Link to="/">{t().common.home}</Link>
          <Icon name="right" size={12} />
          <Link to="/notices">{t().notices.title}</Link>
        </nav>
        {res.kind === 'loading' && (
          <div aria-busy="true">
            <span className="sr-only" role="status">{t().common.loading}</span>
            <span className="skel dskel__title" aria-hidden="true" />
            <span className="skel skel--block" aria-hidden="true" />
          </div>
        )}
        {res.kind === 'error' && <LoadError error={res.error} onRetry={retry} title={t().notices.oneLoadFailed} />}
        {n && (
          <article>
            <header className="ndetail__head">
              <CategoryBadge n={n} />
              <h1 className="ndetail__title" tabIndex={-1}>{n.title}</h1>
              <p className="ndetail__date">
                {t().notices.published(dotDate(n.publishedAt))}
                {n.ticketOpenAt && <> · {t().notices.ticketOpenAt(shortDateTime(n.ticketOpenAt))}</>}
              </p>
            </header>
            <div className="ndetail__body">{n.body}</div>
            {show && (
              <div className="ndetail__show">
                <span className="thumb thumb--72" aria-hidden="true">
                  <PosterArt showId={show.id} poster={show.poster} title={show.title} genre={show.genre} eager />
                </span>
                <div className="ndetail__show-body">
                  <p className="lrow__title">{show.title}</p>
                  <p className="lrow__meta">{show.venue} · {periodLabel(show.firstStartsAt, show.lastStartsAt)}</p>
                </div>
                <Link to={`/shows/${show.id}`} className="btn btn--line btn--s">{t().notices.goShow}</Link>
              </div>
            )}
          </article>
        )}
        {(newer || older) && (
          <ul className="ndetail__nav">
            {newer && (
              <li>
                <span className="ndetail__navlabel">{t().notices.nextPost}</span>
                <Link to={`/notices/${newer.id}`}>{newer.title}</Link>
              </li>
            )}
            {older && (
              <li>
                <span className="ndetail__navlabel">{t().notices.prevPost}</span>
                <Link to={`/notices/${older.id}`}>{older.title}</Link>
              </li>
            )}
          </ul>
        )}
        <div className="ndetail__back">
          <Link to="/notices" className="btn btn--line btn--m">{t().notices.list}</Link>
        </div>
      </div>
    </div>
  );
}
