import { Link } from 'react-router';
import { usePageTitle } from '../shell';
import { Illust } from '../components/bits';
import { t } from '../i18n';

/** 없는 페이지(03 문서 4.15) */
export function NotFoundPage() {
  usePageTitle(t().notFound.title);
  return (
    <div className="page page--404">
      <div className="empty empty--404">
        <Illust name="illust-404" icon="stage" size={200} />
        <h1 className="empty__title nf__title" tabIndex={-1}>{t().notFound.title}</h1>
        <div className="empty__body"><p className="nf__body">{t().notFound.body}</p></div>
        <div className="empty__actions">
          <Link className="btn btn--primary btn--m" to="/">{t().common.toHome}</Link>
          <Link className="btn btn--line btn--m" to="/search">{t().common.browseShows}</Link>
        </div>
      </div>
    </div>
  );
}
