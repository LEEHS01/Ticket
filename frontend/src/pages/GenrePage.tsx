import { useParams } from 'react-router';
import { useShowList } from '../data';
import { genreFromSlug, genreLabel } from '../format';
import { usePageTitle } from '../shell';
import { AllShowsSection, OpenSection, RankingSection } from './sections';
import { NotFoundPage } from './NotFoundPage';
import { t } from '../i18n';

/** 장르(03 문서 4.2): 제목 줄 → 장르 랭킹 → 오픈 예정(있을 때만) → 장르 전체 */
export function GenrePage() {
  const { genre: slug } = useParams();
  const genre = genreFromSlug(slug);
  const [shows, retry] = useShowList();
  usePageTitle(genre ? genreLabel(genre) : t().genrePage.notFound);
  if (!genre) return <NotFoundPage />;

  const mine = shows.kind === 'ready' ? shows.data.filter((s) => s.genre === genre) : [];
  const onSale = mine.filter((s) => s.status === 'ON_SALE' || s.status === 'SOLD_OUT').length;
  const upcoming = mine.filter((s) => s.status === 'UPCOMING').length;
  const scoped = shows.kind === 'ready' ? { kind: 'ready' as const, data: mine } : shows;

  return (
    <div className="page page--genre">
      <div className="wrap">
        <div className="pagehead">
          <h1 className="pagehead__title" tabIndex={-1}>{genreLabel(genre)}</h1>
          <p className="pagehead__sub">
            {shows.kind === 'ready' ? t().genrePage.counts(onSale, upcoming) : ' '}
          </p>
        </div>
        <div className="genre__sections">
          <RankingSection key={genre} genre={genre} chips={false} eagerTop />
          <OpenSection shows={scoped} />
          <AllShowsSection key={`all-${genre}`} shows={shows} onRetry={retry} genre={genre} title={t().genrePage.all(genreLabel(genre))} />
        </div>
      </div>
    </div>
  );
}
