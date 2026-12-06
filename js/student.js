// 학생 화면: 로그인, 오늘의 약속, 홈, 게임 상세, 리뷰, 나의 기록
import { S, VIEWS, MODALS, ACT, IN, esc, icon, GAME_ICONS, render, renderModal, openModal, closeModal, go, toast, confetti, fail } from './ui.js';
import * as D from './data.js';
import * as L from './logic.js';
import { cfg, games, openGames, game, isBreak, students, active, student, label, social, gauge } from './sel.js';

export const logo = (size = 52) =>
  `<span class="logo" style="width:${size}px;height:${size}px">${icon('dice', Math.round(size * 0.62))}</span>`;
const teacherLink = () =>
  `<footer class="foot"><a href="#teacher" data-act="teacherGate">선생님 화면</a></footer>`;
const demoBar = () => S.demo
  ? `<div class="demo-bar">연습 모드예요. 여기서 한 것은 이 기기에만 남고 실제 기록에는 들어가지 않아요.</div>` : '';

// ───────── 로그인 ─────────

export function loadSession() {
  const n = Number(localStorage.getItem('bg_me'));
  const s = student(n);
  S.me = s && !s.excluded ? n : null;
}

// 로그인 뒤: 오늘 약속을 확인했으면 홈, 아니면 약속 화면
export async function enter() {
  const date = L.todayKey();
  let p = null;
  try { p = JSON.parse(localStorage.getItem(`bg_pledge_${S.me}`)); } catch { p = null; }
  if (!p || p.date !== date) {
    p = await D.getPledge(date, S.me);
    if (p) localStorage.setItem(`bg_pledge_${S.me}`, JSON.stringify(p));
  }
  S.pledge = p && p.date === date ? p : null;
  S.pick = '';
  go(S.pledge ? 'home' : 'pledge');
}

VIEWS.login = () => {
  const list = students().filter(s => !s.excluded);
  const group = arr => arr.length ? `<div class="num-grid">${arr.map(s =>
    `<button class="num" data-act="pickNo" data-no="${s.no}"><b>${s.no}</b>${s.name ? `<span>${esc(s.name)}</span>` : ''}</button>`
  ).join('')}</div>` : '';
  return `<main class="login">
    ${demoBar()}
    <div class="brand big">${logo(72)}<h1>${esc(cfg().appName)}</h1></div>
    <p class="lead">내 번호를 눌러요</p>
    ${group(list.filter(s => s.no < 30))}
    ${group(list.filter(s => s.no >= 30))}
    ${teacherLink()}
  </main>`;
};

ACT.pickNo = el => { S.pin = ''; openModal({ type: 'pin', no: Number(el.dataset.no), sticky: true }); };

