// 화면과 저장소에 의존하지 않는 순수 규칙 모음

export const todayKey = (d = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(d);

export const activeNos = students => students.filter(s => !s.excluded).map(s => s.no);

// 그 학생이 그 게임을 '한 것'으로 치는지: 첫 리뷰를 냈거나 결석 패스를 받음
export const counted = (g, no) => g.done.includes(no) || g.passed.includes(no);
export const countIn = (g, active) => active.filter(no => counted(g, no)).length;
export const isComplete = (g, active) => active.length > 0 && active.every(no => counted(g, no));

/**
 * 완료 판정과 자동 열림을 다시 계산한다. games 배열을 직접 고친다.
 * - 열린 게임은 다시 잠그지 않는다(누적).
 * - 아직 완료되지 않은 열린 게임 수가 concurrentCount보다 적으면 순서대로 다음 잠긴 게임을 연다.
 * - 교사가 직접 잠근 게임(held)은 자동으로 열지 않는다.
 * - 보상 조건(need)이 있는 게임은 학급 어울림(gaugePct)이 그 값에 닿을 때까지 건너뛴다.
 * @returns 새로 열린 게임 id 목록
 */
export function recompute(games, students, cfg, now = Date.now(), gaugePct = 0) {
  const active = activeNos(students);
  const opened = [];
  for (const g of games) {
    if (g.hidden || g.status !== 'open') continue;
    if (isComplete(g, active)) { if (!g.completedAt) g.completedAt = now; }
    else g.completedAt = null;
  }
  if (cfg.autoOpen) {
    const k = Math.max(1, Number(cfg.concurrentCount) || 1);
    let inProgress = games.filter(g => !g.hidden && g.status === 'open' && !g.completedAt).length;
    for (const g of games) {
      if (inProgress >= k) break;
      if (g.hidden || g.status !== 'locked' || g.held) continue;
      if (g.need > 0 && gaugePct < g.need) continue;
      g.status = 'open'; g.openedAt = now; g.completedAt = null;
      opened.push(g.id); inProgress++;
    }
  }
  return opened;
}

// 전체 게임: 반 전체가 한꺼번에 하는 게임(스트림스 등). 누구랑 했는지와 매너 칭찬을 받지 않아
// 어울림 점수와 매너 칭찬 기록에서 빠진다. 교사가 정한 적이 없으면 이름이 스트림스인 게임만 전체 게임으로 본다.
export const isWhole = g => !!g && g.kind !== 'break' && (g.whole != null ? !!g.whole : String(g.name || '').replace(/\s/g, '') === '스트림스');

// 칭찬 이유 목록. 예전 기록은 이유가 하나(praiseReason)뿐이다.
export const reasonsOf = r => (Array.isArray(r.praiseReasons) ? r.praiseReasons : (r.praiseReason ? [r.praiseReason] : []));

// ───────── 어울림 ─────────
// social = { today: '날짜', claims: { 게임id: { 번호: [함께한 친구…] } }, pairs: { '작은번호-큰번호': { n: 만난 날 수, last: '마지막 날짜' } } }
// claims는 오늘 것만 들고 있다. 같은 날 같은 게임에서 두 사람이 서로를 골랐을 때만 만남으로 인정하기 때문이다.

export const FIRST_MEET = 3;   // 처음 같이 한 친구
export const AGAIN_MEET = 0.5; // 같은 친구와 다시(하루 한 번)
export const emptySocial = () => ({ today: '', claims: {}, pairs: {} });
export const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// 리뷰나 놀이 표시 하나를 어울림 기록에 반영한다. social을 직접 고친다.
export function addClaim(social, date, gameId, no, playedWith) {
  if (social.today !== date) { social.today = date; social.claims = {}; }
  const byGame = social.claims[gameId] || (social.claims[gameId] = {});
  const mine = [...new Set([...(byGame[no] || []), ...playedWith])].filter(x => x !== no);
  byGame[no] = mine;
  for (const other of mine) {
    if (!(byGame[other] || []).includes(no)) continue; // 친구도 나를 골라야 한다
    const k = pairKey(no, other), p = social.pairs[k] || (social.pairs[k] = { n: 0, last: '' });
    if (p.last !== date) { p.n += 1; p.last = date; } // 한 친구와는 하루 한 번만 센다
  }
}

// 전체 기록으로 어울림을 처음부터 다시 만든다(리뷰 취소 뒤, 또는 기능을 넣기 전 기록 반영).
export function buildSocial(reviews, today, skipGameIds = []) {
  const social = emptySocial();
  const live = reviews.filter(r => !r.canceled && !skipGameIds.includes(r.gameId)) // 전체 게임은 뺀다
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt));
  for (const r of live) addClaim(social, r.date, r.gameId, r.studentNo, r.playedWith || []);
  if (social.today !== today) { social.today = today; social.claims = {}; }
  return social;
}

// 한 학생의 어울림 점수와 어울린 친구 목록
export function socialOf(social, no, active) {
  const friends = []; let score = 0;
  for (const other of active) {
    if (other === no) continue;
    const p = social.pairs[pairKey(no, other)];
    if (p && p.n > 0) { friends.push({ no: other, n: p.n }); score += FIRST_MEET + AGAIN_MEET * (p.n - 1); }
  }
  return { score, friends };
}

// 학급 어울림: 가능한 모든 짝 가운데 한 번이라도 서로 어울린 짝의 비율
export function gaugeOf(social, active) {
  const total = active.length * (active.length - 1) / 2;
  let met = 0;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const p = social.pairs[pairKey(active[i], active[j])];
      if (p && p.n > 0) met++;
    }
  }
  return { met, total, pct: total ? Math.floor(met / total * 100) : 0 };
}

// 오늘 내가 골랐지만 친구는 아직 나를 고르지 않은 경우
export function pendingOf(social, no, today) {
  if (social.today !== today) return [];
  const out = [];
  for (const [gameId, byGame] of Object.entries(social.claims)) {
    for (const other of byGame[no] || []) {
      if (!(byGame[other] || []).includes(no)) out.push({ gameId, no: other });
    }
  }
  return out;
}
export const fmtScore = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// 한 줄 평: 공백을 뺀 글자 수
export const countChars = text => Array.from(String(text || '').replace(/\s/g, '')).length;
// 같은 글자를 5번 이상 이어 쓴 경우
export const hasRepeat = text => /(.)\1{4,}/u.test(String(text || '').replace(/\s/g, ''));
export const COMMENT_MIN = 10;
export const COMMENT_MAX = 100;
export const commentOk = text => countChars(text) >= COMMENT_MIN && !hasRepeat(text);

export function parseYouTube(url) {
  if (!url) return null;
  const m = String(url).trim().match(
    /(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return m ? m[1] : null;
}
// 유튜브가 아닌 일반 링크(웹앱, 문서 등). http, https만 받는다.
export function parseLink(url) {
  try {
    const u = new URL(String(url || '').trim());
    return /^https?:$/.test(u.protocol) ? u.href : null;
  } catch { return null; }
}
// 주소 칸에 든 값이 무엇인지: 유튜브 영상이면 화면 안에서 틀고, 그 밖의 링크는 새 창으로 연다.
export function mediaOf(url) {
  const id = parseYouTube(url);
  if (id) return { type: 'video', id };
  const href = parseLink(url);
  return href ? { type: 'link', href } : null;
}
export const embedUrl = id => `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
export const watchUrl = id => `https://www.youtube.com/watch?v=${id}`;
