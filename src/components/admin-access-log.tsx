"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

// Feature 018: the master admin's access log. English only, like the rest of the back office.

type View = "overview" | "signins" | "sessions" | "health";

type EventRow = {
  id: string;
  createdAt: string;
  outcome: "success" | "failed" | "signout" | "blocked";
  username: string;
  role: string | null;
  sessionId: string | null;
  ip: string;
  country: string | null;
  city: string | null;
  browser: string;
  os: string;
  device: string;
  newLocation: boolean;
};

type SessionRow = {
  id: string;
  username: string;
  role: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt: string | null;
  status: "active" | "idle" | "ended" | "expired";
  durationMinutes: number;
  ip: string;
  country: string | null;
  city: string | null;
  browser: string;
  os: string;
  device: string;
};

type Usage = {
  period: { fromDay: string; toDay: string };
  areas: { area: string; visits: number; people: number }[];
  signInsByDay: { date: string; success: number; failed: number }[];
  activePeople: number;
  avgSessionMinutes: number;
  sessionsPerPerson: { username: string; sessions: number; lastSeen: string }[];
  activeNow: { username: string; lastActivityAt: string }[];
};

type TrailTarget = { kind: "person"; username: string } | { kind: "session"; id: string } | null;

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const formatTime = (iso: string) => timeFormat.format(new Date(iso));

const place = (row: { city: string | null; country: string | null }) =>
  [row.city, row.country].filter(Boolean).join(", ") || "Unknown";

const formatMinutes = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;

const deviceLabel = (row: { browser: string; os: string; device: string }) =>
  row.browser === "Unknown" && row.os === "Unknown" ? "Unknown device" : `${row.browser} on ${row.os}`;

const AREA_LABELS: Record<string, string> = {
  reservations: "Reservations",
  today: "Today",
  calendar: "Calendar",
  metrics: "Metrics",
  rewards: "Rewards",
  menu: "Menu",
  security: "Settings",
  hours: "Hours",
  notifications: "Notifications",
  usage: "Usage",
  access: "Access log",
};

const OUTCOME_CHIP: Record<EventRow["outcome"], { label: string; className: string }> = {
  success: { label: "Signed in", className: "admin-chip--confirmed" },
  failed: { label: "Failed", className: "admin-chip--cancelled" },
  blocked: { label: "Blocked", className: "admin-chip--cancelled" },
  signout: { label: "Signed out", className: "admin-chip--no_show" },
};

const STATUS_CHIP: Record<SessionRow["status"], { label: string; className: string }> = {
  active: { label: "Active", className: "admin-chip--confirmed" },
  idle: { label: "Idle", className: "admin-chip--no_show" },
  ended: { label: "Signed out", className: "admin-chip--no_show" },
  expired: { label: "Expired", className: "admin-chip--warn" },
};

// True on phone-sized screens. Filters fold away there, and lists become cards (see admin.css).
const NARROW_QUERY = "(max-width: 640px)";
function useNarrow(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(NARROW_QUERY);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const formatDay = (isoDay: string) => dayFormat.format(new Date(`${isoDay}T12:00:00Z`));

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  const body = (await response.json()) as { data: T };
  return body.data;
}

const toQuery = (params: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.toString();
};

function useLoad<T>(url: string) {
  const [reloadKey, setReloadKey] = useState(0);
  const key = `${url}#${reloadKey}`;
  // The last finished request. While a newer one is running, `loading` is true and the old data stays on screen.
  const [done, setDone] = useState<{ key: string; data: T | null; error: boolean }>({ key: "", data: null, error: false });

  useEffect(() => {
    let cancelled = false;
    getJson<T>(url)
      .then((data) => !cancelled && setDone({ key, data, error: false }))
      .catch(() => !cancelled && setDone((current) => ({ key, data: current.data, error: true })));
    return () => {
      cancelled = true;
    };
  }, [url, key]);

  return {
    data: done.data,
    loading: done.key !== key,
    error: done.key === key && done.error,
    reload: useCallback(() => setReloadKey((value) => value + 1), []),
  };
}

