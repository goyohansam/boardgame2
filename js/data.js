// 앱의 데이터 동작. 저장소 어댑터(Firestore 또는 연습 모드) 위에서 같은 규칙으로 돈다.
//
// 문서 구성
//   app/config    앱 설정(인증번호, 동시 진행 개수, 약속 문구, 평가 문항 …)
//   app/games     { list: 게임 배열(순서 = 배열 순서). 보드게임과 쉬는 시간 놀이(kind: 'break')가 한 줄로 들어 있다 }
//   app/students  { list: 학생 배열 }
//   app/social    어울림 기록(오늘의 '누구랑 했는지'와 짝별 만난 날 수). 리뷰 제출 때 함께 갱신된다
//   reviews/{gameId}_{번호}            첫 리뷰
//   reviews/{gameId}_{번호}_{시각}     추가 리뷰('또 했어요')
//   pledges/{날짜}_{번호}              하루 한 번 약속 확인 기록
//
// 게임 상태를 문서 하나(app/games)에 모아 두어, 리뷰 제출과 '다음 게임 열기'가
// 한 트랜잭션에서 처리되고 학생 기기는 문서 하나만 구독하면 된다.
import * as L from './logic.js';
import { seedConfig, seedGames, seedStudents, newGame, LEGACY_GROUPS, DEFAULT_GROUPS, OLD_GROUPS, OLD_PRAISE_REASONS, OLD_SELF_QUESTIONS } from './seed.js';

const P = { cfg: 'app/config', games: 'app/games', students: 'app/students', social: 'app/social' };
let A = null;

export const state = { cfg: null, games: null, students: null, social: null };
const listeners = new Set();
export const onChange = fn => { listeners.add(fn); };

/**
 * 예전 구조(쉬는 시간 놀이가 always 배열에 따로 있음)를 지금 구조로 옮긴다.
 * 놀이를 게임 목록 맨 앞에 잠긴 상태로 넣고, 영상 주소는 그대로 가져온다.
 * @returns 옮긴 것이 있으면 true
 */
export function migrateBreak(games) {
  if (!games.always || !games.always.length) return false;
  const ids = new Set(games.list.map(g => g.id));
  const moved = games.always.map((a, i) => {
    const g = {
      ...newGame(ids.has(a.id) ? `${a.id}b` : a.id, a.name, i, '쉬는시간', false, 'break'),
      youtubeUrl: a.youtubeUrl || '', videoVisible: a.videoVisible !== false
    };
    delete g.need; // 보상 조건은 '정한 적 없음'으로 둔다(기본 순서로 맞출 때 기본값이 들어간다)
    return g;
  });
  games.list = [...moved, ...games.list];
  games.always = [];
  return true;
}

// 저장된 설정이 예전 기본값 그대로면 새 기본값으로 바꾼다. 교사가 고친 값은 건드리지 않는다.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function migrateConfig(cfg) {
  let changed = false;
  if (same(cfg.praiseReasons, OLD_PRAISE_REASONS)) { cfg.praiseReasons = seedConfig().praiseReasons; changed = true; }
  if (same(cfg.selfQuestions, OLD_SELF_QUESTIONS)) { cfg.selfQuestions = seedConfig().selfQuestions; changed = true; }
  if (same(cfg.groups, OLD_GROUPS)) { cfg.groups = [...DEFAULT_GROUPS]; changed = true; }
  return changed;
}

export async function init(adapter) {
  A = adapter;
  // 처음 실행이면 초기 데이터를 넣는다.
  await A.runTx(async t => {
    const c = await t.get(P.cfg), g = await t.get(P.games), s = await t.get(P.students);
    const moved = g ? migrateBreak(g) : false;
    const tuned = c ? migrateConfig(c) : false;
    if (c && g && s && !moved && !tuned) return;
    const cfg = c || seedConfig(), games = g || seedGames(), students = s || seedStudents();
    if (!g) L.recompute(games.list, students.list, cfg);
    if (!c || tuned) t.set(P.cfg, cfg);
    if (!g || moved) t.set(P.games, games);
    if (!s) t.set(P.students, students);
  });
  await new Promise((resolve, reject) => {
    let ready = false;
    const got = key => value => {
      if (value == null) return;
      state[key] = value;
      if (state.cfg && state.games && state.students) {
        if (!ready) { ready = true; resolve(); }
        else listeners.forEach(fn => fn(key));
      }
    };
    A.watchDoc(P.cfg, got('cfg'), reject);
    A.watchDoc(P.games, got('games'), reject);
    A.watchDoc(P.students, got('students'), reject);
    // 어울림 문서는 아직 없을 수 있다(없으면 빈 것으로 본다).
    A.watchDoc(P.social, value => { state.social = value; if (ready) listeners.forEach(fn => fn('social')); }, reject);
  });
}

