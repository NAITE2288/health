/**
 * NAITE 건강차트 — 구글 드라이브 저장 서버 (앱스 스크립트)
 *
 * 하는 일: 앱에서 입력한 건강 기록을 내 구글 드라이브 「건강차트」 폴더의
 *          health-data.json 에 저장하고, 다른 기기(폰·PC)에서 다시 꺼내 줍니다.
 *          하루 한 번 「백업」 폴더에 날짜별 사본도 남깁니다(최근 60개 유지).
 *          파일은 비공개라 나만 볼 수 있어요.
 *          병원 진료 예정일은 내 구글 캘린더에 종일 일정으로 넣고,
 *          전날 오전 9시에 알림이 오게 합니다(일정을 바꾸거나 지우면 캘린더도 따라 바뀜).
 *
 * 처음 한 번:
 *   1) 위 메뉴에서 함수 setup 을 골라 ▶실행 → 권한 허용
 *   2) 실행 로그에 나온 「연결 키」를 복사
 *   3) 배포 → 새 배포 → 유형: 웹 앱 / 실행 계정: 나 / 액세스: 모든 사용자 → 배포
 *   4) 나온 웹 앱 주소(…/exec)와 연결 키를 건강차트 앱의 「구글 드라이브」에 붙여 넣기
 */

const FOLDER_NAME = '건강차트';
const DATA_FILE = 'health-data.json';
const KEEP_BACKUPS = 60;

function setup() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    props.setProperty('KEY', key);
  }
  const root = rootFolder_();
  backupFolder_();
  Logger.log('준비 끝! 드라이브 폴더: ' + root.getUrl());
  Logger.log('연결 키: ' + key);
}

