// 현재 데이터에서 자주 쓰는 값 꺼내기
import { state } from './data.js';
import { activeNos, emptySocial, gaugeOf } from './logic.js';
import { DEFAULT_GROUPS, LEGACY_GROUPS } from './seed.js';

export const cfg = () => state.cfg;
export const allGames = () => state.games.list;                     // 숨긴 게임 포함
export const games = () => state.games.list.filter(g => !g.hidden); // 탐험 게임
export const openGames = () => games().filter(g => g.status === 'open');
export const game = id => state.games.list.find(g => g.id === id);
export const isBreak = g => g.kind === 'break'; // 쉬는 시간 놀이인지
export const social = () => state.social || emptySocial();
export const gauge = () => gaugeOf(social(), activeNos(state.students.list)); // 학급 어울림 { met, total, pct }
export const students = () => state.students.list;
export const active = () => activeNos(students());
export const student = no => students().find(s => s.no === no);
// 묶음 이름 목록(설정에서 고친 것이 없으면 기본값)과, 게임의 묶음(예전 이름은 새 이름으로 읽음)
export const groupNames = () => (state.cfg.groups && state.cfg.groups.length ? state.cfg.groups : DEFAULT_GROUPS);
export const groupOf = g => {
  const v = g.group || '';
  return Object.prototype.hasOwnProperty.call(LEGACY_GROUPS, v) ? LEGACY_GROUPS[v] : v;
};
export const label = no => {
  const s = student(no);
  return s && s.name ? `${no}번 ${s.name}` : `${no}번`;
};