/**
 * 설정·게임·학생·어울림 문서를 읽고, fn으로 고친 뒤, 완료 판정과 자동 열림을 다시 계산해 저장한다.
 * 바뀐 문서만 쓴다. fn 안에서는 t.set으로 다른 문서(리뷰 등)도 함께 쓸 수 있다.
 */
export function mutate(fn) {
  return A.runTx(async t => {
    const d = {
      cfg: await t.get(P.cfg), games: await t.get(P.games), students: await t.get(P.students),
      social: (await t.get(P.social)) || L.emptySocial()
    };
    const before = { cfg: JSON.stringify(d.cfg), games: JSON.stringify(d.games), students: JSON.stringify(d.students), social: JSON.stringify(d.social) };
    migrateBreak(d.games);
    const result = fn(d, t);
    // 학급 어울림이 보상 조건에 닿으면 그 게임도 이때 열린다.
    L.recompute(d.games.list, d.students.list, d.cfg, Date.now(), L.gaugeOf(d.social, L.activeNos(d.students.list)).pct);
    for (const k of ['cfg', 'games', 'students', 'social']) {
      if (JSON.stringify(d[k]) !== before[k]) t.set(P[k], d[k]);
    }
    return result;
  });
}

const findGame = (d, id) => d.games.list.find(g => g.id === id);

// ───────── 학생 ─────────

export function submitReview(r) {
  return mutate((d, t) => {
    const g = findGame(d, r.gameId);
    if (!g || g.hidden || g.status !== 'open') throw new Error('game-closed');
    const now = Date.now();
    const isFirst = !g.done.includes(r.studentNo);
    const id = isFirst ? `${r.gameId}_${r.studentNo}` : `${r.gameId}_${r.studentNo}_${now}`;
    const doc = { ...r, id, isFirst, canceled: false, praiseHidden: false, createdAt: now, date: L.todayKey() };
    if (L.isWhole(g)) {
      // 전체 게임은 누구랑 했는지와 매너 칭찬을 남기지 않는다(어울림·매너 기록에서 제외).
      Object.assign(doc, { whole: true, playedWith: [], praiseTo: null, praiseReasons: [], praiseReason: '', praiseNote: '' });
    } else {
      L.addClaim(d.social, doc.date, r.gameId, r.studentNo, r.playedWith || []); // 어울림 기록
    }
    t.set('reviews/' + id, doc);
    if (isFirst) {
      g.done.push(r.studentNo);
      g.passed = g.passed.filter(n => n !== r.studentNo); // 패스였다면 리뷰로 바뀐다
    }
    return doc;
  });
}

const live = rows => rows.filter(r => !r.canceled).sort((a, b) => b.createdAt - a.createdAt);
export const myReviews = async no => live(await A.queryEq('reviews', 'studentNo', no));
// 전체 게임에서 받은 칭찬(전체 게임으로 정하기 전에 쓴 리뷰)은 세지 않는다.
export const wholeIds = () => state.games.list.filter(L.isWhole).map(g => g.id);
export const praiseFor = async no => {
  const skip = wholeIds();
  return live(await A.queryEq('reviews', 'praiseTo', no)).filter(r => !r.praiseHidden && !skip.includes(r.gameId));
};

export const getPledge = (date, no) => A.getDoc(`pledges/${date}_${no}`);
export function setPledge(date, no, text) {
  const doc = { date, studentNo: no, text, agreedAt: Date.now() };
  return A.setDoc(`pledges/${date}_${no}`, doc).then(() => doc);
}

// ───────── 교사 ─────────

export const allReviews = async () => (await A.getAll('reviews')).sort((a, b) => b.createdAt - a.createdAt);
export const getReview = id => A.getDoc('reviews/' + id);
export const pledgesOn = date => A.queryEq('pledges', 'date', date);

