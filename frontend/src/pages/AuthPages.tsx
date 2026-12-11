import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api, toApiError, type ApiError } from '../api';
import { safeNext, useAuth } from '../auth';
import { usePageTitle } from '../shell';
import { Notice, readNotice, Spinner, useCountdown } from '../components/bits';
import { Icon } from '../components/Icon';
import { t } from '../i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function waitLabel(sec: number) {
  return t().fmt.duration(Math.floor(sec / 60), sec % 60);
}

/** 로그인·가입 공용: 이미 로그인했으면 돌아갈 곳으로. 돌아갈 곳은 앱 안 경로만(safeNext) */
function useAuthPage() {
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const location = useLocation();
  const st = location.state as { booking?: unknown } | null;
  const fromBooking = !!st?.booking || next.startsWith('/book/') || /[?&]perf=/.test(next);
  return { status, user, next, notice: readNotice(location.state), fromBooking };
}

function Field({ id, label, error, help, children }: { id: string; label: string; error?: string; help?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      {children}
      {help && <p className="field__help" id={`${id}-help`}>{help}</p>}
      {error && (
        <p className="field__err" id={`${id}-err`}>
          <Icon name="info" size={14} />
          {error}
        </p>
      )}
    </div>
  );
}

const described = (id: string, help?: boolean, error?: string) =>
  [help ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  error,
  help,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  error?: string;
  help?: boolean;
  disabled: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input
        id={id}
        className="input"
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        maxLength={72}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(id, help, error)}
      />
      <button type="button" className="pw__toggle" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-controls={id}>
        <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
        {show ? t().auth.hide : t().auth.show}
      </button>
    </div>
  );
}

