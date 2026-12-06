// 앱을 처음 실행할 때 넣는 초기 데이터. 모두 교사 화면에서 고칠 수 있다.

// 2027학년도 운영 계획의 묶음 순서. 배열 순서가 곧 게임이 열리는 순서다.
const PLAN = [
  ['시작', ['스트림스']],
  ['분단1', ['텔레스트레이션', '너도?나도!파티', '저스트원']],
  ['모둠1', ['더마인드', '마음의 실타래', '반디도']],
  ['모둠2', ['나라비', '카훗', '하나비', '다빈치코드', '라온', '페이퍼사파리']],
  ['모둠3', ['플립7', '픽토매니아', '라보카', '매직메이즈', '딕싯', '재치와눈치']],
  ['분단2', ['한밤의 늑대인간', '노터치크라켄', '사보타지'], 50],  // 세 번째 값: 보상 조건(학급 어울림 %)
  ['모둠4', ['스카우트', '펭귄파티', '나나', '러브레터', '캔트스탑', '야단법석 달리기', '우노', '도블', '블리츠'], 70]
];
// 운영 계획에 들어가지 않은 게임. 숨김으로 넣어 두고, 필요하면 교사 화면에서 다시 보이게 한다.
const EXTRA = ['꼬치의 달인', '타코캣고트피자', '독수리 눈치싸움', '라스베가스', '카르카손', '달무티'];

// 게임 관리에서 고를 수 있는 묶음 이름. 교사 화면 설정에서 고칠 수 있다.
export const DEFAULT_GROUPS = ['쉬는시간', '시작', '분단1', '분단2', '모둠1', '모둠2', '모둠3', '모둠4'];
// 예전 묶음 이름 → 지금 이름. 이미 저장된 데이터를 읽을 때 바꿔 보여 준다.
export const LEGACY_GROUPS = {
  '분단 순환': '분단1', '순환 A': '모둠1', '순환 B': '모둠2', '순환 C': '모둠3',
  '보상 오픈 1': '분단2', '보상 오픈 2': '모둠4', '예비': ''
};

// 예전 기본값. 저장된 설정이 이 값 그대로면(교사가 고치지 않았으면) 새 기본값으로 바꿔 준다.
export const OLD_GROUPS = ['시작', '분단1', '분단2', '모둠1', '모둠2', '모둠3', '모둠4'];
export const OLD_SELF_QUESTIONS = ['규칙을 지키며 정정당당하게 했어요', '친구의 말을 끝까지 들었어요', '내 생각을 친절하게 말했어요', '이기든 지든 기분 좋게 마무리했어요'];
export const OLD_PRAISE_REASONS = [
  '규칙을 친절하게 알려 줬어요', '차례를 잘 기다려 줬어요', '내 말을 잘 들어 줬어요',
  '져도 웃으며 했어요', '분위기를 즐겁게 만들었어요', '정리를 열심히 도왔어요'
];

// 설명 영상 대신 기본으로 걸어 두는 링크(웹앱 등)
const DEFAULT_LINKS = { '스트림스': 'https://claude.ai/artifact/9Q3S6yTZLCaHZGsWtWFBhY' };

// 쉬는 시간과 점심시간에 하는 놀이. 3월에 먼저 소개하므로 목록 맨 앞에 들어간다.
const BREAK_NAMES = ['공기놀이', '제기차기', '실뜨기', '체스', '바둑(오목)', '퀵소', '쿼리도', '젠가'];

const STUDENT_NOS = [
  ...Array.from({ length: 13 }, (_, i) => i + 1),
  ...Array.from({ length: 13 }, (_, i) => i + 31)
];

// kind: 'board'(수업 시간 보드게임, 리뷰를 쓴다) 또는 'break'(쉬는 시간 놀이, 했다고 표시만 한다)
export const newGame = (id, name, i = 0, group = '', hidden = false, kind = 'board') => ({
  id, name, kind, group, status: 'locked', held: false, openedAt: null, completedAt: null,
  youtubeUrl: '', videoVisible: true, color: i % 5, icon: i % 8, hidden,
  need: 0, // 보상 조건: 학급 어울림이 이 %에 닿아야 자동으로 열린다(0이면 조건 없음)
  done: [], passed: []
});

export const seedGames = () => {
  const rows = [
    ...PLAN.flatMap(([group, names, need = 0]) => names.map(name => [name, group, false, need])),
    ...EXTRA.map(name => [name, '', true, 0])
  ];
  const no = i => String(i + 1).padStart(2, '0');
  return {
    list: [
      ...BREAK_NAMES.map((name, i) => newGame('b' + no(i), name, i, '쉬는시간', false, 'break')),
      ...rows.map(([name, group, hidden, need], i) => ({
        ...newGame('g' + no(i), name, i, group, hidden), need,
        youtubeUrl: DEFAULT_LINKS[name] || '' // 칸 이름은 youtubeUrl이지만 유튜브 주소와 일반 링크를 모두 담는다
      }))
    ],
    always: [] // 예전 구조의 자리. 쉬는 시간 놀이는 이제 list 안에 kind: 'break'로 들어간다
  };
};

export const seedStudents = () => ({
  list: STUDENT_NOS.map(no => ({ no, name: '', pin: '0000', excluded: false }))
});

export const seedConfig = () => ({
  appName: '보드게임 탐험대',
  teacherCode: '2026',
  concurrentCount: 1, // 처음에는 맨 앞 놀이 하나만 열린다. 한 번에 열 개수는 교사가 올린다
  autoOpen: true,
  weeklyStars: [],   // 이번 주 협력마스터
  weeklyManners: [], // 이번 주 매너마스터
  groups: [...DEFAULT_GROUPS],
  pledgesMind: [
    '이기는 것보다 함께 즐기는 것이 먼저예요',
    '규칙을 모르는 친구에게 친절하게 알려 줘요',
    '져도 화내지 않고, 이겨도 놀리지 않아요',
    '내 차례를 기다리고 친구 말을 끝까지 들어요'
  ],
  pledgesCare: [
    '시작하기 전에 구성물이 다 있는지 확인해요',
    '카드와 말을 구기거나 던지지 않아요',
    '끝나면 구성물을 세어 상자에 넣어요',
    '상자를 제자리에 두고, 없어진 것은 바로 선생님께 알려요'
  ],
  selfQuestions: [
    '규칙을 지키며 정정당당하게 했어요',
    '친구의 말을 잘 듣고 내 생각을 친절하게 말했어요',
    '이기든 지든 기분 좋게 마무리했어요'
  ],
  praiseReasons: [ // 매너 칭찬 이유
    '친절하게 알려 줬어요',
    '웃으며 기다려 줬어요',
    '뒷정리를 끝까지 같이 했어요'
  ],
  cleanupChecks: [
    '구성물을 모두 확인했어요',
    '상자를 잘 닫았어요',
    '제자리에 두었어요'
  ]
});