export function cancelReview(review) {
  return mutate((d, t) => {
    t.set('reviews/' + review.id, { ...review, canceled: true });
    if (review.isFirst) {
      const g = findGame(d, review.gameId);
      if (g) g.done = g.done.filter(n => n !== review.studentNo);
    }
  });
}

// 전체 리뷰로 어울림 기록을 다시 만든다. 리뷰를 취소한 뒤나, 이 기능을 넣기 전 기록을 반영할 때 쓴다.
export async function rebuildSocial() {
  const built = L.buildSocial(await A.getAll('reviews'), L.todayKey(), wholeIds());
  await mutate(d => { d.social = built; });
}

export const setPraiseHidden = (review, hidden) =>
  A.setDoc('reviews/' + review.id, { ...review, praiseHidden: hidden });

// 결석 패스 주기(on=true)와 취소(on=false). 이미 리뷰를 낸 학생에게는 패스를 주지 않는다.
export function setPass(gameIds, no, on) {
  return mutate(d => {
    for (const id of gameIds) {
      const g = findGame(d, id);
      if (!g) continue;
      g.passed = g.passed.filter(n => n !== no);
      if (on && !g.done.includes(no)) g.passed.push(no);
    }
  });
}

export const updateConfig = fn => mutate(d => fn(d.cfg));
export const updateGames = fn => mutate(d => fn(d.games));
export const updateStudents = fn => mutate(d => fn(d.students.list));

// 이름을 비교할 때 띄어쓰기와 문장부호는 무시한다('너도나도파티' = '너도?나도!파티').
const norm = s => String(s || '').replace(/[^0-9A-Za-z가-힣]/g, '');

/**
 * 게임 목록을 기본 순서(seed.js의 운영 계획)로 맞춘다. 이미 쓰고 있는 데이터를 지우지 않는다.
 * - 이름이 같은 게임은 영상 주소·리뷰 기록·열림 상태·교사가 고른 묶음을 그대로 두고 순서만 바꾼다.
 * - 새 게임은 추가하고, 계획에 없는 게임은 아직 열지 않았을 때만 숨긴다.
 * - 교사가 따로 추가한 게임과 놀이는 뒤에 그대로 둔다. 쉬는 시간 놀이는 맨 앞에 온다.
 */
export function applyDefaultGames() {
  return mutate(d => {
    const seed = seedGames(), old = d.games.list;
    let n = 0;
    const fresh = prefix => `${prefix}${Date.now().toString(36)}${(n++).toString(36)}`;
    const used = new Set();
    const list = seed.list.map(sg => {
      const ex = old.find(g => !used.has(g.id) && norm(g.name) === norm(sg.name));
      if (!ex) return { ...sg, id: fresh(sg.kind === 'break' ? 'b' : 'g') };
      used.add(ex.id);
      const untouched = ex.status !== 'open' && !ex.done.length && !ex.passed.length;
      const sameKind = (ex.kind || 'board') === sg.kind;
      return {
        ...ex, name: sg.name, kind: sg.kind, hidden: untouched ? sg.hidden : ex.hidden,
        // 교사가 직접 고른 묶음은 그대로 두고, 비어 있거나 예전 이름이거나 종류가 바뀔 때만 기본 묶음을 넣는다
        group: ex.group && sameKind && !Object.prototype.hasOwnProperty.call(LEGACY_GROUPS, ex.group) ? ex.group : sg.group,
        youtubeUrl: ex.youtubeUrl || sg.youtubeUrl, // 비어 있을 때만 기본 링크를 넣는다
        need: ex.need != null ? ex.need : sg.need   // 보상 조건도 정한 적이 없을 때만 기본값을 넣는다
      };
    });
    d.games.list = [...list, ...old.filter(g => !used.has(g.id))];
    d.games.always = [];
  });
}

// 리뷰·약속 기록과 진행 상태를 지운다. 게임 목록·영상 주소·명단·설정은 남긴다.
export async function resetProgress() {
  await A.deleteAll('reviews');
  await A.deleteAll('pledges');
  await mutate(d => {
    d.cfg.weeklyStars = []; d.cfg.weeklyManners = [];
    d.social = L.emptySocial();
    d.games.list.forEach(g => {
      g.status = 'locked'; g.held = false; g.openedAt = null; g.completedAt = null; g.done = []; g.passed = [];
    });
  });
}
