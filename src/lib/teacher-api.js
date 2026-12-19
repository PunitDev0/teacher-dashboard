// Teacher portal <-> backend helpers.
// "Demo access" (fake token from the login screen) keeps every page on its built-in demo
// data; a real login (token from /api/staff/portal/login) loads and saves real data.

const API = (process.env.NEXT_PUBLIC_API_URL || "https://teacher.mojogroup.online/").replace(/\/+$/, "");

export function getSession() {
  if (typeof window === "undefined") return { token: null, staff: null, demo: true };
  const token = localStorage.getItem("staffToken");
  let staff = null;
  try {
    staff = JSON.parse(localStorage.getItem("staffData") || "null");
  } catch {}
  // Real staff records carry the 24-char id and InstitutionId returned by the backend login.
  const demo = !token || !staff?.InstitutionId || !/^[a-f0-9]{24}$/i.test(staff?.id || "");
  return { token, staff, demo, staffId: staff?.id, institutionId: staff?.InstitutionId };
}

export const isLive = () => !getSession().demo;

// fetch + JSON with the staff token. Throws Error(message) on failure; a 401 logs out.
export async function api(path, { method = "GET", body, query } = {}) {
  const { token } = getSession();
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== ""))}` : "";
  const res = await fetch(`${API}${path}${qs}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    localStorage.removeItem("staffToken");
    localStorage.removeItem("staffData");
    window.location.href = "/login";
  }
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  return data;
}

// ── formatting helpers shared by the pages ──
export const fmtDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const fmtTime = (value) =>
  value ? new Date(value).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "-";

export const toIsoDate = (value) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// "13:05" -> "01:05 PM"
export function to12h(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return hhmm || "";
  let [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
}

// The class-teacher section(s) and their students (GET /api/staff/portal/students).
// A teacher with no section yet gets empty lists instead of an error.
export async function loadMyClass() {
  try {
    const data = await api("/api/staff/portal/students");
    return { students: data.students || [], classes: data.assignedClasses || [] };
  } catch (e) {
    if (/No (classes|students)/i.test(e.message)) return { students: [], classes: [] };
    throw e;
  }
}
