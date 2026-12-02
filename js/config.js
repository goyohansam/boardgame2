// Firebase 설정값. 웹 앱용 설정은 공개되어도 되는 값이며, 접근 제한은 Firestore 보안 규칙으로 한다.
export const firebaseConfig = {
  apiKey: "AIzaSyCwNlrW1uSUxci2Wk3NTaThCbdTs7-h6oc",
  authDomain: "boardgame2-5b7ba.firebaseapp.com",
  projectId: "boardgame2-5b7ba",
  storageBucket: "boardgame2-5b7ba.firebasestorage.app",
  messagingSenderId: "833773336183",
  appId: "1:833773336183:web:177c3ca6e84c7e7bcc7872"
};

// gstatic CDN에서 불러올 Firebase JS SDK 버전
export const FIREBASE_VERSION = "12.7.0";