export function LoginPage() {
  const { status, user, next, notice, fromBooking } = useAuthPage();
  usePageTitle(t().auth.login);
  const navigate = useNavigate();
  const uid = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errs, setErrs] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const lockedCode = error?.code === 'ACCOUNT_LOCKED' || error?.code === 'RATE_LIMITED';
  const wait = useCountdown(lockedCode ? (error?.retryAfterSec ?? 60) : null, error);

  if (status === 'ready' && user && !pending) return <Navigate to={next} replace />;

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (inFlight.current || wait > 0) return;
    const e: typeof errs = {};
    if (!EMAIL_RE.test(email.trim())) e.email = t().auth.emailInvalid;
    if (!password) e.password = t().auth.passwordEmpty;
    setErrs(e);
    if (e.email || e.password) {
      document.getElementById(e.email ? `${uid}-email` : `${uid}-pw`)?.focus();
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await api.login({ email: email.trim(), password });
      setPassword(''); // 비밀번호는 메모리에서도 바로 지운다
      navigate(next, { replace: true });
    } catch (err) {
      setError(toApiError(err));
      setPassword('');
      setPending(false);
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <div className="page page--auth">
      <div className="auth">
        <h1 className="auth__title" tabIndex={-1}>{t().auth.login}</h1>
        {fromBooking && <p className="auth__sub">{t().auth.loginToBook}</p>}
        {notice && !(fromBooking && notice.title === t().auth.loginToBook) && (
          <Notice tone={notice.tone} title={notice.title} className="auth__notice">{notice.message && <p>{notice.message}</p>}</Notice>
        )}
        <form className="auth__form" onSubmit={onSubmit} noValidate>
          <Field id={`${uid}-email`} label={t().common.email} error={errs.email}>
            <input
              id={`${uid}-email`}
              className="input"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              placeholder="name@example.com"
              value={email}
              disabled={pending}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errs.email ? true : undefined}
              aria-describedby={described(`${uid}-email`, false, errs.email)}
            />
          </Field>
          <Field id={`${uid}-pw`} label={t().auth.password} error={errs.password}>
            <PasswordInput id={`${uid}-pw`} value={password} onChange={setPassword} autoComplete="current-password" error={errs.password} disabled={pending} />
          </Field>

          {error && (
            <Notice
              tone={error.code === 'INVALID_CREDENTIALS' || lockedCode ? 'warn' : 'error'}
              className="auth__notice"
              title={
                error.code === 'INVALID_CREDENTIALS'
                  ? t().auth.badCredentials
                  : error.code === 'ACCOUNT_LOCKED'
                    ? t().auth.locked
                    : error.code === 'RATE_LIMITED'
                      ? t().common.blocked
                      : t().auth.loginFailed
              }
              requestId={error.supportId}
            >
              <p>{error.message}</p>
              {error.code === 'ACCOUNT_LOCKED' && wait > 0 && <p>{t().auth.lockedWait(waitLabel(wait))}</p>}
            </Notice>
          )}

          <button type="submit" className="btn btn--primary btn--l btn--block auth__submit" disabled={pending || wait > 0}>
            {pending ? <><Spinner /> {t().auth.loggingIn}</> : wait > 0 ? t().auth.retryAfter(waitLabel(wait)) : t().auth.login}
          </button>
          <p className="auth__alt">
            <span>{t().auth.notMember}</span>
            <Link to={`/signup?next=${encodeURIComponent(next)}`} className="auth__altlink">
              {t().auth.signup} <Icon name="right" size={14} />
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export function SignupPage() {
  const { status, user, next, notice } = useAuthPage();
  usePageTitle(t().auth.signup);
  const navigate = useNavigate();
  const uid = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [agree, setAgree] = useState({ terms: false, privacy: false });
  const [errs, setErrs] = useState<{ email?: string; password?: string; password2?: string; name?: string; agree?: string }>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const wait = useCountdown(error?.code === 'RATE_LIMITED' ? (error.retryAfterSec ?? 30) : null, error);

  if (status === 'ready' && user && !pending) return <Navigate to={next} replace />;

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (inFlight.current || wait > 0) return;
    const e: typeof errs = {};
    const n = name.trim();
    if (!n) e.name = t().auth.nameEmpty;
    else if (n.length > 40) e.name = t().auth.nameTooLong;
    if (!EMAIL_RE.test(email.trim())) e.email = t().auth.emailInvalid;
    if (password.length < 8 || password.length > 72) e.password = t().auth.passwordRule;
    if (!e.password && password2 !== password) e.password2 = t().auth.passwordMismatch;
    // 동의는 화면에서만 확인한다(계약 v4 결정: API 변경 없음)
    if (!agree.terms || !agree.privacy) e.agree = t().auth.agreeRequired;
    setErrs(e);
    const first = e.name ? 'name' : e.email ? 'email' : e.password ? 'pw' : e.password2 ? 'pw2' : e.agree ? 'agree' : null;
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await api.signup({ email: email.trim(), password, name: n });
      setPassword('');
      setPassword2('');
      navigate(next, { replace: true });
    } catch (err) {
      setError(toApiError(err));
      setPending(false);
    } finally {
      inFlight.current = false;
    }
  }

  const all = agree.terms && agree.privacy;

  return (
    <div className="page page--auth">
      <div className="auth">
        <h1 className="auth__title" tabIndex={-1}>{t().auth.signup}</h1>
        {notice && <Notice tone={notice.tone} title={notice.title} className="auth__notice">{notice.message && <p>{notice.message}</p>}</Notice>}
        <form className="auth__form" onSubmit={onSubmit} noValidate>
          <Field id={`${uid}-name`} label={t().common.name} error={errs.name} help={t().auth.nameHelp}>
            <input
              id={`${uid}-name`}
              className="input"
              name="name"
              autoComplete="name"
              maxLength={40}
              value={name}
              disabled={pending}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={errs.name ? true : undefined}
              aria-describedby={described(`${uid}-name`, true, errs.name)}
            />
          </Field>
          <Field id={`${uid}-email`} label={t().common.email} error={errs.email}>
            <input
              id={`${uid}-email`}
              className="input"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              placeholder="name@example.com"
              value={email}
              disabled={pending}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errs.email ? true : undefined}
              aria-describedby={described(`${uid}-email`, false, errs.email)}
            />
          </Field>
          <Field id={`${uid}-pw`} label={t().auth.password} error={errs.password} help={t().auth.passwordHelp}>
            <PasswordInput id={`${uid}-pw`} value={password} onChange={setPassword} autoComplete="new-password" error={errs.password} help disabled={pending} />
          </Field>
          <Field id={`${uid}-pw2`} label={t().auth.password2} error={errs.password2}>
            <PasswordInput id={`${uid}-pw2`} value={password2} onChange={setPassword2} autoComplete="new-password" error={errs.password2} disabled={pending} />
          </Field>

          <fieldset className="agree auth__agree" aria-describedby={errs.agree ? `${uid}-agree-err` : undefined}>
            <legend className="sr-only">{t().auth.agreeLegend}</legend>
            <label className="check check--all">
              <input
                id={`${uid}-agree`}
                type="checkbox"
                checked={all}
                disabled={pending}
                onChange={(e) => setAgree({ terms: e.target.checked, privacy: e.target.checked })}
              />
              <span className="check__text">{t().common.agreeAll}</span>
            </label>
            <div className="agree__items">
              <div className="agree__row">
                <label className="check">
                  <input type="checkbox" checked={agree.terms} disabled={pending} onChange={(e) => setAgree((a) => ({ ...a, terms: e.target.checked }))} />
                  <span className="check__text"><span className="check__req">{t().common.required}</span>{t().auth.agreeTerms}</span>
                </label>
                <a className="text-btn" href="/policy/terms" target="_blank" rel="noopener noreferrer">
                  {t().common.view} <Icon name="right" size={14} /><span className="sr-only">{t().common.newWindow}</span>
                </a>
              </div>
              <div className="agree__row">
                <label className="check">
                  <input type="checkbox" checked={agree.privacy} disabled={pending} onChange={(e) => setAgree((a) => ({ ...a, privacy: e.target.checked }))} />
                  <span className="check__text"><span className="check__req">{t().common.required}</span>{t().auth.agreePrivacy}</span>
                </label>
                <a className="text-btn" href="/policy/privacy" target="_blank" rel="noopener noreferrer">
                  {t().common.view} <Icon name="right" size={14} /><span className="sr-only">{t().common.newWindow}</span>
                </a>
              </div>
            </div>
            {errs.agree && (
              <p className="field__err" id={`${uid}-agree-err`}>
                <Icon name="info" size={14} />
                {errs.agree}
              </p>
            )}
          </fieldset>

          {error && (
            <Notice
              tone={error.code === 'EMAIL_TAKEN' || error.code === 'VALIDATION_ERROR' || error.code === 'RATE_LIMITED' ? 'warn' : 'error'}
              className="auth__notice"
              title={
                error.code === 'EMAIL_TAKEN'
                  ? t().auth.emailTaken
                  : error.code === 'VALIDATION_ERROR'
                    ? t().auth.checkInput
                    : error.code === 'RATE_LIMITED'
                      ? t().common.blocked
                      : t().auth.signupFailed
              }
              requestId={error.supportId}
              actions={error.code === 'EMAIL_TAKEN' ? <Link className="btn btn--line btn--s" to={`/login?next=${encodeURIComponent(next)}`}>{t().auth.loginWithEmail}</Link> : undefined}
            >
              <p>{error.message}</p>
            </Notice>
          )}

          <button type="submit" className="btn btn--primary btn--l btn--block auth__submit" disabled={pending || wait > 0}>
            {pending ? <><Spinner /> {t().auth.signingUp}</> : wait > 0 ? t().common.retryIn(wait) : t().auth.signupSubmit}
          </button>
          <p className="auth__alt">
            <span>{t().auth.alreadyMember}</span>
            <Link to={`/login?next=${encodeURIComponent(next)}`} className="auth__altlink">
              {t().auth.login} <Icon name="right" size={14} />
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
