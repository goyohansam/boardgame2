// 교사 화면: 오늘 현황, 게임 관리, 참여 현황, 리뷰와 칭찬, 설정
import { S, VIEWS, MODALS, ACT, CH, $, esc, icon, render, renderModal, openModal, closeModal, go, toast, fail } from './ui.js';
import * as D from './data.js';
import * as L from './logic.js';
import { cfg, allGames, games, openGames, game, isBreak, students, active, student, label, groupNames, groupOf, social, gauge } from './sel.js';
import { newGame } from './seed.js';
import { enter, logo } from './student.js';

const T = S.t;
const liveReviews = () => (T.reviews || []).filter(r => !r.canceled);

// ───────── 들어가기, 나가기 ─────────

ACT.teacherGate = () => {
  if (sessionStorage.getItem('bg_teacher') === '1') return ACT.enterTeacher();
  openModal({ type: 'gate' });
  setTimeout(() => { const el = $('#gateCode'); if (el) el.focus(); }, 50);
};

MODALS.gate = m => `<div class="sheet narrow" role="dialog" aria-label="선생님 인증">
  <h2>선생님 화면</h2>
  <p class="muted">${esc(m.msg || '인증번호를 입력해 주세요')}</p>
  <input id="gateCode" class="field center" type="password" inputmode="numeric" autocomplete="off" aria-label="인증번호" data-enter="gateOk">
  <div class="row8"><button class="btn white" data-act="closeModal">취소</button><button class="btn primary" data-act="gateOk">확인</button></div>
</div>`;

ACT.gateOk = () => {
  const el = $('#gateCode');
  if (el && el.value.trim() === String(cfg().teacherCode)) {
    sessionStorage.setItem('bg_teacher', '1');
    return ACT.enterTeacher();
  }
  S.modal.msg = '인증번호가 맞지 않아요';
  renderModal();
  const again = $('#gateCode'); if (again) again.focus();
};

async function loadTeacher() {
  try {
    const [reviews, pledges] = await Promise.all([D.allReviews(), D.pledgesOn(L.todayKey())]);
    T.reviews = reviews; T.pledges = pledges;
    // 어울림 기록이 아직 없는데 리뷰가 있으면(기능을 넣기 전 기록) 한 번 만들어 둔다.
    if (!D.state.social && reviews.length) await D.rebuildSocial();
  } catch (e) { fail(e); }
  if (S.view === 'teacher') render();
}

ACT.enterTeacher = () => {
  history.replaceState(null, '', '#teacher');
  go('teacher');
  return loadTeacher();
};
ACT.leaveTeacher = () => {
  history.replaceState(null, '', location.pathname + location.search);
  return S.me ? enter() : go('login');
};
ACT.tReload = () => { T.reviews = null; render(true); return loadTeacher().then(() => toast('새로 불러왔어요')); };
ACT.tTab = el => { T.tab = el.dataset.tab; render(true); };

const TABS = [['today', '오늘 현황'], ['games', '게임 관리'], ['part', '참여 현황'], ['reviews', '리뷰와 칭찬'], ['settings', '설정']];
const TAB = {};

VIEWS.teacher = () => `<div class="teacher">
  <header class="t-top">
    <div class="brand">${logo(44)}<h1>선생님 화면</h1></div>
    <div class="row8"><button class="btn white sm" data-act="tReload">새로고침</button><button class="btn white sm" data-act="leaveTeacher">학생 화면으로</button></div>
  </header>
  ${S.demo ? '<div class="demo-bar">연습 모드예요. 실제 기록에는 들어가지 않아요.</div>' : ''}
  <nav class="tabs" role="tablist">${TABS.map(([k, n]) =>
    `<button role="tab" aria-selected="${T.tab === k}" class="tab ${T.tab === k ? 'on' : ''}" data-act="tTab" data-tab="${k}">${n}</button>`).join('')}</nav>
  <main class="t-body">${TAB[T.tab]()}</main>
</div>`;

const nums = list => list.length ? list.map(n => esc(label(n))).join(', ') : '없음';

// ───────── 오늘 현황 ─────────

