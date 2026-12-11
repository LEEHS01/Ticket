import { useId, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { usePageTitle } from '../shell';
import { Icon } from '../components/Icon';
import { t } from '../i18n';

const TABS = [{ key: 'booking' }, { key: 'cancel' }, { key: 'queue' }, { key: 'account' }, { key: 'faq' }] as const;
type TabKey = (typeof TABS)[number]['key'];

/** 이용안내·자주 묻는 질문(03 문서 4.14). /help/faq는 질문 탭으로 연다. 내용은 정적 데이터 */
export function HelpPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fromParam = TABS.find((x) => x.key === params.get('tab'))?.key;
  const tab: TabKey = pathname === '/help/faq' ? 'faq' : (fromParam ?? 'booking');
  usePageTitle(tab === 'faq' ? t().help.tabs.faq : t().help.title);
  const { bookingSteps, cancelGuide, queueGuide, accountGuide } = t().content;

  const go = (k: TabKey) => navigate(k === 'faq' ? '/help/faq' : k === 'booking' ? '/help' : `/help?tab=${k}`, { replace: true });

  return (
    <div className="page page--help">
      <div className="wrap">
        <div className="pagehead">
          <h1 className="pagehead__title" tabIndex={-1}>{t().help.title}</h1>
        </div>
        <div className="cs-box">
          <Icon name="help" size={22} />
          <p>{t().help.hours}</p>
        </div>
        <div className="tabs help__tabs" role="tablist" aria-label={t().help.title}>
          {TABS.map((tb) => (
            <button
              key={tb.key}
              type="button"
              role="tab"
              id={`help-tab-${tb.key}`}
              aria-selected={tab === tb.key}
              aria-controls="help-panel"
              tabIndex={tab === tb.key ? 0 : -1}
              className="tab"
              onClick={() => go(tb.key)}
              onKeyDown={(e) => {
                const i = TABS.findIndex((x) => x.key === tab);
                const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                const next = TABS[(i + d + TABS.length) % TABS.length]!;
                go(next.key);
                requestAnimationFrame(() => document.getElementById(`help-tab-${next.key}`)?.focus());
              }}
            >
              {t().help.tabs[tb.key]}
            </button>
          ))}
        </div>
        <div className="help__panel" role="tabpanel" id="help-panel" aria-labelledby={`help-tab-${tab}`}>
          {tab === 'booking' && (
            <ol className="hsteps">
              {bookingSteps.map((s, i) => (
                <li key={s.title} className="hsteps__item">
                  <span className="hsteps__no" aria-hidden="true">{i + 1}</span>
                  <div>
                    <h2 className="hsteps__title">{s.title}</h2>
                    <p className="hsteps__text">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {tab === 'cancel' && (
            <>
              <h2 className="sr-only">{t().help.tabs.cancel}</h2>
              <ul className="bullets help__bullets">{cancelGuide.map((x) => <li key={x}>{x}</li>)}</ul>
              <table className="ctable">
                <caption className="sr-only">{t().cancelTable.caption}</caption>
                <thead><tr><th scope="col">{t().cancelTable.when}</th><th scope="col">{t().cancelTable.fee}</th></tr></thead>
                <tbody>
                  <tr><td>{t().cancelTable.before}</td><td>{t().cancelTable.none}</td></tr>
                  <tr><td>{t().cancelTable.after}</td><td>{t().cancelTable.impossible}</td></tr>
                </tbody>
              </table>
              <p className="help__more"><Link to="/my/reservations" className="text-btn text-btn--brand">{t().help.toMy} <Icon name="right" size={14} /></Link></p>
            </>
          )}
          {tab === 'queue' && (
            <>
              <h2 className="sr-only">{t().help.tabs.queue}</h2>
              <ul className="bullets help__bullets">{queueGuide.map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          )}
          {tab === 'account' && (
            <>
              <h2 className="sr-only">{t().help.tabs.account}</h2>
              <ul className="bullets help__bullets">{accountGuide.map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          )}
          {tab === 'faq' && <Faq />}
        </div>
      </div>
    </div>
  );
}

function Faq() {
  const id = useId();
  const [q, setQ] = useState('');
  const term = q.trim();
  const FAQ = t().content.faq;
  const lower = term.toLowerCase();
  const items = term ? FAQ.filter((f) => f.q.toLowerCase().includes(lower) || f.a.toLowerCase().includes(lower)) : FAQ;
  return (
    <>
      <h2 className="sr-only">{t().help.tabs.faq}</h2>
      <div className="faq__search">
        <label htmlFor={`${id}-q`} className="sr-only">{t().help.faqSearch}</label>
        <Icon name="search" size={20} className="faq__icon" />
        <input
          id={`${id}-q`}
          className="input faq__input"
          type="search"
          placeholder={t().help.faqPlaceholder}
          value={q}
          maxLength={40}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <p className="sr-only" aria-live="polite">{term ? t().help.found(items.length) : ''}</p>
      {items.length === 0 ? (
        <p className="sec-empty">{t().help.noMatch(term)}</p>
      ) : (
        <ul className="faq">
          {items.map((f) => (
            <li key={f.q}>
              <details className="faq__item">
                <summary className="faq__q">
                  <span className="faq__mark" aria-hidden="true">Q</span>
                  <span className="faq__qtext">{f.q}</span>
                  <Icon name="down" size={20} className="faq__chev" />
                </summary>
                <p className="faq__a">{f.a}</p>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