function doGet() {
  return out_({ ok: true, app: 'health', msg: '건강차트 서버가 켜져 있어요.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    const key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || req.key !== key) return out_({ ok: false, error: 'key' });
    switch (req.op) {
      case 'ping':
        return out_({ ok: true, folder: rootFolder_().getUrl() });
      case 'getData': {
        const f = findByName_(rootFolder_(), DATA_FILE);
        if (!f) return out_({ ok: true, data: null });
        return out_({ ok: true, data: JSON.parse(f.getBlob().getDataAsString() || 'null') });
      }
      case 'putData': {
        const lock = LockService.getScriptLock();
        lock.waitLock(20000);
        try {
          const folder = rootFolder_();
          const text = JSON.stringify(req.data || {});
          const f = findByName_(folder, DATA_FILE);
          if (f) f.setContent(text); else folder.createFile(DATA_FILE, text, 'application/json');
          dailyBackup_(text);
          try { syncCalendar_((req.data && req.data.hospital) || []); } catch (e) { Logger.log('캘린더: ' + e); }
        } finally {
          lock.releaseLock();
        }
        return out_({ ok: true, at: new Date().toISOString() });
      }
      default:
        return out_({ ok: false, error: 'op' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function dailyBackup_(text) {
  const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd');
  const name = 'health-' + day + '.json';
  const folder = backupFolder_();
  const f = findByName_(folder, name);
  if (f) { f.setContent(text); return; }
  folder.createFile(name, text, 'application/json');
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort((a, b) => b.getName().localeCompare(a.getName()));
  files.slice(KEEP_BACKUPS).forEach(x => x.setTrashed(true));
}

// 병원 진료 예정일 → 구글 캘린더 (전날 오전 9시 알림)
function syncCalendar_(list) {
  const props = PropertiesService.getScriptProperties();
  const map = JSON.parse(props.getProperty('CAL') || '{}'); // 항목 id → { e: 일정 id, k: 내용 }
  const cal = CalendarApp.getDefaultCalendar();
  const seen = {};
  list.forEach(function (h) {
    if (!h || !h.id || !/^\d{4}-\d{2}-\d{2}$/.test(h.nextVisit || '')) return;
    seen[h.id] = true;
    const title = '🏥 ' + (h.hospitalName || '병원') + (h.department ? ' ' + h.department : '') + ' 진료';
    const sig = h.nextVisit + '|' + title + '|' + (h.memo || '');
    const old = map[h.id];
    if (old && old.k === sig) return;
    if (old) { try { const ev = cal.getEventById(old.e); if (ev) ev.deleteEvent(); } catch (e) {} }
    const d = h.nextVisit.split('-').map(Number);
    const ev = cal.createAllDayEvent(title, new Date(d[0], d[1] - 1, d[2]), { description: (h.memo || '') + '\n(건강차트에서 자동 등록)' });
    ev.removeAllReminders();
    ev.addPopupReminder(15 * 60); // 종일 일정 시작(0시) 15시간 전 = 전날 오전 9시
    map[h.id] = { e: ev.getId(), k: sig };
  });
  Object.keys(map).forEach(function (id) {
    if (seen[id]) return;
    try { const ev = cal.getEventById(map[id].e); if (ev) ev.deleteEvent(); } catch (e) {}
    delete map[id];
  });
  props.setProperty('CAL', JSON.stringify(map));
}

// 앱스 스크립트 편집기에서 한 번 실행해 캘린더 권한을 허용하고, 지금 저장된 진료 일정을 캘린더에 넣어요
function setupCalendar() {
  const f = findByName_(rootFolder_(), DATA_FILE);
  const data = f ? JSON.parse(f.getBlob().getDataAsString() || '{}') : {};
  syncCalendar_((data && data.hospital) || []);
  Logger.log('캘린더 연결 끝! 진료 일정 ' + ((data && data.hospital) || []).filter(function (h) { return h && h.nextVisit; }).length + '건');
}

function rootFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function backupFolder_() {
  const root = rootFolder_();
  const it = root.getFoldersByName('백업');
  return it.hasNext() ? it.next() : root.createFolder('백업');
}
function findByName_(folder, name) {
  const it = folder.getFilesByName(name);
  return it.hasNext() ? it.next() : null;
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 링크 내용을 드라이브 기록에 바로 반영 (편집기에서 직접 실행) ----------
 * 「건강차트」 폴더에 넣은 가장 최근 「…링크.txt」(https://…/health/#add=… 한 줄)를 읽어
 * 앱에서 링크를 연 것과 똑같이 health-data.json에 반영해요. 실행 전 백업을 남겨요.
 * 폰·PC 앱은 다음에 열 때 드라이브에서 받아 와요.
 */
function 링크반영() {
  const folder = rootFolder_();
  let file = null;
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/링크\.txt$/.test(f.getName())) continue;
    if (!file || f.getDateCreated() > file.getDateCreated()) file = f;
  }
  if (!file) throw new Error('「…링크.txt」 파일이 없어요');
  const m = file.getBlob().getDataAsString().trim().match(/#add=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('링크 형식이 아니에요: ' + file.getName());
  const inc = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(m[1] + '==='.slice((m[1].length + 3) % 4))).getDataAsString());

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const df = findByName_(folder, DATA_FILE);
    const before = df ? df.getBlob().getDataAsString() : '{}';
    backupFolder_().createFile('링크반영전_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmmss') + '.json', before, 'application/json');
    const data = JSON.parse(before || '{}');
    data.deleted = data.deleted || [];
    const uid = function () { return Utilities.getUuid(); };
    const same = function (a, b) {
      return Object.keys(b).every(function (k) { return k === 'id' || String(a[k] == null ? '' : a[k]) === String(b[k] == null ? '' : b[k]); });
    };
    const log = [];
    (inc.replace || []).forEach(function (r) {
      const list = data[r.key] = data[r.key] || [];
      const hit = list.filter(function (x) {
        return Object.keys(r.match || {}).every(function (k) { return String(x[k] == null ? '' : x[k]) === String(r.match[k]); });
      })[0];
      const item = Object.assign({ id: uid() }, r.item);
      if (!hit) { list.push(item); log.push('추가 ' + (item.company || '') + ' ' + (item.productName || '')); return; }
      if (same(hit, r.item)) return;
      list[list.indexOf(hit)] = item;
      data.deleted.push(hit.id);
      log.push('고침 ' + (item.company || '') + ' ' + (item.productName || ''));
    });
    Object.keys(inc).forEach(function (k) {
      if (k === 'replace' || k === 'settings' || !Array.isArray(inc[k])) return;
      const list = data[k] = data[k] || [];
      inc[k].forEach(function (x) {
        if (list.some(function (y) { return same(y, x); })) return;
        list.push(Object.assign({ id: uid() }, x));
        log.push('추가 ' + k);
      });
    });
    if (inc.settings) {
      data.settings = Object.assign({}, data.settings || {}, inc.settings, { at: new Date().toISOString() });
      log.push('설정 ' + Object.keys(inc.settings).join(','));
    }
    data.savedAt = new Date().toISOString();
    const text = JSON.stringify(data);
    if (df) df.setContent(text); else folder.createFile(DATA_FILE, text, 'application/json');
    Logger.log('반영 끝 (' + file.getName() + '): ' + log.join(' / '));
    if (data.insurance) Logger.log('보험 ' + data.insurance.length + '건, 월 ' + data.insurance.reduce(function (s, i) { return s + Number(i.premium || 0); }, 0) + '원');
  } finally {
    lock.releaseLock();
  }
}