TAB.today = () => {
  const a = active(), all = games(), open = openGames();
  const prog = open.filter(g => !g.completedAt);
  const today = L.todayKey();
  const todayReviews = liveReviews().filter(r => r.date === today);
  const pledged = new Set((T.pledges || []).map(p => p.studentNo));
  const notPledged = a.filter(n => !pledged.has(n));
  const passNo = a.includes(T.passNo) ? T.passNo : null;
  const passable = passNo == null ? [] : open.filter(g => !L.counted(g, passNo));
  T.passGames = T.passGames.filter(id => passable.some(g => g.id === id));
  return `
  <section class="panel"><h2>진행</h2>
    <p class="sum"><b>${all.length}개 중 ${open.filter(g => g.completedAt).length}개</b> 전원 완료 · 열린 게임 ${open.length}개 · 동시 진행 ${cfg().concurrentCount}개${cfg().autoOpen ? '' : ' · 자동 열림 꺼짐'}</p>
    <p class="sum">우리 반 어울림 <b>${gauge().pct}%</b> · 서로 어울린 짝 ${gauge().met}/${gauge().total}</p>
    <table class="tbl"><thead><tr><th>진행 중인 게임</th><th>한 학생</th><th>아직 안 한 학생</th></tr></thead><tbody>
    ${prog.map(g => `<tr><td><b>${esc(g.name)}</b></td><td>${L.countIn(g, a)}/${a.length}</td><td>${nums(a.filter(n => !L.counted(g, n)))}</td></tr>`).join('') || '<tr><td colspan="3">진행 중인 게임이 없어요.</td></tr>'}
    </tbody></table>
  </section>
  <section class="panel"><h2>오늘 (${today})</h2>
    <p class="sum">약속 확인 <b>${T.pledges ? `${a.length - notPledged.length}/${a.length}명` : '불러오는 중'}</b>${T.pledges && notPledged.length ? ` · 아직: ${nums(notPledged)}` : ''}</p>
    <p class="sum">오늘 들어온 리뷰와 놀이 표시 <b>${T.reviews ? `${todayReviews.length}건` : '불러오는 중'}</b></p>
  </section>
  <section class="panel"><h2>결석 패스 빠른 입력</h2>
    <p class="muted">결석한 학생을 고르고, 그 시간에 모둠이 한 게임을 눌러 주세요. 그 게임을 한 것으로 칩니다.</p>
    <div class="form-row">
      <label>학생 <select class="field sm" data-ch="passNo"><option value="">고르기</option>${a.map(n => `<option value="${n}" ${passNo === n ? 'selected' : ''}>${esc(label(n))}</option>`).join('')}</select></label>
    </div>
    ${passNo == null ? '' : `<div class="chips">${passable.map(g =>
      `<button class="chip-btn ${T.passGames.includes(g.id) ? 'on' : ''}" data-act="passPick" data-id="${g.id}" aria-pressed="${T.passGames.includes(g.id)}">${esc(g.name)}</button>`).join('') || '<span class="muted">열린 게임을 모두 했거나 패스한 학생이에요.</span>'}</div>
    <button class="btn primary" data-act="passGive" ${T.passGames.length ? '' : 'disabled'}>${esc(label(passNo))}에게 패스 주기</button>`}
  </section>`;
};

CH.passNo = el => { T.passNo = el.value ? Number(el.value) : null; T.passGames = []; render(true); };
ACT.passPick = el => {
  const id = el.dataset.id;
  T.passGames = T.passGames.includes(id) ? T.passGames.filter(x => x !== id) : [...T.passGames, id];
  render(true);
};
ACT.passGive = async () => {
  if (T.passNo == null || !T.passGames.length) return;
  const n = T.passGames.length;
  await D.setPass(T.passGames, T.passNo, true);
  toast(`${label(T.passNo)}에게 ${n}개 게임 패스를 줬어요`);
  T.passGames = [];
  render(true);
};

// ───────── 게임 관리 ─────────

const urlState = item => {
  const media = L.mediaOf(item.youtubeUrl);
  if (!media) return '<span class="muted">없음</span>';
  if (media.type === 'link') return `<a class="btn white xs" href="${esc(media.href)}" target="_blank" rel="noopener">링크 열기</a>`;
  return `<button class="btn white xs" data-act="vPreview" data-url="${esc(item.youtubeUrl)}" data-name="${esc(item.name)}">미리보기</button>`;
};
const toggle = (on, act, id, text) =>
  `<button class="switch ${on ? 'on' : ''}" data-act="${act}" data-id="${id}" role="switch" aria-checked="${on}" aria-label="${esc(text)}"><i></i></button>`;

