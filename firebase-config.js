/* 하나로퀵물류 — Firebase 설정 (firebase-config.js)
 * ────────────────────────────────────────────────────────────
 * ✅ FTP 없이 관리자 편집 → 서버 저장 → 모든 방문자 반영을 위한 연동 파일입니다.
 *
 * 【설정 방법 — 5분】
 * 1) https://console.firebase.google.com 접속 → "프로젝트 만들기"
 * 2) 좌측 "빌드 > Firestore Database" → "데이터베이스 만들기"
 *    → 위치는 asia-northeast3(서울) 권장, "프로덕션 모드"로 시작
 * 3) 프로젝트 설정(⚙) > "일반" 하단 "내 앱" > 웹 앱(</>) 추가
 *    → 표시되는 firebaseConfig 값을 아래에 그대로 붙여넣기
 * 4) Firestore "규칙(Rules)" 탭에 아래 규칙 붙여넣기(읽기 공개 / 쓰기는 로그인만):
 *
 *    rules_version = '2';
 *    service cloud.firestore {
 *      match /databases/{database}/documents {
 *        match /pages/{page} {
 *          allow read: if true;               // 모든 방문자 읽기 허용(사이트 표시용)
 *          allow write: if request.auth != null; // 쓰기는 인증된 관리자만
 *        }
 *      }
 *    }
 *
 * 5) (권장) "빌드 > Authentication" > "시작하기"
 *    → "로그인 방법"에서 【이메일/비밀번호】 사용 설정
 *    → "Users(사용자)" 탭 > "사용자 추가"로 관리자 이메일·비밀번호 생성
 *    → 이 계정으로 admin.html에서 로그인하면 실제 보안 인증 + 서버 쓰기 권한을 얻습니다.
 *    (익명 로그인도 함께 켜두면 편집 저장이 더 안정적입니다.)
 *
 *  ※ Firebase 설정 전에는 admin.html이 기존 아이디(hanaro)/비밀번호 로그인으로
 *    자동 폴백합니다. 설정을 채우면 자동으로 이메일 로그인 화면으로 바뀝니다.
 * ────────────────────────────────────────────────────────────
 */

// ⬇⬇⬇ 여기에 Firebase 콘솔에서 복사한 값을 붙여넣으세요 ⬇⬇⬇
window.HQ_FIREBASE_CONFIG = {
  apiKey: "AIzaSyB3c3En9tsCbXTII3hdgpDO2gY0SLYFpZU",
  authDomain: "hararo-a1063.firebaseapp.com",
  projectId: "hararo-a1063",
  storageBucket: "hararo-a1063.firebasestorage.app",
  messagingSenderId: "381969156199",
  appId: "1:381969156199:web:42aa2df127da42fc0dacc2",
  measurementId: "G-VYQY91PXJN"
};
// ⬆⬆⬆ 위 6개 값만 바꾸면 서버 저장이 활성화됩니다 ⬆⬆⬆

// 설정이 채워졌는지 판별 (플레이스홀더면 false → localStorage 모드로 자동 폴백)
window.HQ_FIREBASE_READY = String(window.HQ_FIREBASE_CONFIG.apiKey).indexOf("여기에") === -1;
