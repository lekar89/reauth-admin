import { useEffect, useState } from "react";
import type { AdminApi } from "./api";
import type { VerificationDetail, VerificationState, VerificationSummary } from "./types";

interface Props {
  api: AdminApi;
  onError: (error: unknown) => void;
}

const stateNames: Record<VerificationState, string> = {
  created: "Створено", claimed: "Зарезервовано", processing: "Обробка",
  completed: "Завершено", expired: "Прострочено",
};
const resultNames: Record<string, string> = {
  match: "Збіг", no_match: "Не збігається", inconclusive: "Невизначено",
  passed: "Пройдено", failed: "Не пройдено",
  detected: "Подано", not_detected: "Не виявлено", not_assessed: "Не оцінювалося",
  device_report: "Звіт мобільного застосунку",
};
const date = (value: string) => new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export default function History({ api, onError }: Props) {
  const [items, setItems] = useState<VerificationSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [detail, setDetail] = useState<VerificationDetail | null>(null);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setListState("loading");
    setDetail(null);
    api.listVerifications(state).then((page) => {
      if (current) {
        setItems(page.items);
        setNextCursor(page.next_cursor);
        setListState("ready");
      }
    }).catch((error) => {
      if (current) {
        setListState("error");
        onError(error);
      }
    });
    return () => { current = false; };
  }, [api, state]);

  async function openDetail(id: string) {
    setBusy(true);
    try {
      setDetail(await api.getVerification(id));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (!nextCursor) return;
    setBusy(true);
    try {
      const page = await api.listVerifications(state, nextCursor);
      setItems((current) => [...current, ...page.items]);
      setNextCursor(page.next_cursor);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">АУДИТ ПЕРЕВІРОК</p><h1>Історія</h1><p className="muted">Стан запитів і результати без QR-токенів та фотографій.</p></div></div>
      <div className="workspace-grid">
        <section className="card list-card" aria-busy={listState === "loading"}>
          <div className="card-header"><div><h2>Записи</h2><span className="muted small-text">Нові спочатку</span></div></div>
          <div className="filter-row"><label htmlFor="state-filter">Стан</label><select id="state-filter" value={state} disabled={busy} onChange={(event) => setState(event.target.value)}><option value="">Усі стани</option>{Object.entries(stateNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          {listState === "loading" && <p className="empty" role="status">Завантажуємо історію перевірок…</p>}
          {listState === "error" && <p className="empty" role="alert">Не вдалося завантажити історію перевірок.</p>}
          {listState === "ready" && (items.length === 0 ? (
            <p className="empty">Записів за цим фільтром немає.</p>
          ) : (
            <div className="item-list">
              {items.map((item) => (
                <button
                  key={item.verification_id}
                  className={detail?.verification_id === item.verification_id ? "list-item selected" : "list-item"}
                  disabled={busy}
                  onClick={() => openDetail(item.verification_id)}
                >
                  <span className="history-dot" />
                  <span className="item-copy">
                    <strong>{stateNames[item.state]}</strong>
                    <small>{date(item.created_at)}</small>
                    <small className="wrap">{item.user_id ? `Особа ${item.user_id}` : "QR ще не відскановано"}</small>
                  </span>
                  <span className="mono small-text short-id">{item.verification_id.slice(0, 8)}</span>
                </button>
              ))}
            </div>
          ))}
          {listState === "ready" && nextCursor && <button className="button ghost load-more" disabled={busy} onClick={loadMore}>Показати ще</button>}
        </section>
        <section className="card detail-card">
          {!detail ? <div className="detail-empty"><div className="detail-icon">◷</div><h2>Оберіть запис</h2><p className="muted">Деталі з’являться тут. Доступні поля залежать від вашої ролі.</p></div> : <>
            <div className="card-header"><div><p className="eyebrow">ПЕРЕВІРКА</p><h2>{stateNames[detail.state]}</h2><p className="mono muted wrap">{detail.verification_id}</p></div><span className="status muted-status">{stateNames[detail.state]}</span></div>
            <dl className="facts"><div><dt>Особа, яка перевіряється</dt><dd className="mono wrap">{detail.user_id ?? "QR ще не відскановано"}</dd></div><div><dt>Створено</dt><dd>{date(detail.created_at)}</dd></div>{detail.completed_at && <div><dt>Завершено</dt><dd>{date(detail.completed_at)}</dd></div>}{detail.identity && <div><dt>Особа</dt><dd>{resultNames[detail.identity] ?? detail.identity}</dd></div>}{detail.liveness && <div><dt>Живість</dt><dd>{resultNames[detail.liveness] ?? detail.liveness}</dd></div>}{detail.liveness_basis && <div><dt>Джерело висновку</dt><dd>{resultNames[detail.liveness_basis] ?? detail.liveness_basis}</dd></div>}{detail.duress_signal && <div><dt>Умовний сигнал</dt><dd>{resultNames[detail.duress_signal] ?? detail.duress_signal}</dd></div>}</dl>
            <p className="field-note">Завершення запиту не означає підтвердження особи. Умовний сигнал не доводить факт примусу. Рішення про доступ ухвалює корпоративна вебсистема.</p>
          </>}
        </section>
      </div>
    </>
  );
}
