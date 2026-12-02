// 앱을 처음 실행할 때 넣는 초기 데이터. 모두 교사 화면에서 고칠 수 있다.

const GAME_NAMES = [
  '픽토매니아', '저스트원', '라보카', '나라비', '카훗', '반디도', '딕싯', '블리츠',
  '더마인드', '마음의실타래', '하나비', '매직메이즈', '러브레터', '노터치크라켄', '나나', '펭귄파티',
  '플립7', '캔트스탑', '페이퍼사파리', '야단법석 달리기', '꼬치의 달인', '타코캣고트피자', '독수리 눈치싸움', '라스베가스',
  '카르카손', '달무티', '너도나도파티', '텔레스트레이션', '재치와눈치', '한밤의늑대인간', '사보타지', '스트림스'
];

const ALWAYS_NAMES = ['우노', '젠가', '체스', '바둑(오목)', '퀵소', '쿼리도', '라온', '다빈치코드', '공기놀이', '실뜨기'];

const STUDENT_NOS = [
  ...Array.from({ length: 13 }, (_, i) => i + 1),
  ...Array.from({ length: 13 }, (_, i) => i + 31)
];

export const newGame = (id, name, i = 0) => ({
  id, name, status: 'locked', held: false, openedAt: null, completedAt: null,
  youtubeUrl: '', videoVisible: true, color: i % 5, icon: i % 8, hidden: false,
  done: [], passed: []
});

export const newAlways = (id, name) => ({ id, name, youtubeUrl: '', videoVisible: true });

export const seedGames = () => ({
  list: GAME_NAMES.map((name, i) => newGame('g' + String(i + 1).padStart(2, '0'), name, i)),
  always: ALWAYS_NAMES.map((name, i) => newAlways('a' + String(i + 1).padStart(2, '0'), name))
});

export const seedStudents = () => ({
  list: STUDENT_NOS.map(no => ({ no, name: '', pin: '0000', excluded: false }))
});

export const seedConfig = () => ({
  appName: '보드게임 탐험대',
  teacherCode: '2026',
  concurrentCount: 3,
  autoOpen: true,
  weeklyStars: [],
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
    '친구의 말을 끝까지 들었어요',
    '내 생각을 친절하게 말했어요',
    '이기든 지든 기분 좋게 마무리했어요'
  ],
  praiseReasons: [
    '규칙을 친절하게 알려 줬어요',
    '차례를 잘 기다려 줬어요',
    '내 말을 잘 들어 줬어요',
    '져도 웃으며 했어요',
    '분위기를 즐겁게 만들었어요',
    '정리를 열심히 도왔어요'
  ],
  cleanupChecks: [
    '구성물을 모두 확인했어요',
    '상자를 잘 닫았어요',
    '제자리에 두었어요'
  ]
});