MODALS.pin = m => {
  const wait = Math.ceil((S.pinLockUntil - Date.now()) / 1000);
  const key = k => `<button class="key" data-act="pinKey" data-k="${k}">${k}</button>`;
  return `<div class="sheet narrow" role="dialog" aria-label="핀번호 입력">
    <h2>${esc(label(m.no))}</h2>
    <p class="muted">${wait > 0 ? `${wait}초 뒤에 다시 눌러 볼까요?` : esc(m.msg || '핀번호 4자리를 눌러요')}</p>
    <div class="pin-dots" aria-label="입력한 자리 수 ${S.pin.length}">${[0, 1, 2, 3].map(i => `<i class="${i < S.pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="keypad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(key).join('')}
      <button class="key ghost" data-act="closeModal">취소</button>
      ${key(0)}
      <button class="key ghost" data-act="pinDel" aria-label="한 글자 지우기">${icon('back')}</button>
    </div>
  </div>`;
};

ACT.pinDel = () => { S.pin = S.pin.slice(0, -1); renderModal(); };
ACT.pinKey = el => {
  const m = S.modal;
  if (!m || m.type !== 'pin' || Date.now() < S.pinLockUntil) return;
  S.pin += el.dataset.k;
  if (S.pin.length < 4) return renderModal();
  const s = student(m.no);
  if (s && String(s.pin) === S.pin) {
    S.pin = ''; S.pinFails = 0; S.me = m.no;
    localStorage.setItem('bg_me', String(m.no));
    closeModal();
    return enter();
  }
  S.pin = ''; S.pinFails++; m.msg = '다시 눌러 볼까요?';
  if (S.pinFails >= 5) {
    S.pinFails = 0; S.pinLockUntil = Date.now() + 30000;
    const iv = setInterval(() => {
      if (!S.modal || S.modal.type !== 'pin') return clearInterval(iv);
      if (Date.now() >= S.pinLockUntil) { clearInterval(iv); S.modal.msg = ''; }
      renderModal();
    }, 1000);
  }
  renderModal();
};

ACT.logout = () => {
  localStorage.removeItem('bg_me');
  S.me = null; S.pledge = null; S.rec = null;
  go('login');
};

// ───────── 오늘의 약속 ─────────

VIEWS.pledge = () => {
  const c = cfg();
  const col = (title, arr) => `<section class="pl-col"><h2>${title}</h2>${arr.map(t =>
    `<button class="pl-card ${S.pick === t ? 'on' : ''}" data-act="pickPledge" data-t="${esc(t)}" aria-pressed="${S.pick === t}">
      <span class="pl-check">${icon('check', 22)}</span><span>${esc(t)}</span></button>`).join('')}</section>`;
  return `<main class="pledge">
    <h1>오늘의 약속</h1>
    <p class="lead">약속을 모두 읽고, 오늘 내가 <b>특히 지킬 약속 1개</b>를 골라요</p>
    <div class="pl-cols">${col('마음가짐', c.pledgesMind)}${col('관리 방법', c.pledgesCare)}</div>
    <button class="btn primary big wide" data-act="agree" ${S.pick ? '' : 'disabled'}>약속해요</button>
  </main>`;
};

ACT.pickPledge = el => { S.pick = el.dataset.t; render(true); };
ACT.agree = async () => {
  if (!S.pick) return;
  const p = await D.setPledge(L.todayKey(), S.me, S.pick);
  localStorage.setItem(`bg_pledge_${S.me}`, JSON.stringify(p));
  S.pledge = p;
  go('home');
};

ACT.showPledges = () => openModal({ type: 'pledges' });
MODALS.pledges = () => {
  const c = cfg(), mine = S.pledge ? S.pledge.text : '';
  const col = (title, arr) => `<h3>${title}</h3><ul class="pl-list">${arr.map(t =>
    `<li class="${t === mine ? 'on' : ''}">${t === mine ? icon('check', 20) : ''}<span>${esc(t)}</span></li>`).join('')}</ul>`;
  return `<div class="sheet" role="dialog" aria-label="오늘의 약속">
    <header class="sheet-head"><h2>오늘의 약속</h2><button class="btn white sm" data-act="closeModal">닫기</button></header>
    ${col('마음가짐', c.pledgesMind)}${col('관리 방법', c.pledgesCare)}
  </div>`;
};

// ───────── 홈 ─────────

function card(g, a) {
  const me = S.me, n = L.countIn(g, a), total = a.length;
  const done = g.done.includes(me), passed = g.passed.includes(me);
  const fresh = !done && !passed && g.openedAt && Date.now() - g.openedAt < 24 * 3600 * 1000;
  const status = g.completedAt
    ? `${icon('crown', 20)}<b>모두 끝냈어요</b> · ${n}/${total}명`
    : fresh ? `<b>새로 열렸어요</b> · ${n}/${total}명` : `${n}/${total}명이 했어요`;
  // 보드게임은 리뷰를 쓰고, 쉬는 시간 놀이는 했다고 표시만 한다.
  const act = isBreak(g) ? 'breakMark' : 'review', todo = isBreak(g) ? '했어요 표시' : '리뷰 쓰기';
  const action = done
    ? `<div class="row8"><div class="stamp">${icon('check', 22)}했어요</div><button class="btn white" data-act="${act}" data-id="${g.id}">또 했어요</button></div>`
    : passed
      ? `<div class="row8"><div class="stamp pass">패스</div><button class="btn primary" data-act="${act}" data-id="${g.id}">${todo}</button></div>`
      : `<button class="btn primary big" data-act="${act}" data-id="${g.id}">${todo}</button>`;
  const media = g.videoVisible ? L.mediaOf(g.youtubeUrl) : null;
  const video = !g.videoVisible ? ''
    : media && media.type === 'link'
      ? `<a class="btn white sm" href="${esc(media.href)}" target="_blank" rel="noopener" data-act="ext" aria-label="${esc(g.name)} 바로 가기 열기">${icon('play', 18)}바로 가기</a>`
      : `<button class="btn white sm" data-act="gameVideo" data-id="${g.id}" aria-label="${esc(g.name)} 설명 영상 보기">${icon('play', 18)}영상</button>`;
  return `<article class="card c${g.color % 5}" data-act="game" data-id="${g.id}">
    <div class="card-top"><span class="tile">${icon(GAME_ICONS[g.icon % GAME_ICONS.length], 34)}</span>${video}</div>
    <h3>${esc(g.name)}</h3>
    <div class="card-status">${status}</div>
    <div class="bar"><i style="width:${total ? Math.round(n / total * 100) : 0}%"></i></div>
    <div class="card-action">${action}</div>
  </article>`;
}

VIEWS.home = () => {
  const a = active(), all = games(), open = all.filter(g => g.status === 'open');
  const doneCnt = open.filter(g => g.completedAt).length;
  const prog = open.filter(g => !g.completedAt);
  const left = open.filter(g => !L.counted(g, S.me)).length;
  const stars = (cfg().weeklyStars || []).filter(no => student(no));
  const manners = (cfg().weeklyManners || []).filter(no => student(no));
  // 학급 어울림: 반 전체 숫자만 보여 준다. 다음 보상 조건이 있으면 함께 알려 준다.
  const gz = gauge();
  const needs = all.filter(g => g.status === 'locked' && g.need > gz.pct).map(g => g.need);
  const gaugeRow = `<div class="gauge"><b>우리 반 어울림</b><div class="bar light"><i style="width:${gz.pct}%"></i></div>
        <span><b>${gz.pct}%</b> · 서로 어울린 짝 ${gz.met}/${gz.total}</span>
        ${needs.length ? `<span class="gauge-next">${Math.min(...needs)}%가 되면 새 게임이 열려요</span>` : ''}</div>`;
  // 내가 아직 안 한 게임을 앞에 둔다(같은 묶음 안에서는 원래 순서).
  const sorted = [...open].sort((x, y) => Number(L.counted(x, S.me)) - Number(L.counted(y, S.me)));
  const boards = sorted.filter(g => !isBreak(g)), breaks = sorted.filter(isBreak);
  const boardSec = `<section>
      <div class="sec-head"><h2>지금 열린 게임</h2><span>게임을 하고 리뷰를 쓰면 스탬프를 받아요</span></div>
      <div class="cards">${boards.map(g => card(g, a)).join('') || '<p class="empty">아직 열린 게임이 없어요. 선생님이 게임을 열어 주실 거예요.</p>'}</div>
    </section>`;
  const breakSec = breaks.length ? `<section>
      <div class="sec-head"><h2>쉬는 시간 놀이</h2><span>쉬는 시간과 점심시간에 친구와 하고, 했으면 표시해요</span></div>
      <div class="cards">${breaks.map(g => card(g, a)).join('')}</div>
    </section>` : '';
  return `<div class="home">
    ${demoBar()}
    <header class="top">
      <div class="brand">${logo()}<h1>${esc(cfg().appName)}</h1></div>
      <button class="pill" data-act="showPledges"><span class="tag">나의 약속</span><span class="pill-text">${esc(S.pledge ? S.pledge.text : '오늘의 약속 보기')}</span></button>
      <button class="btn primary" data-act="record">${icon('star')}나의 기록</button>
      <div class="me">${esc(label(S.me))}</div>
      <button class="linklike" data-act="logout">나가기</button>
    </header>

    <section class="board" aria-label="우리 반 진행판">
      <div class="board-top">
        <div>
          <h2 class="board-title">우리 반 진행판</h2>
          <div class="board-big">${all.length}개 중 <mark>${doneCnt}개</mark> 완료!</div>
        </div>
        <div class="bars">${prog.map(g => `<div class="mini"><div class="mini-top"><b>${esc(g.name)}</b><span>${L.countIn(g, a)}/${a.length}</span></div>
          <div class="bar light"><i style="width:${a.length ? Math.round(L.countIn(g, a) / a.length * 100) : 0}%"></i></div></div>`).join('')}</div>
        <div class="badges">
          <div class="badge yellow">${left ? `나는 ${left}개 남았어요` : '열린 게임을 다 했어요!'}</div>
          ${stars.length ? `<div class="badge purple">${icon('crown', 20)}이번 주 협력마스터 <b>${stars.map(n => esc(label(n))).join(' · ')}</b></div>` : ''}
          ${manners.length ? `<div class="badge green">${icon('heart', 20)}이번 주 매너마스터 <b>${manners.map(n => esc(label(n))).join(' · ')}</b></div>` : ''}
        </div>
      </div>
      <div class="track"><span>출발</span>
        <div class="dots" role="img" aria-label="${all.length}칸 중 ${doneCnt}칸 완료, ${prog.length}칸 진행 중">${all.map(g =>
          `<i class="${g.status === 'open' ? (g.completedAt ? 'd' : 'p') : ''}"></i>`).join('')}</div>
        <span>도착</span></div>
      ${gaugeRow}
    </section>

    ${boards.length || !breaks.length ? boardSec + breakSec : breakSec /* 놀이만 열려 있으면 놀이를 먼저 보여 준다 */}
    ${teacherLink()}
  </div>`;
};

// ───────── 게임 상세 ─────────

function videoBlock(item, m) {
  if (!item.videoVisible) return '';
  const media = L.mediaOf(item.youtubeUrl);
  if (!media) return `<div class="video-empty">영상 준비 중이에요</div>`;
  if (media.type === 'link') {
    return `<a class="btn white big wide" href="${esc(media.href)}" target="_blank" rel="noopener" data-act="ext">${icon('play')}${esc(item.name)} 바로 가기 (새 창)</a>`;
  }
  const id = media.id;
  if (!m.video) return `<button class="btn white big wide" data-act="toggleVideo">${icon('play')}설명 영상 보기</button>`;
  return `<div class="video"><iframe src="${L.embedUrl(id)}" title="${esc(item.name)} 설명 영상" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
    <div class="row8 between"><a class="muted" href="${L.watchUrl(id)}" target="_blank" rel="noopener">영상이 안 나오면 유튜브에서 열기</a><button class="btn white sm" data-act="toggleVideo">영상 접기</button></div>`;
}

ACT.game = el => openModal({ type: 'game', id: el.dataset.id, video: false });
ACT.gameVideo = el => openModal({ type: 'game', id: el.dataset.id, video: true });
ACT.toggleVideo = () => { S.modal.video = !S.modal.video; renderModal(); };

MODALS.game = m => {
  const g = game(m.id);
  if (!g || g.hidden || g.status !== 'open') {
    return `<div class="sheet narrow" role="dialog"><h2>지금은 닫힌 게임이에요</h2><button class="btn primary wide" data-act="closeModal">확인</button></div>`;
  }
  const a = active(), me = S.me, left = a.length - L.countIn(g, a);
  const mine = g.done.includes(me), brk = isBreak(g);
  return `<div class="sheet" role="dialog" aria-label="${esc(g.name)}">
    <header class="sheet-head"><h2>${esc(g.name)}</h2><button class="btn white sm" data-act="closeModal">닫기</button></header>
    ${videoBlock(g, m)}
    <button class="btn ${mine ? 'white' : 'primary'} big wide" data-act="${brk ? 'breakMark' : 'review'}" data-id="${g.id}">${brk ? (mine ? '또 했어요' : '했어요 표시하기') : (mine ? '또 했어요 (리뷰는 선택)' : '리뷰 쓰기')}</button>
    <h3>누가 했나요? <span class="muted">${left ? `${left}명 남았어요` : '모두 끝냈어요!'}</span></h3>
    <div class="chips">${a.map(no => {
      const d = g.done.includes(no), p = g.passed.includes(no);
      return `<span class="who ${d ? 'done' : p ? 'pass' : ''}">${d ? icon('check', 16) : ''}${esc(label(no))}${p ? ' · 패스' : ''}</span>`;
    }).join('')}</div>
  </div>`;
};

// ───────── 리뷰 ─────────

const draftKey = id => `bg_draft_${S.me}_${id}`;
const saveDraft = () => { try { localStorage.setItem(draftKey(S.draft.gameId), JSON.stringify(S.draft)); } catch { /* 임시 저장 실패는 무시 */ } };
const newDraft = gameId => ({
  gameId, step: 0, playedWith: [], self: [], rating: 0, difficulty: 0, comment: '',
  praiseTo: null, praiseReasons: [], praiseNote: '', pledgeKept: 0, cleanup: []
});

ACT.review = el => {
  const g = game(el.dataset.id);
  if (!g || g.status !== 'open') return toast('지금은 이 게임에 리뷰를 쓸 수 없어요');
  if (isBreak(g)) return ACT.breakMark(el);
  let d = null;
  try { d = JSON.parse(localStorage.getItem(draftKey(g.id))); } catch { d = null; }
  d = d && d.gameId === g.id ? { ...newDraft(g.id), ...d } : newDraft(g.id);
  const a = active();
  d.playedWith = d.playedWith.filter(n => n !== S.me && a.includes(n));
  if (!d.playedWith.includes(d.praiseTo)) d.praiseTo = null;
  if (d.praiseReason) { d.praiseReasons = [...d.praiseReasons, d.praiseReason]; } // 예전 임시 저장(이유 하나)
  delete d.praiseReason;
  d.praiseReasons = cfg().praiseReasons.filter(r => d.praiseReasons.includes(r));
  d.step = Math.min(d.step, stepsOf(g).length - 1);
  S.draft = d;
  openModal({ type: 'review', sticky: true });
};

// 리뷰 단계. 전체 게임(스트림스 등)은 '누구랑 했나요'와 '매너마스터 칭찬'을 건너뛴다.
const stepsOf = g => (L.isWhole(g) ? ['self', 'rate', 'wrap'] : ['with', 'self', 'rate', 'praise', 'wrap']);
const stepKey = d => stepsOf(game(d.gameId))[d.step];

function stepValid(d) {
  const c = cfg();
  switch (stepKey(d)) {
    case 'with': return d.playedWith.length >= 1;
    case 'self': return c.selfQuestions.every((_, i) => d.self[i] >= 1);
    case 'rate': return d.rating >= 1 && d.difficulty >= 1 && L.commentOk(d.comment);
    case 'praise': return d.playedWith.includes(d.praiseTo) && d.praiseReasons.length >= 1;
    default: return c.cleanupChecks.every((_, i) => d.cleanup[i]) && (!S.pledge || d.pledgeKept >= 1);
  }
}

function commentHint(text) {
  const n = L.countChars(text);
  if (L.hasRepeat(text)) return { cls: 'warn', msg: '게임이 어땠는지 문장으로 적어 주세요' };
  if (n < L.COMMENT_MIN) return { cls: '', msg: `${n} / ${L.COMMENT_MIN}자 · ${L.COMMENT_MIN - n}글자만 더 써 볼까요?` };
  return { cls: 'ok', msg: `${n}자 · 좋아요!` };
}

const FACES = [[3, 'good', '잘했어요'], [2, 'soso', '보통이에요'], [1, 'sad', '아쉬워요']];
const faces = (act, cur, extra = '') => `<div class="faces">${FACES.map(([v, ic, text]) =>
  `<button class="face ${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" ${extra} aria-pressed="${cur === v}">${icon(ic, 34)}<span>${text}</span></button>`).join('')}</div>`;

const STEP_TITLES = { with: '누구랑 했나요?', self: '협력과 소통 돌아보기', rate: '이 게임 어땠나요?', praise: '매너마스터를 칭찬해요', wrap: '약속과 정리 확인' };
const DIFFS = [[1, '쉬워요'], [2, '딱 좋아요'], [3, '어려워요']];

const STEPS = {
  with: d => `<p class="lead">같이 한 친구를 모두 눌러요</p>
    <div class="chips">${active().filter(n => n !== S.me).map(n =>
      `<button class="chip-btn ${d.playedWith.includes(n) ? 'on' : ''}" data-act="rvFriend" data-no="${n}" aria-pressed="${d.playedWith.includes(n)}">${esc(label(n))}</button>`).join('')}</div>`,

  self: d => cfg().selfQuestions.map((q, i) =>
    `<div class="q"><div class="q-text">${i + 1}. ${esc(q)}</div>${faces('rvSelf', d.self[i], `data-q="${i}"`)}</div>`).join(''),

  rate: d => {
    const h = commentHint(d.comment);
    return `<div class="q"><div class="q-text">별점을 눌러요</div>
      <div class="stars">${[1, 2, 3, 4, 5].map(v => `<button class="star ${d.rating >= v ? 'on' : ''}" data-act="rvStar" data-v="${v}" aria-label="별 ${v}개" aria-pressed="${d.rating === v}">${icon('star', 44)}</button>`).join('')}</div></div>
    <div class="q"><div class="q-text">얼마나 어려웠나요?</div>
      <div class="chips">${DIFFS.map(([v, t]) => `<button class="chip-btn big ${d.difficulty === v ? 'on' : ''}" data-act="rvDiff" data-v="${v}" aria-pressed="${d.difficulty === v}">${t}</button>`).join('')}</div></div>
    <div class="q"><label class="q-text" for="rvComment">한 줄 평을 써요 (10자 이상)</label>
      <textarea id="rvComment" class="field" rows="2" maxlength="${L.COMMENT_MAX}" data-in="rvComment" placeholder="예: 서로 힌트를 주고받는 게 재미있었어요">${esc(d.comment)}</textarea>
      <div id="rvHint" class="hint ${h.cls}">${h.msg}</div></div>`;
  },

  praise: d => `<div class="q"><div class="q-text">함께한 친구 중 매너가 좋았던 친구 1명을 골라요</div>
      <div class="chips">${d.playedWith.map(n => `<button class="chip-btn ${d.praiseTo === n ? 'on' : ''}" data-act="rvPraiseTo" data-no="${n}" aria-pressed="${d.praiseTo === n}">${esc(label(n))}</button>`).join('')}</div></div>
    <div class="q"><div class="q-text">어떤 점이 좋았나요? <span class="muted">해당하는 것을 모두 골라요</span></div>
      <div class="chips">${cfg().praiseReasons.map(r => `<button class="chip-btn ${d.praiseReasons.includes(r) ? 'on' : ''}" data-act="rvReason" data-r="${esc(r)}" aria-pressed="${d.praiseReasons.includes(r)}">${esc(r)}</button>`).join('')}</div></div>
    <div class="q"><label class="q-text" for="rvNote">친구에게 한마디 (쓰지 않아도 돼요)</label>
      <input id="rvNote" class="field" maxlength="50" data-in="rvNote" value="${esc(d.praiseNote)}" placeholder="예: 끝까지 같이 정리해 줘서 고마워!"></div>`,

  wrap: d => `${S.pledge ? `<div class="q"><div class="q-text">오늘 고른 약속을 지켰나요?</div><div class="quote">${esc(S.pledge.text)}</div>${faces('rvKept', d.pledgeKept)}</div>` : ''}
    <div class="q"><div class="q-text">정리를 확인하고 모두 눌러요</div>
      <div class="checks">${cfg().cleanupChecks.map((c, i) => `<button class="check ${d.cleanup[i] ? 'on' : ''}" data-act="rvClean" data-i="${i}" aria-pressed="${!!d.cleanup[i]}"><span class="box">${icon('check', 24)}</span>${esc(c)}</button>`).join('')}</div></div>`
};

MODALS.review = () => {
  const d = S.draft, g = game(d.gameId), keys = stepsOf(g), key = keys[d.step], last = d.step === keys.length - 1;
  return `<div class="sheet tall" role="dialog" aria-label="리뷰 쓰기">
    <header class="sheet-head">
      <div><div class="muted">${esc(g ? g.name : '')} 리뷰 · ${d.step + 1}/${keys.length}</div><h2>${STEP_TITLES[key]}</h2></div>
      <button class="btn white sm" data-act="closeReview">나중에 쓰기</button>
    </header>
    <div class="steps" aria-hidden="true">${keys.map((_, i) => `<i class="${i <= d.step ? 'on' : ''}"></i>`).join('')}</div>
    <div class="sheet-body">${STEPS[key](d)}</div>
    <footer class="sheet-foot">
      ${d.step > 0 ? `<button class="btn white big" data-act="rvPrev">이전</button>` : '<span></span>'}
      <button class="btn primary big" id="rvNext" data-act="${last ? 'rvSubmit' : 'rvNext'}" ${stepValid(d) ? '' : 'disabled'}>${last ? '제출하고 스탬프 받기' : '다음'}</button>
    </footer>
  </div>`;
};

const touch = () => { saveDraft(); renderModal(); };
ACT.rvFriend = el => {
  const d = S.draft, n = Number(el.dataset.no);
  d.playedWith = d.playedWith.includes(n) ? d.playedWith.filter(x => x !== n) : [...d.playedWith, n];
  if (!d.playedWith.includes(d.praiseTo)) d.praiseTo = null;
  touch();
};
ACT.rvSelf = el => { S.draft.self[Number(el.dataset.q)] = Number(el.dataset.v); touch(); };
ACT.rvStar = el => { S.draft.rating = Number(el.dataset.v); touch(); };
ACT.rvDiff = el => { S.draft.difficulty = Number(el.dataset.v); touch(); };
ACT.rvPraiseTo = el => { S.draft.praiseTo = Number(el.dataset.no); touch(); };
// 칭찬 이유는 여러 개를 고를 수 있다(다시 누르면 빠진다). 설정에 적힌 순서대로 담는다.
const toggleReason = (cur, r) => cfg().praiseReasons.filter(x => (x === r ? !cur.includes(x) : cur.includes(x)));
ACT.rvReason = el => { S.draft.praiseReasons = toggleReason(S.draft.praiseReasons, el.dataset.r); touch(); };
ACT.rvKept = el => { S.draft.pledgeKept = Number(el.dataset.v); touch(); };
ACT.rvClean = el => { const i = Number(el.dataset.i); S.draft.cleanup[i] = !S.draft.cleanup[i]; touch(); };
ACT.rvPrev = () => { S.draft.step = Math.max(0, S.draft.step - 1); touch(); };
ACT.rvNext = () => { if (stepValid(S.draft)) { S.draft.step++; touch(); } };
ACT.closeReview = () => { saveDraft(); closeModal(); toast('쓰던 리뷰는 저장해 두었어요'); };

// 글자를 치는 동안에는 창을 다시 그리지 않고 안내 문구와 버튼만 바꾼다.
IN.rvComment = el => {
  S.draft.comment = el.value; saveDraft();
  const h = commentHint(el.value), hint = document.getElementById('rvHint'), next = document.getElementById('rvNext');
  if (hint) { hint.className = `hint ${h.cls}`; hint.textContent = h.msg; }
  if (next) next.disabled = !stepValid(S.draft);
};
IN.rvNote = el => { S.draft.praiseNote = el.value; saveDraft(); };

let sending = false;
ACT.rvSubmit = async () => {
  const d = S.draft, c = cfg();
  if (sending || !d || !stepValid(d)) return;
  const g = game(d.gameId);
  sending = true;
  try {
    const doc = await D.submitReview({
      gameId: d.gameId, gameName: g ? g.name : '', studentNo: S.me,
      playedWith: L.isWhole(g) ? [] : [...d.playedWith],
      self: c.selfQuestions.map((_, i) => d.self[i] || 0),
      rating: d.rating, difficulty: d.difficulty, comment: d.comment.trim(),
      praiseTo: d.praiseTo, praiseReasons: [...d.praiseReasons], praiseReason: d.praiseReasons.join(', '), praiseNote: d.praiseNote.trim(),
      pledgeText: S.pledge ? S.pledge.text : '', pledgeKept: S.pledge ? d.pledgeKept : 0,
      cleanup: c.cleanupChecks.map((_, i) => !!d.cleanup[i])
    });
    localStorage.removeItem(draftKey(d.gameId));
    S.draft = null; S.rec = null;
    openModal({ type: 'done', name: g ? g.name : '', first: doc.isFirst });
    confetti();
  } finally { sending = false; }
};

MODALS.done = m => `<div class="sheet narrow center" role="dialog" aria-label="리뷰 완료">
  <div class="big-stamp">${icon('check', 64)}</div>
  <h2>${m.first ? '스탬프를 받았어요!' : m.brk ? '또 했다고 표시했어요!' : '리뷰를 또 남겼어요!'}</h2>
  <p class="muted">${m.brk ? `${esc(m.name)}을(를) 했다고 표시했어요. 다음에는 다른 친구와도 해 봐요.` : `${esc(m.name)} 리뷰가 저장됐어요. 정리까지 잘해 줘서 고마워요.`}</p>
  <button class="btn primary big wide" data-act="closeModal">확인</button>
