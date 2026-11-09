import { useEffect, useRef, useState } from "react";
import type { AdminApi } from "./api";
import type { AdminRole, Device, DeviceEnrollmentTicket, DuressAction, UserProfile } from "./types";

interface Props {
  api: AdminApi;
  role: AdminRole;
  onError: (error: unknown) => void;
}

const date = (value: string) => new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

const actionNames: Record<DuressAction, string> = {
  smile: "Посмішка",
  left_eye_closed: "Заплющити ліве око",
  right_eye_closed: "Заплющити праве око",
};

function ReferenceBadge({ status }: { status: UserProfile["reference_status"] }) {
  return <span className={status === "enrolled" ? "status good" : "status warning"}>
    {status === "enrolled" ? "Еталон додано" : "Немає еталона"}
  </span>;
}

export default function Profiles({ api, role, onError }: Props) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UserProfile | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [name, setName] = useState("");
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [ticket, setTicket] = useState<DeviceEnrollmentTicket | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const openUserRequest = useRef(0);
  const [action, setAction] = useState<DuressAction | "">("");
  const [currentAction, setCurrentAction] = useState<DuressAction | null | "loading" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    api.listUsers(search).then((page) => {
      if (current) {
        setUsers(page.items);
        setNextCursor(page.next_cursor);
      }
    }).catch((error) => { if (current) onError(error); });
    return () => { current = false; };
  }, [api, search]);

  async function openUser(user: UserProfile) {
    const requestId = ++openUserRequest.current;
    setSelected(user);
    setName(user.display_name);
    setDevices([]);
    setTicket(null);
    setNotice("");
    setPhoto(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
    setAction("");
    setCurrentAction("loading");
    try {
      const [freshUser, currentDevices] = await Promise.all([
        api.getUser(user.user_id),
        api.listDevices(user.user_id),
      ]);
      if (requestId !== openUserRequest.current) return;
      replaceUser(freshUser);
      setName(freshUser.display_name);
      setDevices(currentDevices);
      if (role === "security_admin") {
        const detail = await api.getDuressAction(user.user_id);
        if (requestId === openUserRequest.current) setCurrentAction(detail.action);
      }
    } catch (error) {
      if (requestId === openUserRequest.current) {
        setCurrentAction("error");
        onError(error);
      }
    }
  }

  function replaceUser(user: UserProfile) {
    setSelected(user);
    setUsers((current) => current.map((item) => item.user_id === user.user_id ? user : item));
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await api.createUser(newId.trim(), newName.trim());
      setNewId("");
      setNewName("");
      setShowCreate(false);
      setSearchInput("");
      setSearch("");
      const page = await api.listUsers();
      setUsers(page.items);
      setNextCursor(page.next_cursor);
      await openUser(created);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      replaceUser(await api.updateUser(selected.user_id, { display_name: name.trim() }));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus() {
    if (!selected) return;
    const disabling = selected.status === "active";
    if (disabling && !window.confirm("Вимкнути профіль? Усі його пристрої буде відкликано.")) return;
    setBusy(true);
    try {
      const updated = await api.updateUser(selected.user_id, { status: disabling ? "disabled" : "active" });
      replaceUser(updated);
      setDevices(await api.listDevices(updated.user_id));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function revokeDevice(device: Device) {
    if (!selected || !window.confirm(`Відкликати пристрій «${device.device_label}»?`)) return;
    setBusy(true);
    try {
      await api.revokeDevice(selected.user_id, device.device_id);
      setDevices(await api.listDevices(selected.user_id));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function issueEnrollment() {
    if (!selected) return;
    setBusy(true);
    setTicket(null);
    try {
      setTicket(await api.issueEnrollment(selected.user_id));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function uploadReference(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !photo) return;
    setBusy(true);
    try {
      await api.uploadReference(selected.user_id, photo);
      replaceUser({ ...selected, reference_status: "enrolled" });
      setPhoto(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
      setNotice("Еталонне фото збережено. Його вміст не повертається в інтерфейс.");
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function saveAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !action) return;
    const requestId = openUserRequest.current;
    const chosenAction = action;
    setBusy(true);
    try {
      await api.setDuressAction(selected.user_id, chosenAction);
      if (requestId !== openUserRequest.current) return;
      setCurrentAction(chosenAction);
      setAction("");
      setNotice("Приховану дію збережено.");
    } catch (error) {
      if (requestId === openUserRequest.current) onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (!nextCursor) return;
    setBusy(true);
    try {
      const page = await api.listUsers(search, nextCursor);
      setUsers((current) => [...current, ...page.items]);
      setNextCursor(page.next_cursor);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">КОРИСТУВАЧІ</p><h1>Профілі</h1><p className="muted">Тестові облікові записи, прив’язані до вашого корпоративного клієнта.</p></div><button className="button primary" onClick={() => setShowCreate((value) => !value)}>{showCreate ? "Скасувати" : "+ Додати профіль"}</button></div>
      {showCreate && <section className="card create-card"><h2>Новий профіль</h2><form className="form-grid" onSubmit={createUser}><div><label htmlFor="new-id">Корпоративний ID</label><input id="new-id" value={newId} maxLength={128} onChange={(event) => setNewId(event.target.value)} required /></div><div><label htmlFor="new-name">Ім’я для показу</label><input id="new-name" value={newName} maxLength={120} onChange={(event) => setNewName(event.target.value)} required /></div><button className="button primary" disabled={busy}>Створити</button></form></section>}
      <div className="workspace-grid">
        <section className="card list-card">
          <div className="card-header"><div><h2>Список профілів</h2><span className="muted small-text">{users.length} завантажено</span></div></div>
          <form className="search-row" onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }}><input aria-label="Пошук профілів" placeholder="Пошук за ID або ім’ям" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /><button className="button secondary">Знайти</button></form>
          {users.length === 0 ? <p className="empty">Профілів за цим запитом немає.</p> : <div className="item-list">{users.map((user) => <button key={user.user_id} className={selected?.user_id === user.user_id ? "list-item selected" : "list-item"} onClick={() => openUser(user)}><span className="avatar">{user.display_name.slice(0, 1).toUpperCase()}</span><span className="item-copy"><strong>{user.display_name}</strong><small>{user.external_user_id}</small></span><span className="profile-statuses"><span className={user.status === "active" ? "status good" : "status muted-status"}>{user.status === "active" ? "Активний" : "Вимкнено"}</span><ReferenceBadge status={user.reference_status} /></span></button>)}</div>}
          {nextCursor && <button className="button ghost load-more" disabled={busy} onClick={loadMore}>Показати ще</button>}
        </section>
        <section className="card detail-card">
          {!selected ? <div className="detail-empty"><div className="detail-icon">◎</div><h2>Оберіть профіль</h2><p className="muted">Тут з’являться його дані та зареєстровані пристрої.</p></div> : <>
            <div className="card-header"><div><p className="eyebrow">ПРОФІЛЬ</p><h2>{selected.display_name}</h2><p className="muted mono">{selected.external_user_id}</p></div><span className="profile-statuses"><span className={selected.status === "active" ? "status good" : "status muted-status"}>{selected.status === "active" ? "Активний" : "Вимкнено"}</span><ReferenceBadge status={selected.reference_status} /></span></div>
            {notice && <p className="success-note" role="status">{notice}</p>}
            <div className="detail-section"><h3>Основні дані</h3><form className="inline-form" onSubmit={saveName}><div><label htmlFor="display-name">Ім’я для показу</label><input id="display-name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} required /></div><button className="button secondary" disabled={busy || name.trim() === selected.display_name}>Зберегти</button></form><p className="field-note">Еталонне фото: {selected.reference_status === "missing" ? "ще не завантажено" : "завантажено; бекенд підтвердив наявність одного обличчя"}.</p><button className={selected.status === "active" ? "button danger-outline" : "button secondary"} onClick={changeStatus} disabled={busy}>{selected.status === "active" ? "Вимкнути профіль" : "Увімкнути профіль"}</button></div>
            <div className="detail-section"><div className="section-heading"><h3>Пристрої</h3><button className="button secondary" disabled={busy || selected.status !== "active"} onClick={issueEnrollment}>Код прив’язки</button></div><p className="muted small-text">Код діє 10 хвилин і може бути використаний лише один раз у мобільному застосунку.</p>{ticket && <div className="ticket-box"><strong>Одноразовий код</strong><code className="wrap">{ticket.enrollment_token}</code><small>Діє до {date(ticket.expires_at)}. Скопіюйте зараз: після закриття профілю код не відображатиметься.</small></div>}{devices.length === 0 ? <p className="empty compact">Зареєстрованих пристроїв немає.</p> : <div className="device-list">{devices.map((device) => <div className="device-row" key={device.device_id}><div><strong>{device.device_label}</strong><small>Додано {date(device.enrolled_at)}</small></div><div className="device-actions"><span className={device.status === "active" ? "status good" : "status muted-status"}>{device.status === "active" ? "Активний" : "Відкликано"}</span>{device.status === "active" && <button className="text-button danger" disabled={busy} onClick={() => revokeDevice(device)}>Відкликати</button>}</div></div>)}</div>}</div>
            {role === "security_admin" && <div className="detail-section"><h3>Еталонне фото</h3><p className="field-note">Додайте тестове фото JPEG або PNG до 5 МіБ. Бекенд перевіряє файл і наявність одного обличчя. Фото не показується після завантаження.</p><form className="stack-form" onSubmit={uploadReference}><label htmlFor="face-photo">Фото</label><input id="face-photo" ref={photoInputRef} type="file" accept="image/jpeg,image/png" onChange={(event) => { setPhoto(event.target.files?.[0] ?? null); setNotice(""); }} required />{photo && <p className="selected-photo">Обрано: <strong>{photo.name}</strong></p>}<button className="button primary" disabled={busy || !photo}>{busy ? "Зберігаємо фото…" : "Зберегти обране фото"}</button></form></div>}
            {role === "security_admin" && <div className="detail-section"><h3>Прихована дія</h3><p className="field-note">Поточна дія: <strong>{currentAction === "loading" ? "Завантаження…" : currentAction === "error" ? "Не вдалося завантажити" : currentAction === null ? "Не налаштовано" : actionNames[currentAction]}</strong></p><form className="inline-form" onSubmit={saveAction}><div><label htmlFor="duress-action">{currentAction === null ? "Оберіть дію" : "Змінити дію"}</label><select id="duress-action" value={action} onChange={(event) => setAction(event.target.value as DuressAction | "")} required><option value="">Оберіть дію</option><option value="smile">Посмішка</option><option value="left_eye_closed">Заплющити ліве око</option><option value="right_eye_closed">Заплющити праве око</option></select></div><button className="button secondary" disabled={busy || !action}>Зберегти</button></form></div>}
          </>}
        </section>
      </div>
    </>
  );
}
