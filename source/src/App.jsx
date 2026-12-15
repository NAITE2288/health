/**
 * NAITE 건강차트 — health-manager.jsx  (단일 파일 React 컴포넌트)
 *
 * 실행 환경: 일반 웹(GitHub Pages, PWA). Vite로 빌드 (React + Tailwind + lucide-react + xlsx[가져오기 전용])
 * 저장소:   이 기기 localStorage["health-data"] + 구글 드라이브(개인 앱스 스크립트, apps-script/Code.gs)
 *           입력·삭제할 때마다 드라이브와 합쳐 저장(항목 id 기준 합치기, 지운 항목은 deleted 목록으로 전달)
 * 데이터:   { exercise, diet, sleep, checkups, inbody, hospital, insurance, deleted }  (각 배열, 항목마다 id)
 * 색:       NAITE 채널 대표색 — 포레스트 그린 그라데이션 + 카카오 옐로우 포인트 + 크림 톤
 * 탭(8개):  대시보드 / 운동 / 식단 / 수면 / 인바디 / 건강검진 / 병원 진료 / 보장성보험
 *
 * 주의: Tailwind 대괄호 클래스(sm:w-[168px], text-[10px] 등)는 컴파일되지 않음 → 인라인 style 또는 FONT_IMPORT 안의 CSS 사용.
 * 자세한 내용은 인수인계_지침.md 참고.
 */
import React, { useState, useEffect, useMemo, useRef } from "react";
import { searchFoods } from "./foods.js";
import {
  Activity, Utensils, Stethoscope, ShieldCheck, LayoutDashboard,
  Plus, Trash2, Loader2, HeartPulse, Upload, Moon, Scale, HelpCircle, Cloud, CloudOff, RefreshCw, Smartphone, ChevronDown, CalendarClock, Droplet, TrendingDown
} from "lucide-react";

/* ---------- design tokens (NAITE 채널 대표색) ---------- */
const C = {
  // 포레스트 그린 (채널 배너 그라데이션에서 뽑은 색)
  forestDeep: "#163626",
  forest: "#1C4533",
  forestMid: "#2A644B",
  forestLight: "#337859",
  leaf: "#41916C",
  // 포인트 노랑 (카카오 옐로우)
  yellow: "#FDE500",
  yellowSoft: "#FFF7C2",
  // 크림·아이보리
  cream: "#F7F2E4",
  ivory: "#FDF7EB", // NAITE 로고 배경 아이보리
  creamSoft: "#CFDDD3",
  glass: "rgba(255,255,255,0.07)",
  glassLine: "rgba(255,255,255,0.14)",
  // 입력 화면(크림 종이)
  bg: "#1C4533",
  paper: "#FBF8EF",
  line: "#E6DFCC",
  ink: "#17382A",
  inkSoft: "#5F7469",
  teal: "#2A644B",
  tealSoft: "#E2EEE5",
  alert: "#B8442F",
  alertSoft: "#F6E2DC",
  coral: "#FFB59E",
  brass: "#9A7420",
  brassSoft: "#F6ECCB",
};
const BG = "linear-gradient(155deg, #1C4533 0%, #2A644B 48%, #337859 70%, #183A2A 100%)";
const SANS = "'Noto Sans KR', sans-serif";

const FONT_IMPORT = `
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=IBM+Plex+Mono:wght@400;500&display=swap');
.nm-sidebar { width: 100%; }
@media (min-width: 640px) { .nm-sidebar { width: 184px; flex-shrink: 0; } }
.nm-dash-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
@media (min-width: 640px) { .nm-dash-grid { grid-template-columns: 1fr 1fr; } }
.nm-side-input { width: 100%; box-sizing: border-box; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.18); background: rgba(0,0,0,0.18); color: #F7F2E4; font-size: 12px; outline: none; }
.nm-side-input::placeholder { color: rgba(247,242,228,0.45); }
`;

const STORAGE_KEY = "health-data";

/* ---------- 기기 저장 (아티팩트 window.storage 대신) ---------- */
const store = {
  get() {
    const v = localStorage.getItem(STORAGE_KEY);
    return v ? JSON.parse(v) : null;
  },
  set(obj) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    return true;
  },
};

const emptyData = () => ({
  exercise: [],
  diet: [],
  sleep: [],
  checkups: [],
  inbody: [],
  hospital: [],
  insurance: [],
  water: [],
  weight: [],
});

const uid = () => Math.random().toString(36).slice(2, 10);
// 이 기기 시간(한국) 기준 날짜. toISOString은 UTC라 아침 9시 전엔 어제 날짜가 됐음.
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => localDate(new Date());

function sleepHours(bedTime, wakeTime) {
  if (!bedTime || !wakeTime) return "";
  const [bh, bm] = bedTime.split(":").map(Number);
  const [wh, wm] = wakeTime.split(":").map(Number);
  let mins = (wh * 60 + wm) - (bh * 60 + bm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 10) / 10;
}

/* ---------- 엑셀 시트 형식 (예전 앱에서 내보낸 파일 가져오기용) ---------- */

const SHEET_MAPS = {
  운동기록: { key: "exercise", fields: { date: "날짜", type: "종류", duration: "시간(분)", calories: "칼로리(kcal)", steps: "걸음수", note: "메모" } },
  식단기록: { key: "diet", fields: { date: "날짜", meal: "끼니", food: "음식", calories: "칼로리(kcal)", note: "메모" } },
  수면기록: { key: "sleep", fields: { date: "날짜", bedTime: "취침시간", wakeTime: "기상시간", duration: "수면시간(h)", quality: "수면의 질", note: "메모" } },
  건강검진: { key: "checkups", fields: { date: "검진일", hospital: "검진기관", bp: "혈압", glucose: "공복혈당", cholesterol: "콜레스테롤", liver: "간수치", kidney: "신장수치", note: "종합소견" } },
  인바디: { key: "inbody", fields: { date: "측정일", place: "측정장소", weight: "체중(kg)", bodyFat: "체지방률(%)", muscleMass: "골격근량(kg)", bmi: "BMI", waist: "허리둘레(cm)", note: "메모" } },
  병원진료: { key: "hospital", fields: { hospitalName: "병원명", department: "진료과", cycleMonths: "진료주기(개월)", lastVisit: "최근방문일", nextVisit: "다음방문예정일", memo: "메모" } },
  보장성보험: { key: "insurance", fields: { company: "보험사", productName: "상품명", type: "보험종류", premium: "월납입액(원)", paymentDay: "납입일", renewalDate: "다음갱신일", coverage: "보장내용" } },
};

/* ---------- excel import (내보내기 형식 그대로) ---------- */

function cellText(v) {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

async function readExcel(file) {
  const XLSX = await import("xlsx"); // 가져올 때만 불러옴
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const out = emptyData();
  let sheetsFound = 0;
  Object.entries(SHEET_MAPS).forEach(([sheetName, { key, fields }]) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    sheetsFound++;
    const rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: true });
    rows.forEach((row) => {
      const item = {};
      let filled = false;
      Object.entries(fields).forEach(([k, label]) => {
        let v = cellText(row[label]);
        if (v !== "") filled = true;
        if (key === "sleep" && k === "duration" && v !== "" && !isNaN(Number(v))) v = Number(v);
        item[k] = v;
      });
      if (filled) out[key].push(item);
    });
  });
  if (sheetsFound === 0) throw new Error("no-sheet");
  return out;
}

const sig = (key, item) => {
  const m = Object.values(SHEET_MAPS).find((x) => x.key === key);
  if (!m) return JSON.stringify(Object.entries(item).filter(([k]) => k !== "id").sort());
  return JSON.stringify(Object.keys(m.fields).map((k) => String(item[k] ?? "")));
};

function mergeData(cur, inc) {
  const next = { ...cur };
  let added = 0;
  Object.keys(emptyData()).forEach((key) => {
    const seen = new Set((cur[key] || []).map((x) => sig(key, x)));
    const fresh = [];
    (inc[key] || []).forEach((x) => {
      const s = sig(key, x);
      if (seen.has(s)) return;
      seen.add(s);
      fresh.push({ id: uid(), ...x });
    });
    added += fresh.length;
    next[key] = [...(cur[key] || []), ...fresh];
  });
  return { next, added };
}

/* ---------- 구글 드라이브 동기화 ---------- */

const DRIVE_URL = "health-drive-url";
const DRIVE_KEY = "health-drive-key";
const DATE_KEYS = ["exercise", "diet", "sleep", "checkups", "inbody", "weight"];
const drv = {
  get url() { return localStorage.getItem(DRIVE_URL) || ""; },
  get key() { return localStorage.getItem(DRIVE_KEY) || ""; },
  get on() { return !!(this.url && this.key); },
};

async function driveCall(op, body) {
  let r;
  try {
    r = await fetch(drv.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ op, key: drv.key, ...(body || {}) }),
    });
  } catch {
    throw new Error("인터넷 연결을 확인해 주세요");
  }
  let j;
  try { j = await r.json(); } catch { throw new Error("응답을 읽지 못했어요"); }
  if (!j.ok) throw new Error(j.error === "key" ? "연결 키가 맞지 않아요" : j.error || "드라이브 오류");
  return j;
}

const byDateDesc = (a, b) => String(b.date || "").localeCompare(String(a.date || ""));

// 두 기기의 기록을 id 기준으로 합침. 지운 항목(deleted)은 양쪽에서 빠짐.
function mergeSync(a, b) {
  a = a || {}; b = b || {};
  const deleted = Array.from(new Set([...(a.deleted || []), ...(b.deleted || [])])).slice(-2000);
  const del = new Set(deleted);
  // 설정(물 목표 등)은 나중에 바꾼 쪽이 이김
  const sa = a.settings || {}, sb = b.settings || {};
  const settings = String(sb.at || "") > String(sa.at || "") ? sb : sa;
  const out = { ...emptyData(), deleted, settings };
  Object.keys(emptyData()).forEach((k) => {
    const seen = new Set();
    const arr = [];
    [...(a[k] || []), ...(b[k] || [])].forEach((x) => {
      if (!x || !x.id || del.has(x.id) || seen.has(x.id)) return;
      seen.add(x.id);
      arr.push(x);
    });
    if (DATE_KEYS.includes(k)) arr.sort(byDateDesc);
    out[k] = arr;
  });
  return out;
}

const sameData = (a, b) =>
  JSON.stringify([...Object.keys(emptyData()), "deleted", "settings"].map((k) => (a && a[k]) || [])) ===
  JSON.stringify([...Object.keys(emptyData()), "deleted", "settings"].map((k) => (b && b[k]) || []));

const countAll = (d) => Object.keys(emptyData()).reduce((n, k) => n + ((d && d[k]) || []).length, 0);
const hhmm = () => new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

const MEALS = ["아침", "점심", "저녁", "간식"];
function guessMeal() {
  const h = new Date().getHours();
  return h < 10 ? "아침" : h < 15 ? "점심" : h < 21 ? "저녁" : "간식";
}
function dayCalories(list) {
  const byMeal = {};
  let total = 0;
  list.forEach((d) => {
    const k = Number(d.calories || 0);
    total += k;
    byMeal[d.meal] = (byMeal[d.meal] || 0) + k;
  });
  return { total, byMeal };
}

