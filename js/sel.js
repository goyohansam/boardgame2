// 현재 데이터에서 자주 쓰는 값 꺼내기
import { state } from './data.js';
import { activeNos } from './logic.js';

export const cfg = () => state.cfg;
export const allGames = () => state.games.list;                     // 숨긴 게임 포함
export const games = () => state.games.list.filter(g => !g.hidden); // 탐험 게임
export const openGames = () => games().filter(g => g.status === 'open');
export const game = id => state.games.list.find(g => g.id === id);
export const always = () => state.games.always;
export const students = () => state.students.list;
export const active = () => activeNos(students());
export const student = no => students().find(s => s.no === no);
export const label = no => {
  const s = student(no);
  return s && s.name ? `${no}번 ${s.name}` : `${no}번`;
};
