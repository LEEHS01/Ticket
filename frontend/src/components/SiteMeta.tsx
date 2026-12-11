// 푸터에 들어가는 두 가지: 언어 선택기와 버전 표시.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { api, type BackendVersion } from '../api';
import { dotDate, hm } from '../format';
import { LANGS, setLang, t, useLang, type Lang } from '../i18n';

/** 언어 선택기. 고른 언어는 i18n 모듈이 localStorage에 남긴다 */
export function LangSelect({ id }: { id: string }) {
  const lang = useLang();
  return (
    <label className="langsel" htmlFor={id}>
      <span className="sr-only">{t().lang.label}</span>
      <select id={id} className="langsel__select" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l} value={l}>{t().lang[l]}</option>
        ))}
      </select>
    </label>
  );
}

// 빌드할 때 vite.config.ts가 넣는 값. 값을 주지 않고 빌드하면 버전·커밋은 dev, 빌드 시각은 빌드한 때
const FRONT = {
  version: import.meta.env.VITE_APP_VERSION || 'dev',
  commit: import.meta.env.VITE_APP_COMMIT || 'dev',
  builtAt: import.meta.env.VITE_BUILD_TIME || '',
};

/** 빌드 시각을 한국 시간으로. ISO 시각이 아니면(dev 등) 받은 글자 그대로 */
function buildTimeLabel(v: string) {
  if (!v) return 'dev';
  return Number.isNaN(Date.parse(v)) ? v : `${dotDate(v)} ${hm(v)}`;
}

const REFRESH_MS = 30_000;

/**
 * 지금 응답하는 백엔드의 버전·커밋·사이트 이름(GET /api/version).
 * 무중단 교체나 사이트 전환을 화면에서 확인할 수 있게, 화면을 옮길 때와 30초마다(탭이 보일 때만) 다시 묻는다.
 * 실패하면 'error' → 화면은 그대로 뜨고 이 칸만 "알 수 없음".
 */
function useBackendVersion(): BackendVersion | 'loading' | 'error' {
  const { pathname } = useLocation();
  const [state, setState] = useState<BackendVersion | 'loading' | 'error'>('loading');
  useEffect(() => {
    const ac = new AbortController();
    const load = () => {
      api.version(ac.signal).then(
        (v) => setState(v),
        () => {
          if (!ac.signal.aborted) setState('error');
        },
      );
    };
    load();
    // 주기 확인은 탭이 보일 때만(가려진 탭이 계속 요청하지 않게)
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') load();
    }, REFRESH_MS);
    return () => {
      ac.abort();
      window.clearInterval(timer);
    };
  }, [pathname]);
  return state;
}

/** 하단 버전 표시: 화면(프론트) 버전·커밋·빌드 시각 + 서버(백엔드) 버전·커밋·사이트 이름 */
export function VersionInfo() {
  const back = useBackendVersion();
  const v = t().version;
  return (
    <div className="wrap gf__ver" role="group" aria-label={v.label}>
      <p data-version="frontend">
        <span className="gf__ver-k">{v.front}</span> {FRONT.version} · {FRONT.commit} · {v.build(buildTimeLabel(FRONT.builtAt))}
      </p>
      <p data-version="backend">
        <span className="gf__ver-k">{v.back}</span>{' '}
        {back === 'loading' ? v.checking : back === 'error' ? v.unknown : `${back.version} · ${back.commit} · ${v.site(back.site)}`}
      </p>
    </div>
  );
}
