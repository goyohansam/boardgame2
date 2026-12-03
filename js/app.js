// 시작점: 저장소 연결, 이벤트 연결, 데이터가 바뀔 때 화면 다시 그리기
import { S, ACT, IN, CH, $, icon, render, renderModal, closeModal, go, toast, confetti, fail } from './ui.js';
import * as D from './data.js';
import { openGames, game, student } from './sel.js';
import { loadSession, enter } from './student.js';
import './teacher.js';

ACT.closeModal = () => closeModal();
ACT.backdrop = () => { if (S.modal && !S.modal.sticky) closeModal(); };
ACT.reload = () => location.reload();
ACT.ext = () => {}; // 바깥 링크: 카드 눌림(게임 상세 열기)으로 번지지 않게만 한다

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  // 화면 안에서 처리하는 링크(#…)만 이동을 막는다. 바깥 링크는 그대로 새 창으로 열린다.
  if (el.tagName === 'A' && (el.getAttribute('href') || '').startsWith('#')) e.preventDefault();
  const fn = ACT[el.dataset.act];
  if (fn) Promise.resolve().then(() => fn(el, e)).catch(fail);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-in]');
  if (el && IN[el.dataset.in]) IN[el.dataset.in](el);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-ch]');
  if (el && CH[el.dataset.ch]) Promise.resolve().then(() => CH[el.dataset.ch](el)).catch(fail);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && e.target.dataset && e.target.dataset.enter) {
    e.preventDefault();
    const fn = ACT[e.target.dataset.enter];
    if (fn) Promise.resolve().then(() => fn(e.target, e)).catch(fail);
  }
  if (e.key === 'Escape' && S.modal && !S.modal.sticky) closeModal();
});
// 입력 중이라 미뤄 둔 화면 그리기를 입력이 끝나면 처리한다.
document.addEventListener('focusout', () => setTimeout(() => { if (S.dirty) render(); }, 0));

// 주소 뒤에 #teacher를 붙여 들어오면 인증번호 창을 띄운다.
window.addEventListener('hashchange', () => {
  if (location.hash === '#teacher' && S.view !== 'teacher' && S.view !== 'boot') ACT.teacherGate();
});

let prevOpen = null;
function onData() {
  const now = new Set(openGames().map(g => g.id));
  if (prevOpen && S.me && S.view !== 'teacher') {
    const fresh = [...now].filter(id => !prevOpen.has(id));
    if (fresh.length) {
      toast(`새 게임이 열렸어요: ${fresh.map(id => game(id).name).join(', ')}`);
      confetti();
    }
  }
  prevOpen = now;
  if (S.me && S.view !== 'teacher') {
    const s = student(S.me);
    if (!s || s.excluded) return ACT.logout();
  }
  render();
  // 영상을 보는 중이거나 글을 쓰는 창은 건드리지 않는다.
  const m = S.modal;
  if (m && m.type === 'game' && !m.video) renderModal();
}

function setupError(e) {
  const code = (e && e.code) || '';
  let tip = '인터넷 연결을 확인하고 다시 시도해 주세요.';
  if (/auth\/(configuration-not-found|operation-not-allowed|admin-restricted-operation)/.test(code)) {
    tip = 'Firebase 콘솔 → Authentication → 로그인 방법에서 "익명" 로그인을 켜 주세요.';
  } else if (code === 'permission-denied') {
    tip = 'Firebase 콘솔 → Firestore Database → 규칙에 저장소의 firestore.rules 내용을 붙여 넣고 게시해 주세요.';
  } else if (code === 'timeout' || code === 'unavailable' || code === 'not-found' || code === 'failed-precondition') {
    tip = 'Firebase 콘솔에서 Firestore Database를 만들었는지, 인터넷이 연결되어 있는지 확인해 주세요.';
  }
  const detail = String((e && (e.code || e.message)) || e).replace(/[<>&]/g, '');
  return `<main class="boot"><h1>앱을 시작하지 못했어요</h1><p>${tip}</p><p class="muted">오류: ${detail}</p>
    <div class="row8"><button class="btn primary" data-act="reload">다시 시도</button><a class="btn white" href="?demo">연습 모드로 보기</a></div></main>`;
}

const withTimeout = (p, ms) => Promise.race([
  p, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))
]);

async function boot() {
  S.demo = new URLSearchParams(location.search).has('demo');
  $('#app').innerHTML = `<main class="boot">${icon('dice', 56)}<p>불러오는 중이에요…</p></main>`;
  try {
    const mod = await (S.demo ? import('./store-demo.js') : import('./store-firebase.js'));
    await withTimeout(mod.create().then(adapter => D.init(adapter)), 20000);
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = setupError(e);
    return;
  }
  prevOpen = new Set(openGames().map(g => g.id));
  D.onChange(onData);
  loadSession();
  if (location.hash === '#teacher' && sessionStorage.getItem('bg_teacher') === '1') return ACT.enterTeacher();
  if (S.me) await enter(); else go('login');
  if (location.hash === '#teacher') ACT.teacherGate();
}

boot().catch(e => { console.error(e); $('#app').innerHTML = setupError(e); });
