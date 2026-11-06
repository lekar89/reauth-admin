import { useMemo, useState } from "react";
import { AdminApi, ApiError, login } from "./api";
import History from "./History";
import Profiles from "./Profiles";
import type { AdminSession } from "./types";

export default function App() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [page, setPage] = useState<"profiles" | "history">("profiles");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const api = useMemo(() => session ? new AdminApi(session.access_token) : null, [session]);

  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      if (error.status === 401 && session) {
        setSession(null);
        setMessage("Сеанс завершився. Увійдіть ще раз.");
      } else if (error.code === "invalid_credentials") {
        setMessage("Невірна пошта або пароль.");
      } else {
        const messages: Record<string, string> = {
          user_exists: "Профіль із таким корпоративним ID уже існує.",
          insufficient_role: "Для цієї дії потрібна роль адміністратора безпеки.",
          invalid_photo: "Виберіть справжній JPEG або PNG розміром щонайменше 240×240 пікселів.",
          photo_too_large: "Фото завелике. Максимальний розмір — 5 МіБ.",
          unsupported_photo: "Підтримуються лише JPEG і PNG.",
          user_not_found: "Профіль недоступний. Оновіть список.",
          device_not_found: "Пристрій недоступний. Оновіть список.",
        };
        setMessage(messages[error.code] ?? error.message);
      }
    } else {
      setMessage("Сталася невідома помилка. Спробуйте ще раз.");
    }
  }

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const next = await login(email.trim(), password);
      setPassword("");
      setSession(next);
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (api) {
      try {
        await api.logout();
      } catch {
        // Clear the browser's in-memory credential even if the server is offline.
      }
    }
    setSession(null);
    setMessage("");
  }

  if (!session || !api) {
    return (
      <main className="login-screen">
        <section className="login-info">
          <div className="brand-mark">R</div>
          <p className="eyebrow">REAUTH / КЕРУВАННЯ</p>
          <h1>Адміністрування повторної перевірки</h1>
          <p>Керуйте тестовими профілями, зареєстрованими пристроями та історією перевірок в одному місці.</p>
          <div className="login-note">Прототип для навчального проєкту. Не вводьте дані реальних співробітників.</div>
        </section>
        <section className="login-card" aria-label="Вхід адміністратора">
          <p className="eyebrow">АДМІНПАНЕЛЬ</p>
          <h2>Вхід</h2>
          <p className="muted">Сеанс зберігається лише в пам’яті вкладки.</p>
          <form onSubmit={signIn}>
            <label htmlFor="email">Електронна пошта</label>
            <input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="password">Пароль</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            {message && <p className="alert" role="alert">{message}</p>}
            <button className="button primary full" disabled={busy}>{busy ? "Входимо…" : "Увійти"}</button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><span className="brand-mark small">R</span><span>ReAuth<br /><small>Адмінпанель</small></span></div>
        <p className="sidebar-caption">РОБОЧИЙ ПРОСТІР</p>
        <nav aria-label="Головне меню">
          <button className={page === "profiles" ? "nav-link active" : "nav-link"} onClick={() => { setPage("profiles"); setMessage(""); }}>Профілі</button>
          <button className={page === "history" ? "nav-link active" : "nav-link"} onClick={() => { setPage("history"); setMessage(""); }}>Історія перевірок</button>
        </nav>
        <div className="sidebar-bottom">
          <span className="role-chip">{session.role === "security_admin" ? "Адміністратор безпеки" : "Оператор"}</span>
          <p className="muted small-text">Права перевіряє сервер для кожної дії.</p>
          <button className="button ghost full" onClick={signOut}>Вийти</button>
        </div>
      </aside>
      <main className="content">
        <header className="topbar"><span>Панель керування</span><span className="topbar-date">Дипломний прототип</span></header>
        <div className="page-content">
          {message && <div className="alert" role="alert">{message}<button aria-label="Закрити повідомлення" onClick={() => setMessage("")}>×</button></div>}
          {page === "profiles" ? <Profiles api={api} role={session.role} onError={handleError} /> : <History api={api} onError={handleError} />}
        </div>
      </main>
    </div>
  );
}
