// 화면 공통 도구: 상태, 그리기, 아이콘, 알림
export const S = {
  me: null,            // 로그인한 학생 번호
  view: 'boot',        // login | pledge | home | record | teacher
  modal: null,         // { type, ... }
  pledge: null,        // 오늘 고른 약속 { date, text }
  pick: '',            // 약속 화면에서 고르는 중인 문구
  draft: null,         // 쓰는 중인 리뷰
  bm: null,            // 표시하는 중인 쉬는 시간 놀이 { gameId, playedWith }
  rec: null,           // 나의 기록 데이터
  pin: '', pinFails: 0, pinLockUntil: 0,
  t: { tab: 'today', reviews: null, pledges: null, onlyTodo: false, passNo: null, passGames: [] },
  dirty: false,
  demo: false
};

export const VIEWS = {};   // 화면 이름 → HTML 문자열 함수
export const MODALS = {};  // 창 종류 → HTML 문자열 함수
export const ACT = {};     // data-act 클릭 처리
export const IN = {};      // data-in 입력(input) 처리
export const CH = {};      // data-ch 변경(change) 처리

export const $ = (sel, root = document) => root.querySelector(sel);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

const ICONS = {
  dice: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8.5 8.5h.01M12 12h.01M15.5 15.5h.01"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  bubble: '<path d="M4 5h16v11H10l-6 4z"/>',
  blocks: '<rect x="4" y="12" width="8" height="8" rx="1"/><rect x="12" y="12" width="8" height="8" rx="1"/><rect x="8" y="4" width="8" height="8" rx="1"/>',
  cards: '<rect x="4" y="6" width="10" height="14" rx="2"/><path d="M10 6V4h10v14h-6"/>',
  flag: '<path d="M5 21V4h12l-2.5 4L17 12H5"/>',
  heart: '<path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.4-7 10-7 10z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  good: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  soso: '<circle cx="12" cy="12" r="9"/><path d="M8.5 15h7M9 9.5h.01M15 9.5h.01"/>',
  sad: '<circle cx="12" cy="12" r="9"/><path d="M8.5 16a4.5 4.5 0 0 1 7 0M9 9.5h.01M15 9.5h.01"/>'
};
export const GAME_ICONS = ['pencil', 'bubble', 'blocks', 'cards', 'dice', 'flag', 'star', 'heart'];

export const icon = (name, size = 24) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

// 입력 중일 때는 화면을 다시 그리지 않고 미뤄 둔다(글자 입력이 끊기지 않게).
export function render(force = false) {
  const el = $('#app'), a = document.activeElement;
  if (!force && a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { S.dirty = true; return; }
  S.dirty = false;
  el.innerHTML = (VIEWS[S.view] || (() => ''))();
}

export function renderModal() {
  const el = $('#modal'), m = S.modal;
  if (!m || !MODALS[m.type]) {
    el.innerHTML = ''; el.hidden = true; document.body.classList.remove('modal-open');
    return;
  }
  el.hidden = false; document.body.classList.add('modal-open');
  el.innerHTML = `<div class="backdrop" data-act="backdrop"></div>${MODALS[m.type](m)}`;
}

export function openModal(m) { S.modal = m; renderModal(); }
export function closeModal() { S.modal = null; renderModal(); }
export function go(view) { S.view = view; S.modal = null; renderModal(); render(true); window.scrollTo(0, 0); }

let toastTimer = null;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

const CONFETTI = ['#FF8552', '#2FB67C', '#FFD24A', '#BFE3FA', '#FFC9D6', '#DCCBFA'];
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 48; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = CONFETTI[i % CONFETTI.length];
    p.style.animationDelay = Math.random() * 0.5 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

// 처리 중 오류를 학생이 이해할 말로 알려 준다.
export function fail(e) {
  console.error(e);
  toast(e && e.message === 'game-closed' ? '지금은 이 게임에 리뷰를 쓸 수 없어요' : '저장하지 못했어요. 다시 해 볼까요?');
}