TAB.games = () => {
  const a = active(), list = allGames(), c = cfg();
  return `
  <section class="panel"><h2>잠금과 열림</h2>
    <div class="form-row">
      <span>동시 진행 개수</span>
      <div class="stepper"><button class="btn white" data-act="kStep" data-d="-1" aria-label="하나 줄이기">−</button><b>${c.concurrentCount}</b><button class="btn white" data-act="kStep" data-d="1" aria-label="하나 늘리기">+</button></div>
      <span class="gap"></span>
      <span>자동 열림</span>${toggle(c.autoOpen, 'autoToggle', '', '자동 열림')}
    </div>
    <p class="muted">'전체 게임'을 켠 게임(스트림스처럼 반 전체가 함께 하는 게임)은 리뷰에서 '누구랑 했나요'와 '매너마스터 칭찬'을 묻지 않고, 어울림 점수와 매너 칭찬 기록에서 빠져요.</p>
    <p class="muted">보상 조건을 적은 게임은 우리 반 어울림(지금 ${gauge().pct}%)이 그 값에 닿아야 자동으로 열려요. '지금 열기'는 조건과 상관없이 열어요.</p>
    <p class="muted">아직 전원이 끝내지 않은 열린 게임과 놀이가 이 개수가 되도록 순서대로 엽니다. 쉬는 시간 놀이도 함께 세므로, 열린 놀이를 모두가 표시해야 다음 놀이나 게임이 열려요. 한 번 열린 것은 다시 잠기지 않고 쌓입니다. 개수를 올리면 바로 더 열려요.</p>
  </section>
  <section class="panel"><h2>게임과 놀이 <span class="muted">보드게임 ${games().filter(g => !isBreak(g)).length}종 · 쉬는 시간 놀이 ${games().filter(isBreak).length}종</span></h2>
    <div class="scroll"><table class="tbl games"><thead><tr><th>순서</th><th>종류</th><th>묶음</th><th>이름</th><th>상태</th><th>참여</th><th>보상 조건<br>(어울림 %)</th><th>전체 게임</th><th>설명 영상(유튜브) 또는 링크 주소</th><th>학생에게 공개</th><th></th><th>열기·잠그기</th><th>숨기기</th><th>삭제</th></tr></thead><tbody>
    ${list.map((g, i) => `<tr class="${g.hidden ? 'off' : ''}">
      <td class="nowrap">${i + 1} <button class="btn white xs" data-act="gMove" data-id="${g.id}" data-d="-1" aria-label="위로" ${i === 0 ? 'disabled' : ''}>${icon('up', 16)}</button><button class="btn white xs" data-act="gMove" data-id="${g.id}" data-d="1" aria-label="아래로" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down', 16)}</button></td>
      <td><select class="field sm grp" data-ch="gKind" data-id="${g.id}" aria-label="${esc(g.name)} 종류"><option value="board" ${isBreak(g) ? '' : 'selected'}>보드게임</option><option value="break" ${isBreak(g) ? 'selected' : ''}>쉬는 시간</option></select></td>
      <td><select class="field sm grp" data-ch="gGroup" data-id="${g.id}" aria-label="${esc(g.name)} 묶음">${groupOptions(groupOf(g))}</select></td>
      <td><input class="field sm" value="${esc(g.name)}" data-ch="gName" data-id="${g.id}" aria-label="게임 이름"></td>
      <td class="nowrap">${g.hidden ? '숨김' : g.status === 'open' ? (g.completedAt ? '<span class="tagp done">전원 완료</span>' : '<span class="tagp open">열림</span>') : `<span class="tagp">잠김${g.held ? '(직접)' : ''}</span>`}</td>
      <td class="nowrap">${g.status === 'open' ? `${L.countIn(g, a)}/${a.length}` : ''}</td>
      <td><input class="field sm need" type="number" min="0" max="100" step="5" value="${g.need > 0 ? g.need : ''}" placeholder="없음" data-ch="gNeed" data-id="${g.id}" aria-label="${esc(g.name)} 보상 조건"></td>
      <td>${isBreak(g) ? '' : toggle(L.isWhole(g), 'gWhole', g.id, `${g.name} 전체 게임`)}</td>
      <td><input class="field sm url" value="${esc(g.youtubeUrl)}" data-ch="gUrl" data-id="${g.id}" placeholder="https://youtu.be/…" aria-label="${esc(g.name)} 영상 주소"></td>
      <td>${toggle(g.videoVisible, 'gVis', g.id, '영상 공개')}</td>
      <td>${urlState(g)}</td>
      <td>${g.hidden ? '' : g.status === 'open' ? `<button class="btn white xs" data-act="gLock" data-id="${g.id}">잠그기</button>` : `<button class="btn primary xs" data-act="gOpen" data-id="${g.id}">지금 열기</button>`}</td>
      <td><button class="btn white xs" data-act="gHide" data-id="${g.id}">${g.hidden ? '다시 보이기' : '숨기기'}</button></td>
      <td><button class="btn white xs del" data-act="gDelAsk" data-id="${g.id}" aria-label="${esc(g.name)} 삭제">삭제</button></td>
    </tr>`).join('')}
    </tbody></table></div>
    <div class="form-row"><input id="gNew" class="field sm" placeholder="새 게임이나 놀이 이름" data-enter="gAdd" aria-label="새 게임이나 놀이 이름">
      <select id="gNewKind" class="field sm grp" aria-label="종류"><option value="board">보드게임</option><option value="break">쉬는 시간 놀이</option></select>
      <button class="btn primary sm" data-act="gAdd">추가</button></div>
  </section>`;
};

const byId = (list, id) => list.find(x => x.id === id);
// 묶음 고르기 칸. 목록에 없는 이름이 저장되어 있으면 그 이름도 보여 주어 잃지 않게 한다.
function groupOptions(cur) {
  const names = groupNames();
  return `<option value="">없음</option>`
    + names.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')
    + (cur && !names.includes(cur) ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : '');
}
CH.gGroup = el => D.updateGames(g => { byId(g.list, el.dataset.id).group = el.value; });
CH.gNeed = el => {
  const v = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0)));
  return D.updateGames(g => { byId(g.list, el.dataset.id).need = v; }).then(() => toast(v ? `어울림 ${v}%에 열리도록 했어요` : '보상 조건을 없앴어요'));
};
CH.gKind = el => D.updateGames(g => { byId(g.list, el.dataset.id).kind = el.value === 'break' ? 'break' : 'board'; });
// 주소 입력을 확인한다. 비우면 없음. 유튜브 주소(화면 안에서 재생)나 일반 링크(새 창)만 받는다.
function checkUrl(el, old) {
  const v = el.value.trim();
  if (v && !L.mediaOf(v)) { toast('유튜브 주소나 https://로 시작하는 링크를 넣어 주세요'); el.value = old || ''; return null; }
  return v;
}

ACT.kStep = el => D.updateConfig(c => {
  c.concurrentCount = Math.min(Math.max(1, games().length), Math.max(1, (Number(c.concurrentCount) || 1) + Number(el.dataset.d)));
});
ACT.autoToggle = () => D.updateConfig(c => { c.autoOpen = !c.autoOpen; });