</div>`;

// ───────── 쉬는 시간 놀이: 했어요 표시 ─────────
// 리뷰 대신 '누구랑 했는지'를 고르고, 원하면 매너가 좋았던 친구를 칭찬한다. 표시는 리뷰와 같은 곳에 kind: 'break'로 저장되고,
// 참여 체크와 다음 게임 열림은 보드게임과 똑같이 처리된다.

ACT.breakMark = el => {
  const g = game(el.dataset.id);
  if (!g || g.hidden || g.status !== 'open') return toast('지금은 표시할 수 없는 놀이예요');
  S.bm = { gameId: g.id, playedWith: [], praiseTo: null, praiseReasons: [] };
  openModal({ type: 'breakMark', sticky: true });
};

MODALS.breakMark = () => {
  const d = S.bm, g = game(d.gameId);
  return `<div class="sheet" role="dialog" aria-label="쉬는 시간 놀이 표시">
    <header class="sheet-head">
      <div><div class="muted">쉬는 시간 놀이</div><h2>${esc(g ? g.name : '')}, 누구랑 했나요?</h2></div>
      <button class="btn white sm" data-act="closeModal">닫기</button>
    </header>
    <p class="lead">같이 한 친구를 모두 눌러요</p>
    <div class="chips">${active().filter(n => n !== S.me).map(n =>
      `<button class="chip-btn ${d.playedWith.includes(n) ? 'on' : ''}" data-act="bmFriend" data-no="${n}" aria-pressed="${d.playedWith.includes(n)}">${esc(label(n))}</button>`).join('')}</div>
    ${d.playedWith.length ? `<div class="q"><div class="q-text">매너가 좋았던 친구가 있나요? <span class="muted">고르지 않아도 돼요</span></div>
      <div class="chips">${d.playedWith.map(n => `<button class="chip-btn ${d.praiseTo === n ? 'on' : ''}" data-act="bmPraiseTo" data-no="${n}" aria-pressed="${d.praiseTo === n}">${esc(label(n))}</button>`).join('')}</div>
      ${d.praiseTo ? `<div class="q-text">어떤 점이 좋았나요? <span class="muted">해당하는 것을 모두 골라요</span></div><div class="chips">${cfg().praiseReasons.map(r => `<button class="chip-btn ${d.praiseReasons.includes(r) ? 'on' : ''}" data-act="bmReason" data-r="${esc(r)}" aria-pressed="${d.praiseReasons.includes(r)}">${esc(r)}</button>`).join('')}</div>` : ''}
    </div>` : ''}
    <button class="btn primary big wide" data-act="bmSubmit" ${bmValid(d) ? '' : 'disabled'}>했어요 표시하기</button>
  </div>`;
};
// 친구를 1명 이상 고르고, 칭찬할 친구를 골랐다면 이유도 골라야 한다.
const bmValid = d => d.playedWith.length > 0 && (!d.praiseTo || d.praiseReasons.length > 0);

ACT.bmFriend = el => {
  const d = S.bm, n = Number(el.dataset.no);
  d.playedWith = d.playedWith.includes(n) ? d.playedWith.filter(x => x !== n) : [...d.playedWith, n];
  if (!d.playedWith.includes(d.praiseTo)) { d.praiseTo = null; d.praiseReasons = []; }
  renderModal();
};
ACT.bmPraiseTo = el => {
  const d = S.bm, n = Number(el.dataset.no);
  if (d.praiseTo === n) { d.praiseTo = null; d.praiseReasons = []; } else d.praiseTo = n; // 다시 누르면 고르기 취소
  renderModal();
};
ACT.bmReason = el => { S.bm.praiseReasons = toggleReason(S.bm.praiseReasons, el.dataset.r); renderModal(); };

ACT.bmSubmit = async () => {
  const d = S.bm;
  if (sending || !d || !bmValid(d)) return;
  const g = game(d.gameId);
  sending = true;
  try {
    const doc = await D.submitReview({
      kind: 'break', gameId: d.gameId, gameName: g ? g.name : '', studentNo: S.me,
      playedWith: [...d.playedWith], self: [], rating: 0, difficulty: 0, comment: '',
      praiseTo: d.praiseTo, praiseReasons: d.praiseTo ? [...d.praiseReasons] : [], praiseReason: d.praiseTo ? d.praiseReasons.join(', ') : '', praiseNote: '',
      pledgeText: S.pledge ? S.pledge.text : '', pledgeKept: 0, cleanup: []
    });
    S.bm = null; S.rec = null;
    openModal({ type: 'done', name: g ? g.name : '', first: doc.isFirst, brk: true });
    confetti();
  } finally { sending = false; }
};

// ───────── 나의 기록 ─────────

ACT.record = async () => {
  S.rec = null;
  go('record');
  try {
    const [mine, praise] = await Promise.all([D.myReviews(S.me), D.praiseFor(S.me)]);
    S.rec = { mine, praise };
  } catch (e) { console.error(e); S.rec = { mine: [], praise: [], error: true }; }
  if (S.view === 'record') render(true);
};
ACT.home = () => go('home');

const faceOf = avg => (avg >= 2.5 ? FACES[0] : avg >= 1.75 ? FACES[1] : FACES[2]);
const stars = n => `<span class="stars-sm" aria-label="별 ${n}개">${[1, 2, 3, 4, 5].map(v => `<i class="${n >= v ? 'on' : ''}">${icon('star', 18)}</i>`).join('')}</span>`;

VIEWS.record = () => {
  const me = S.me, open = openGames(), r = S.rec;
  const tiles = open.map(g => {
    const d = g.done.includes(me), p = g.passed.includes(me);
    return `<div class="st-tile ${d ? 'done' : p ? 'pass' : ''}"><span class="st-mark">${d ? icon('check', 30) : p ? '패스' : ''}</span><span>${esc(g.name)}</span></div>`;
  }).join('');
  // 나의 어울림: 내 점수와 어울린 친구는 나에게만 보인다.
  const a = active(), so = L.socialOf(social(), me, a), pend = L.pendingOf(social(), me, L.todayKey());
  const met = new Map(so.friends.map(f => [f.no, f.n]));
  const socialPanel = `<section class="panel"><h2>나의 어울림 <span class="muted">나만 볼 수 있어요</span></h2>
      <div class="score-row"><div class="score">${L.fmtScore(so.score)}<small>점</small></div>
        <div><div>서로 어울린 친구 <b>${so.friends.length}/${a.length - 1}명</b></div>
          <div class="muted">처음 같이 한 친구는 ${L.FIRST_MEET}점, 같은 친구와 다시 하면 하루에 ${L.AGAIN_MEET}점이에요. 같은 날 같은 게임에서 서로를 골라야 점수가 돼요.</div></div></div>
      <div class="chips">${a.filter(n => n !== me).map(n => met.has(n)
        ? `<span class="who done">${icon('check', 16)}${esc(label(n))} · ${met.get(n)}번</span>` : `<span class="who">${esc(label(n))}</span>`).join('')}</div>
      ${pend.length ? `<p class="muted">오늘 확인을 기다리는 친구: ${pend.map(p => `${esc(label(p.no))}(${esc((game(p.gameId) || {}).name || '')})`).join(', ')}. 친구도 나를 고르면 점수가 돼요.</p>` : ''}
    </section>`;
  let body = '<p class="empty">불러오는 중이에요…</p>';
  if (r) {
    const reasons = {};
    r.praise.forEach(p => L.reasonsOf(p).forEach(k => { reasons[k] = (reasons[k] || 0) + 1; }));
    const qs = cfg().selfQuestions;
    const avgs = qs.map((_, i) => {
      const vals = r.mine.map(x => (x.self || [])[i]).filter(v => v >= 1);
      return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    });
    body = `${r.error ? '<p class="empty">기록을 불러오지 못했어요. 잠시 뒤에 다시 해 볼까요?</p>' : ''}
    <section class="panel"><h2>받은 매너 칭찬 <span class="muted">${r.praise.length}개 · 칭찬해 준 친구 ${new Set(r.praise.map(p => p.studentNo)).size}명</span></h2>
      ${r.praise.length ? `<div class="chips">${Object.entries(reasons).map(([k, v]) => `<span class="who done">${esc(k)} × ${v}</span>`).join('')}</div>
        <ul class="notes">${r.praise.filter(p => p.praiseNote).map(p => `<li><span>${esc(p.praiseNote)}</span><span class="muted">${esc(label(p.studentNo))}</span></li>`).join('')}</ul>`
      : '<p class="empty">아직 받은 칭찬이 없어요. 오늘 친구를 먼저 도와 볼까요?</p>'}</section>
    <section class="panel"><h2>나의 협력 돌아보기</h2>
      ${r.mine.length ? `<ul class="self-list">${qs.map((q, i) => { const f = faceOf(avgs[i]); return avgs[i] ? `<li><span>${esc(q)}</span><span class="self-face">${icon(f[1], 28)}${f[2]}</span></li>` : ''; }).join('')}</ul>`
      : '<p class="empty">리뷰를 쓰면 여기에 모여요.</p>'}</section>
    <section class="panel"><h2>내가 남긴 기록 <span class="muted">${r.mine.length}개</span></h2>
      ${r.mine.length ? `<ul class="rv-list">${r.mine.map(x => x.kind === 'break'
        ? `<li><div><b>${esc(x.gameName || (game(x.gameId) || {}).name || '')}</b> <span class="muted">쉬는 시간 놀이</span></div><div>함께한 친구: ${(x.playedWith || []).map(n => esc(label(n))).join(', ')}</div></li>`
        : `<li><div><b>${esc(x.gameName || (game(x.gameId) || {}).name || '')}</b> ${stars(x.rating)}</div><div>${esc(x.comment)}</div></li>`).join('')}</ul>`
      : '<p class="empty">아직 남긴 기록이 없어요.</p>'}</section>`;
  }
  return `<div class="home">
    <header class="top">
      <button class="btn white" data-act="home">${icon('back')}홈으로</button>
      <div class="brand"><h1>나의 기록</h1></div>
      <span class="grow"></span>
      <div class="me">${esc(label(me))}</div>
    </header>
    <section class="panel"><h2>스탬프판 <span class="muted">${open.filter(g => g.done.includes(me)).length}개 모았어요</span></h2>
      <div class="st-grid">${tiles || '<p class="empty">아직 열린 게임이 없어요.</p>'}</div></section>
    ${socialPanel}
    ${body}
  </div>`;
};
