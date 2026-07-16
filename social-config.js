/* 하나로퀵물류 — 소셜 로그인 설정 (social-config.js)
 * ────────────────────────────────────────────────────────────
 * 네이버·카카오 로그인을 켜려면 각 개발자센터에서 앱을 만들고
 * 아래 키를 채우세요. (구글은 Firebase로 이미 작동합니다)
 *
 * 【카카오 — 약 5분】
 * 1) https://developers.kakao.com → 로그인 → "내 애플리케이션" → "애플리케이션 추가하기"
 * 2) 앱 만든 뒤 "앱 키" 에서 【JavaScript 키】 복사 → 아래 KAKAO_JS_KEY 에 붙여넣기
 * 3) "카카오 로그인" 메뉴 → "활성화 설정" ON
 * 4) "플랫폼 > Web" 에 사이트 도메인 등록 (예: https://1588-4130.com)
 * 5) "카카오 로그인 > Redirect URI" 는 JS SDK 팝업 방식이라 필수 아님
 *    (동의항목에서 닉네임 정도만 받도록 설정)
 *
 * 【네이버 — 약 5분】
 * 1) https://developers.naver.com → "Application > 애플리케이션 등록"
 * 2) 사용 API: "네이버 로그인" 체크 → 이름/이메일 등 제공정보 선택
 * 3) 서비스 URL: https://1588-4130.com
 *    Callback URL: https://1588-4130.com/naver-callback.html  (아래 파일 함께 배포됨)
 * 4) 발급된 【Client ID】 를 아래 NAVER_CLIENT_ID 에 붙여넣기
 * ──────────────────────────────────────────────────────────── */

// ⬇⬇⬇ 발급받은 키를 붙여넣으세요 ⬇⬇⬇
window.HQ_SOCIAL = {
  KAKAO_JS_KEY: "44a0a56037314ce1c9b0001a9262ef00",
  NAVER_CLIENT_ID: "3vgHRuS4e03xMGJxRsDY",
  NAVER_CALLBACK: window.location.origin + "/naver-callback.html"
};
// ⬆⬆⬆ 채우면 해당 소셜 로그인이 자동 활성화됩니다 ⬆⬆⬆

window.HQ_KAKAO_READY = String(window.HQ_SOCIAL.KAKAO_JS_KEY).indexOf("여기에") === -1;
window.HQ_NAVER_READY = String(window.HQ_SOCIAL.NAVER_CLIENT_ID).indexOf("여기에") === -1;