CH.gName = el => { const v = el.value.trim(); if (!v) return render(true); return D.updateGames(g => { byId(g.list, el.dataset.id).name = v; }); };
CH.gUrl = el => {
  const v = checkUrl(el, (game(el.dataset.id) || {}).youtubeUrl);
  if (v == null) return;
  return D.updateGames(g => { byId(g.list, el.dataset.id).youtubeUrl = v; }).then(() => toast(v ? '주소를 저장했어요' : '주소를 비웠어요'));
};
ACT.gWhole = el => D.updateGames(g => { const x = byId(g.list, el.dataset.id); x.whole = !L.isWhole(x); })
  .then(() => D.rebuildSocial()); // 전체 게임 여부가 바뀌면 어울림도 다시 계산한다
ACT.gVis = el => D.updateGames(g => { const x = byId(g.list, el.dataset.id); x.videoVisible = !x.videoVisible; });
ACT.gMove = el => D.updateGames(g => {
  const i = g.list.findIndex(x => x.id === el.dataset.id), j = i + Number(el.dataset.d);
  if (i < 0 || j < 0 || j >= g.list.length) return;
  [g.list[i], g.list[j]] = [g.list[j], g.list[i]];
});
ACT.gOpen = el => D.updateGames(g => {
  const x = byId(g.list, el.dataset.id);
  x.status = 'open'; x.held = false; x.openedAt = Date.now();
});
ACT.gLock = el => D.updateGames(g => {
  const x = byId(g.list, el.dataset.id);
  x.status = 'locked'; x.held = true; x.completedAt = null; // 리뷰 기록(done, passed)은 그대로 둔다
});
ACT.gHide = el => D.updateGames(g => { const x = byId(g.list, el.dataset.id); x.hidden = !x.hidden; });
ACT.gAdd = () => {
  const el = $('#gNew'), name = el ? el.value.trim() : '';
  if (!name) return toast('이름을 적어 주세요');
  const brk = ($('#gNewKind') || {}).value === 'break';
  el.value = '';
  return D.updateGames(g => {
    g.list.push(newGame((brk ? 'b' : 'g') + Date.now().toString(36), name, g.list.length, brk ? '쉬는시간' : '', false, brk ? 'break' : 'board'));
  }).then(() => toast(brk ? '놀이를 추가했어요' : '게임을 추가했어요'));
};

