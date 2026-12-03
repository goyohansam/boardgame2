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
 * @returns 새로 열린 게임 id 목록
 */
export function recompute(games, students, cfg, now = Date.now()) {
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
      g.status = 'open'; g.openedAt = now; g.completedAt = null;
      opened.push(g.id); inProgress++;
    }
  }
  return opened;
}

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