function dday(dateStr) {
  if (!dateStr) return null;
  const today = new Date(todayStr());
  const target = new Date(dateStr);
  const diff = Math.round((target - today) / 86400000);
  return diff;
}

function ddayLabel(diff) {
  if (diff === null) return "—";
  if (diff === 0) return "D-DAY";
  if (diff > 0) return `D-${diff}`;
  return `D+${Math.abs(diff)}`;
}

/* ---------- generic pieces ---------- */

function Pulse({ color = C.teal }) {
  return (
    <svg viewBox="0 0 400 40" className="w-full h-8 mt-3" preserveAspectRatio="none">
      <polyline
        points="0,20 60,20 80,20 95,4 110,36 125,20 145,20 160,20 175,10 190,30 205,20 400,20"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TabButton({ active, onClick, icon: Icon, label, index }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-2 sm:py-2.5 sm:px-3 rounded-lg relative transition-colors shrink-0 whitespace-nowrap"
      style={{
        background: active ? "rgba(255,255,255,0.14)" : "transparent",
        color: active ? C.cream : C.creamSoft,
      }}
    >
      <span
        className="hidden sm:inline tracking-widest"
        style={{ fontFamily: "'IBM Plex Mono', monospace", color: active ? C.yellow : "rgba(207,221,211,0.6)", fontSize: 10 }}
      >
        {index}
      </span>
      <Icon size={17} strokeWidth={1.8} color={active ? C.yellow : C.creamSoft} />
      <span className="text-xs sm:text-sm" style={{ fontFamily: SANS, fontWeight: active ? 700 : 500 }}>
        {label}
      </span>
      {active && <span className="hidden sm:block absolute left-0 top-2 bottom-2 rounded-full" style={{ background: C.yellow, width: 3 }} />}
      {active && <span className="sm:hidden absolute left-3 right-3 bottom-0 rounded-full" style={{ background: C.yellow, height: 2 }} />}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1 text-xs" style={{ color: C.inkSoft, fontFamily: "'Noto Sans KR', sans-serif" }}>
      <span>{label}</span>
      {children}
    </label>
  );
}

const inputCls = "px-2.5 py-1.5 rounded border text-sm outline-none focus:ring-1";
const inputStyle = { borderColor: C.line, background: "#FFFFFF", fontFamily: "'Noto Sans KR', sans-serif" };

function Card({ children, style }) {
  return (
    <div
      className="rounded-2xl border p-4"
      style={{ borderColor: C.line, background: "#FFFFFF", ...style }}
    >
      {children}
    </div>
  );
}

function RowItem({ children, onDelete }) {
  return (
    <div
      className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-md"
      style={{ borderBottom: `1px solid ${C.line}` }}
    >
      <div className="flex-1 min-w-0">{children}</div>
      <button onClick={onDelete} className="opacity-40 hover:opacity-100 transition-opacity shrink-0">
        <Trash2 size={15} color={C.alert} />
      </button>
    </div>
  );
}

function SectionHeader({ title, sub }) {
  return (
    <div className="mb-4">
      <h2 style={{ fontFamily: SANS, fontWeight: 900, fontSize: 22, color: C.ink, letterSpacing: -0.4 }}>{title}</h2>
      {sub && <p className="text-xs mt-0.5" style={{ color: C.inkSoft, fontFamily: "'Noto Sans KR', sans-serif" }}>{sub}</p>}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="text-center py-10 text-sm" style={{ color: C.inkSoft, fontFamily: "'Noto Sans KR', sans-serif" }}>
      {text}
    </div>
  );
}

/* ---------- main app ---------- */

export default function HealthManager() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(emptyData());
  const [tab, setTab] = useState("dashboard");
  const [saveErr, setSaveErr] = useState(false);
  const [notice, setNotice] = useState(null);
  const [panel, setPanel] = useState(null); // "drive" | "help" | null
  const [sync, setSync] = useState({ on: drv.on, state: "idle", at: "", err: "" });
  const [form, setForm] = useState({ url: "", key: "" });
  const fileRef = useRef(null);
  const [canPrompt, setCanPrompt] = useState(() => !!window.__bip);
  const [installed, setInstalled] = useState(
    () => (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true
  );
  const dataRef = useRef(data);
  const syncing = useRef(false);
  const again = useRef(false);
  const timer = useRef(null);

  const saveLocal = (next) => {
    dataRef.current = next;
    try {
      setSaveErr(!store.set(next));
    } catch {
      setSaveErr(true);
    }
  };

  // 드라이브에서 받아 합친 뒤 다시 올림 (폰·PC 기록이 서로 합쳐짐)
  const syncNow = async () => {
    if (!drv.on) return null;
    if (syncing.current) { again.current = true; return null; }
    syncing.current = true;
    setSync((s) => ({ ...s, on: true, state: "saving", err: "" }));
    let result = null;
    try {
      const j = await driveCall("getData");
      const remote = j.data && typeof j.data === "object" ? j.data : null;
      const merged = mergeSync(dataRef.current, remote);
      if (!remote || !sameData(merged, remote)) {
        await driveCall("putData", { data: { app: "health", v: 2, savedAt: new Date().toISOString(), ...merged } });
      }
      setData((cur) => {
        const next = mergeSync(cur, merged);
        saveLocal(next);
        return next;
      });
      result = { remote: countAll(remote), merged: countAll(merged) };
      setSync({ on: true, state: "ok", at: hhmm(), err: "" });
    } catch (e) {
      setSync((s) => ({ ...s, on: drv.on, state: "err", err: e.message }));
    } finally {
      syncing.current = false;
      if (again.current) { again.current = false; setTimeout(syncNow, 300); }
    }
    return result;
  };

  const scheduleSync = () => {
    if (!drv.on) return;
    clearTimeout(timer.current);
    setSync((s) => ({ ...s, state: "saving" }));
    timer.current = setTimeout(syncNow, 1200);
  };

  useEffect(() => {
    try {
      const parsed = store.get();
      if (parsed) {
        // 예전 기록 중 id 없는 항목에 id 붙인 뒤 정리
        const base = { ...emptyData(), ...parsed };
        Object.keys(emptyData()).forEach((k) => {
          base[k] = (base[k] || []).map((x) => (x && x.id ? x : { id: uid(), ...x }));
        });
        const init = mergeSync(base, null);
        dataRef.current = init;
        setData(init);
      }
    } catch (e) {
      // 저장된 기록 없음 — 빈 상태로 시작
    } finally {
      setLoading(false);
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    // 「한 번에 넣기」 링크(#add=…): 주소 뒤 # 부분은 서버로 가지 않고 이 기기에서만 읽어요
    try {
      const m = location.hash.match(/^#add=(.+)$/);
      if (m) {
        const b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const inc = { ...emptyData(), ...JSON.parse(new TextDecoder().decode(bytes)) };
        // replace: [{ key, match: {필드:값}, item }] — 기존 항목을 지우고(삭제 기록) 새 내용으로 바꿔요
        let base = dataRef.current, changed = 0;
        (inc.replace || []).forEach(({ key, match, item }) => {
          const list = base[key] || [];
          const hit = list.find((x) => Object.entries(match || {}).every(([k, v]) => String(x[k] ?? "") === String(v)));
          if (!hit) { inc[key] = [...(inc[key] || []), item]; return; }
          if (sig(key, hit) === sig(key, item)) return;
          base = { ...base, [key]: list.map((x) => (x.id === hit.id ? { id: uid(), ...item } : x)), deleted: [...(base.deleted || []), hit.id].slice(-2000) };
          changed++;
        });
        if (inc.settings && typeof inc.settings === "object" && !Array.isArray(inc.settings) &&
            Object.entries(inc.settings).some(([k, v]) => JSON.stringify((base.settings || {})[k]) !== JSON.stringify(v))) {
          base = { ...base, settings: { ...(base.settings || {}), ...inc.settings, at: new Date().toISOString() } };
          changed++;
        }
        const { next, added } = mergeData(base, inc);
        DATE_KEYS.forEach((k) => next[k].sort(byDateDesc));
        dataRef.current = next;
        setData(next);
        store.set(next);
        history.replaceState(null, "", location.pathname + location.search);
        if ((inc.insurance || []).length || (inc.replace || []).some((r) => r.key === "insurance") || (inc.settings && inc.settings.coverageSummary)) setTab("insurance");
        setNotice({ ok: true, text: added || changed ? [added && `${added}건을 넣었어요`, changed && `${changed}건을 고쳤어요`].filter(Boolean).join(", ") + "." : "이미 들어가 있는 내용이에요." });
      }
    } catch {
      setNotice({ ok: false, text: "링크 내용을 읽지 못했어요." });
    }
    if (drv.on) syncNow();
    // 다른 기기에서 입력한 기록을 받아 오기: 앱으로 돌아올 때·인터넷이 다시 될 때
    const onShow = () => { if (document.visibilityState === "visible") syncNow(); };
    const onOnline = () => syncNow();
    const onBip = () => setCanPrompt(true);
    const onInstalled = () => { setInstalled(true); setCanPrompt(false); window.__bip = null; };
    window.addEventListener("bip-ready", onBip);
    window.addEventListener("appinstalled", onInstalled);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("bip-ready", onBip);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  const persist = (next) => {
    setData(next);
    saveLocal(next);
    scheduleSync();
  };

  const onImport = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const inc = await readExcel(file);
      const { next, added } = mergeData(dataRef.current, inc);
      DATE_KEYS.forEach((k) => next[k].sort(byDateDesc));
      persist(next);
      setNotice({ ok: true, text: added ? `${added}건을 가져왔어요.${drv.on ? " 드라이브에도 저장해요." : ""}` : "새로 추가할 기록이 없어요 (이미 다 있어요)." });
    } catch {
      setNotice({ ok: false, text: "가져오지 못했어요. 예전 건강차트에서 내보낸 엑셀 파일인지 확인해 주세요." });
    }
  };

  const connect = async () => {
    const url = form.url.trim();
    const key = form.key.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      return setNotice({ ok: false, text: "웹 앱 주소는 https://script.google.com/macros/s/…/exec 모양이에요." });
    }
    if (!key) return setNotice({ ok: false, text: "연결 키를 넣어 주세요." });
    localStorage.setItem(DRIVE_URL, url);
    localStorage.setItem(DRIVE_KEY, key);
    setSync({ on: true, state: "saving", at: "", err: "" });
    try {
      await driveCall("ping");
    } catch (e) {
      localStorage.removeItem(DRIVE_URL);
      localStorage.removeItem(DRIVE_KEY);
      setSync({ on: false, state: "idle", at: "", err: "" });
      return setNotice({ ok: false, text: "연결하지 못했어요: " + e.message });
    }
    const r = await syncNow();
    setForm({ url: "", key: "" });
    setPanel(null);
    setNotice({
      ok: !!r,
      text: r
        ? `구글 드라이브에 연결했어요. 이 기기 기록과 드라이브 기록을 합쳐 ${r.merged}건이 됐어요.`
        : "연결은 됐지만 첫 저장이 안 됐어요. 잠시 뒤 「지금 동기화」를 눌러 주세요.",
    });
  };

  const install = async () => {
    const e = window.__bip;
    if (!e) return setPanel(panel === "install" ? null : "install");
    e.prompt();
    try {
      const r = await e.userChoice;
      if (r && r.outcome === "accepted") setNotice({ ok: true, text: "홈 화면에 「건강차트」 아이콘이 생겼어요." });
    } catch {}
    window.__bip = null;
    setCanPrompt(false);
  };

  const disconnect = () => {
    localStorage.removeItem(DRIVE_URL);
    localStorage.removeItem(DRIVE_KEY);
    setSync({ on: false, state: "idle", at: "", err: "" });
    setNotice({ ok: true, text: "연결을 끊었어요. 드라이브에 저장된 기록은 그대로 남아 있어요." });
  };

  const setSetting = (k, v) =>
    persist({ ...dataRef.current, settings: { ...(dataRef.current.settings || {}), [k]: v || 0, at: new Date().toISOString() } });
  const setWaterGoal = (ml) => setSetting("waterGoal", ml);
  const addWater = (ml) => addItem("water", { date: todayStr(), time: nowHM(), ml: String(ml) });

  const addItem = (key, item) => {
    const arr = [{ id: uid(), ...item }, ...dataRef.current[key]];
    if (DATE_KEYS.includes(key)) arr.sort(byDateDesc);
    persist({ ...dataRef.current, [key]: arr });
  };
  const removeItem = (key, id) =>
    persist({
      ...dataRef.current,
      [key]: dataRef.current[key].filter((x) => x.id !== id),
      deleted: [...(dataRef.current.deleted || []), id].slice(-2000),
    });

  const nextHospital = useMemo(() => {
    return [...data.hospital]
      .filter((h) => h.nextVisit)
      .sort((a, b) => new Date(a.nextVisit) - new Date(b.nextVisit))[0];
  }, [data.hospital]);

  const nextInsurance = useMemo(() => {
    return [...data.insurance]
      .filter((i) => i.renewalDate)
      .sort((a, b) => new Date(a.renewalDate) - new Date(b.renewalDate))[0];
  }, [data.insurance]);

  const weekExercise = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return data.exercise.filter((e) => new Date(e.date).getTime() >= cutoff);
  }, [data.exercise]);

  const weekSleep = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    return data.sleep.filter((s) => new Date(s.date).getTime() >= cutoff);
  }, [data.sleep]);

  const nav = [
    { key: "dashboard", label: "대시보드", icon: LayoutDashboard },
    { key: "exercise", label: "운동 기록", icon: Activity },
    { key: "diet", label: "식단 기록", icon: Utensils },
    { key: "sleep", label: "수면 기록", icon: Moon },
    { key: "water", label: "물 섭취", icon: Droplet },
    { key: "weight", label: "체중", icon: TrendingDown },
    { key: "inbody", label: "인바디", icon: Scale },
    { key: "checkup", label: "건강검진", icon: Stethoscope },
    { key: "hospital", label: "병원 진료", icon: HeartPulse },
    { key: "insurance", label: "보장성보험", icon: ShieldCheck },
  ];

  if (loading) {
    return (
      <div className="w-full flex items-center justify-center" style={{ background: BG, height: "100vh" }}>
        <Loader2 className="animate-spin" color={C.yellow} />
      </div>
    );
  }

  const syncText = !sync.on
    ? "드라이브 연결 전 · 이 기기에만 저장"
    : sync.state === "saving"
    ? "드라이브에 저장 중…"
    : sync.state === "err"
    ? `저장 대기 중 (${sync.err})`
    : sync.at
    ? `드라이브 저장됨 ${sync.at}`
    : "드라이브 연결됨";
  const syncColor = !sync.on ? C.creamSoft : sync.state === "err" ? C.coral : sync.state === "saving" ? C.creamSoft : C.yellow;
  const sideBtn = {
    borderColor: C.glassLine,
    color: C.cream,
    background: C.glass,
    fontFamily: SANS,
  };

  return (
    <div className="w-full flex flex-col sm:flex-row" style={{ background: BG, minHeight: "100vh", fontFamily: SANS }}>
      <style>{FONT_IMPORT}</style>

      {/* sidebar */}
      <div className="nm-sidebar shrink-0 flex flex-col sm:pt-6 pt-3">
        <div className="px-4 pb-3 sm:pb-5 flex sm:block items-center gap-2">
          <span className="inline-block rounded-full px-2 py-0.5" style={{ background: C.yellow, color: C.forestDeep, fontSize: 10, fontWeight: 900, letterSpacing: 0.5 }}>
            NAITE
          </span>
          <div className="sm:mt-1.5" style={{ fontSize: 18, fontWeight: 900, color: C.cream, letterSpacing: -0.3 }}>건강차트</div>
          <div className="sm:mt-0.5 ml-auto sm:ml-0" style={{ color: C.creamSoft, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11 }}>
            {todayStr()}
          </div>
        </div>

        <div className="flex sm:flex-col flex-row gap-1 overflow-x-auto sm:overflow-visible px-2 pb-1 sm:pb-0">
          {nav.map((n, i) => (
            <TabButton
              key={n.key}
              active={tab === n.key}
              onClick={() => setTab(n.key)}
              icon={n.icon}
              label={n.label}
              index={String(i + 1).padStart(2, "0")}
            />
          ))}
        </div>

        {/* 드라이브 상태 */}
        <button
          onClick={() => setPanel(panel === "drive" ? null : "drive")}
          className="mt-2 sm:mt-4 mx-2 sm:mx-3 flex items-center gap-1.5 text-xs px-2.5 py-2 rounded-lg border shrink-0 text-left"
          style={sideBtn}
        >
          {sync.on ? (
            sync.state === "saving" ? <RefreshCw size={13} className="animate-spin" color={C.yellow} /> : <Cloud size={13} color={syncColor} />
          ) : (
            <CloudOff size={13} color={C.creamSoft} />
          )}
          <span style={{ color: syncColor, lineHeight: 1.4 }}>{syncText}</span>
        </button>

        {panel === "drive" && (
          <div className="mt-1.5 mx-2 sm:mx-3 px-3 py-2.5 rounded-lg text-xs" style={{ background: "rgba(0,0,0,0.2)", color: C.cream, lineHeight: 1.6 }}>
            {sync.on ? (
              <>
                <div>입력·삭제할 때마다 내 구글 드라이브 「건강차트」 폴더에 바로 저장돼요. 폰과 PC를 같은 주소·키로 연결하면 기록이 서로 합쳐져요.</div>
                <div className="flex gap-1.5 mt-2">
                  <button onClick={syncNow} className="flex-1 px-2 py-1.5 rounded-md" style={{ background: C.yellow, color: C.forestDeep, fontWeight: 700 }}>
                    지금 동기화
                  </button>
                  <button onClick={disconnect} className="px-2 py-1.5 rounded-md border" style={{ borderColor: C.glassLine, color: C.creamSoft }}>
                    연결 끊기
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ color: C.creamSoft }}>
                  개인 구글 계정의 앱스 스크립트로 서버를 만든 뒤, 주소와 키를 넣어 주세요.{" "}
                  <a href="https://github.com/NAITE2288/health/blob/main/설치안내.md" target="_blank" rel="noreferrer" style={{ color: C.yellow, textDecoration: "underline" }}>
                    설정 순서 보기
                  </a>
                </div>
                <input className="nm-side-input mt-2" placeholder="웹 앱 주소 (…/exec)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                <input className="nm-side-input mt-1.5" placeholder="연결 키" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} />
                <button
                  onClick={connect}
                  disabled={sync.state === "saving"}
                  className="w-full mt-2 px-2 py-1.5 rounded-md"
                  style={{ background: C.yellow, color: C.forestDeep, fontWeight: 700, opacity: sync.state === "saving" ? 0.6 : 1 }}
                >
                  {sync.state === "saving" ? "연결하는 중…" : "연결하기"}
                </button>
              </>
            )}
          </div>
        )}

        {!installed && (
          <button
            onClick={install}
            className="mt-1.5 mx-2 sm:mx-3 flex items-center justify-center gap-1.5 text-xs px-2.5 py-2 rounded-lg shrink-0"
            style={{ background: C.yellow, color: C.forestDeep, fontWeight: 700 }}
          >
            <Smartphone size={13} /> 홈 화면에 설치
          </button>
        )}
        {panel === "install" && !canPrompt && (
          <div className="mt-1.5 mx-2 sm:mx-3 px-3 py-2.5 rounded-lg text-xs" style={{ background: "rgba(0,0,0,0.2)", color: C.cream, lineHeight: 1.7 }}>
            <b style={{ color: C.yellow }}>크롬</b>: 오른쪽 위 ⋮ → <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>
            <br />
            <b style={{ color: C.yellow }}>삼성 인터넷</b>: 아래 ≡ → <b>현재 페이지 추가</b> → <b>홈 화면</b>
            <br />
            <b style={{ color: C.yellow }}>PC 크롬</b>: 주소창 오른쪽 설치 아이콘(⊕)
            <br />
            홈 화면의 「건강차트」 아이콘으로 열면 앱처럼 전체 화면으로 열려요.
          </div>
        )}

        <button
          onClick={() => setPanel(panel === "help" ? null : "help")}
          className="mt-1.5 mx-2 sm:mx-3 flex items-center justify-center gap-1 text-xs px-2 py-1 shrink-0"
          style={{ color: C.creamSoft }}
        >
          <HelpCircle size={12} /> 예전 기록 옮기기·도움말
        </button>
        {panel === "help" && (
          <div className="mt-1 mx-2 sm:mx-3 px-3 py-2.5 rounded-lg text-xs" style={{ background: "rgba(0,0,0,0.2)", color: C.cream, lineHeight: 1.6 }}>
            <b style={{ color: C.yellow }}>저장</b>
            <br />
            드라이브를 연결하면 입력하는 즉시 드라이브에 저장되고, 다른 기기에서 앱을 열면 자동으로 받아 와요. 드라이브 「건강차트/백업」 폴더에 날짜별 사본도 남아요.
            <br />
            <br />
            <b style={{ color: C.yellow }}>예전 앱 기록 옮기기</b>
            <br />
            예전 건강차트(Claude 링크)에서 「엑셀로 내보내기」로 받은 파일을 아래에서 고르세요. 같은 기록은 두 번 들어가지 않아요.
            <button
              onClick={() => fileRef.current && fileRef.current.click()}
              className="w-full mt-2 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border"
              style={{ borderColor: C.glassLine, color: C.cream }}
            >
              <Upload size={13} /> 예전 기록 가져오기 (엑셀)
            </button>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onImport} style={{ display: "none" }} />

        {notice && (
          <div
            onClick={() => setNotice(null)}
            className="mt-2 mx-2 sm:mx-3 px-2.5 py-2 rounded-lg"
            style={{ background: notice.ok ? C.yellowSoft : C.alertSoft, color: notice.ok ? C.forestDeep : C.alert, fontSize: 12, cursor: "pointer", lineHeight: 1.5 }}
          >
            {notice.text}
          </div>
        )}

        {saveErr && (
          <div className="mt-2 sm:mt-4 mx-2 sm:mx-3 px-2 py-2 rounded-lg" style={{ background: C.alertSoft, color: C.alert, fontSize: 11 }}>
            이 기기에 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.
          </div>
        )}
      </div>

      {/* main */}
      <div
        className="flex-1 p-4 sm:p-7 rounded-t-3xl sm:rounded-tr-none sm:rounded-l-3xl mt-2 sm:mt-0"
        style={
          tab === "dashboard"
            ? { background: "rgba(10,30,20,0.18)", minHeight: "100vh", borderLeft: `1px solid ${C.glassLine}` }
            : { background: C.paper, minHeight: "100vh" }
        }
      >
        {tab === "dashboard" && (
          <Dashboard data={data} nextHospital={nextHospital} nextInsurance={nextInsurance} weekExercise={weekExercise} weekSleep={weekSleep} sync={sync} onWater={addWater} openWater={() => setTab("water")} openWeight={() => setTab("weight")} />
        )}
        {tab === "exercise" && <ExerciseTab data={data.exercise} onAdd={(i) => addItem("exercise", i)} onRemove={(id) => removeItem("exercise", id)} />}
        {tab === "diet" && <DietTab data={data.diet} onAdd={(i) => addItem("diet", i)} onRemove={(id) => removeItem("diet", id)} />}
        {tab === "weight" && (
          <WeightTab
            data={data}
            onAdd={(i) => addItem("weight", i)}
            onRemove={(id) => removeItem("weight", id)}
            onGoal={(kg) => setSetting("weightGoal", kg)}
          />
        )}
        {tab === "water" && (
          <WaterTab
            data={data}
            onAdd={(i) => addItem("water", i)}
            onRemove={(id) => removeItem("water", id)}
            onGoal={setWaterGoal}
          />
        )}
        {tab === "sleep" && <SleepTab data={data.sleep} onAdd={(i) => addItem("sleep", i)} onRemove={(id) => removeItem("sleep", id)} />}
        {tab === "inbody" && <InBodyTab data={data.inbody} onAdd={(i) => addItem("inbody", i)} onRemove={(id) => removeItem("inbody", id)} />}
        {tab === "checkup" && <CheckupTab data={data.checkups} onAdd={(i) => addItem("checkups", i)} onRemove={(id) => removeItem("checkups", id)} />}
        {tab === "hospital" && (
          <HospitalTab
            data={data.hospital}
            onAdd={(i) => addItem("hospital", i)}
            onRemove={(id) => removeItem("hospital", id)}
          />
        )}
        {tab === "insurance" && (
          <InsuranceTab
            data={data.insurance}
            summary={(data.settings || {}).coverageSummary}
            onAdd={(i) => addItem("insurance", i)}
            onRemove={(id) => removeItem("insurance", id)}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- dashboard ---------- */

function DashCard({ icon: Icon, label, children, highlight, wide }) {
  return (
    <div
      className="rounded-2xl p-4 relative overflow-hidden"
      style={{
        gridColumn: wide ? "1 / -1" : undefined,
        background: C.ivory,
        border: `1px solid ${highlight ? C.yellow : "rgba(0,0,0,0.04)"}`,
        boxShadow: highlight ? `0 0 0 2px ${C.yellow}, 0 8px 24px rgba(0,0,0,0.18)` : "0 8px 24px rgba(0,0,0,0.18)",
      }}
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="flex items-center justify-center rounded-full" style={{ width: 28, height: 28, background: C.forestMid }}>
          <Icon size={15} color={C.yellow} strokeWidth={2} />
        </span>
        <span style={{ color: C.inkSoft, fontSize: 13, fontWeight: 700 }}>{label}</span>
      </div>
      {children}
    </div>
  );
}

const big = { fontSize: 30, fontWeight: 900, color: C.ink, letterSpacing: -0.5, lineHeight: 1.1 };
const unit = { fontSize: 14, fontWeight: 500, color: C.inkSoft, marginLeft: 4 };
const small = { fontSize: 12, color: C.inkSoft, marginTop: 6 };
const chip = { display: "inline-block", fontSize: 11, padding: "2px 9px", borderRadius: 999, background: C.tealSoft, color: C.forestMid, fontWeight: 500, marginTop: 10 };
const ddayStyle = { display: "inline-block", fontSize: 24, fontWeight: 500, fontFamily: "'IBM Plex Mono', monospace", color: C.forestDeep, background: C.yellow, padding: "2px 12px", borderRadius: 10, lineHeight: 1.3 };
const dEmpty = (t) => <div style={{ ...small, fontSize: 13, padding: "10px 0" }}>{t}</div>;

function Dashboard({ data, nextHospital, nextInsurance, weekExercise, weekSleep, sync, onWater, openWater, openWeight }) {
  const totalMin = weekExercise.reduce((s, e) => s + Number(e.duration || 0), 0);
  const totalKcal = weekExercise.reduce((s, e) => s + Number(e.calories || 0), 0);
  const lastCheckup = data.checkups[0];
  const lastInbody = data.inbody[0];
  const avgSleep = weekSleep.length
    ? Math.round((weekSleep.reduce((s, x) => s + Number(x.duration || 0), 0) / weekSleep.length) * 10) / 10
    : null;
  const hD = nextHospital ? dday(nextHospital.nextVisit) : null;
  const today = dayCalories(data.diet.filter((d) => d.date === todayStr()));
  const weekDiet = (() => {
    const cutoff = Date.now() - 7 * 86400000;
    const m = {};
    data.diet.filter((d) => new Date(d.date).getTime() >= cutoff).forEach((d) => { m[d.date] = (m[d.date] || 0) + Number(d.calories || 0); });
    const v = Object.values(m);
    return v.length ? { avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length), days: v.length } : null;
  })();
  const iD = nextInsurance ? dday(nextInsurance.renewalDate) : null;

  return (
    <div>
      <span className="inline-block rounded-full px-3 py-1" style={{ background: C.yellow, color: C.forestDeep, fontSize: 12, fontWeight: 900 }}>
        이번 주 · WEEKLY
      </span>
      <h2 className="mt-3" style={{ fontSize: 26, fontWeight: 900, color: C.cream, letterSpacing: -0.5, lineHeight: 1.25 }}>
        이번 주 바이탈
      </h2>
      <p className="mt-1" style={{ fontSize: 13, color: C.creamSoft }}>
        최근 기록을 한눈에 확인해요{sync.on ? " · 구글 드라이브에 자동 저장 중" : ""}
      </p>
      <Pulse color={C.yellow} />

      <div className="nm-dash-grid mt-4">
        <DashCard icon={Utensils} label="오늘 먹은 열량" wide>
          <div className="flex items-end gap-3 flex-wrap">
            <div style={big}>
              {today.total.toLocaleString()}
              <span style={unit}>kcal</span>
            </div>
            <div className="flex gap-1.5 flex-wrap" style={{ paddingBottom: 2 }}>
              {MEALS.map((m) => (
                <span key={m} style={{ ...chip, marginTop: 0, opacity: today.byMeal[m] ? 1 : 0.45 }}>
                  {m} {(today.byMeal[m] || 0).toLocaleString()}
                </span>
              ))}
            </div>
          </div>
          <div style={small}>
            {weekDiet ? `최근 7일 하루 평균 ${weekDiet.avg.toLocaleString()}kcal (${weekDiet.days}일 기록)` : "식단 기록에서 음식을 고르면 자동으로 계산돼요"} · 추정치
          </div>
        </DashCard>

        <DashCard icon={Droplet} label="오늘 물 섭취" wide>
          {(() => {
            const goal = waterGoal(data);
            const drank = waterOn(data, todayStr());
            return (
              <>
                <div className="flex items-end justify-between gap-2 flex-wrap">
                  <div style={big}>
                    {drank.toLocaleString()}
                    <span style={unit}>/ {goal.toLocaleString()}ml</span>
                  </div>
                  <div className="flex gap-1.5">
                    {QUICK.map((q) => (
                      <button key={q.ml} onClick={() => onWater(q.ml)} className="px-2.5 py-1.5 rounded-lg text-xs" style={{ background: C.forestMid, color: C.cream, fontWeight: 700 }}>
                        +{q.ml}ml
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2"><WaterBar value={drank} goal={goal} /></div>
                <button onClick={openWater} style={{ ...small, textDecoration: "underline", background: "none" }}>
                  {drank >= goal ? "오늘 목표 달성! 기록 보기" : `${(goal - drank).toLocaleString()}ml 남았어요 · 목표·기록 보기`}
                </button>
              </>
            );
          })()}
        </DashCard>

        <DashCard icon={Activity} label="최근 7일 운동">
          <div style={big}>
            {weekExercise.length}
            <span style={unit}>회</span>
          </div>
          <span style={chip}>
            {totalMin}분 · {totalKcal}kcal
          </span>
        </DashCard>

        <DashCard icon={Moon} label="최근 7일 평균 수면">
          {avgSleep !== null ? (
            <>
              <div style={big}>
                {avgSleep}
                <span style={unit}>시간</span>
              </div>
              <span style={chip}>최근 {weekSleep.length}일 기록</span>
            </>
          ) : (
            dEmpty("수면 기록을 추가해보세요")
          )}
        </DashCard>

        <DashCard icon={TrendingDown} label="체중">
          {(() => {
            const ws = weightSeries(data);
            const last = ws[ws.length - 1];
            const cut = localDate(new Date(Date.now() - 31 * 86400000));
            const m = ws.filter((p) => p.date >= cut);
            const d = m.length > 1 ? Math.round((last.kg - m[0].kg) * 10) / 10 : null;
            return last ? (
              <button onClick={openWeight} style={{ textAlign: "left", width: "100%", background: "none" }}>
                <div style={big}>
                  {last.kg}
                  <span style={unit}>kg</span>
                </div>
                <span style={chip}>
                  {last.date}
                  {d !== null ? ` · 한 달 ${d > 0 ? "+" : ""}${d}kg` : ""}
                  {lastInbody && lastInbody.bodyFat ? ` · 체지방 ${lastInbody.bodyFat}%` : ""}
                </span>
              </button>
            ) : (
              dEmpty("체중 탭에서 기록해보세요")
            );
          })()}
        </DashCard>

        <DashCard icon={Stethoscope} label="최근 건강검진">
          <div style={{ ...big, fontSize: 22 }}>{lastCheckup ? lastCheckup.date : "기록 없음"}</div>
          <div style={small}>{lastCheckup?.hospital || "검진 기록을 추가해보세요"}</div>
        </DashCard>

        <DashCard icon={HeartPulse} label="다음 병원 진료" highlight={hD !== null && hD <= 7}>
          {nextHospital ? (
            <>
              <div style={ddayStyle}>{ddayLabel(hD)}</div>
              <div style={small}>
                {nextHospital.hospitalName} · {nextHospital.nextVisit}
              </div>
            </>
          ) : (
            dEmpty("예정된 진료가 없어요")
          )}
        </DashCard>

        <DashCard icon={ShieldCheck} label="다음 보험 갱신·납입" highlight={iD !== null && iD <= 14}>
          {nextInsurance ? (
            <>
              <div style={ddayStyle}>{ddayLabel(iD)}</div>
              <div style={small}>
                {nextInsurance.company} · {nextInsurance.productName}
              </div>
            </>
          ) : (
            dEmpty("등록된 보험이 없어요")
          )}
        </DashCard>
      </div>
    </div>
  );
}

/* ---------- weight ---------- */

// 체중 기록 + 인바디 체중을 합쳐 날짜순으로 (같은 날은 체중 기록 우선)
function weightSeries(data) {
  const m = new Map();
  (data.inbody || []).forEach((x) => { if (Number(x.weight) && x.date) m.set(x.date, { date: x.date, kg: Number(x.weight), src: "인바디" }); });
  (data.weight || []).forEach((x) => { if (Number(x.kg) && x.date) m.set(x.date, { date: x.date, kg: Number(x.kg), src: "체중" }); });
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function WeightChart({ points, goal }) {
  const W = 420, H = 230, P = { l: 38, r: 10, t: 16, b: 26 };
  if (points.length === 0) return <EmptyState text="체중을 기록하면 그래프가 나와요" />;
  const ks = points.map((p) => p.kg).concat(goal ? [goal] : []);
  let lo = Math.min(...ks), hi = Math.max(...ks);
  if (hi - lo < 2) { lo -= 1; hi += 1; }
  lo = Math.floor(lo - 0.5); hi = Math.ceil(hi + 0.5);
  const t0 = new Date(points[0].date).getTime(), t1 = new Date(points[points.length - 1].date).getTime();
  const x = (d) => (t1 === t0 ? (P.l + W - P.r) / 2 : P.l + ((new Date(d).getTime() - t0) / (t1 - t0)) * (W - P.l - P.r));
  const y = (k) => P.t + ((hi - k) / (hi - lo)) * (H - P.t - P.b);
  const step = Math.max(1, Math.ceil((hi - lo) / 4));
  hi = lo + step * 4;
  const ticks = Array.from({ length: 5 }, (_, i) => lo + step * i);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const labels = [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]].filter((p, i, a) => a.indexOf(p) === i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke={C.line} strokeWidth="1" />
          <text x={P.l - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill={C.inkSoft}>{t}</text>
        </g>
      ))}
      {goal ? (
        <g>
          <line x1={P.l} x2={W - P.r} y1={y(goal)} y2={y(goal)} stroke={C.yellow} strokeWidth="2" strokeDasharray="6 5" />
          <text x={W - P.r} y={y(goal) - 5} textAnchor="end" fontSize="12" fill="#9A7A00" fontWeight="700">목표 {goal}kg</text>
        </g>
      ) : null}
      <path d={path} fill="none" stroke={C.forestMid} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p) => (
        <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r={points.length > 40 ? 2 : 4} fill={p.src === "인바디" ? C.yellow : C.forestMid} stroke="#fff" strokeWidth="1.5" />
      ))}
      {labels.map((p, i) => (
        <text key={p.date} x={x(p.date)} y={H - 8} textAnchor={labels.length === 1 ? "middle" : i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"} fontSize="12" fill={C.inkSoft}>
          {p.date.slice(2).replace(/-/g, ".")}
        </text>
      ))}
    </svg>
  );
}

const RANGES = [
  { key: "1m", label: "1개월", days: 31 },
  { key: "3m", label: "3개월", days: 92 },
  { key: "1y", label: "1년", days: 366 },
  { key: "all", label: "전체", days: 0 },
];

function WeightTab({ data, onAdd, onRemove, onGoal }) {
  const [form, setForm] = useState({ date: todayStr(), kg: "", note: "" });
  const [range, setRange] = useState("3m");
  const [g, setG] = useState("");
  const all = weightSeries(data);
  const days = RANGES.find((r) => r.key === range).days;
  const cutoff = days ? localDate(new Date(Date.now() - days * 86400000)) : "";
  const pts = all.filter((p) => !cutoff || p.date >= cutoff);
  const goal = Number((data.settings || {}).weightGoal || 0);
  const last = all[all.length - 1];
  const first = pts[0];
  const diff = last && first ? Math.round((last.kg - first.kg) * 10) / 10 : 0;
  const list = [...(data.weight || [])].sort((a, b) => b.date.localeCompare(a.date));

  const submit = () => {
    if (!Number(form.kg)) return;
    onAdd({ date: form.date, kg: String(Number(form.kg)), note: form.note });
    setForm({ date: todayStr(), kg: "", note: "" });
  };
  const stat = (label, val, color) => (
    <div className="flex-1 rounded-xl px-3 py-2" style={{ background: C.ivory, minWidth: 90 }}>
      <div style={{ fontSize: 11, color: C.inkSoft }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 900, color: color || C.ink }}>{val}</div>
    </div>
  );

  return (
    <div>
      <SectionHeader title="체중" sub="체중을 기록하고 변화를 그래프로 봐요 (인바디 체중도 함께 표시)" />
      <Card>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="날짜"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="체중(kg)"><input type="number" inputMode="decimal" step="0.1" placeholder="예: 58.2" className={inputCls} style={inputStyle} value={form.kg} onChange={(e) => setForm({ ...form, kg: e.target.value })} /></Field>
          <Field label="메모"><input className={inputCls} style={inputStyle} placeholder="아침 공복 등" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        </div>
        <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
          <Plus size={14} /> 체중 기록
        </button>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <div className="flex gap-2 flex-wrap">
          {stat("지금", last ? `${last.kg.toFixed(1)}kg` : "—")}
          {stat(`${RANGES.find((r) => r.key === range).label} 변화`, first && last ? `${diff > 0 ? "+" : ""}${diff}kg` : "—", diff < 0 ? C.forestMid : diff > 0 ? C.alert : C.ink)}
          {stat("목표까지", goal && last ? (last.kg > goal ? `${(last.kg - goal).toFixed(1)}kg` : "달성! 🎉") : "목표 없음")}
        </div>
        <div className="flex gap-1.5 mt-3">
          {RANGES.map((r) => (
            <button key={r.key} onClick={() => setRange(r.key)} className="px-2.5 py-1 rounded-full text-xs" style={{ background: range === r.key ? C.forestMid : C.tealSoft, color: range === r.key ? C.cream : C.forestMid, fontWeight: 700 }}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="mt-3"><WeightChart points={pts} goal={goal} /></div>
        <div className="flex items-center gap-3 mt-1" style={{ fontSize: 11, color: C.inkSoft }}>
          <span className="flex items-center gap-1"><span style={{ width: 8, height: 8, borderRadius: 9, background: C.forestMid, display: "inline-block" }} /> 체중 기록</span>
          <span className="flex items-center gap-1"><span style={{ width: 8, height: 8, borderRadius: 9, background: C.yellow, display: "inline-block" }} /> 인바디</span>
        </div>
        <div className="flex items-center gap-2 mt-3 flex-wrap" style={{ fontSize: 13 }}>
          <span style={{ color: C.ink }}>목표 체중 <b>{goal ? `${goal}kg` : "없음"}</b></span>
          <input type="number" inputMode="decimal" step="0.1" placeholder="예: 55" value={g} onChange={(e) => setG(e.target.value)} className={inputCls} style={{ ...inputStyle, width: 90 }} />
          <button onClick={() => { if (Number(g) > 20) { onGoal(Number(g)); setG(""); } }} className="px-3 py-1.5 rounded-md text-sm text-white" style={{ background: C.teal }}>목표 정하기</button>
          {goal ? <button onClick={() => onGoal(0)} className="text-xs underline" style={{ color: C.inkSoft }}>목표 지우기</button> : null}
        </div>
      </Card>

      <div className="mt-4">
        {list.length === 0 ? (
          <EmptyState text="아직 체중 기록이 없어요" />
        ) : (
          list.map((w) => (
            <RowItem key={w.id} onDelete={() => onRemove(w.id)}>
              <div className="flex items-center gap-3 text-sm">
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{w.date}</span>
                <span style={{ fontWeight: 700, color: C.ink }}>{w.kg}kg</span>
                {w.note && <span style={{ color: C.inkSoft }} className="truncate">— {w.note}</span>}
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- water ---------- */

const WATER_DEFAULT = 1500;
// 권장: 체중(kg) × 30ml (최근 인바디 체중이 있으면), 없으면 1,500ml. 500ml 단위 아니라 100ml 단위로 반올림.
function waterRecommend(data) {
  const w = Number((data.inbody.find((x) => Number(x.weight)) || {}).weight || 0);
  return w ? { ml: Math.round((w * 30) / 100) * 100, why: `체중 ${w}kg × 30ml` } : { ml: WATER_DEFAULT, why: "기본 권장량" };
}
function waterGoal(data) {
  const g = Number((data.settings || {}).waterGoal || 0);
  return g || waterRecommend(data).ml;
}
const waterOn = (data, date) => (data.water || []).filter((w) => w.date === date).reduce((s, w) => s + Number(w.ml || 0), 0);
const nowHM = () => new Date().toTimeString().slice(0, 5);

function WaterBar({ value, goal, dark }) {
  const pct = Math.min(100, Math.round((value / goal) * 100) || 0);
  return (
    <div style={{ height: 12, borderRadius: 999, background: dark ? "rgba(255,255,255,0.15)" : C.tealSoft, overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: pct >= 100 ? C.yellow : "#4FA3D9", transition: "width .2s" }} />
    </div>
  );
}

const QUICK = [
  { ml: 200, label: "1컵 200ml" },
  { ml: 500, label: "1병 500ml" },
];

function WaterTab({ data, onAdd, onRemove, onGoal }) {
  const today = todayStr();
  const goal = waterGoal(data);
  const rec = waterRecommend(data);
  const drank = waterOn(data, today);
  const [custom, setCustom] = useState("");
  const [g, setG] = useState("");
  const todayList = (data.water || []).filter((w) => w.date === today).sort((a, b) => String(b.time).localeCompare(String(a.time)));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = localDate(d);
    return { key, label: `${d.getMonth() + 1}/${d.getDate()}`, ml: waterOn(data, key) };
  });
  const add = (ml) => ml > 0 && onAdd({ date: today, time: nowHM(), ml: String(ml) });
  const btn = { background: "#fff", border: `1px solid ${C.line}`, color: C.forestMid, fontWeight: 700 };

  return (
    <div>
      <SectionHeader title="물 섭취" sub="마실 때마다 버튼을 눌러 기록해요" />
      <Card>
        <div className="flex items-end justify-between flex-wrap gap-2">
          <div>
            <div style={{ fontSize: 12, color: C.inkSoft }}>오늘 마신 물</div>
            <div style={{ fontSize: 30, fontWeight: 900, color: C.ink, letterSpacing: -0.5 }}>
              {drank.toLocaleString()}
              <span style={{ fontSize: 14, color: C.inkSoft, fontWeight: 500 }}> / {goal.toLocaleString()}ml</span>
            </div>
          </div>
          <div style={{ fontSize: 13, color: drank >= goal ? C.forestMid : C.inkSoft, fontWeight: 700 }}>
            {drank >= goal ? "🎉 오늘 목표 달성!" : `${(goal - drank).toLocaleString()}ml 남았어요 (약 ${Math.ceil((goal - drank) / 200)}컵)`}
          </div>
        </div>
        <div className="mt-2"><WaterBar value={drank} goal={goal} /></div>
        <div className="flex gap-2 mt-3 flex-wrap">
          {QUICK.map((q) => (
            <button key={q.ml} onClick={() => add(q.ml)} className="flex items-center gap-1 px-3 py-2 rounded-xl text-sm" style={btn}>
              <Droplet size={14} color="#4FA3D9" /> +{q.label}
            </button>
          ))}
          <span className="flex items-center gap-1">
            <input type="number" inputMode="numeric" placeholder="ml" value={custom} onChange={(e) => setCustom(e.target.value)} className={inputCls} style={{ ...inputStyle, width: 80 }} />
            <button onClick={() => { add(Number(custom)); setCustom(""); }} className="px-3 py-2 rounded-xl text-sm text-white" style={{ background: C.teal }}>추가</button>
          </span>
        </div>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>하루 목표</div>
        <div className="mt-1" style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.6 }}>
          권장량 <b style={{ color: C.ink }}>{rec.ml.toLocaleString()}ml</b> ({rec.why}). 성인 여성은 음식 속 수분을 빼고 물·음료로 하루 1.5~2L 정도가 보통이에요. 콩팥·심장 질환으로 수분 제한을 받는 경우엔 의사 안내를 따르세요.
        </div>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <span style={{ fontSize: 13, color: C.ink }}>지금 목표 <b>{goal.toLocaleString()}ml</b></span>
          <input type="number" inputMode="numeric" placeholder="예: 1800" value={g} onChange={(e) => setG(e.target.value)} className={inputCls} style={{ ...inputStyle, width: 100 }} />
          <button onClick={() => { if (Number(g) >= 500) { onGoal(Number(g)); setG(""); } }} className="px-3 py-1.5 rounded-md text-sm text-white" style={{ background: C.teal }}>목표 바꾸기</button>
          {(data.settings || {}).waterGoal ? (
            <button onClick={() => onGoal(0)} className="text-xs underline" style={{ color: C.inkSoft }}>권장량으로 되돌리기</button>
          ) : null}
        </div>
      </Card>

      <div className="mt-4">
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, margin: "0 4px 6px" }}>최근 7일</div>
        <div className="flex items-end gap-2 px-1" style={{ height: 110 }}>
          {week.map((d) => (
            <div key={d.key} className="flex-1 flex flex-col items-center justify-end" style={{ height: "100%" }}>
              <div style={{ fontSize: 10, color: C.inkSoft }}>{d.ml ? (d.ml / 1000).toFixed(1) + "L" : ""}</div>
              <div style={{ width: "70%", height: `${Math.min(100, (d.ml / goal) * 100) * 0.7}%`, minHeight: d.ml ? 4 : 0, borderRadius: 6, background: d.ml >= goal ? C.yellow : "#4FA3D9" }} />
              <div style={{ fontSize: 11, color: d.key === today ? C.ink : C.inkSoft, fontWeight: d.key === today ? 700 : 400, marginTop: 4 }}>{d.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, margin: "0 4px 4px" }}>오늘 기록</div>
        {todayList.length === 0 ? (
          <EmptyState text="아직 오늘 마신 물이 없어요" />
        ) : (
          todayList.map((w) => (
            <RowItem key={w.id} onDelete={() => onRemove(w.id)}>
              <div className="flex items-center gap-3 text-sm">
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{w.time}</span>
                <Droplet size={14} color="#4FA3D9" />
                <span style={{ fontWeight: 700, color: C.ink }}>{Number(w.ml).toLocaleString()}ml</span>
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- exercise ---------- */

function ExerciseTab({ data, onAdd, onRemove }) {
  const [form, setForm] = useState({ date: todayStr(), type: "", duration: "", calories: "", steps: "", note: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.type) return;
    onAdd(form);
    setForm({ date: todayStr(), type: "", duration: "", calories: "", steps: "", note: "" });
  };

  return (
    <div>
      <SectionHeader title="운동 기록" sub="삼성헬스에서 확인한 운동을 직접 기록해서 나만의 이력을 쌓아보세요" />
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="날짜"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={set("date")} /></Field>
          <Field label="운동 종류"><input className={inputCls} style={inputStyle} placeholder="걷기, 러닝, 근력운동…" value={form.type} onChange={set("type")} /></Field>
          <Field label="시간(분)"><input type="number" className={inputCls} style={inputStyle} value={form.duration} onChange={set("duration")} /></Field>
          <Field label="칼로리(kcal)"><input type="number" className={inputCls} style={inputStyle} value={form.calories} onChange={set("calories")} /></Field>
          <Field label="걸음 수"><input type="number" className={inputCls} style={inputStyle} value={form.steps} onChange={set("steps")} /></Field>
          <Field label="메모"><input className={inputCls} style={inputStyle} value={form.note} onChange={set("note")} /></Field>
        </div>
        <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
          <Plus size={14} /> 기록 추가
        </button>
      </Card>

      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="아직 운동 기록이 없어요" />
        ) : (
          data.map((d) => (
            <RowItem key={d.id} onDelete={() => onRemove(d.id)}>
              <div className="flex items-center gap-3 text-sm" style={{ fontFamily: "'Noto Sans KR', sans-serif" }}>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{d.date}</span>
                <span style={{ fontWeight: 700, color: C.ink }}>{d.type}</span>
                <span style={{ color: C.inkSoft }}>{d.duration}분 · {d.calories}kcal{d.steps ? ` · ${d.steps}보` : ""}</span>
                {d.note && <span style={{ color: C.inkSoft }} className="truncate">— {d.note}</span>}
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- diet ---------- */

function DietTab({ data, onAdd, onRemove }) {
  const blank = () => ({ date: todayStr(), meal: guessMeal(), note: "" });
  const [form, setForm] = useState(blank);
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const hits = useMemo(() => searchFoods(q), [q]);
  const total = Math.round(items.reduce((s, it) => s + Number(it.kcal || 0) * Number(it.qty || 0), 0));

  const pick = (f) => {
    setItems([...items, { name: f.name, unit: f.unit, kcal: f.kcal, qty: 1 }]);
    setQ("");
  };
  const addCustom = () => {
    const name = q.trim();
    if (!name) return;
    setItems([...items, { name, unit: "직접 입력", kcal: "", qty: 1, custom: true }]);
    setQ("");
  };
  const upd = (i, patch) => setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const step = (i, d) => upd(i, { qty: Math.max(0.5, Math.round((Number(items[i].qty) + d) * 2) / 2) });

  const submit = () => {
    if (!items.length) return;
    onAdd({
      ...form,
      food: items.map((it) => (Number(it.qty) === 1 ? it.name : `${it.name} ×${it.qty}`)).join(", "),
      calories: String(total),
      items: items.map(({ name, unit, kcal, qty }) => ({ name, unit, kcal: Number(kcal || 0), qty: Number(qty) })),
    });
    setItems([]);
    setForm(blank());
  };

  const days = useMemo(() => {
    const m = new Map();
    data.forEach((d) => {
      if (!m.has(d.date)) m.set(d.date, []);
      m.get(d.date).push(d);
    });
    return [...m.entries()];
  }, [data]);

  const qtyBtn = { width: 26, height: 26, borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontWeight: 700 };

  return (
    <div>
      <SectionHeader title="식단 기록" sub="음식을 고르면 칼로리가 자동으로 계산돼요" />
      <Card>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="날짜"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={set("date")} /></Field>
          <Field label="끼니">
            <select className={inputCls} style={inputStyle} value={form.meal} onChange={set("meal")}>
              {MEALS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>

        <div className="mt-3 relative">
          <Field label="음식 찾기 (예: 김치찌개, 현미밥 · 초성 ㄱㅊㅉㄱ도 돼요)">
            <input
              className={inputCls}
              style={inputStyle}
              placeholder="음식 이름을 입력하세요"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { hits.length ? pick(hits[0]) : addCustom(); } }}
            />
          </Field>
          {q.trim() && (
            <div className="mt-1 rounded-xl border overflow-hidden" style={{ borderColor: C.line, background: "#fff" }}>
              {hits.map((f) => (
                <button key={f.name} onClick={() => pick(f)} className="w-full flex items-center justify-between px-3 py-2 text-sm text-left" style={{ borderBottom: `1px solid ${C.line}` }}>
                  <span style={{ color: C.ink, fontWeight: 500 }}>
                    {f.name} <span style={{ color: C.inkSoft, fontSize: 12 }}>· {f.unit}</span>
                  </span>
                  <span style={{ color: C.forestMid, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12 }}>{f.kcal}kcal</span>
                </button>
              ))}
              <button onClick={addCustom} className="w-full px-3 py-2 text-sm text-left" style={{ color: C.forestMid, background: C.tealSoft }}>
                + 「{q.trim()}」 직접 넣기 (칼로리 직접 입력)
              </button>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="mt-3 rounded-xl" style={{ background: C.ivory, border: `1px solid ${C.line}` }}>
            {items.map((it, i) => (
              <div key={i} className="px-3 py-2 text-sm" style={{ borderBottom: `1px solid ${C.line}` }}>
                <div className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 truncate" style={{ color: C.ink, fontWeight: 700 }}>{it.name}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.forestMid, fontWeight: 500 }}>
                    {Math.round(Number(it.kcal || 0) * Number(it.qty))}kcal
                  </span>
                  <button onClick={() => setItems(items.filter((_, j) => j !== i))} style={{ color: C.alert, opacity: 0.6, padding: 2 }}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="flex-1 flex items-center gap-1" style={{ color: C.inkSoft, fontSize: 12, whiteSpace: "nowrap" }}>
                    {it.custom ? (
                      <>
                        1인분
                        <input type="number" inputMode="numeric" placeholder="kcal" value={it.kcal} onChange={(e) => upd(i, { kcal: e.target.value })} className="px-1.5 py-0.5 rounded border" style={{ width: 72, borderColor: C.line, background: "#fff" }} />
                        kcal
                      </>
                    ) : (
                      `${it.unit} · ${it.kcal}kcal`
                    )}
                  </span>
                  <button style={qtyBtn} onClick={() => step(i, -0.5)}>−</button>
                  <span style={{ minWidth: 30, textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", color: C.ink }}>{it.qty}</span>
                  <button style={qtyBtn} onClick={() => step(i, 0.5)}>+</button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between px-3 py-2.5">
              <span style={{ color: C.inkSoft, fontSize: 13 }}>{form.meal} 합계</span>
              <span style={{ fontSize: 20, fontWeight: 900, color: C.ink }}>{total.toLocaleString()}<span style={{ fontSize: 13, color: C.inkSoft, marginLeft: 3 }}>kcal</span></span>
            </div>
          </div>
        )}

        <div className="mt-3">
          <Field label="메모"><input className={inputCls} style={inputStyle} value={form.note} onChange={set("note")} /></Field>
        </div>
        <div className="mt-3 flex items-center gap-3 flex-wrap">
          <button onClick={submit} disabled={!items.length} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal, opacity: items.length ? 1 : 0.45 }}>
            <Plus size={14} /> 기록 추가
          </button>
          <span style={{ color: C.inkSoft, fontSize: 11 }}>칼로리는 1인분 기준 추정치예요. 먹은 양에 맞게 − + 로 조절하세요.</span>
        </div>
      </Card>

      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="아직 식단 기록이 없어요" />
        ) : (
          days.map(([date, list]) => {
            const t = dayCalories(list);
            return (
              <div key={date} className="mb-3">
                <div className="flex items-center gap-2 flex-wrap px-1 py-1.5">
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.ink, fontSize: 13, fontWeight: 500 }}>{date}</span>
                  <span className="px-2 py-0.5 rounded-full" style={{ background: C.yellow, color: C.forestDeep, fontSize: 12, fontWeight: 700 }}>
                    하루 {t.total.toLocaleString()}kcal
                  </span>
                  <span style={{ color: C.inkSoft, fontSize: 12 }}>
                    {MEALS.filter((m) => t.byMeal[m]).map((m) => `${m} ${t.byMeal[m].toLocaleString()}`).join(" · ")}
                  </span>
                </div>
                {list.map((d) => (
                  <RowItem key={d.id} onDelete={() => onRemove(d.id)}>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="px-1.5 py-0.5 rounded text-xs shrink-0" style={{ background: C.tealSoft, color: C.teal }}>{d.meal}</span>
                      <span style={{ fontWeight: 700, color: C.ink }} className="truncate">{d.food}</span>
                      <span style={{ color: C.inkSoft }} className="shrink-0">{d.calories || 0}kcal</span>
                      {d.note && <span style={{ color: C.inkSoft }} className="truncate">— {d.note}</span>}
                    </div>
                  </RowItem>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ---------- sleep ---------- */

function SleepTab({ data, onAdd, onRemove }) {
  const [form, setForm] = useState({ date: todayStr(), bedTime: "23:30", wakeTime: "07:00", quality: "보통", note: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.bedTime || !form.wakeTime) return;
    const duration = sleepHours(form.bedTime, form.wakeTime);
    onAdd({ ...form, duration });
    setForm({ date: todayStr(), bedTime: "23:30", wakeTime: "07:00", quality: "보통", note: "" });
  };

  const preview = sleepHours(form.bedTime, form.wakeTime);

  return (
    <div>
      <SectionHeader title="수면 기록" sub="취침·기상 시간을 기록해 수면 패턴을 관리해요" />
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="날짜"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={set("date")} /></Field>
          <Field label="취침 시간"><input type="time" className={inputCls} style={inputStyle} value={form.bedTime} onChange={set("bedTime")} /></Field>
          <Field label="기상 시간"><input type="time" className={inputCls} style={inputStyle} value={form.wakeTime} onChange={set("wakeTime")} /></Field>
          <Field label="수면의 질">
            <select className={inputCls} style={inputStyle} value={form.quality} onChange={set("quality")}>
              {["좋음", "보통", "나쁨"].map((q) => <option key={q}>{q}</option>)}
            </select>
          </Field>
          <Field label="메모"><input className={inputCls} style={inputStyle} value={form.note} onChange={set("note")} /></Field>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button onClick={submit} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
            <Plus size={14} /> 기록 추가
          </button>
          {preview !== "" && (
            <span className="text-xs" style={{ color: C.inkSoft, fontFamily: "'IBM Plex Mono', monospace" }}>
              예상 수면시간: {preview}시간
            </span>
          )}
        </div>
      </Card>

      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="아직 수면 기록이 없어요" />
        ) : (
          data.map((d) => (
            <RowItem key={d.id} onDelete={() => onRemove(d.id)}>
              <div className="flex items-center gap-3 text-sm">
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{d.date}</span>
                <span style={{ fontWeight: 700, color: C.ink }}>{d.duration}시간</span>
                <span style={{ color: C.inkSoft }}>{d.bedTime} → {d.wakeTime} · {d.quality}</span>
                {d.note && <span style={{ color: C.inkSoft }} className="truncate">— {d.note}</span>}
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- checkup ---------- */

function CheckupTab({ data, onAdd, onRemove }) {
  const empty = { date: todayStr(), hospital: "", bp: "", glucose: "", cholesterol: "", liver: "", kidney: "", note: "" };
  const [form, setForm] = useState(empty);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.hospital) return;
    onAdd(form);
    setForm(empty);
  };

  return (
    <div>
      <SectionHeader title="건강검진 기록" sub="2년 주기 국가건강검진 등 임상 수치를 기록해요 (체성분은 인바디 탭에서 관리)" />
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="검진일"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={set("date")} /></Field>
          <Field label="검진 기관"><input className={inputCls} style={inputStyle} value={form.hospital} onChange={set("hospital")} /></Field>
          <Field label="혈압(mmHg)"><input className={inputCls} style={inputStyle} placeholder="120/80" value={form.bp} onChange={set("bp")} /></Field>
          <Field label="공복혈당(mg/dL)"><input className={inputCls} style={inputStyle} value={form.glucose} onChange={set("glucose")} /></Field>
          <Field label="콜레스테롤(mg/dL)"><input className={inputCls} style={inputStyle} value={form.cholesterol} onChange={set("cholesterol")} /></Field>
          <Field label="간수치(AST/ALT)"><input className={inputCls} style={inputStyle} placeholder="예: 22/18" value={form.liver} onChange={set("liver")} /></Field>
          <Field label="신장수치(Creatinine)"><input className={inputCls} style={inputStyle} value={form.kidney} onChange={set("kidney")} /></Field>
        </div>
        <div className="mt-3">
          <Field label="종합 소견 / 메모">
            <textarea className={inputCls + " w-full"} style={inputStyle} rows={2} value={form.note} onChange={set("note")} />
          </Field>
        </div>
        <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
          <Plus size={14} /> 검진 기록 추가
        </button>
      </Card>

      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="아직 검진 기록이 없어요" />
        ) : (
          data.map((d) => (
            <RowItem key={d.id} onDelete={() => onRemove(d.id)}>
              <div className="text-sm">
                <div className="flex items-center gap-3">
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{d.date}</span>
                  <span style={{ fontWeight: 700, color: C.ink }}>{d.hospital}</span>
                </div>
                <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  혈압 {d.bp || "-"} · 혈당 {d.glucose || "-"} · 콜레스테롤 {d.cholesterol || "-"} · 간수치 {d.liver || "-"} · 신장수치 {d.kidney || "-"}
                </div>
                {d.note && <div className="text-xs mt-1" style={{ color: C.inkSoft }}>{d.note}</div>}
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- inbody ---------- */

function InBodyTab({ data, onAdd, onRemove }) {
  const empty = { date: todayStr(), place: "", weight: "", bodyFat: "", muscleMass: "", bmi: "", waist: "", note: "" };
  const [form, setForm] = useState(empty);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.weight) return;
    onAdd(form);
    setForm(empty);
  };

  return (
    <div>
      <SectionHeader title="인바디 기록" sub="체성분 측정 결과를 자주 기록해서 변화 추이를 확인해요" />
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="측정일"><input type="date" className={inputCls} style={inputStyle} value={form.date} onChange={set("date")} /></Field>
          <Field label="측정 장소"><input className={inputCls} style={inputStyle} placeholder="헬스장, 보건소…" value={form.place} onChange={set("place")} /></Field>
          <Field label="체중(kg)"><input className={inputCls} style={inputStyle} value={form.weight} onChange={set("weight")} /></Field>
          <Field label="체지방률(%)"><input className={inputCls} style={inputStyle} value={form.bodyFat} onChange={set("bodyFat")} /></Field>
          <Field label="골격근량(kg)"><input className={inputCls} style={inputStyle} value={form.muscleMass} onChange={set("muscleMass")} /></Field>
          <Field label="BMI"><input className={inputCls} style={inputStyle} value={form.bmi} onChange={set("bmi")} /></Field>
          <Field label="허리둘레(cm)"><input className={inputCls} style={inputStyle} value={form.waist} onChange={set("waist")} /></Field>
        </div>
        <div className="mt-3">
          <Field label="메모">
            <textarea className={inputCls + " w-full"} style={inputStyle} rows={2} value={form.note} onChange={set("note")} />
          </Field>
        </div>
        <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
          <Plus size={14} /> 인바디 기록 추가
        </button>
      </Card>

      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="아직 인바디 기록이 없어요" />
        ) : (
          data.map((d) => (
            <RowItem key={d.id} onDelete={() => onRemove(d.id)}>
              <div className="text-sm">
                <div className="flex items-center gap-3">
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: C.inkSoft, fontSize: 12 }}>{d.date}</span>
                  {d.place && <span style={{ color: C.inkSoft }}>{d.place}</span>}
                </div>
                <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  체중 {d.weight || "-"}kg · 체지방 {d.bodyFat || "-"}% · 골격근 {d.muscleMass || "-"}kg · BMI {d.bmi || "-"} · 허리 {d.waist || "-"}cm
                </div>
                {d.note && <div className="text-xs mt-1" style={{ color: C.inkSoft }}>{d.note}</div>}
              </div>
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- hospital ---------- */

// 구글 캘린더 일정 만들기 화면 (종일 일정). 알림은 캘린더 화면에서 「1일 전」으로 골라요.
function calLink(h) {
  const d = String(h.nextVisit).replace(/-/g, "");
  const n = new Date(h.nextVisit);
  n.setDate(n.getDate() + 1);
  const e = n.toISOString().slice(0, 10).replace(/-/g, "");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `🏥 ${h.hospitalName || "병원"}${h.department ? " " + h.department : ""} 진료`,
    dates: `${d}/${e}`,
    details: `${h.memo || ""}\n(건강차트에서 추가)`,
  });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

function HospitalTab({ data, onAdd, onRemove }) {
  const [form, setForm] = useState({ hospitalName: "", department: "", cycleMonths: "", lastVisit: todayStr(), nextVisit: "", memo: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = () => {
    if (!form.hospitalName) return;
    onAdd(form);
    setForm({ hospitalName: "", department: "", cycleMonths: "", lastVisit: todayStr(), nextVisit: "", memo: "" });
  };

  return (
    <div>
      <SectionHeader title="병원 진료 주기" sub="정기 진료 병원과 다음 방문일을 관리해요" />
      <div className="mb-3 px-3 py-2.5 rounded-xl flex items-start gap-2" style={{ background: C.yellowSoft, color: C.forestDeep, fontSize: 12, lineHeight: 1.6 }}>
        <CalendarClock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>
          {drv.on
            ? "다음 방문 예정일을 넣으면 내 구글 캘린더에 자동으로 등록되고, 전날 오전 9시에 폰으로 알림이 와요. (설정 안내의 「캘린더 알림 켜기」를 한 번 해 두셔야 해요)"
            : "구글 드라이브를 연결하면 다음 방문 예정일이 구글 캘린더에 자동 등록되고 전날 오전 9시에 알림이 와요. 연결 전에는 아래 「캘린더에 추가」로 직접 넣을 수 있어요."}
        </span>
      </div>
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="병원명"><input className={inputCls} style={inputStyle} value={form.hospitalName} onChange={set("hospitalName")} /></Field>
          <Field label="진료과"><input className={inputCls} style={inputStyle} value={form.department} onChange={set("department")} /></Field>
          <Field label="진료 주기(개월)"><input type="number" className={inputCls} style={inputStyle} value={form.cycleMonths} onChange={set("cycleMonths")} /></Field>
          <Field label="최근 방문일"><input type="date" className={inputCls} style={inputStyle} value={form.lastVisit} onChange={set("lastVisit")} /></Field>
          <Field label="다음 방문 예정일"><input type="date" className={inputCls} style={inputStyle} value={form.nextVisit} onChange={set("nextVisit")} /></Field>
          <Field label="메모"><input className={inputCls} style={inputStyle} value={form.memo} onChange={set("memo")} /></Field>
        </div>
        <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
          <Plus size={14} /> 진료 일정 추가
        </button>
      </Card>
      <div className="mt-4">
        {data.length === 0 ? (
          <EmptyState text="등록된 병원 진료 일정이 없어요" />
        ) : (
          data.map((h) => (
            <RowItem key={h.id} onDelete={() => onRemove(h.id)}>
              <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-sm">
                <span className="px-1.5 py-0.5 rounded text-xs shrink-0" style={{ background: C.alertSoft, color: C.alert, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {ddayLabel(dday(h.nextVisit))}
                </span>
                <span style={{ fontWeight: 700, color: C.ink, whiteSpace: "nowrap" }}>{h.hospitalName}</span>
                <span style={{ color: C.inkSoft }}>{h.department} · {h.cycleMonths}개월 주기 · 다음 {h.nextVisit || "미정"}</span>
              </div>
              {h.memo && <div className="text-xs mt-1 pl-0.5" style={{ color: C.inkSoft }}>{h.memo}</div>}
              {h.nextVisit && !drv.on && (
                <a href={calLink(h)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 mt-1.5 text-xs px-2 py-1 rounded-md border" style={{ borderColor: C.line, color: C.forestMid }}>
                  <CalendarClock size={12} /> 캘린더에 추가
                </a>
              )}
            </RowItem>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- insurance ---------- */

/* 보장 한눈에 보기: settings.coverageSummary = { title, sub, cols:[…], rows:[[분류, 항목, 값…]], notes:[…] } */
function CoverageSummary({ summary, open, onToggle }) {
  const cols = summary.cols || ["합계"];
  const groups = [];
  summary.rows.forEach((r) => {
    const g = groups[groups.length - 1];
    if (g && g.name === r[0]) g.rows.push(r);
    else groups.push({ name: r[0], rows: [r] });
  });
  const none = (v) => !v || v === "x" || v === "-";
  return (
    <div className="rounded-2xl mb-3 overflow-hidden" style={{ background: C.ivory, border: `1px solid ${C.line}` }}>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 flex items-center gap-3">
        <span className="flex items-center justify-center rounded-full shrink-0" style={{ width: 36, height: 36, background: C.yellow, color: C.forest }}>
          <ShieldCheck size={18} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block" style={{ fontWeight: 800, color: C.ink, fontSize: 15 }}>{summary.title || "내 보장 한눈에"}</span>
          {summary.sub && <span className="block" style={{ color: C.inkSoft, fontSize: 12 }}>{summary.sub}</span>}
        </span>
        <ChevronDown size={16} color={C.inkSoft} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>
      {open && (
        <div className="px-3 pb-3">
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: `1px solid ${C.line}` }}>
            {groups.map((g) => (
              <div key={g.name}>
                <div className="px-3 pt-2.5 pb-1" style={{ fontWeight: 800, color: C.forestMid, fontSize: 12, background: C.paper }}>{g.name}</div>
                {g.rows.map((r, k) => {
                  const tot = r[1 + cols.length];
                  const parts = cols.slice(0, -1).map((c, j) => [c, r[2 + j]]);
                  return (
                    <div key={k} className="px-3 py-2" style={{ borderTop: `1px solid ${C.line}` }}>
                      <div className={String(r[1]).length + String(tot || "").length > 22 ? "" : "flex items-start justify-between gap-3"}>
                        <span className="block" style={{ fontSize: 13, color: C.ink, fontWeight: 600 }}>{r[1]}</span>
                        <span className="block text-right" style={{ fontSize: 13, color: none(tot) ? "#B9B2A2" : C.ink, fontWeight: none(tot) ? 500 : 800, whiteSpace: "pre-line" }}>
                          {none(tot) ? "보장 없음" : tot}
                        </span>
                      </div>
                      {!none(tot) && parts.length > 0 && (
                        <div className="flex flex-wrap gap-x-3 mt-0.5" style={{ fontSize: 11, color: C.inkSoft }}>
                          {parts.map(([c, v]) => (
                            <span key={c}>{c} {none(v) ? "—" : String(v).replace(/\n/g, " · ")}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {(summary.notes || []).length > 0 && (
            <div className="mt-2 px-1">
              {summary.notes.map((n, k) => (
                <div key={k} className="flex gap-1.5" style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.6 }}>
                  <span style={{ color: C.forestMid }}>•</span><span>{n}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InsuranceTab({ data, summary, onAdd, onRemove }) {
  const empty = { company: "", productName: "", type: "", premium: "", paymentDay: "", renewalDate: "", coverage: "" };
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [showSum, setShowSum] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const total = data.reduce((s, i) => s + Number(i.premium || 0), 0);

  const submit = () => {
    if (!form.company) return;
    onAdd(form);
    setForm(empty);
    setAdding(false);
  };

  return (
    <div>
      <SectionHeader title="보장성 보험" sub="보험을 누르면 보장 내역이 펼쳐져요" />

      {data.length > 0 && (
        <div className="rounded-2xl p-4 mb-3" style={{ background: C.forest, color: C.cream }}>
          <div style={{ fontSize: 12, color: C.creamSoft }}>매달 내는 보험료 ({data.length}건)</div>
          <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: -0.5 }}>
            {total.toLocaleString()}
            <span style={{ fontSize: 14, fontWeight: 500, color: C.creamSoft, marginLeft: 4 }}>원</span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {data.map((i) => (
              <span key={i.id} className="px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.12)", fontSize: 11, color: C.creamSoft }}>
                {i.company} {Number(i.premium || 0).toLocaleString()}
              </span>
            ))}
          </div>
        </div>
      )}

      {summary && Array.isArray(summary.rows) && summary.rows.length > 0 && (
        <CoverageSummary summary={summary} open={showSum} onToggle={() => setShowSum(!showSum)} />
      )}

      {data.length === 0 ? (
        <EmptyState text="등록된 보험이 없어요" />
      ) : (
        data.map((i) => {
          const on = open === i.id;
          const lines = String(i.coverage || "").split("\n").map((x) => x.trim()).filter(Boolean);
          return (
            <div key={i.id} className="rounded-2xl mb-2 overflow-hidden" style={{ background: "#fff", border: `1px solid ${on ? C.forestMid : C.line}` }}>
              <button onClick={() => setOpen(on ? null : i.id)} className="w-full text-left px-4 py-3 flex items-center gap-3">
                <span className="flex items-center justify-center rounded-full shrink-0" style={{ width: 36, height: 36, background: C.tealSoft, color: C.forestMid }}>
                  <ShieldCheck size={18} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate" style={{ fontWeight: 700, color: C.ink, fontSize: 15 }}>{i.company}</span>
                  <span className="block truncate" style={{ color: C.inkSoft, fontSize: 12 }}>{i.productName || i.type}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block" style={{ fontWeight: 900, color: C.ink, fontSize: 15 }}>{Number(i.premium || 0).toLocaleString()}원</span>
                  <span className="block" style={{ color: C.inkSoft, fontSize: 11 }}>
                    {i.renewalDate ? `갱신 ${ddayLabel(dday(i.renewalDate))}` : "매달"}
                  </span>
                </span>
                <ChevronDown size={16} color={C.inkSoft} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
              </button>
              {on && (
                <div className="px-4 pb-4" style={{ borderTop: `1px solid ${C.line}` }}>
                  <div className="grid grid-cols-2 gap-2 mt-3" style={{ fontSize: 12 }}>
                    <div><span style={{ color: C.inkSoft }}>보험 종류</span><br /><b style={{ color: C.ink }}>{i.type || "—"}</b></div>
                    <div><span style={{ color: C.inkSoft }}>월 보험료</span><br /><b style={{ color: C.ink }}>{Number(i.premium || 0).toLocaleString()}원{i.paymentDay ? ` (매월 ${i.paymentDay}일)` : ""}</b></div>
                    {i.renewalDate && <div><span style={{ color: C.inkSoft }}>다음 갱신·만기</span><br /><b style={{ color: C.ink }}>{i.renewalDate}</b></div>}
                  </div>
                  {lines.length > 0 && (
                    <div className="mt-3 rounded-xl p-3" style={{ background: C.ivory }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: C.forestMid, marginBottom: 6 }}>보장 내역</div>
                      {lines.map((l, k) => (
                        <div key={k} className="flex gap-2" style={{ fontSize: 13, color: C.ink, lineHeight: 1.7 }}>
                          <span style={{ color: C.forestMid }}>•</span>
                          <span>{l}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <button onClick={() => { if (confirm(`${i.company} 보험을 목록에서 지울까요?`)) onRemove(i.id); }} className="mt-3 flex items-center gap-1 text-xs" style={{ color: C.alert, opacity: 0.8 }}>
                    <Trash2 size={13} /> 이 보험 지우기
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}

      <button onClick={() => setAdding(!adding)} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md border" style={{ borderColor: C.line, color: C.forestMid, background: "#fff" }}>
        <Plus size={14} /> 보험 직접 추가
      </button>
      {adding && (
        <Card style={{ marginTop: 8 }}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="보험사"><input className={inputCls} style={inputStyle} value={form.company} onChange={set("company")} /></Field>
            <Field label="상품명"><input className={inputCls} style={inputStyle} value={form.productName} onChange={set("productName")} /></Field>
            <Field label="보험 종류"><input className={inputCls} style={inputStyle} placeholder="실비, 암, 종신…" value={form.type} onChange={set("type")} /></Field>
            <Field label="월 납입액(원)"><input type="number" className={inputCls} style={inputStyle} value={form.premium} onChange={set("premium")} /></Field>
            <Field label="납입일(매월)"><input type="number" className={inputCls} style={inputStyle} placeholder="예: 15" value={form.paymentDay} onChange={set("paymentDay")} /></Field>
            <Field label="다음 갱신일"><input type="date" className={inputCls} style={inputStyle} value={form.renewalDate} onChange={set("renewalDate")} /></Field>
          </div>
          <div className="mt-3">
            <Field label="보장 내용 (한 줄에 하나씩)">
              <textarea rows={4} className={inputCls} style={inputStyle} value={form.coverage} onChange={set("coverage")} />
            </Field>
          </div>
          <button onClick={submit} className="mt-3 flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md text-white" style={{ background: C.teal }}>
            <Plus size={14} /> 보험 추가
          </button>
        </Card>
      )}
    </div>
  );
}
