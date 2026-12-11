// 화면 언어. 라이브러리 없이 직접 만든 작은 사전 방식이다(문구 약 650개, 화면 수 20개 규모).
// - 문구는 언어별 파일(ko·en·ja·zh)에 모여 있고, ko.ts의 모양(Messages)을 타입으로 강제해 빠진 번역은 빌드에서 걸린다.
// - 고른 언어는 localStorage에 남긴다(개인정보 아님). 처음에는 브라우저 언어를 따르고, 맞는 것이 없으면 한국어.
// - 쓰는 법: 화면에서 t().nav.login 처럼 부른다. App이 useLang()으로 언어를 구독하므로 언어가 바뀌면 화면 전체가 다시 그려진다.
// - 언어 추가(예: 번체 zh-Hant): 사전 파일을 하나 만들고 아래 LANGS·DICT·detect()에 한 줄씩 더한다.
import { useSyncExternalStore } from 'react';
import { ko, type Messages } from './ko';
import { en } from './en';
import { ja } from './ja';
import { zh } from './zh';

export type { Messages };

export const LANGS = ['ko', 'en', 'ja', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

const DICT: Record<Lang, Messages> = { ko, en, ja, zh };
const KEY = 'mirinae.lang';

const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** 브라우저 언어 목록에서 처음 맞는 언어. zh-TW·zh-HK 등 번체도 지금은 간체(zh)로 보여 준다 */
function detect(): Lang {
  const prefs = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const p of prefs) {
    const base = (p ?? '').toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'ko';
}

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch {
    // 저장소를 못 쓰는 환경: 브라우저 언어만 따른다
  }
  return detect();
}

let current: Lang = initial();
const listeners = new Set<() => void>();

function apply() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = DICT[current].htmlLang;
  document.querySelector('meta[name="description"]')?.setAttribute('content', DICT[current].home.metaDescription);
}
apply();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // 저장하지 못해도 이번 방문 동안은 바뀐 언어로 보인다
  }
  apply();
  listeners.forEach((fn) => fn());
}

/** 지금 언어의 문구 묶음 */
export function t(): Messages {
  return DICT[current];
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 언어가 바뀌면 이 훅을 쓴 컴포넌트(와 그 아래 전체)가 다시 그려진다 */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang);
}