ACT.vPreview = el => openModal({ type: 'preview', url: el.dataset.url, name: el.dataset.name });
MODALS.preview = m => {
  const id = L.parseYouTube(m.url);
  return `<div class="sheet" role="dialog" aria-label="영상 미리보기">
    <header class="sheet-head"><h2>${esc(m.name)} 영상 미리보기</h2><button class="btn white sm" data-act="closeModal">닫기</button></header>
    ${id ? `<div class="video"><iframe src="${L.embedUrl(id)}" title="${esc(m.name)} 영상" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : '<div class="video-empty">유튜브 주소가 아니에요</div>'}
  </div>`;
};

// ───────── 참여 현황 ─────────

TAB.part = () => {
  const a = active(), open = openGames();
  const rows = a.filter(n => !T.onlyTodo || open.some(g => !L.counted(g, n)));
  return `<section class="panel"><h2>참여 현황</h2>
    <div class="form-row"><span class="muted">빈칸을 누르면 결석 패스, 패스를 다시 누르면 취소, 체크를 누르면 리뷰 내용이 열려요.</span><span class="gap"></span>
      <button class="chip-btn ${T.onlyTodo ? 'on' : ''}" data-act="onlyTodo" aria-pressed="${T.onlyTodo}">아직 안 한 학생만</button></div>
    <div class="scroll"><table class="tbl part"><thead><tr><th>학생</th>${open.map(g => `<th>${esc(g.name)}</th>`).join('')}<th>완료</th></tr></thead><tbody>
    ${rows.map(n => `<tr><th scope="row">${esc(label(n))}</th>${open.map(g => {
      const d = g.done.includes(n), p = g.passed.includes(n);
      return `<td><button class="cell ${d ? 'done' : p ? 'pass' : ''}" data-act="cell" data-g="${g.id}" data-no="${n}" aria-label="${esc(label(n))} ${esc(g.name)} ${d ? '리뷰 보기' : p ? '패스 취소' : '결석 패스 주기'}">${d ? icon('check', 20) : p ? '패스' : ''}</button></td>`;
    }).join('')}<td>${open.filter(g => L.counted(g, n)).length}/${open.length}</td></tr>`).join('') || `<tr><td colspan="${open.length + 2}">해당하는 학생이 없어요.</td></tr>`}
    </tbody><tfoot><tr><th scope="row">한 학생 수</th>${open.map(g => `<td>${L.countIn(g, a)}/${a.length}</td>`).join('')}<td></td></tr></tfoot></table></div>
  </section>`;
};

ACT.onlyTodo = () => { T.onlyTodo = !T.onlyTodo; render(true); };
ACT.cell = async el => {
  const g = game(el.dataset.g), no = Number(el.dataset.no);
  if (!g) return;
  if (g.done.includes(no)) {
    const id = `${g.id}_${no}`;
    const review = (T.reviews || []).find(r => r.id === id && !r.canceled) || await D.getReview(id);
    return openModal({ type: 'tReview', review });
  }
  const on = !g.passed.includes(no);
  await D.setPass([g.id], no, on);
  toast(on ? `${label(no)} · ${g.name} 패스를 줬어요` : `${label(no)} · ${g.name} 패스를 취소했어요`);
};

MODALS.tReview = m => {
  const r = m.review;
  if (!r) return `<div class="sheet narrow" role="dialog"><h2>리뷰를 찾을 수 없어요</h2><button class="btn primary wide" data-act="closeModal">확인</button></div>`;
  const qs = cfg().selfQuestions, lv = ['', '아쉬워요', '보통이에요', '잘했어요'], df = ['', '쉬워요', '딱 좋아요', '어려워요'];
  if (r.kind === 'break') {
    return `<div class="sheet" role="dialog" aria-label="놀이 표시 내용">
    <header class="sheet-head"><h2>${esc(label(r.studentNo))} · ${esc(r.gameName)}</h2><button class="btn white sm" data-act="closeModal">닫기</button></header>
    <dl class="dl">
      <dt>종류</dt><dd>쉬는 시간 놀이 표시</dd>
      <dt>표시한 날</dt><dd>${esc(r.date)}${r.isFirst ? '' : ' (또 했어요)'}</dd>
      <dt>함께한 친구</dt><dd>${nums(r.playedWith || [])}</dd>
      <dt>매너 칭찬</dt><dd>${r.praiseTo ? `${esc(label(r.praiseTo))} · ${esc(L.reasonsOf(r).join(', '))}` : '-'}</dd>
    </dl>
    <div class="row8 between"><span class="muted">취소하면 이 학생의 참여 체크도 풀려요.</span><button class="btn danger" data-act="rvCancel">이 표시 취소</button></div>
  </div>`;
  }
  return `<div class="sheet" role="dialog" aria-label="리뷰 내용">
    <header class="sheet-head"><h2>${esc(label(r.studentNo))} · ${esc(r.gameName)}</h2><button class="btn white sm" data-act="closeModal">닫기</button></header>
    <dl class="dl">
      <dt>쓴 날</dt><dd>${esc(r.date)}${r.isFirst ? '' : ' (추가 리뷰)'}</dd>
      <dt>함께한 친구</dt><dd>${nums(r.playedWith || [])}</dd>
      <dt>자기평가</dt><dd>${(r.self || []).map((v, i) => `${esc(qs[i] || `문항 ${i + 1}`)}: <b>${lv[v] || '-'}</b>`).join('<br>')}</dd>
      <dt>게임 평가</dt><dd>별 ${r.rating}개 · ${df[r.difficulty] || '-'}<br>${esc(r.comment)}</dd>
      <dt>매너 칭찬</dt><dd>${r.praiseTo ? `${esc(label(r.praiseTo))} · ${esc(L.reasonsOf(r).join(', '))}` : (r.whole ? '전체 게임이라 묻지 않았어요' : '-')}${r.praiseNote ? `<br>${esc(r.praiseNote)}` : ''}</dd>
      <dt>약속</dt><dd>${r.pledgeText ? `${esc(r.pledgeText)} → <b>${lv[r.pledgeKept] || '-'}</b>` : '-'}</dd>
    </dl>
    <div class="row8 between"><span class="muted">취소하면 이 학생의 참여 체크도 풀려요.</span><button class="btn danger" data-act="rvCancel">이 리뷰 취소</button></div>
  </div>`;
};
ACT.rvCancel = async () => {
  const r = S.modal && S.modal.review;
  if (!r) return;
  await D.cancelReview(r);
  await D.rebuildSocial(); // 취소한 기록을 어울림 점수에서도 뺀다
  closeModal();
  toast('리뷰를 취소했어요');
  return loadTeacher();
};

// ───────── 리뷰와 칭찬 ─────────

const avg = arr => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
const fix = n => (n ? n.toFixed(1) : '-');

TAB.reviews = () => {
  if (!T.reviews) return '<section class="panel"><p class="empty">불러오는 중이에요…</p></section>';
  const a = active(), rv = liveReviews(), c = cfg(), qs = c.selfQuestions;
  const starsSet = new Set(c.weeklyStars || []), mannerSet = new Set(c.weeklyManners || []);
  const so = social(), gz = gauge();
  const skip = D.wholeIds(); // 전체 게임에서 한 칭찬은 세지 않는다
  const praised = T.reviews.filter(r => !r.canceled && r.praiseTo && !skip.includes(r.gameId));
  const gameRows = games().map(g => {
    const list = rv.filter(r => r.gameId === g.id);
    if (!list.length) return '';
    if (isBreak(g)) {
      return `<details class="acc"><summary><b>${esc(g.name)}</b><span>쉬는 시간 놀이 · 표시 ${list.length}건</span></summary>
      <ul class="rv-list">${list.map(r => `<li><span class="muted">${esc(label(r.studentNo))}</span> 함께한 친구: ${nums(r.playedWith || [])}</li>`).join('')}</ul></details>`;
    }
    const diff = [1, 2, 3].map(v => list.filter(r => r.difficulty === v).length);
    return `<details class="acc"><summary><b>${esc(g.name)}</b><span>리뷰 ${list.length}건 · 별점 ${fix(avg(list.map(r => r.rating)))} · 쉬워요 ${diff[0]} / 딱 좋아요 ${diff[1]} / 어려워요 ${diff[2]}</span></summary>
      <ul class="rv-list">${list.map(r => `<li><span class="muted">${esc(label(r.studentNo))}</span> ${esc(r.comment)}</li>`).join('')}</ul></details>`;
  }).join('');
  return `
  <section class="panel"><h2>이번 주 협력마스터</h2>
    <p class="muted">여러 친구와 잘 어울리며 협력한 학생을 골라 주세요(아래 어울림 표 참고). 누른 학생이 학생 홈 진행판 옆에 표시되고, 다시 누르면 풀려요.</p>
    <div class="chips">${a.map(n => `<button class="chip-btn ${starsSet.has(n) ? 'on' : ''}" data-act="starToggle" data-no="${n}" aria-pressed="${starsSet.has(n)}">${esc(label(n))}</button>`).join('')}</div>
  </section>
  <section class="panel"><h2>이번 주 매너마스터</h2>
    <p class="muted">매너 칭찬을 여러 친구에게 받은 학생을 골라 주세요(아래 매너 칭찬 표 참고). 누른 학생이 학생 홈 진행판 옆에 표시되고, 다시 누르면 풀려요.</p>
    <div class="chips">${a.map(n => `<button class="chip-btn ${mannerSet.has(n) ? 'on' : ''}" data-act="mannerToggle" data-no="${n}" aria-pressed="${mannerSet.has(n)}">${esc(label(n))}</button>`).join('')}</div>
  </section>
  <section class="panel"><h2>어울림 <span class="muted">학생에게는 자기 점수만 보여요</span></h2>
    <p class="sum">우리 반 어울림 <b>${gz.pct}%</b> · 서로 어울린 짝 ${gz.met}/${gz.total}</p>
    <div class="scroll"><table class="tbl"><thead><tr><th>학생</th><th>어울림 점수</th><th>서로 어울린 친구</th><th>아직 같이 안 한 친구(번호)</th></tr></thead><tbody>
    ${a.map(n => {
      const x = L.socialOf(so, n, a), met = new Set(x.friends.map(f => f.no));
      return `<tr><th scope="row">${esc(label(n))}</th><td>${L.fmtScore(x.score)}</td><td>${x.friends.length}/${a.length - 1}명</td><td>${a.filter(m => m !== n && !met.has(m)).join(', ')}</td></tr>`;
    }).join('')}
    </tbody></table></div>
    <div class="form-row"><button class="btn white sm" data-act="socialRebuild">어울림 다시 계산</button><span class="muted">같은 날 같은 게임에서 서로를 고른 경우만 셉니다. 점수가 이상해 보이면 전체 기록으로 다시 계산해요.</span></div>
  </section>
  <section class="panel"><h2>매너 칭찬 현황</h2>
    <div class="scroll"><table class="tbl"><thead><tr><th>학생</th><th>받은 칭찬</th><th>칭찬해 준 친구</th><th>이유</th><th>한마디 (누르면 숨김·다시 보이기)</th></tr></thead><tbody>
    ${a.map(n => {
      const got = praised.filter(r => r.praiseTo === n);
      const shown = got.filter(r => !r.praiseHidden);
      const reasons = {};
      shown.forEach(r => L.reasonsOf(r).forEach(k => { reasons[k] = (reasons[k] || 0) + 1; }));
      return `<tr><th scope="row">${esc(label(n))}</th><td>${shown.length}</td><td>${new Set(shown.map(r => r.studentNo)).size}명</td><td>${Object.entries(reasons).map(([k, v]) => `${esc(k)} ${v}`).join('<br>')}</td>
        <td>${got.filter(r => r.praiseNote).map(r => `<button class="note ${r.praiseHidden ? 'off' : ''}" data-act="praiseHide" data-id="${esc(r.id)}">${esc(r.praiseNote)} <span class="muted">(${esc(label(r.studentNo))}${r.praiseHidden ? ', 숨김' : ''})</span></button>`).join('')}</td></tr>`;
    }).join('')}
    </tbody></table></div>
  </section>
  <section class="panel"><h2>게임별 평가와 놀이 표시</h2>${gameRows || '<p class="empty">아직 리뷰가 없어요.</p>'}</section>
  <section class="panel"><h2>학생별 자기평가 <span class="muted">3점 만점 평균</span></h2>
    <div class="scroll"><table class="tbl"><thead><tr><th>학생</th><th>리뷰 수</th>${qs.map((q, i) => `<th title="${esc(q)}">문항 ${i + 1}</th>`).join('')}<th>약속 지킴</th></tr></thead><tbody>
    ${a.map(n => {
      const list = rv.filter(r => r.studentNo === n && r.kind !== 'break');
      return `<tr><th scope="row">${esc(label(n))}</th><td>${list.length}</td>${qs.map((_, i) => `<td>${fix(avg(list.map(r => (r.self || [])[i]).filter(v => v >= 1)))}</td>`).join('')}<td>${fix(avg(list.map(r => r.pledgeKept).filter(v => v >= 1)))}</td></tr>`;
    }).join('')}
    </tbody></table></div>
    <ol class="muted">${qs.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
  </section>
  <section class="panel"><h2>내려받기</h2><button class="btn white" data-act="csv">전체 리뷰 CSV 내려받기</button></section>`;
};

ACT.starToggle = el => D.updateConfig(c => {
  const n = Number(el.dataset.no), cur = c.weeklyStars || [];
  c.weeklyStars = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
});
ACT.mannerToggle = el => D.updateConfig(c => {
  const n = Number(el.dataset.no), cur = c.weeklyManners || [];
  c.weeklyManners = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
});
ACT.socialRebuild = async () => { await D.rebuildSocial(); toast('어울림을 다시 계산했어요'); };
ACT.praiseHide = async el => {
  const r = (T.reviews || []).find(x => x.id === el.dataset.id);
  if (!r) return;
  await D.setPraiseHidden(r, !r.praiseHidden);
  r.praiseHidden = !r.praiseHidden;
  render(true);
};

ACT.csv = () => {
  const qs = cfg().selfQuestions;
  const head = ['날짜', '게임', '종류', '번호', '이름', '첫 리뷰', '취소됨', '함께한 친구', ...qs.map((_, i) => `자기평가${i + 1}`), '별점', '난이도', '한 줄 평', '칭찬 대상', '칭찬 이유', '한마디', '고른 약속', '약속 지킴'];
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = (T.reviews || []).map(r => [
    r.date, r.gameName, r.kind === 'break' ? '쉬는 시간 놀이' : '보드게임', r.studentNo, (student(r.studentNo) || {}).name || '', r.isFirst ? 'O' : '', r.canceled ? 'O' : '',
    (r.playedWith || []).join(' '), ...qs.map((_, i) => (r.self || [])[i] || ''), r.rating, r.difficulty, r.comment,
    r.praiseTo || '', L.reasonsOf(r).join(' / '), r.praiseNote, r.pledgeText, r.pledgeKept || ''
  ].map(cell).join(','));
  const blob = new Blob(['﻿' + [head.map(cell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `보드게임_리뷰_${L.todayKey()}.csv`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

// ───────── 설정 ─────────

const LINES = [
  ['pledgesMind', '약속 문구 · 마음가짐'], ['pledgesCare', '약속 문구 · 관리 방법'],
  ['selfQuestions', '협력과 소통 자기평가 문항'], ['praiseReasons', '매너 칭찬 이유'], ['cleanupChecks', '정리 확인 항목'],
  ['groups', '게임 묶음 이름 (게임 관리에서 고르는 항목)']
];

TAB.settings = () => {
  const c = cfg();
  const lines = k => (k === 'groups' ? groupNames() : c[k]);
  return `
  <section class="panel"><h2>명단과 핀번호</h2>
    <p class="muted">이름은 넣지 않아도 돼요. 핀번호는 숫자 4자리이고 처음에는 모두 0000이에요. '제외'는 전학이나 긴 결석일 때 쓰며, 모든 게임의 완료 판정에서 빠져요.</p>
    <div class="scroll"><table class="tbl roster"><thead><tr><th>번호</th><th>이름</th><th>핀번호</th><th>제외</th></tr></thead><tbody>
    ${students().map(s => `<tr class="${s.excluded ? 'off' : ''}"><th scope="row">${s.no}</th>
      <td><input class="field sm" value="${esc(s.name)}" maxlength="10" data-ch="sName" data-no="${s.no}" aria-label="${s.no}번 이름"></td>
      <td><input class="field sm pin" value="${esc(s.pin)}" maxlength="4" inputmode="numeric" data-ch="sPin" data-no="${s.no}" aria-label="${s.no}번 핀번호"></td>
      <td>${toggle(s.excluded, 'sEx', s.no, `${s.no}번 제외`)}</td></tr>`).join('')}
    </tbody></table></div>
  </section>
  <section class="panel"><h2>문구와 문항</h2>
    <p class="muted">한 줄에 하나씩 적어 주세요. 칸 밖을 누르면 저장돼요. 묶음 이름을 바꿔도 이미 고른 게임은 예전 이름으로 남으니, 게임 관리에서 다시 골라 주세요.</p>
    <div class="grid2">${LINES.map(([k, t]) => `<label class="lines">${t}<textarea class="field sm" rows="${Math.max(4, lines(k).length + 1)}" data-ch="cfgLines" data-key="${k}">${esc(lines(k).join('\n'))}</textarea></label>`).join('')}</div>
  </section>
  <section class="panel"><h2>앱 이름과 인증번호</h2>
    <div class="form-row"><label>앱 이름 <input class="field sm" value="${esc(c.appName)}" maxlength="20" data-ch="cfgName"></label>
      <label>선생님 인증번호 <input class="field sm pin" value="${esc(c.teacherCode)}" maxlength="12" data-ch="cfgCode"></label></div>
  </section>
  <section class="panel"><h2>게임 순서</h2>
    <p class="muted">보드게임과 쉬는 시간 놀이를 기본 운영 계획 순서로 맞춰요(쉬는 시간 놀이가 맨 앞). 이름이 같은 게임은 영상 주소, 리뷰 기록, 열림 상태를 그대로 두고 순서만 바뀌어요. 계획에 없는 게임은 아직 열지 않았을 때만 숨김으로 바뀌어요.</p>
    <button class="btn white" data-act="orderAsk">기본 순서로 맞추기</button>
  </section>
  <section class="panel"><h2>초기화</h2>
    <p class="muted">리뷰, 약속 기록, 진행 상태를 모두 지워요. 게임 목록, 영상 주소, 명단, 문구는 남아요.</p>
    <button class="btn danger" data-act="resetAsk">진행 상태 초기화</button>
  </section>`;
};

const stu = (list, no) => list.find(s => s.no === Number(no));
CH.sName = el => D.updateStudents(list => { stu(list, el.dataset.no).name = el.value.trim(); });
CH.sPin = el => {
  const v = el.value.trim();
  if (!/^\d{4}$/.test(v)) { toast('핀번호는 숫자 4자리로 적어 주세요'); el.value = (student(Number(el.dataset.no)) || {}).pin || ''; return; }
  return D.updateStudents(list => { stu(list, el.dataset.no).pin = v; }).then(() => toast('핀번호를 저장했어요'));
};
ACT.sEx = el => D.updateStudents(list => { const s = stu(list, el.dataset.id); s.excluded = !s.excluded; });
CH.cfgLines = el => {
  const lines = el.value.split('\n').map(x => x.trim()).filter(Boolean);
  if (!lines.length) { toast('한 줄 이상 적어 주세요'); return render(true); }
  return D.updateConfig(c => { c[el.dataset.key] = lines; }).then(() => toast('저장했어요'));
};
CH.cfgName = el => { const v = el.value.trim(); if (!v) return render(true); return D.updateConfig(c => { c.appName = v; }); };
CH.cfgCode = el => {
  const v = el.value.trim();
  if (!v) { toast('인증번호를 비울 수 없어요'); return render(true); }
  return D.updateConfig(c => { c.teacherCode = v; }).then(() => toast('인증번호를 바꿨어요'));
};

// 게임·놀이 삭제: 잘못 넣었거나 중복으로 넣은 것을 목록에서 지운다. 확인 창을 거친다.
ACT.gDelAsk = el => openModal({ type: 'gDel', id: el.dataset.id });
MODALS.gDel = m => {
  const g = byId(allGames(), m.id);
  if (!g) return '';
  const n = new Set([...g.done, ...g.passed]).size;
  const twins = allGames().filter(x => x.id !== g.id && x.name.replace(/\s/g, '') === g.name.replace(/\s/g, '')).length;
  return `<div class="sheet narrow" role="dialog" aria-label="삭제 확인">
  <h2>'${esc(g.name)}'${isBreak(g) ? ' 놀이' : ' 게임'}를 삭제할까요?</h2>
  <p class="muted">목록에서 완전히 지워지고 되돌릴 수 없어요.${twins ? ` 같은 이름이 목록에 ${twins}개 더 있어요.` : ''}</p>
  ${n ? `<p class="warn"><b>${n}명</b>의 참여 기록(스탬프·패스)이 있어요. 삭제하면 참여 체크가 함께 사라져요. 써 둔 리뷰는 학생의 '나의 기록'과 CSV에 남아요. 잠깐 빼 두려는 것이라면 '숨기기'를 써 주세요.</p>` : ''}
  <div class="row8"><button class="btn white" data-act="closeModal">취소</button><button class="btn danger" data-act="gDelGo" data-id="${g.id}">삭제</button></div>
</div>`;
};
ACT.gDelGo = async el => {
  const id = el.dataset.id, g = byId(allGames(), id);
  closeModal();
  if (!g) return;
  await D.updateGames(gm => { gm.list = gm.list.filter(x => x.id !== id); });
  toast(`'${g.name}' 삭제했어요`);
};

ACT.orderAsk = () => openModal({ type: 'orderConfirm' });
MODALS.orderConfirm = () => `<div class="sheet narrow" role="dialog" aria-label="게임 순서 맞추기">
  <h2>기본 순서로 맞출까요?</h2>
  <p class="muted">리뷰와 진행 기록은 지워지지 않아요. 게임 순서와 묶음, 쉬는 시간 놀이 목록이 바뀌어요.</p>
  <div class="row8"><button class="btn white" data-act="closeModal">취소</button><button class="btn primary" data-act="orderGo">맞추기</button></div>
</div>`;
ACT.orderGo = async () => {
  closeModal();
  await D.applyDefaultGames();
  toast('게임 순서를 기본 순서로 맞췄어요');
};

ACT.resetAsk = () => openModal({ type: 'confirm', step: 1 });
MODALS.confirm = m => `<div class="sheet narrow" role="dialog" aria-label="초기화 확인">
  <h2>${m.step === 1 ? '진행 상태를 초기화할까요?' : '정말 지울까요? 되돌릴 수 없어요'}</h2>
  <p class="muted">모든 리뷰와 약속 기록, 게임 진행 상태가 지워져요.</p>
  <div class="row8"><button class="btn white" data-act="closeModal">취소</button><button class="btn danger" data-act="resetGo">${m.step === 1 ? '초기화' : '모두 지우기'}</button></div>
</div>`;
ACT.resetGo = async () => {
  if (S.modal.step === 1) { S.modal.step = 2; return renderModal(); }
  closeModal();
  await D.resetProgress();
  toast('초기화했어요');
  return loadTeacher();
};