function LoadState({ loading, error, onRetry, children }: { loading: boolean; error: boolean; onRetry: () => void; children: ReactNode }) {
  if (error) {
    return (
      <div className="admin-empty" role="alert">
        <p>Could not load this. Check the connection and try again.</p>
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div aria-busy={loading} className={`admin-access-state${loading ? " admin-access-loading" : ""}`}>
      {children}
    </div>
  );
}

function IncludeMaster({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="admin-access-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>Include master admin</span>
    </label>
  );
}

/**
 * Username search is always visible. The other filters sit in a row on wide screens and behind a "Filters"
 * button on phones, so the list starts near the top of the screen instead of below four form fields.
 */
function FilterBar({ username, onUsername, activeCount, children }: { username: string; onUsername: (v: string) => void; activeCount: number; children: ReactNode }) {
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  return (
    <div className="admin-access-filterbar">
      <div className="admin-access-searchrow">
        <label className="admin-field admin-access-search">
          <span>Username</span>
          <input type="search" name="username" value={username} onChange={(event) => onUsername(event.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        {narrow ? (
          <button type="button" className="btn btn-secondary admin-access-filters-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            Filters{activeCount ? ` (${activeCount})` : ""}
          </button>
        ) : null}
      </div>
      {!narrow || open ? <div className="admin-access-filters">{children}</div> : null}
    </div>
  );
}

function PersonLink({ username, onOpen }: { username: string; onOpen: (target: TrailTarget) => void }) {
  return (
    <button type="button" className="admin-access-link" translate="no" onClick={() => onOpen({ kind: "person", username })}>
      {username || "(empty)"}
    </button>
  );
}

/* ------------------------------------------------------------------------------------------ */

function SignIns({ includeMaster, onIncludeMaster, onOpen }: { includeMaster: boolean; onIncludeMaster: (v: boolean) => void; onOpen: (t: TrailTarget) => void }) {
  const [username, setUsername] = useState("");
  const [outcome, setOutcome] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [extra, setExtra] = useState<EventRow[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined); // undefined: still on the first page
  const [loadingMore, setLoadingMore] = useState(false);

  const filters = { username: username.trim() || undefined, outcome: outcome || undefined, from: from || undefined, to: to || undefined, includeMaster: includeMaster ? "1" : undefined };
  const query = toQuery(filters);
  const first = useLoad<{ items: EventRow[]; nextCursor: string | null }>(`/api/admin/access-log/events?${query}`);

  // New filters start the list again.
  useEffect(() => {
    setExtra([]);
    setCursor(undefined);
  }, [query]);

  const items = [...(first.data?.items ?? []), ...extra];
  const hasMore = cursor === undefined ? Boolean(first.data?.nextCursor) : Boolean(cursor);

  const loadMore = async () => {
    const after = cursor === undefined ? first.data?.nextCursor : cursor;
    if (!after) return;
    setLoadingMore(true);
    try {
      const page = await getJson<{ items: EventRow[]; nextCursor: string | null }>(`/api/admin/access-log/events?${toQuery({ ...filters, cursor: after })}`);
      setExtra((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      /* the button stays, so it can be tried again */
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="card admin-access-card" aria-label="Sign-ins">
      <FilterBar username={username} onUsername={setUsername} activeCount={[outcome, from, to].filter(Boolean).length}>
        <label className="admin-field">
          <span>Result</span>
          <select value={outcome} onChange={(event) => setOutcome(event.target.value)}>
            <option value="">All</option>
            <option value="success">Signed in</option>
            <option value="failed">Failed</option>
            <option value="blocked">Blocked</option>
            <option value="signout">Signed out</option>
          </select>
        </label>
        <label className="admin-field">
          <span>From</span>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="admin-field">
          <span>To</span>
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
      </FilterBar>
      <div className="admin-access-toolbar">
        <IncludeMaster checked={includeMaster} onChange={onIncludeMaster} />
        <a className="btn btn-secondary" href={`/api/admin/access-log/events?${toQuery({ ...filters, format: "csv" })}`} download>
          Export CSV
        </a>
      </div>

      <LoadState loading={first.loading} error={first.error} onRetry={first.reload}>
        {items.length === 0 && !first.loading ? (
          <p className="admin-usage-note">No sign-ins match these filters.</p>
        ) : (
          <table className="admin-usage-table admin-access-table admin-access-cards">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Result</th>
                <th scope="col">User</th>
                <th scope="col">Where</th>
                <th scope="col">IP</th>
                <th scope="col">Device</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="admin-access-row admin-access-row--event">
                  <td className="c-when">{formatTime(row.createdAt)}</td>
                  <td className="c-result">
                    <span className={`admin-chip ${OUTCOME_CHIP[row.outcome].className}`}>{OUTCOME_CHIP[row.outcome].label}</span>
                    {row.newLocation ? <span className="admin-chip admin-chip--new">New location</span> : null}
                  </td>
                  <td className="c-user">
                    <PersonLink username={row.username} onOpen={onOpen} />
                  </td>
                  <td className="c-where">{place(row)}</td>
                  <td className="c-ip admin-access-mono" translate="no">
                    {row.ip}
                  </td>
                  <td className="c-device">
                    {deviceLabel(row)}
                    {row.device !== "unknown" ? <span className="admin-usage-detail"> ({row.device})</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hasMore ? (
          <button type="button" className="btn btn-secondary admin-access-more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        ) : null}
      </LoadState>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */

function Overview({ includeMaster, onIncludeMaster, onOpen }: { includeMaster: boolean; onIncludeMaster: (v: boolean) => void; onOpen: (t: TrailTarget) => void }) {
  const [period, setPeriod] = useState("7d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const custom = period === "custom";
  const query = toQuery({ period, from: custom ? from : undefined, to: custom ? to : undefined, includeMaster: includeMaster ? "1" : undefined });
  const { data, loading, error, reload } = useLoad<Usage>(`/api/admin/access-log/overview?${query}`);

  const used = data?.areas.filter((area) => area.visits > 0) ?? [];
  const unused = data?.areas.filter((area) => area.visits === 0) ?? [];
  const maxVisits = Math.max(1, ...used.map((area) => area.visits));
  const days = data?.signInsByDay ?? [];
  const maxDay = Math.max(1, ...days.map((day) => day.success + day.failed));
  const totalIn = days.reduce((sum, day) => sum + day.success, 0);
  const totalFailed = days.reduce((sum, day) => sum + day.failed, 0);
  const labelEvery = Math.max(1, Math.ceil(days.length / 7));

  return (
    <div className="admin-access-stack">
      <section className="card admin-access-card" aria-label="Period">
        <div className="admin-access-seg admin-access-seg--full" role="group" aria-label="Period">
          {[
            ["today", "Today"],
            ["7d", "7 days"],
            ["30d", "30 days"],
            ["custom", "Custom"],
          ].map(([id, label]) => (
            <button key={id} type="button" className="admin-access-seg-btn" aria-pressed={period === id} onClick={() => setPeriod(id)}>
              {label}
            </button>
          ))}
        </div>
        {custom ? (
          <div className="admin-access-filters">
            <label className="admin-field">
              <span>From</span>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="admin-field">
              <span>To</span>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
          </div>
        ) : null}
        <IncludeMaster checked={includeMaster} onChange={onIncludeMaster} />
      </section>

      <LoadState loading={loading} error={error} onRetry={reload}>
        {data ? (
          <div className="admin-access-stack">
            <section className="card admin-access-card" aria-label="Summary">
              <dl className="admin-access-figures">
                <div>
                  <dt>Online now</dt>
                  <dd>{data.activeNow.length}</dd>
                </div>
                <div>
                  <dt>Signed in</dt>
                  <dd>{totalIn}</dd>
                </div>
                <div>
                  <dt>Failed attempts</dt>
                  <dd>{totalFailed}</dd>
                </div>
                <div>
                  <dt>Average session</dt>
                  <dd>{data.sessionsPerPerson.length === 0 ? "None" : data.avgSessionMinutes === 0 ? "< 1 min" : formatMinutes(data.avgSessionMinutes)}</dd>
                </div>
              </dl>
              {data.activeNow.length > 0 ? (
                <ul className="admin-access-people" aria-label="Online now">
                  {data.activeNow.map((person, index) => (
                    <li key={`${person.username}-${index}`}>
                      <PersonLink username={person.username} onOpen={onOpen} />
                      <span className="admin-usage-detail">active {formatTime(person.lastActivityAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-usage-note">Nobody active in the last 5 minutes.</p>
              )}
            </section>

            <section className="card admin-access-card" aria-label="Areas">
              <h3>What is used</h3>
              {used.length > 0 ? (
                <ul className="admin-access-bars">
                  {used.map((area) => (
                    <li key={area.area}>
                      <span className="admin-access-bar-label">{AREA_LABELS[area.area] ?? area.area}</span>
                      <span className="admin-access-bar" aria-hidden="true">
                        <span style={{ width: `${(area.visits / maxVisits) * 100}%` }} />
                      </span>
                      <span className="admin-access-bar-num">
                        <strong>{area.visits}</strong>
                        <span className="admin-usage-detail">
                          {" "}
                          {area.visits === 1 ? "visit" : "visits"} · {area.people} {area.people === 1 ? "person" : "people"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-usage-note">No area was opened in this period.</p>
              )}
              {unused.length > 0 && used.length > 0 ? (
                <p className="admin-usage-note">
                  <strong>Not opened:</strong> {unused.map((area) => AREA_LABELS[area.area] ?? area.area).join(", ")}
                </p>
              ) : null}
            </section>

            <section className="card admin-access-card" aria-label="Sign-ins by day">
              <h3>Sign-ins by day</h3>
              <ol className="admin-access-chart" style={{ gridTemplateColumns: `repeat(${Math.max(days.length, 1)}, minmax(0, 1fr))` }}>
                {days.map((day, index) => (
                  <li key={day.date}>
                    <span className="admin-access-chart-bar" aria-hidden="true">
                      <span className="admin-access-chart-failed" style={{ height: `${(day.failed / maxDay) * 100}%` }} />
                      <span className="admin-access-chart-ok" style={{ height: `${(day.success / maxDay) * 100}%` }} />
                    </span>
                    <span className="admin-access-chart-label" aria-hidden="true">
                      {index % labelEvery === 0 ? formatDay(day.date) : ""}
                    </span>
                    <span className="admin-visually-hidden">
                      {formatDay(day.date)}: {day.success} signed in, {day.failed} failed
                    </span>
                  </li>
                ))}
              </ol>
              <p className="admin-access-legend">
                <span className="admin-access-key admin-access-key--ok" aria-hidden="true" /> Signed in
                <span className="admin-access-key admin-access-key--failed" aria-hidden="true" /> Failed
              </p>
            </section>

            {data.sessionsPerPerson.length > 0 ? (
              <section className="card admin-access-card" aria-label="People">
                <h3>People</h3>
                <table className="admin-usage-table">
                  <thead>
                    <tr>
                      <th scope="col">User</th>
                      <th scope="col" className="admin-usage-num">
                        Sessions
                      </th>
                      <th scope="col">Last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sessionsPerPerson.map((person) => (
                      <tr key={person.username}>
                        <td>
                          <PersonLink username={person.username} onOpen={onOpen} />
                        </td>
                        <td className="admin-usage-num">{person.sessions}</td>
                        <td>{formatTime(person.lastSeen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null}
          </div>
        ) : null}
      </LoadState>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */

function Sessions({ includeMaster, onIncludeMaster, onOpen }: { includeMaster: boolean; onIncludeMaster: (v: boolean) => void; onOpen: (t: TrailTarget) => void }) {
  const [username, setUsername] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [extra, setExtra] = useState<SessionRow[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  const filters = { username: username.trim() || undefined, status: status || undefined, from: from || undefined, to: to || undefined, includeMaster: includeMaster ? "1" : undefined };
  const query = toQuery(filters);
  const first = useLoad<{ items: SessionRow[]; nextCursor: string | null; activeNow: number }>(`/api/admin/access-log/sessions?${query}`);

  useEffect(() => {
    setExtra([]);
    setCursor(undefined);
  }, [query]);

  const items = [...(first.data?.items ?? []), ...extra];
  const hasMore = cursor === undefined ? Boolean(first.data?.nextCursor) : Boolean(cursor);

  const loadMore = async () => {
    const after = cursor === undefined ? first.data?.nextCursor : cursor;
    if (!after) return;
    setLoadingMore(true);
    try {
      const page = await getJson<{ items: SessionRow[]; nextCursor: string | null }>(`/api/admin/access-log/sessions?${toQuery({ ...filters, cursor: after })}`);
      setExtra((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      /* try again with the same button */
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="card admin-access-card" aria-label="Sessions">
      <p className="admin-access-live" aria-live="polite">
        <strong>{first.data?.activeNow ?? 0}</strong> {first.data?.activeNow === 1 ? "session is" : "sessions are"} active now
      </p>
      <FilterBar username={username} onUsername={setUsername} activeCount={[status, from, to].filter(Boolean).length}>
        <label className="admin-field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="idle">Idle</option>
            <option value="ended">Signed out</option>
            <option value="expired">Expired</option>
          </select>
        </label>
        <label className="admin-field">
          <span>From</span>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="admin-field">
          <span>To</span>
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
      </FilterBar>
      <IncludeMaster checked={includeMaster} onChange={onIncludeMaster} />

      <LoadState loading={first.loading} error={first.error} onRetry={first.reload}>
        {items.length === 0 && !first.loading ? (
          <p className="admin-usage-note">No sessions match these filters.</p>
        ) : (
          <table className="admin-usage-table admin-access-table admin-access-cards">
            <thead>
              <tr>
                <th scope="col">Started</th>
                <th scope="col">Status</th>
                <th scope="col">User</th>
                <th scope="col">Last activity</th>
                <th scope="col" className="admin-usage-num">
                  Length
                </th>
                <th scope="col">Where</th>
                <th scope="col">Device</th>
                <th scope="col">
                  <span className="admin-visually-hidden">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="admin-access-row admin-access-row--session">
                  <td className="c-when">{formatTime(row.startedAt)}</td>
                  <td className="c-result">
                    <span className={`admin-chip ${STATUS_CHIP[row.status].className}`}>{STATUS_CHIP[row.status].label}</span>
                  </td>
                  <td className="c-user">
                    <PersonLink username={row.username} onOpen={onOpen} />
                  </td>
                  <td className="c-last">
                    <span className="admin-access-label">Last activity </span>
                    {formatTime(row.lastActivityAt)}
                  </td>
                  <td className="c-length admin-usage-num">{formatMinutes(row.durationMinutes)}</td>
                  <td className="c-where">
                    {place(row)}
                    <span className="admin-usage-detail admin-access-mono" translate="no">
                      {" "}
                      {row.ip}
                    </span>
                  </td>
                  <td className="c-device">{deviceLabel(row)}</td>
                  <td className="c-open">
                    <button type="button" className="btn btn-secondary" onClick={() => onOpen({ kind: "session", id: row.id })}>
                      Visits
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hasMore ? (
          <button type="button" className="btn btn-secondary admin-access-more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        ) : null}
      </LoadState>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */

type Problem = {
  id: string;
  kind: string;
  severity: "urgent" | "normal";
  place: string;
  message: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastUsername: string | null;
  status: "open" | "resolved";
};

const KIND_LABELS: Record<string, string> = {
  reservation_failed: "Reservation failed to save",
  server_error: "Server error",
  notification_failed: "Notification failed",
  admin_client_error: "Back office screen error",
  admin_api_error: "Back office request failed",
};

function Health() {
  const [status, setStatus] = useState("open");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolveError, setResolveError] = useState(false);
  const { data, loading, error, reload } = useLoad<{ items: Problem[]; openCount: number }>(`/api/admin/access-log/health?status=${status}`);

  const resolve = async (id: string) => {
    setBusyId(id);
    setResolveError(false);
    try {
      const response = await fetch(`/api/admin/access-log/health/${encodeURIComponent(id)}/resolve`, { method: "POST" });
      if (!response.ok) throw new Error();
      reload();
    } catch {
      setResolveError(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="card admin-access-card" aria-label="Health">
      <p className="admin-access-live" aria-live="polite">
        <strong>{data?.openCount ?? 0}</strong> open {data?.openCount === 1 ? "problem" : "problems"}. Failed reservations, server errors and failing notifications appear here and on your Telegram bot.
      </p>
      <label className="admin-field admin-access-narrow">
        <span>Show</span>
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
      </label>
      {resolveError ? (
        <p className="admin-usage-note" role="alert">
          Could not mark it as resolved. Try again.
        </p>
      ) : null}
      <LoadState loading={loading} error={error} onRetry={reload}>
        {data && data.items.length === 0 ? (
          <p className="admin-usage-note">{status === "open" ? "No open problems." : "Nothing to show."}</p>
        ) : (
          <ul className="admin-access-problems">
            {data?.items.map((problem) => (
              <li key={problem.id}>
                <div className="admin-access-problem-head">
                  <span className={`admin-chip ${problem.severity === "urgent" ? "admin-chip--cancelled" : "admin-chip--warn"}`}>
                    {problem.severity === "urgent" ? "Urgent" : "Problem"}
                  </span>
                  <strong>{KIND_LABELS[problem.kind] ?? problem.kind}</strong>
                  {problem.status === "resolved" ? <span className="admin-chip admin-chip--no_show">Resolved</span> : null}
                </div>
                <p className="admin-usage-note">
                  {problem.place} · {problem.message || "(no message)"}
                </p>
                <p className="admin-usage-detail">
                  {problem.count} {problem.count === 1 ? "time" : "times"}, first {formatTime(problem.firstSeenAt)}, last {formatTime(problem.lastSeenAt)}
                  {problem.lastUsername ? `, user ${problem.lastUsername}` : ""}
                </p>
                {problem.status === "open" ? (
                  <button type="button" className="btn btn-secondary" onClick={() => resolve(problem.id)} disabled={busyId === problem.id}>
                    {busyId === problem.id ? "Saving…" : "Mark resolved"}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </LoadState>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */

type PersonTrail = { username: string; entries: { at: string; kind: string; label: string; detail: string; sessionId: string | null }[] };
type SessionTrail = { session: SessionRow; visits: { area: string; createdAt: string }[] };

function Trail({ target, onClose }: { target: Exclude<TrailTarget, null>; onClose: () => void }) {
  const url = target.kind === "person" ? `/api/admin/access-log/people/${encodeURIComponent(target.username)}` : `/api/admin/access-log/sessions/${encodeURIComponent(target.id)}`;
  const { data, loading, error, reload } = useLoad<PersonTrail | SessionTrail>(url);
  const title = target.kind === "person" ? target.username || "(empty)" : "Session visits";
  const ref = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const targetKey = target.kind === "person" ? `p:${target.username}` : `s:${target.id}`;

  // Opened from far down a long list: bring it into view and move focus to it.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, [targetKey]);

  return (
    <section ref={ref} className="card admin-access-card admin-access-trail" aria-label={`Trail for ${title}`}>
      <div className="admin-access-trail-head">
        <h3 ref={headingRef} tabIndex={-1}>
          {target.kind === "person" ? `Trail for ${title}` : title}
        </h3>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
      <LoadState loading={loading} error={error} onRetry={reload}>
        {data && "entries" in data ? (
          data.entries.length === 0 ? (
            <p className="admin-usage-note">Nothing recorded for this account in the last 12 months.</p>
          ) : (
            <ol className="admin-access-timeline">
              {data.entries.map((entry, index) => (
                <li key={`${entry.at}-${index}`}>
                  <span className="admin-access-time">{formatTime(entry.at)}</span>
                  <span>
                    <strong>{entry.kind === "visit" ? `Opened ${AREA_LABELS[entry.label] ?? entry.label}` : entry.label}</strong>
                    {entry.detail ? <span className="admin-usage-detail"> {entry.detail}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )
        ) : null}
        {data && "visits" in data ? (
          <>
            <p className="admin-usage-note">
              {data.session.username} · started {formatTime(data.session.startedAt)} · {STATUS_CHIP[data.session.status].label.toLowerCase()} · {formatMinutes(data.session.durationMinutes)} · {place(data.session)}
            </p>
            {data.visits.length === 0 ? (
              <p className="admin-usage-note">No area visits were recorded in this session.</p>
            ) : (
              <ol className="admin-access-timeline">
                {data.visits.map((visit, index) => (
                  <li key={`${visit.createdAt}-${index}`}>
                    <span className="admin-access-time">{formatTime(visit.createdAt)}</span>
                    <span>
                      <strong>Opened {AREA_LABELS[visit.area] ?? visit.area}</strong>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : null}
      </LoadState>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */

const VIEWS: { id: View; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "signins", label: "Sign-ins" },
  { id: "sessions", label: "Sessions" },
  { id: "health", label: "Health" },
];

export default function AdminAccessLog() {
  const [view, setView] = useState<View>("overview");
  const [includeMaster, setIncludeMaster] = useState(false);
  const [trail, setTrail] = useState<TrailTarget>(null);

  return (
    <div className="admin-access">
      <h2 className="admin-access-title">Access log</h2>

      <nav className="admin-access-seg admin-access-seg--full" aria-label="Access log views">
        {VIEWS.map((item) => (
          <button key={item.id} type="button" className="admin-access-seg-btn" aria-pressed={view === item.id} onClick={() => setView(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      {trail ? <Trail target={trail} onClose={() => setTrail(null)} /> : null}

      {view === "overview" ? <Overview includeMaster={includeMaster} onIncludeMaster={setIncludeMaster} onOpen={setTrail} /> : null}
      {view === "signins" ? <SignIns includeMaster={includeMaster} onIncludeMaster={setIncludeMaster} onOpen={setTrail} /> : null}
      {view === "health" ? <Health /> : null}
      {view === "sessions" ? <Sessions includeMaster={includeMaster} onIncludeMaster={setIncludeMaster} onOpen={setTrail} /> : null}

      <p className="admin-usage-note admin-access-footnote">Only you can see this. Entries are kept for 12 months.</p>
    </div>
  );
}
