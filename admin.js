/* 하나로퀵물류 — 관리자 편집·색인 도구 (admin.js)
 * 모든 콘텐츠 페이지(index/quick/yongdal/blog)에서 로드됩니다.
 * ⚠ 클라이언트(브라우저)에서 동작하는 데모 수준 기능입니다. 실제 보안·서버 저장·
 *    강제 색인은 백엔드 서버가 필요합니다. (하단 설명 참조)
 */
(function () {
  var SESSION_KEY = "hanaro_admin_session";
  var pageName = location.pathname.split("/").pop() || "index.html";
  var pageKey = "hanaro_edits_" + pageName;

  // ── 0) Firebase(Firestore) 클라우드 저장 레이어 ──
  //  설정이 채워졌으면 서버 저장, 아니면 localStorage로 자동 폴백합니다.
  // ── 회원(Members) 모듈: 이름 + 전화번호 수집, Firebase 우선 / localStorage 폴백 ──
  var MEMBERS_KEY = "hanaro_members";
  var Members = {
    _local: function () { try { return JSON.parse(localStorage.getItem(MEMBERS_KEY) || "[]"); } catch (e) { return []; } },
    _saveLocal: function (arr) { try { localStorage.setItem(MEMBERS_KEY, JSON.stringify(arr)); } catch (e) {} },
    normPhone: function (p) { return (p || "").replace(/[^0-9]/g, ""); },
    // 가입: {name, phone, provider}  provider: local|google|naver|kakao
    join: function (m, cb) {
      m.phone = this.normPhone(m.phone);
      if (!m.name || m.phone.length < 9) { cb(false, "이름과 올바른 전화번호를 입력하세요."); return; }
      m.createdAt = Date.now();
      m.provider = m.provider || "local";
      var self = this;
      // 중복(전화번호) 확인 후 저장
      this.find(m.phone, function (existing) {
        if (existing) { cb(false, "이미 가입된 전화번호입니다. 아이디/비밀번호 찾기를 이용하세요.", existing); return; }
        if (Cloud.init()) {
          var done = function () {
            Cloud.db.collection("members").doc(m.phone).set(m)
              .then(function () { var a = self._local(); a.push(m); self._saveLocal(a); cb(true, "가입이 완료되었습니다."); })
              .catch(function () { var a = self._local(); a.push(m); self._saveLocal(a); cb(true, "가입되었습니다.(로컬 저장)"); });
          };
          if (firebase.auth && !firebase.auth().currentUser) firebase.auth().signInAnonymously().then(done).catch(done);
          else done();
        } else {
          var a = self._local(); a.push(m); self._saveLocal(a);
          cb(true, "가입이 완료되었습니다.");
        }
      });
    },
    // 전화번호로 회원 조회
    find: function (phone, cb) {
      phone = this.normPhone(phone);
      var self = this;
      if (Cloud.init()) {
        Cloud.db.collection("members").doc(phone).get()
          .then(function (d) { cb(d.exists ? d.data() : (self._local().filter(function (x) { return x.phone === phone; })[0] || null)); })
          .catch(function () { cb(self._local().filter(function (x) { return x.phone === phone; })[0] || null); });
      } else {
        cb(self._local().filter(function (x) { return x.phone === phone; })[0] || null);
      }
    },
    // 전체 회원 목록(관리자)
    list: function (cb) {
      var self = this;
      if (Cloud.init()) {
        Cloud.db.collection("members").orderBy("createdAt", "desc").get()
          .then(function (qs) { var a = []; qs.forEach(function (d) { a.push(d.data()); }); cb(a.length ? a : self._local()); })
          .catch(function () { cb(self._local()); });
      } else { cb(self._local()); }
    },
    // 엑셀(CSV) 내보내기 — 관리자 전용
    exportExcel: function () {
      var self = this;
      this.list(function (rows) {
        if (!rows.length) { alert("가입된 회원이 없습니다."); return; }
        var head = ["이름", "전화번호", "가입경로", "가입일시"];
        var esc = function (v) { v = (v == null ? "" : String(v)); return '"' + v.replace(/"/g, '""') + '"'; };
        var provMap = { local: "직접가입", google: "구글", naver: "네이버", kakao: "카카오" };
        var lines = [head.map(esc).join(",")];
        rows.forEach(function (m) {
          var phone = m.phone && m.phone.length === 11 ? m.phone.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3") : (m.phone || "");
          var dt = m.createdAt ? new Date(m.createdAt).toLocaleString("ko-KR") : "";
          lines.push([esc(m.name), esc("\t" + phone), esc(provMap[m.provider] || m.provider || ""), esc(dt)].join(","));
        });
        var csv = "\uFEFF" + lines.join("\r\n"); // BOM: 엑셀 한글 깨짐 방지
        var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "하나로퀵_회원목록_" + new Date().toISOString().slice(0, 10) + ".csv";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });
    }
  };

  var Cloud = {
    ready: false,
    db: null,
    init: function () {
      if (this._tried) return this.ready;
      this._tried = true;
      try {
        if (!window.HQ_FIREBASE_READY || typeof firebase === "undefined") return false;
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.HQ_FIREBASE_CONFIG);
        this.db = firebase.firestore();
        this.ready = true;
        // 관리자 쓰기 권한용 익명 인증(설정돼 있으면 동작)
        if (firebase.auth && isLoggedIn()) {
          firebase.auth().signInAnonymously().catch(function () {});
        }
      } catch (e) { this.ready = false; }
      return this.ready;
    },
    load: function (page, cb) {
      if (!this.init()) return cb(null);
      this.db.collection("pages").doc(page).get()
        .then(function (d) { cb(d.exists ? (d.data().html || null) : null); })
        .catch(function () { cb(null); });
    },
    save: function (page, html, cb) {
      if (!this.init()) { cb(false); return; }
      var done = function () {
        Cloud.db.collection("pages").doc(page)
          .set({ html: html, updatedAt: Date.now() })
          .then(function () { cb(true); })
          .catch(function () { cb(false); });
      };
      if (firebase.auth && !firebase.auth().currentUser) {
        firebase.auth().signInAnonymously().then(done).catch(done);
      } else { done(); }
    }
  };

  // ── 1) 저장된 편집 내용 적용 (모든 방문자에게 반영: 서버 우선, 없으면 localStorage) ──
  function applySavedEdits() {
    var main = document.querySelector("main");
    if (!main) return;

    // [긴급 처방] 화면에 그리기 직전, 혹시라도 박제된 버튼이 있다면 강제로 삭제합니다.
    function renderClean(html) {
      main.innerHTML = html;
      var junks = main.querySelectorAll(".hq-sec-edit, .hq-sec-img, input[type='file']");
      for (var j = 0; j < junks.length; j++) {
        junks[j].parentNode.removeChild(junks[j]);
      }
      // 관리자 로그인 상태일 때만 다시 정상적인 버튼을 달아줍니다.
      if (isLoggedIn()) addSectionEditButtons();
    }

    // 서버(Firestore)에서 먼저 시도 → 성공 시 모든 방문자에게 동일 반영
    Cloud.load(pageName, function (cloudHtml) {
      if (cloudHtml) {
        renderClean(cloudHtml);
        try { localStorage.setItem(pageKey, main.innerHTML); } catch (e) {}
      } else {
        try {
          var saved = localStorage.getItem(pageKey);
          if (saved) renderClean(saved);
        } catch (e) {}
      }
    });
  }

  // ── 공용 저장: 서버(있으면) + localStorage, 콜백으로 서버반영 여부 전달 ──
  function persistEdits(html, cb) {
    try { localStorage.setItem(pageKey, html); } catch (e) {}
    if (window.HQ_FIREBASE_READY) {
      Cloud.save(pageName, html, function (ok) { cb && cb(ok); });
    } else {
      cb && cb(false);
    }
  }

  // ── 2) 로그인 상태 확인 ──
  function isLoggedIn() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      return s && s.token && s.exp > Date.now();
    } catch (e) { return false; }
  }

  // ── 3) 관리자 바 주입 ──
  function injectBar() {
    if (document.getElementById("hq-admin-bar")) return;
    var bar = document.createElement("div");
    bar.id = "hq-admin-bar";
    bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#0F2C4D;color:#fff;font-family:Pretendard,sans-serif;display:flex;align-items:center;gap:10px;padding:10px 16px;flex-wrap:wrap;box-shadow:0 -6px 24px rgba(0,0,0,.25);font-size:14px;";
    bar.innerHTML =
      '<strong style="font-weight:800;">🔧 관리자 모드</strong>' +
      '<span style="color:#9DB4CE;">' + location.pathname.split("/").pop() + '</span>' +
      '<button id="hq-edit" style="cursor:pointer;border:none;background:#FF5A1F;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;">편집 모드 ON</button>' +
      '<button id="hq-save" style="cursor:pointer;border:none;background:#2FA35B;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;display:none;">저장</button>' +
      '<button id="hq-reset" style="cursor:pointer;border:1px solid #3E5F82;background:transparent;color:#CBD7E6;font-weight:700;padding:8px 12px;border-radius:9px;font-family:inherit;">되돌리기</button>' +
      '<button id="hq-index" style="cursor:pointer;border:none;background:#03C75A;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;">🔎 검색엔진 색인 요청</button>' +
      '<button id="hq-kw" style="cursor:pointer;border:none;background:#8A6D1E;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;">🏷 키워드 중복검사</button>' +
      '<button id="hq-rc" style="cursor:pointer;border:none;background:#5A4B8A;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;">🖱 우클릭 설정</button>' +
      '<button id="hq-members" style="cursor:pointer;border:none;background:#1F7A46;color:#fff;font-weight:800;padding:8px 14px;border-radius:9px;font-family:inherit;">📇 회원 엑셀</button>' +
      '<button id="hq-logout" style="cursor:pointer;border:1px solid #3E5F82;background:transparent;color:#CBD7E6;font-weight:700;padding:8px 12px;border-radius:9px;font-family:inherit;margin-left:auto;">로그아웃</button>';
    document.body.appendChild(bar);
    document.body.style.paddingBottom = "64px";

    var editing = false;
    var main = document.querySelector("main");
    document.getElementById("hq-edit").onclick = function () {
      editing = !editing;
      if (main) {
        main.contentEditable = editing ? "true" : "false";
        main.style.outline = editing ? "2px dashed #FF5A1F" : "";
      }
      this.textContent = editing ? "편집 중… (클릭해 종료)" : "편집 모드 ON";
      document.getElementById("hq-save").style.display = editing ? "inline-block" : "none";
      if (editing && main) main.focus();
    };
    document.getElementById("hq-save").onclick = function () {
      var self = this;
      self.textContent = "저장 중…";
      persistEdits(main.innerHTML, function (cloud) {
        self.textContent = cloud ? "서버 저장됨 ✓" : "저장됨 ✓";
        setTimeout(function () { self.textContent = "저장"; }, 1500);
      });
    };
    document.getElementById("hq-reset").onclick = function () {
      if (confirm("이 페이지의 편집 내용을 지우고 원본으로 되돌릴까요?\n(서버에 등록된 내용도 함께 삭제됩니다.)")) {
        localStorage.removeItem(pageKey);
        if (Cloud.init()) {
          Cloud.db.collection("pages").doc(pageName).delete()
            .then(function () { location.reload(); })
            .catch(function () { location.reload(); });
        } else { location.reload(); }
      }
    };
    document.getElementById("hq-index").onclick = openIndexPanel;
    document.getElementById("hq-kw").onclick = openKeywordPanel;
    document.getElementById("hq-rc").onclick = openRightClickPanel;
    document.getElementById("hq-members").onclick = function () { openMembersPanel(); };
    document.getElementById("hq-logout").onclick = function () {
      localStorage.removeItem(SESSION_KEY);
      location.reload();
    };
  }

  // ── 4) 색인 요청 패널 ──
  function openIndexPanel() {
    if (document.getElementById("hq-index-modal")) return;
    var origin = "https://1588-4130.com";
    var thisUrl = origin + "/" + location.pathname.split("/").pop();
    var wrap = document.createElement("div");
    wrap.id = "hq-index-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(12,20,30,.6);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Pretendard,sans-serif;";
    wrap.innerHTML =
      '<div style="background:#fff;color:#16181F;border-radius:18px;max-width:520px;width:100%;padding:26px;max-height:90vh;overflow:auto;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><h3 style="margin:0;font-size:20px;font-weight:800;">검색엔진 색인 요청</h3><button id="hq-x" style="border:none;background:none;font-size:24px;cursor:pointer;color:#9A968A;">×</button></div>' +
      '<p style="font-size:13.5px;color:#6B7080;margin:0 0 18px;line-height:1.6;">아래 버튼으로 각 검색엔진의 <strong>수집 요청 페이지</strong>를 열어 이 URL을 제출하세요. 브라우저에서 검색엔진 크롤링을 <strong>강제할 수는 없으며</strong>, 각 포털의 웹마스터도구를 통해 요청해야 합니다.</p>' +
      '<div style="background:#F6F5F0;border:1px solid #E7E4DC;border-radius:10px;padding:11px 13px;font-family:monospace;font-size:12.5px;margin-bottom:16px;word-break:break-all;">' + thisUrl + '</div>' +
      '<div style="display:grid;gap:9px;">' +
      '<a href="https://searchadvisor.naver.com/console/site/request/crawl" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;text-decoration:none;background:#03C75A;color:#fff;font-weight:800;padding:12px 15px;border-radius:10px;">N 네이버 서치어드바이저 — 웹페이지 수집 요청</a>' +
      '<a href="https://search.google.com/search-console" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;text-decoration:none;background:#fff;color:#14161C;border:1.5px solid #DBD8CF;font-weight:800;padding:12px 15px;border-radius:10px;"><span style="color:#4285F4;font-weight:900;">G</span> 구글 서치콘솔 — URL 검사·색인 요청</a>' +
      '<a href="https://www.bing.com/webmasters/url-submission" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;text-decoration:none;background:#fff;color:#14161C;border:1.5px solid #DBD8CF;font-weight:800;padding:12px 15px;border-radius:10px;">🅱 빙 웹마스터 (IndexNow) — URL 제출</a>' +
      '<a href="https://register.search.daum.net/index/daum" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;text-decoration:none;background:#fff;color:#14161C;border:1.5px solid #DBD8CF;font-weight:800;padding:12px 15px;border-radius:10px;">D 다음(카카오) — 사이트 검색 등록</a>' +
      '</div>' +
      '<p style="font-size:12px;color:#9A968A;margin:16px 0 0;line-height:1.7;">💡 카카오는 다음 검색 등록을 통해 색인됩니다. 자동·즉시 색인을 원하시면 서버에서 IndexNow API 또는 Google Indexing API 연동이 필요합니다.</p>' +
      '</div>';
    document.body.appendChild(wrap);
    document.getElementById("hq-x").onclick = function () { wrap.remove(); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.remove(); };
  }

  // ── 5) 키워드 중복 검사 패널 ──
  function collectKeywords() {
    // 메타 keywords + 페이지에 표시된 태그·본문에서 키워드 수집
    var set = {};
    var metaKw = document.querySelector('meta[name="keywords"]');
    if (metaKw) metaKw.content.split(",").forEach(function (k) { var t = k.trim().toLowerCase(); if (t) set[t] = "메타 키워드"; });
    // 본문 텍스트(태그·해시태그 형태) 수집
    var bodyText = (document.querySelector("main") ? document.querySelector("main").innerText : document.body.innerText) || "";
    return { set: set, bodyText: bodyText.toLowerCase() };
  }
  function openKeywordPanel() {
    if (document.getElementById("hq-kw-modal")) return;
    var wrap = document.createElement("div");
    wrap.id = "hq-kw-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(12,20,30,.6);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Pretendard,sans-serif;";
    wrap.innerHTML =
      '<div style="background:#fff;color:#16181F;border-radius:18px;max-width:460px;width:100%;padding:26px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><h3 style="margin:0;font-size:20px;font-weight:800;">🏷 키워드 중복 검사</h3><button id="hq-kwx" style="border:none;background:none;font-size:24px;cursor:pointer;color:#9A968A;">×</button></div>' +
      '<p style="font-size:13.5px;color:#6B7080;margin:0 0 16px;line-height:1.6;">추가할 태그·키워드를 입력하세요. 이 페이지의 메타 키워드나 본문에 <strong>이미 있으면 중복 경고</strong>를 표시합니다. (쉼표로 여러 개 입력 가능)</p>' +
      '<input id="hq-kw-in" placeholder="예: 다마스배송, 용달이사" style="width:100%;box-sizing:border-box;border:1.5px solid #E1DED5;border-radius:10px;padding:12px 14px;font-size:15px;font-family:inherit;margin-bottom:12px;outline:none;">' +
      '<button id="hq-kw-check" style="width:100%;cursor:pointer;border:none;background:#0F2C4D;color:#fff;font-weight:800;font-size:15px;padding:12px;border-radius:11px;font-family:inherit;">검사 후 등록</button>' +
      '<div id="hq-kw-out" style="margin-top:16px;"></div>' +
      '</div>';
    document.body.appendChild(wrap);
    document.getElementById("hq-kwx").onclick = function () { wrap.remove(); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.remove(); };
    var items = [];
    function render() {
      var out = document.getElementById("hq-kw-out");
      if (!items.length) { out.innerHTML = '<div style="color:#6B7080;font-size:13.5px;">등록할 키워드가 없습니다. 위에 입력 후 [검사 후 등록]을 누르세요.</div>'; return; }
      var data = collectKeywords();
      var seenLow = {};
      var rows = items.map(function (kw, idx) {
        var low = kw.toLowerCase();
        var dupSelf = seenLow[low]; seenLow[low] = true;
        var inMeta = data.set[low];
        var inBody = data.bodyText.indexOf(low) >= 0;
        var dup = dupSelf || inMeta || inBody;
        var reason = dupSelf ? "입력 목록 내 중복" : inMeta ? "메타 키워드에 이미 존재" : inBody ? "페이지 본문에 이미 존재" : "";
        if (dup) {
          return '<div style="display:flex;align-items:center;gap:10px;background:#FDECE4;border-radius:10px;padding:10px 13px;margin-bottom:8px;"><span style="font-weight:900;color:#D2410E;">⚠</span><strong style="font-size:14.5px;">' + esc2(kw) + '</strong><span style="margin-left:auto;font-size:12.5px;font-weight:700;color:#D2410E;">중복입니다 — 삭제할까요?</span><button data-del="' + idx + '" style="cursor:pointer;border:none;background:#D2410E;color:#fff;font-weight:800;font-size:12px;padding:6px 11px;border-radius:8px;font-family:inherit;">삭제</button></div>';
        }
        return '<div style="display:flex;align-items:center;gap:10px;background:#E8F7EE;border-radius:10px;padding:10px 13px;margin-bottom:8px;"><span style="font-weight:900;color:#2FA35B;">✓</span><strong style="font-size:14.5px;">' + esc2(kw) + '</strong><span style="margin-left:auto;font-size:12.5px;font-weight:700;color:#2FA35B;">등록 가능 (신규)</span></div>';
      }).join("");
      var seen2 = {}; var dupCount = 0;
      items.forEach(function (kw) { var l = kw.toLowerCase(); if (seen2[l] || data.set[l] || data.bodyText.indexOf(l) >= 0) dupCount++; seen2[l] = true; });
      var okList = [];
      var seen3 = {};
      items.forEach(function (kw) { var l = kw.toLowerCase(); if (!(seen3[l] || data.set[l] || data.bodyText.indexOf(l) >= 0)) okList.push(kw); seen3[l] = true; });
      var head = '<div style="font-size:14px;font-weight:800;margin-bottom:10px;color:' + (dupCount ? "#D2410E" : "#2FA35B") + ';">' + (dupCount ? ("중복 " + dupCount + "개 — 삭제 후 등록하세요") : "중복 없음 — 등록 완료") + '</div>';
      var finalBox = '';
      if (okList.length) {
        finalBox = '<div style="margin-top:6px;border-top:1px dashed #E4E1D8;padding-top:12px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><div style="font-weight:800;font-size:13.5px;color:#0F2C4D;">✓ 등록 키워드 (' + okList.length + '개)</div><button id="hq-kw-copy" style="cursor:pointer;border:none;background:#2FA35B;color:#fff;font-weight:800;font-size:12px;padding:7px 13px;border-radius:8px;font-family:inherit;">복사</button></div><div id="hq-kw-final" style="font-family:monospace;font-size:12.5px;background:#F6F5F0;border:1px solid #E7E4DC;border-radius:9px;padding:11px;word-break:break-word;">' + okList.map(function (k) { return "#" + k.replace(/\s/g, ""); }).join(" ") + '</div></div>';
      }
      out.innerHTML = head + rows + finalBox;
      var dels = out.querySelectorAll("button[data-del]");
      for (var i = 0; i < dels.length; i++) {
        dels[i].onclick = function () { items.splice(parseInt(this.getAttribute("data-del"), 10), 1); render(); };
      }
      var cpBtn = document.getElementById("hq-kw-copy");
      if (cpBtn) cpBtn.onclick = function () {
        var t = document.getElementById("hq-kw-final").textContent;
        var self = this;
        function done() { self.textContent = "복사됨 ✓"; setTimeout(function () { self.textContent = "복사"; }, 1300); }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, done); else done();
      };
    }
    function run() {
      var raw = document.getElementById("hq-kw-in").value.trim();
      if (!raw) { document.getElementById("hq-kw-out").innerHTML = '<div style="color:#D2410E;font-weight:700;font-size:14px;">키워드를 입력해 주세요.</div>'; return; }
      raw.split(",").map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (k) { items.push(k); });
      document.getElementById("hq-kw-in").value = "";
      render();
    }
    document.getElementById("hq-kw-check").onclick = run;
    document.getElementById("hq-kw-in").addEventListener("keydown", function (e) { if (e.key === "Enter") run(); });
    document.getElementById("hq-kw-in").focus();
  }
  function esc2(s) { return (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  // ── 회원 관리 패널 (관리자 전용) ──
  function openMembersPanel() {
    if (document.getElementById("hq-mem-modal")) return;
    var ov = document.createElement("div");
    ov.id = "hq-mem-modal";
    ov.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(6,14,26,.55);display:flex;align-items:center;justify-content:center;font-family:Pretendard,sans-serif;padding:20px;";
    ov.innerHTML =
      '<div style="background:#fff;border-radius:16px;max-width:760px;width:100%;max-height:86vh;overflow:auto;box-shadow:0 30px 80px rgba(0,0,0,.4);">' +
        '<div style="position:sticky;top:0;background:#0F2C4D;color:#fff;padding:16px 20px;display:flex;align-items:center;gap:12px;">' +
          '<strong style="font-size:16px;font-weight:800;flex:1;">📇 회원 관리 · 이름/전화번호</strong>' +
          '<button id="hq-mem-xlsx" style="cursor:pointer;border:none;background:#1F7A46;color:#fff;font-weight:800;padding:8px 14px;border-radius:8px;font-family:inherit;">엑셀 다운로드</button>' +
          '<button id="hq-mem-close" style="cursor:pointer;border:1px solid #3E5F82;background:transparent;color:#CBD7E6;font-weight:700;padding:8px 12px;border-radius:8px;font-family:inherit;">닫기</button>' +
        '</div>' +
        '<div id="hq-mem-body" style="padding:18px 20px;color:#16181F;">불러오는 중…</div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.remove(); });
    document.getElementById("hq-mem-close").onclick = function () { ov.remove(); };
    document.getElementById("hq-mem-xlsx").onclick = function () { Members.exportExcel(); };
    Members.list(function (rows) {
      var body = document.getElementById("hq-mem-body");
      if (!body) return;
      if (!rows.length) { body.innerHTML = '<p style="margin:0;color:#6B7080;">아직 가입한 회원이 없습니다.</p>'; return; }
      var provMap = { local: "직접가입", google: "구글", naver: "네이버", kakao: "카카오" };
      var html = '<p style="margin:0 0 12px;color:#6B7080;font-size:13.5px;">총 <strong style="color:#0F2C4D;">' + rows.length + '명</strong> · 최신순</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13.5px;">' +
        '<thead><tr style="background:#F6F5F0;text-align:left;"><th style="padding:9px 10px;border-bottom:1px solid #E7E4DC;">이름</th><th style="padding:9px 10px;border-bottom:1px solid #E7E4DC;">전화번호</th><th style="padding:9px 10px;border-bottom:1px solid #E7E4DC;">경로</th><th style="padding:9px 10px;border-bottom:1px solid #E7E4DC;">가입일</th></tr></thead><tbody>';
      rows.forEach(function (m) {
        var phone = m.phone && m.phone.length === 11 ? m.phone.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3") : (m.phone || "");
        var dt = m.createdAt ? new Date(m.createdAt).toLocaleDateString("ko-KR") : "";
        html += '<tr><td style="padding:9px 10px;border-bottom:1px solid #F0EDE5;font-weight:700;">' + (m.name || "") + '</td><td style="padding:9px 10px;border-bottom:1px solid #F0EDE5;">' + phone + '</td><td style="padding:9px 10px;border-bottom:1px solid #F0EDE5;color:#6B7080;">' + (provMap[m.provider] || m.provider || "") + '</td><td style="padding:9px 10px;border-bottom:1px solid #F0EDE5;color:#6B7080;">' + dt + '</td></tr>';
      });
      html += '</tbody></table>';
      body.innerHTML = html;
    });
  }

  // ── 우클릭·복사 허용 설정 (경고 팝업 포함) ──
  var RC_KEY = "hanaro_allow_rightclick";
  function openRightClickPanel() {
    if (document.getElementById("hq-rc-modal")) return;
    var allowed = localStorage.getItem(RC_KEY) === "1";
    var wrap = document.createElement("div");
    wrap.id = "hq-rc-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(12,20,30,.6);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Pretendard,sans-serif;";
    wrap.innerHTML =
      '<div style="background:#fff;color:#16181F;border-radius:18px;max-width:440px;width:100%;padding:26px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><h3 style="margin:0;font-size:20px;font-weight:800;">🖱 우클릭·복사 설정</h3><button id="hq-rcx" style="border:none;background:none;font-size:24px;cursor:pointer;color:#9A968A;">×</button></div>' +
      '<p style="font-size:13.5px;color:#6B7080;margin:0 0 18px;line-height:1.6;">현재 상태: <strong style="color:' + (allowed ? "#2FA35B" : "#D2410E") + ';">' + (allowed ? "우클릭·복사 허용" : "우클릭·복사 차단") + '</strong></p>' +
      '<div style="display:grid;gap:10px;">' +
      '<button id="hq-rc-allow" style="cursor:pointer;border:none;background:#2FA35B;color:#fff;font-weight:800;font-size:15px;padding:13px;border-radius:11px;font-family:inherit;">우클릭·복사 허용하기</button>' +
      '<button id="hq-rc-block" style="cursor:pointer;border:1.5px solid #DBD8CF;background:#fff;color:#14161C;font-weight:800;font-size:15px;padding:13px;border-radius:11px;font-family:inherit;">우클릭·복사 차단하기</button>' +
      '</div>' +
      '<p style="font-size:12px;color:#9A968A;margin:14px 0 0;line-height:1.7;">※ 검색엔진 색인·노출에는 영향이 없습니다. 방문자의 복사·우클릭 동작만 제어됩니다.</p>' +
      '</div>';
    document.body.appendChild(wrap);
    document.getElementById("hq-rcx").onclick = function () { wrap.remove(); };
    wrap.onclick = function (e) { if (e.target === wrap) wrap.remove(); };
    document.getElementById("hq-rc-allow").onclick = function () {
      var ok = confirm("⚠ 경고\n\n우클릭·복사를 허용하면 본문·이미지가 자유롭게 복사·저장될 수 있습니다.\n\n또한 사이트 구동에 영향을 주는 심각한 문제(스크립트 충돌·레이아웃 깨짐 등)는 이 편집 도구로는 수정할 수 없으며, 원본 코드 수정이 필요합니다.\n\n그래도 우클릭·복사를 허용하시겠습니까?");
      if (ok) { localStorage.setItem(RC_KEY, "1"); alert("우클릭·복사가 허용되었습니다. (새로고침 후 방문자에게 적용)"); wrap.remove(); }
    };
    document.getElementById("hq-rc-block").onclick = function () {
      localStorage.setItem(RC_KEY, "0"); alert("우클릭·복사가 차단되었습니다. (새로고침 후 방문자에게 적용)"); wrap.remove();
    };
  }

  // ── 6) 각 섹션마다 개별 '수정' 버튼 ──
  function addSectionEditButtons() {
    var main = document.querySelector("main");
    var host = main || document.body;
    var sections = host.querySelectorAll(":scope > section, :scope > footer");
    if (!sections.length && main) sections = main.querySelectorAll("section");
    Array.prototype.forEach.call(sections, function (sec, i) {
      if (sec.querySelector(":scope > .hq-sec-edit")) return;
      if (getComputedStyle(sec).position === "static") sec.style.position = "relative";
      var btn = document.createElement("button");
      btn.className = "hq-sec-edit";
      btn.textContent = "✎ 수정";
      btn.style.cssText = "position:absolute;top:8px;right:8px;z-index:60;cursor:pointer;border:none;background:#0F2C4D;color:#fff;font-weight:800;font-size:12px;padding:6px 12px;border-radius:8px;font-family:Pretendard,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.2);opacity:.85;";
      // 이미지 추가 버튼 (편집 중에만 표시)
      var imgBtn = document.createElement("button");
      imgBtn.className = "hq-sec-img";
      imgBtn.textContent = "🖼 이미지";
      imgBtn.style.cssText = "position:absolute;top:8px;right:78px;z-index:60;cursor:pointer;border:none;background:#5A4B8A;color:#fff;font-weight:800;font-size:12px;padding:6px 12px;border-radius:8px;font-family:Pretendard,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.2);display:none;";
      imgBtn.contentEditable = "false";
      var fileIn = document.createElement("input");
      fileIn.type = "file"; fileIn.accept = "image/*"; fileIn.style.display = "none";
      imgBtn.onclick = function (e) { e.stopPropagation(); fileIn.click(); };
      fileIn.onchange = function () {
        var f = fileIn.files && fileIn.files[0]; if (!f) return;
        if (f.size > 900 * 1024) { alert("이미지가 큽니다(900KB 이하 권장). 더 작은 이미지를 사용하거나 Firebase Storage 연동이 필요합니다."); }
        var r = new FileReader();
        r.onload = function () {
          var img = document.createElement("img");
          img.src = r.result;
          img.alt = "하나로퀵물류 1588-4130 퀵서비스 이미지";
          img.style.cssText = "max-width:100%;height:auto;border-radius:14px;display:block;margin:14px 0;";
          // 선택 위치가 이 섹션 안이면 그 자리에, 아니면 섹션 끝에 삽입
          var sel = window.getSelection();
          var placed = false;
          if (sel && sel.rangeCount) {
            var rng = sel.getRangeAt(0);
            if (sec.contains(rng.startContainer)) { rng.collapse(false); rng.insertNode(img); placed = true; }
          }
          if (!placed) sec.appendChild(img);
        };
        r.readAsDataURL(f);
        fileIn.value = "";
      };
      var editing = false;
      btn.onclick = function (e) {
        e.stopPropagation();
        editing = !editing;
        sec.contentEditable = editing ? "true" : "false";
        sec.style.outline = editing ? "2px dashed #FF5A1F" : "";
        btn.textContent = editing ? "💾 저장" : "✎ 수정";
        btn.style.background = editing ? "#2FA35B" : "#0F2C4D";
        btn.contentEditable = "false";
        imgBtn.style.display = editing ? "inline-block" : "none";
        if (editing) { sec.focus(); }
        else {
          btn.textContent = "저장 중…";
          persistEdits(main ? main.innerHTML : "", function (cloud) {
            btn.textContent = cloud ? "서버 등록됨 ✓" : "저장됨 ✓";
            setTimeout(function () { btn.textContent = "✎ 수정"; }, 1300);
            var m = cloud
              ? "이 섹션 수정 내용을 서버에 등록(발행)했습니다. 모든 방문자에게 반영됩니다.\n\n검색엔진(네이버·구글·빙·다음)에 색인 요청 페이지를 여시겠습니까?"
              : "이 섹션 수정 내용을 저장했습니다.\n(⚠ Firebase 미설정 — 현재 이 브라우저에만 저장됩니다.)\n\n검색엔진 색인 요청 페이지를 여시겠습니까?";
            if (confirm(m)) openIndexPanel();
          });
        }
      };
      sec.appendChild(btn);
      sec.appendChild(imgBtn);
      sec.appendChild(fileIn);
    });
  }

  // ── 실행 ──
  applySavedEdits();

  // ── 복사·드래그·우클릭 방지 (일반 방문자 대상 / 관리자 로그인 시 자동 해제) ──
  function enableCopyProtection() {
    if (isLoggedIn()) return; // 관리자는 편집을 위해 예외
    if (localStorage.getItem("hanaro_allow_rightclick") === "1") return; // 관리자가 허용 설정
    var block = function (e) { e.preventDefault(); return false; };
    document.addEventListener("contextmenu", block);
    document.addEventListener("selectstart", block);
    document.addEventListener("dragstart", block);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    // 개발자도구 단축키 일부 차단(F12·Ctrl+U 등) — 우회 가능하나 기본 방지
    document.addEventListener("keydown", function (e) {
      if (e.keyCode === 123) return block(e); // F12
      if ((e.ctrlKey || e.metaKey) && ["u", "s", "c", "a", "x"].indexOf((e.key || "").toLowerCase()) >= 0) {
        // 입력창(폼)에서는 정상 동작 허용
        var t = e.target.tagName;
        if (t !== "INPUT" && t !== "TEXTAREA" && !e.target.isContentEditable) return block(e);
      }
    });
    // CSS 텍스트 선택 비활성화
    var st = document.createElement("style");
    st.textContent = "body{-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none;-webkit-touch-callout:none;} input,textarea,[contenteditable=true]{-webkit-user-select:text;user-select:text;}";
    document.head.appendChild(st);
  }
  enableCopyProtection();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { if (isLoggedIn()) { injectBar(); addSectionEditButtons(); } });
  } else {
    if (isLoggedIn()) { injectBar(); addSectionEditButtons(); }
  }

  // 로그인 페이지에서 사용할 인증 함수 노출
  window.HQAdmin = {
    // 기존 아이디/비번 로그인 (Firebase 미설정 시 폴백)
    login: function (id, pw) {
      if (id === "p31304" && pw === "pp15773410p!@") {
        var s = { token: "adm_" + Math.random().toString(36).slice(2) + Date.now().toString(36), exp: Date.now() + 1000 * 60 * 60 * 8 };
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
        return true;
      }
      return false;
    },
    // Firebase Authentication 이메일 로그인 (권장 — 실제 보안)
    // 콘솔 > Authentication > 사용자 추가에서 만든 이메일/비번으로 로그인
    loginEmail: function (email, pw, cb) {
      try {
        if (!window.HQ_FIREBASE_READY || typeof firebase === "undefined" || !firebase.auth) {
          cb(false, "Firebase 미설정 — 아이디/비밀번호 로그인을 사용하세요.");
          return;
        }
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.HQ_FIREBASE_CONFIG);
        firebase.auth().signInWithEmailAndPassword(email, pw)
          .then(function (u) {
            var s = { token: "fb_" + (u.user ? u.user.uid : "") + Date.now().toString(36), email: email, exp: Date.now() + 1000 * 60 * 60 * 8 };
            try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
            cb(true);
          })
          .catch(function (err) {
            var m = "로그인 실패";
            if (err && err.code === "auth/invalid-email") m = "이메일 형식이 올바르지 않습니다.";
            else if (err && (err.code === "auth/wrong-password" || err.code === "auth/user-not-found" || err.code === "auth/invalid-credential")) m = "이메일 또는 비밀번호가 올바르지 않습니다.";
            else if (err && err.code === "auth/too-many-requests") m = "시도가 많습니다. 잠시 후 다시 시도하세요.";
            cb(false, m);
          });
      } catch (e) { cb(false, "로그인 처리 오류"); }
    },
    firebaseEnabled: function () { return !!window.HQ_FIREBASE_READY; },
    // 구글 계정 로그인 — 지정된 관리자 이메일만 허용
    ADMIN_EMAIL: "parkgs31304@gmail.com",
    loginGoogle: function (cb) {
      try {
        if (!window.HQ_FIREBASE_READY || typeof firebase === "undefined" || !firebase.auth) {
          cb(false, "Firebase 미설정 — 콘솔 설정 후 이용 가능합니다."); return;
        }
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.HQ_FIREBASE_CONFIG);
        var provider = new firebase.auth.GoogleAuthProvider();
        var self = this;
        firebase.auth().signInWithPopup(provider)
          .then(function (res) {
            var email = res.user && res.user.email;
            if (email !== self.ADMIN_EMAIL) {
              firebase.auth().signOut();
              cb(false, "허용된 관리자 계정(" + self.ADMIN_EMAIL + ")이 아닙니다.");
              return;
            }
            var s = { token: "g_" + (res.user ? res.user.uid : "") + Date.now().toString(36), email: email, exp: Date.now() + 1000 * 60 * 60 * 8 };
            try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
            cb(true);
          })
          .catch(function (err) {
            var m = "구글 로그인 실패";
            if (err && err.code === "auth/operation-not-allowed") m = "Firebase 콘솔에서 Google 로그인을 사용 설정하세요.";
            else if (err && err.code === "auth/popup-blocked") m = "팝업이 차단되었습니다. 팝업 허용 후 다시 시도하세요.";
            else if (err && err.code === "auth/popup-closed-by-user") m = "로그인 창이 닫혔습니다.";
            else if (err && err.message) m = m + " — " + err.message;
            cb(false, m);
          });
      } catch (e) { cb(false, "구글 로그인 처리 오류"); }
    },
    // 문자(SMS) 인증 로그인 — 관리자 번호 010-5769-1124 로만 전송
    // ⚠ Firebase Phone Auth 사용 → SMS 발송 비용은 Firebase(Blaze 요금제) 관리자 계정에 청구됩니다.
    ADMIN_PHONE_INTL: "+821057691124",
    sendSMS: function (recaptchaContainerId, cb) {
      try {
        if (!window.HQ_FIREBASE_READY || typeof firebase === "undefined" || !firebase.auth) {
          cb(false, "Firebase 미설정 — 이메일 또는 아이디 로그인을 사용하세요."); return;
        }
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.HQ_FIREBASE_CONFIG);
        if (!window._hqRecaptcha) {
          window._hqRecaptcha = new firebase.auth.RecaptchaVerifier(recaptchaContainerId, { size: "invisible" });
        }
        firebase.auth().signInWithPhoneNumber(this.ADMIN_PHONE_INTL, window._hqRecaptcha)
          .then(function (confirmationResult) { window._hqConfirm = confirmationResult; cb(true); })
          .catch(function (err) {
            var m = "인증번호 전송 실패";
            if (err && err.code === "auth/billing-not-enabled") m = "Firebase 유료 요금제(Blaze) 활성화가 필요합니다. SMS 비용은 관리자 계정에 청구됩니다.";
            else if (err && err.code === "auth/operation-not-allowed") m = "Firebase 콘솔에서 전화번호 로그인을 사용 설정하세요.";
            else if (err && err.message) m = m + " — " + err.message;
            cb(false, m);
          });
      } catch (e) { cb(false, "SMS 처리 오류"); }
    },
    verifySMS: function (code, cb) {
      try {
        if (!window._hqConfirm) { cb(false, "먼저 인증번호를 요청하세요."); return; }
        window._hqConfirm.confirm(code).then(function (u) {
          var s = { token: "sms_" + (u.user ? u.user.uid : "") + Date.now().toString(36), phone: "01057691124", exp: Date.now() + 1000 * 60 * 60 * 8 };
          try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
          cb(true);
        }).catch(function () { cb(false, "인증번호가 올바르지 않습니다."); });
      } catch (e) { cb(false, "인증 처리 오류"); }
    },
    isLoggedIn: isLoggedIn,
    Members: Members,
    // 일반 회원용 구글 로그인 (관리자 이메일 제한 없음) — 프로필 반환
    loginGoogleUser: function (cb) {
      try {
        if (!window.HQ_FIREBASE_READY || typeof firebase === "undefined" || !firebase.auth) {
          cb(false, "Firebase 미설정 — 콘솔 설정 후 이용 가능합니다."); return;
        }
        if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.HQ_FIREBASE_CONFIG);
        var provider = new firebase.auth.GoogleAuthProvider();
        firebase.auth().signInWithPopup(provider)
          .then(function (res) {
            var u = res.user || {};
            cb(true, "구글 인증 완료", { name: u.displayName || "", email: u.email || "" });
          })
          .catch(function (err) {
            var m = "구글 로그인 실패";
            if (err && err.code === "auth/operation-not-allowed") m = "Firebase 콘솔에서 Google 로그인을 사용 설정하세요.";
            else if (err && err.code === "auth/popup-blocked") m = "팝업이 차단되었습니다. 팝업 허용 후 다시 시도하세요.";
            cb(false, m);
          });
      } catch (e) { cb(false, "구글 로그인 처리 오류"); }
    },
    // 카카오 로그인 — 카카오 JS SDK 사용 (앱키는 social-config.js)
    loginKakao: function (cb) {
      try {
        if (!window.HQ_KAKAO_READY) { cb(false, "카카오 로그인은 social-config.js에 JavaScript 키 입력 후 이용 가능합니다."); return; }
        if (typeof Kakao === "undefined") { cb(false, "카카오 SDK를 불러오지 못했습니다. 새로고침 후 다시 시도하세요."); return; }
        if (!Kakao.isInitialized()) Kakao.init(window.HQ_SOCIAL.KAKAO_JS_KEY);
        Kakao.Auth.login({
          scope: "profile_nickname",
          success: function () {
            Kakao.API.request({
              url: "/v2/user/me",
              success: function (res) {
                var acc = res.kakao_account || {};
                var prof = { name: (acc.profile && acc.profile.nickname) || "", email: acc.email || "" };
                cb(true, "카카오 인증 완료", prof);
              },
              fail: function () { cb(true, "카카오 인증 완료", { name: "", email: "" }); }
            });
          },
          fail: function () { cb(false, "카카오 로그인이 취소되었거나 실패했습니다."); }
        });
      } catch (e) { cb(false, "카카오 로그인 처리 오류"); }
    },
    // 네이버 로그인 — 팝업(naver-callback.html)에서 postMessage로 프로필 수신
    loginNaver: function (cb) {
      try {
        if (!window.HQ_NAVER_READY) { cb(false, "네이버 로그인은 social-config.js에 Client ID 입력 후 이용 가능합니다."); return; }
        var origin = window.location.origin;
        var handler = function (e) {
          if (e.origin !== origin || !e.data || !e.data.__hqNaver) return;
          window.removeEventListener("message", handler);
          cb(true, "네이버 인증 완료", e.data.prof || { name: "", email: "" });
        };
        window.addEventListener("message", handler);
        var w = 480, h = 620;
        var left = (screen.width - w) / 2, top = (screen.height - h) / 2;
        window.open(window.HQ_SOCIAL.NAVER_CALLBACK, "naverLogin", "width=" + w + ",height=" + h + ",left=" + left + ",top=" + top);
      } catch (e) { cb(false, "네이버 로그인 처리 오류"); }
    },
    logout: function () {
      localStorage.removeItem(SESSION_KEY);
      try { if (typeof firebase !== "undefined" && firebase.auth) firebase.auth().signOut(); } catch (e) {}
    }
  };
})();
