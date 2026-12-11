import { Link } from 'react-router';
import { usePageTitle } from '../shell';
import { t } from '../i18n';

/** 이용약관 / 개인정보처리방침: 실습 서비스임을 밝히는 짧은 정적 문서 */
export function PolicyPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const title = kind === 'terms' ? t().footer.terms : t().footer.privacy;
  usePageTitle(title);
  const sections = kind === 'terms' ? t().content.terms : t().content.privacy;
  return (
    <div className="page page--policy">
      <div className="wrap policy">
        <div className="pagehead">
          <h1 className="pagehead__title" tabIndex={-1}>{title}</h1>
          <p className="pagehead__sub">{t().policy.sub}</p>
        </div>
        <nav className="tabs policy__tabs" aria-label={t().policy.tabs}>
          <Link to="/policy/terms" className="tab" aria-current={kind === 'terms' ? 'page' : undefined}>{t().footer.terms}</Link>
          <Link to="/policy/privacy" className="tab" aria-current={kind === 'privacy' ? 'page' : undefined}>{t().footer.privacy}</Link>
        </nav>
        <div className="policy__body">
          {sections.map((s, i) => (
            <section key={s.h} className="policy__sec">
              <h2 className="policy__h">{i + 1}. {s.h}</h2>
              {s.p.map((p) => <p key={p} className="policy__p">{p}</p>)}
            </section>
          ))}
          <p className="policy__p policy__license">
            {t().policy.font} <a href="/licenses/pretendard-OFL.txt">{t().policy.license}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
