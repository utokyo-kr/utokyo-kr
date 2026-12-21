// ─── 게시판 글쓰기 화면 (총동문회 OB · 학생회 YB 공용 엔진) ────────
// 화면 파일은 OB/ · YB/ 폴더에 따로 두고, 동작은 이 파일 하나를 함께 씁니다.
import { sb, currentUser, myProfile, noteActivity, fixEnter } from "/YB/auth/auth.js";
import { applyNav } from "/YB/board/nav.js?v=335";
import { boardInfo, tagInfo } from "/YB/board/board-info.js?v=335";
import { findDates } from "/YB/board/calendar.js?v=340";

export async function initWrite(ORG) {
  const HOME = ORG === "YB" ? "/YB" : "/OB";


  const topMsg = document.getElementById("topMsg");
  const form = document.getElementById("postForm");
  const editId = new URLSearchParams(location.search).get("edit");
  const preOrg = new URLSearchParams(location.search).get("org");

  const user = await currentUser();
  if (!user) { location.href = "/YB/auth/login.html"; }
  const profile = await myProfile();

  // 상단바: 로그인 상태 + 로그아웃
  {
    const el = document.getElementById("authLinks");
    el.innerHTML = "";
    const st = document.createElement("span");
    st.textContent = "[로그인중]"; st.style.color = "#7fc48a"; st.style.fontWeight = "700";
    const my = document.createElement("a");
    my.href = "/YB/auth/mypage.html";
    my.textContent = (profile && profile.name) ? profile.name + "님" : "내 정보";
    const out = document.createElement("a");
    out.href = "#"; out.textContent = "로그아웃";
    out.addEventListener("click", async (e) => { e.preventDefault(); await sb.auth.signOut(); location.href = HOME + "/board.html"; });
    el.append(st, my, out);
    // 로그인한 회원에게 — 제 소속의 사용통계
    {
      const sa = document.createElement("a");
      sa.href = "/YB/stats.html";
      sa.textContent = "사용통계";
      el.append(sa);
    }
    // 로그인만 했으면 누구나 — 제 정보 고치기
    {
      const mp = document.createElement("a");
      mp.href = "/YB/auth/mypage.html";
      mp.textContent = "[MyPage]";
      mp.title = "내 정보 보기 · 고치기";
      el.append(mp);
    }
  }

  if (!profile || !profile.approved) {
    topMsg.className = "msg err";
    topMsg.textContent = "글쓰기는 운영진 승인이 완료된 회원만 가능합니다. (현재: 승인 대기중)";
  } else {
    form.style.display = "block";

    // OB/YB 탭 — 주소의 org 우선, 없으면 회원 소속
    let org = (preOrg === "YB" || preOrg === "OB") ? preOrg
            : (profile.member_type === "YB" ? "YB" : "OB");
    const orgTabs = document.querySelectorAll("#orgTabs a");
    function setOrg(v) {
      org = v;
      orgTabs.forEach(a => a.classList.toggle("on", a.dataset.org === v));
    }
    /* 소속 담장(auth/org_wall_write.sql) — 운영진이 아니면 제 소속으로만 글을 만들 수 있습니다.
       그러니 단추를 고르게 두면 저장할 때 「row-level security」 오류만 봅니다.
       제 소속으로 고정하고, 함께 쓰는 게시판(OB/YB)은 양쪽에 다 보인다고 알려 드립니다. */
    const mySide = profile.member_type === "YB" ? "YB" : "OB";
    if (!profile.is_admin && !profile.is_owner) {
      org = mySide;
      orgTabs.forEach(a => {
        if (a.dataset.org !== mySide) a.style.display = "none";
        else a.title = "회원 소속으로 올라갑니다";
      });
      const note = document.createElement("div");
      note.className = "hint";
      note.style.cssText = "font-size:12.5px;color:#7d7768;margin:4px 0 10px;line-height:1.6;";
      note.textContent = mySide === "OB"
        ? "졸업생(OB) 명의로 올라갑니다. 「(OB/YB)」가 붙은 게시판은 학생회 쪽에서도 함께 보입니다."
        : "재학생(YB) 명의로 올라갑니다. 「(OB/YB)」가 붙은 게시판은 총동문회 쪽에서도 함께 보입니다.";
      document.getElementById("orgTabs").after(note);
    }
    setOrg(org);
    orgTabs.forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); setOrg(a.dataset.org); }));

    // 게시판 분류 · 말머리 선택 (조직별)
    const CATS_OB = { assembly:"총회", free:"자유게시판", club:"소모임", major:"전공별모임(OB/YB)", mentoring:"멘토멘티(OB/YB)", alumni:"이달의 동문(OB/YB)", forum:"포럼·세미나", jobs:"구인·채용(OB/YB)", condolence:"경조사", notice:"공지사항", research:"단행본 및 연구소개", suggest:"동문회에 바란다" };
    const CATS_YB = { mentoring:"멘토멘티(OB/YB)", alumni:"이달의 동문(OB/YB)", event:"행사", club:"소모임", major:"전공별모임(OB/YB)", suggest:"학생회에 바란다", jobs:"구인·채용(OB/YB)", free:"자유게시판", qna:"Q&A", scholarship:"장학·연구지원", market:"벼룩시장", exam:"수험생 게시판", notice:"공지사항", history:"활동 이력", career:"진학/취업 후기(OB/YB)", counsel:"진로상담(OB/YB)" };
    const CATS = ORG === "YB" ? CATS_YB : CATS_OB;

    const TAGS_OB = {
      assembly: ["결과보고", "총회안내", "현장중계", "기타"],
      free: ["일상", "질문", "정보공유", "후기", "기타"],
      club: ["골프", "등산", "친목", "운영진", "기타"],
      major: ["농학부", "건축학", "도시환경토목(C.U.E)", "전기·기계", "항공우주", "정보이공", "의학·약학·간호학", "이학부", "화학·응용화학·재료", "생산·선단과학·기술기타", "법학·정치·공공정책", "경제·경영학", "인문·사회·교육", "교양·총합문화", "기타"],
      mentoring: ["멘토 모집", "멘티 모집", "만남의 광장", "진로상담", "취업후기", "유학", "운영관리", "기타"],
      alumni: ["소개", "인터뷰", "근황", "기타"],
      jobs: ["아르바이트", "일본채용", "한국채용", "인턴", "설명회", "기업홍보", "기타"],
      condolence: ["부고", "결혼", "출산", "축하", "기타"],
      notice: ["총회", "회비", "행사", "안내", "기타"],
      forum: ["세미나", "학술", "산업", "한일교류", "기타"],
      research: ["단행본", "연구", "신기술", "신규개발제품", "기타"],
      suggest: ["건의", "문의", "아이디어", "불편", "칭찬", "기타"]
    };
    const TAGS_YB = {
      mentoring: ["멘토 모집", "멘티 모집", "만남의 광장", "진로상담", "진학/취업 후기", "유학", "기타"],
      alumni: ["소개", "인터뷰", "근황", "기타"],
      event: ["행사 안내", "참가 모집", "후기", "기타"],
      club: ["운동", "종교", "학술", "친목", "기타"],
      major: ["농학부", "건축학", "도시환경토목(C.U.E)", "전기·기계", "항공우주", "정보이공", "의학·약학·간호학", "이학부", "화학·응용화학·재료", "공학 기타", "생산·선단과학·기술기타", "법학·정치·공공정책", "경제·경영학", "인문·사회·교육", "교양·총합문화", "기타"],
      suggest: ["건의", "문의", "아이디어", "불편", "칭찬", "기타"],
      jobs: ["아르바이트", "일본채용", "한국채용", "인턴", "설명회", "기업홍보", "기타"],
      free: ["일상", "질문", "정보공유", "공모전정보", "후기", "기타"],
      qna: ["입학", "비자·체류", "생활", "학업", "기타"],
      scholarship: ["교내", "일본정부", "한국정부", "민간재단", "학진(JSPS)", "연구계획서", "기타"],
      market: ["삽니다", "팝니다", "나눔", "구합니다", "기타"],
      exam: ["입시", "유학준비", "학교생활", "기타"],
      notice: ["학생회", "행사", "장학", "안내", "기타"],
      history: ["활동", "기타"],
      career: ["대학원 진학", "학부 진학", "취업", "인턴", "기타"],
      counsel: ["진학 상담", "취업 상담", "연구실 선택", "진로 고민", "기타"],
    };
    const TAGS = ORG === "YB" ? TAGS_YB : TAGS_OB;

    // 분류 버튼 다시 그리기
    document.getElementById("catPick").innerHTML =
      Object.entries(CATS).map(([k, v]) => `<a href="#" data-v="${k}">${v}</a>`).join("");
    applyNav(ORG, ORG === "YB" ? "글쓰기 | 도쿄대학 한국인학생회"
                              : "글쓰기 | 재한 도쿄대학 총동문회");
    fixEnter(document.getElementById("content"));   // 한글 엔터 바로잡기
    let category = "free", headTag = "";
    const catPick = document.getElementById("catPick");
    const tagPick = document.getElementById("tagPick");

    /** 이 게시판·말머리가 무엇을 받는 곳인지 알려준다 */
    function sayWhatFor() {
      const el = document.getElementById("whatFor");
      if (!el) return;
      const bd = boardInfo(category);
      const tg = headTag ? tagInfo(category, headTag) : "";
      el.innerHTML = (bd ? `<b>${CATS[category] || ""}</b> — ${bd}` : "") +
        (tg ? `<br><b>[${headTag}]</b> ${tg}` : "");
    }

    /* 고치는 글이 원래 달고 있던 게시판·말머리.
       목록에서 빠진 옛 말머리를 단 글을 고칠 때,
       그 말머리가 아무 말 없이 지워지지 않도록 기억해 둡니다. */
    let origCat = "", origTag = "";

    /** 이 게시판이 지금 쓰는 말머리 (+ 같은 게시판이면 이 글의 옛 말머리도) */
    function tagList() {
      const list = (TAGS[category] || []).slice();
      if (origTag && category === origCat && !list.includes(origTag)) list.push(origTag);
      return list;
    }

    function renderTags() {
      const list = tagList();
      sayWhatFor();
      tagPick.classList.toggle("need", !headTag);   // 미선택 시 연초록 강조
      if (headTag) {                                 // 고르시면 붉은 알림을 거둡니다
        tagPick.classList.remove("warn");
        const w = document.getElementById("tagWarn");
        if (w) w.classList.remove("on");
      }
      tagPick.innerHTML = list.map(t => `<a href="#" data-v="${t}"${t === headTag ? ' class="on"' : ''}>${t}</a>`).join("");
      tagPick.querySelectorAll("a").forEach(a => a.addEventListener("click", e => {
        e.preventDefault();
        headTag = (headTag === a.dataset.v) ? "" : a.dataset.v;   // 다시 누르면 해제
        renderTags();
      }));
    }
    const PUBLIC_CATS = ORG === "YB" ? ["notice", "jobs", "parttime", "exam"] : ["notice", "promo"];

    /* 익명으로 쓰기 — 화면에 그 칸이 있을 때만 (지금은 학생회 글쓰기에만 있습니다).
       공지사항 · 활동 이력은 학생회 공식 글이라 익명을 두지 않습니다.
       실제로 이름을 감추는 일은 DB 트리거(auth/anon_posting.sql)가 합니다. */
    const ANON_OFF = ["notice", "history"];
    const anonRow = document.getElementById("anonRow");
    const anonBox = document.getElementById("isAnon");
    let origAnon = false, hasAnonCol = false;   // 고치는 글이 원래 익명이었는지 / is_anon 칸이 있는지
    function syncAnon() {
      if (!anonRow) return;
      const off = ANON_OFF.includes(category);
      anonRow.style.display = off ? "none" : "";
      if (off && anonBox) anonBox.checked = false;
    }

    function setCat(v) {
      category = v;
      catPick.querySelectorAll("a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
      /* 게시판을 옮기면 그 게시판에 없는 말머리는 뗍니다.
         같은 게시판 안에서 고치기만 할 때는 옛 말머리가 그대로 남습니다. */
      if (!tagList().includes(headTag)) headTag = "";
      renderTags();
      const vi = document.getElementById("visInfo");
      if (vi) vi.value = PUBLIC_CATS.includes(category) ? "전체 공개 — 로그인 없이도 읽을 수 있습니다" : "회원 전용";
      syncAnon();
    }
    catPick.querySelectorAll("a").forEach(a => a.addEventListener("click", e => { e.preventDefault(); setCat(a.dataset.v); }));

    const preCat = new URLSearchParams(location.search).get("cat");
    setCat(CATS[preCat] ? preCat : Object.keys(CATS)[0]);

    /* 달력에서 날짜를 눌러 오셨으면 그 날짜를 제목 앞에 적어 둡니다.
       「10월 16일」 처럼 적혀 있으면 달력이 그 날로 알아봅니다. */
    {
      const d = new URLSearchParams(location.search).get("date") || "";
      const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const tEl = document.getElementById("title");
      if (m && tEl && !editId && !tEl.value) {
        tEl.value = (+m[2]) + "월 " + (+m[3]) + "일 ";
        tEl.focus();
        try { tEl.setSelectionRange(tEl.value.length, tEl.value.length); } catch (e) {}
      }
    }

    // ── 파일 첨부 ──
    let files = [];                              // 이미 올라간 것 {name,path,size,type}
    let picked = [];                             // 이번에 새로 고른 것 (File)
    const fdrop = document.getElementById("fdrop");
    const fInput = document.getElementById("files");
    const flist = document.getElementById("flist");
    const sizeText = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + "MB"
                          : n >= 1024 ? Math.round(n / 1024) + "KB" : n + "B";

    /** 붙인 파일이 사진인지 — 사진에만 본문 번호 [사진N] 을 매깁니다 */
    const isImg = (f) => !!f && ((typeof f.type === "string" && f.type.indexOf("image/") === 0)
                    || /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i.test(f.name || ""));
    const countImgs = () => files.concat(picked).filter(isImg).length;
    /** 본문 커서 자리에 글자를 넣는다 — 줄 한가운데면 앞뒤로 줄을 바꿔 사진이 제 줄에 서게 */
    function putInBody(text) {
      const ta = document.getElementById("content");
      if (!ta) return;
      const v = ta.value;
      const st = typeof ta.selectionStart === "number" ? ta.selectionStart : v.length;
      const en = typeof ta.selectionEnd === "number" ? ta.selectionEnd : st;
      const before = v.slice(0, st), after = v.slice(en);
      const pre = before && !before.endsWith("\n") ? "\n" : "";
      const post = after && !after.startsWith("\n") ? "\n" : "";
      ta.value = before + pre + text + post + after;
      const at = (before + pre + text + post).length;
      ta.focus();
      try { ta.setSelectionRange(at, at); } catch (e) {}
    }
    function drawFiles() {
      if (!flist) return;
      /* 파일 이름은 글쓴이가 정한 값입니다. 그대로 꽂으면
         이름에 넣은 태그가 살아나므로 반드시 걸러서 넣습니다. */
      const fesc = (s) => String(s == null ? "" : s)
        .replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;",
                                     '"': "&quot;", "'": "&#39;" }[c]));
      // 사진은 올라간 것 → 새로 고른 것 차례로 1, 2, 3… 번호를 받습니다 (저장되는 차례와 같습니다)
      let no = 0;
      const row = (f, k, i, size) => {
        const n = isImg(f) ? ++no : 0;
        return `<div class="fitem"><span class="fn">${n ? `<b class="fno">사진${n}</b> ` : ""}${fesc(f.name)}</span>` +
          `<span class="fs">${size}</span>` +
          (n ? `<button type="button" class="fput" data-n="${n}" title="본문 커서 자리에 [사진${n}] 을 넣습니다">본문에 넣기</button>` : "") +
          `<button type="button" class="fx" data-k="${k}" data-i="${i}" title="빼기">✕</button></div>`;
      };
      const rows = files.map((f, i) => row(f, "old", i, sizeText(f.size || 0)))
        .concat(picked.map((f, i) => row(f, "new", i, sizeText(f.size))));
      flist.innerHTML = rows.join("");
      flist.querySelectorAll(".fput").forEach(b => b.addEventListener("click", () => putInBody(`[사진${b.dataset.n}]`)));
      flist.querySelectorAll(".fx").forEach(b => b.addEventListener("click", () => {
        const i = +b.dataset.i;
        if (b.dataset.k === "old") files.splice(i, 1); else picked.splice(i, 1);
        drawFiles();
      }));
      try { paintAlbum(); } catch (e) {}
    }
    function addFiles(list) {
      for (const f of list) {
        if (f.size > 26214400) { alert(`${f.name} 은 25MB 가 넘어 넣을 수 없습니다.`); continue; }
        if (!picked.some(x => x.name === f.name && x.size === f.size)) picked.push(f);
      }
      drawFiles();
    }
    if (fdrop) {
      fdrop.addEventListener("click", () => fInput.click());
      fInput.addEventListener("change", () => { addFiles(fInput.files); fInput.value = ""; });

      // 파일을 끌어오면 화면 어디에 놓아도 첨부되게 한다.
      // (창 전체에서 기본 동작을 막지 않으면, 조금만 빗나가도 브라우저가 그 파일을 열어버립니다)
      const hasFile = (e) => {
        const t = e.dataTransfer && e.dataTransfer.types;
        return t && (Array.from(t).includes("Files"));
      };
      let over = 0;
      window.addEventListener("dragenter", (e) => {
        if (!hasFile(e)) return;
        e.preventDefault();
        if (++over === 1) fdrop.classList.add("on");
      });
      window.addEventListener("dragover", (e) => {
        if (!hasFile(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      });
      window.addEventListener("dragleave", (e) => {
        if (!hasFile(e)) return;
        if (--over <= 0) { over = 0; fdrop.classList.remove("on"); }
      });
      window.addEventListener("drop", (e) => {
        if (!hasFile(e)) return;
        e.preventDefault();
        over = 0; fdrop.classList.remove("on");
        addFiles(e.dataTransfer.files);
        fdrop.scrollIntoView({ behavior: "smooth", block: "center" });
      });

      // 화면을 캡처해서 붙여넣기(Ctrl+V) 해도 사진으로 첨부되게 한다.
      // 캡처한 그림은 이름이 없어서, 붙여넣은 날짜·시각으로 이름을 지어줍니다.
      window.addEventListener("paste", (e) => {
        const dt = e.clipboardData;
        if (!dt) return;
        const shots = Array.from(dt.files || [])
          .filter(f => f.type && f.type.indexOf("image/") === 0);
        if (!shots.length) return;
        e.preventDefault();
        const d = new Date();
        const two = (n) => String(n).padStart(2, "0");
        const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-` +
                      `${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
        const had = countImgs();
        addFiles(shots.map((f, i) => {
          const ext = (f.type.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "") || "png";
          const named = `캡처-${stamp}${shots.length > 1 ? "-" + (i + 1) : ""}.${ext}`;
          try { return new File([f], named, { type: f.type }); }
          catch (err) { return f; }          // 옛 브라우저에서는 원래 이름 그대로
        }));
        // 붙여넣은 캡처는 본문 커서 자리에 바로 [사진N] 으로 들어갑니다
        const marks = [];
        for (let n = had + 1; n <= countImgs(); n++) marks.push(`[사진${n}]`);
        if (marks.length) putInBody(marks.join("\n"));
        else fdrop.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }

    /** 고른 파일을 올리고 첨부 목록을 돌려준다 */
    async function uploadPicked(msg) {
      const out = files.slice();
      for (let i = 0; i < picked.length; i++) {
        const f = picked[i];
        if (msg) msg.textContent = `파일 올리는 중… (${i + 1}/${picked.length}) ${f.name}`;
        // 저장공간은 파일 이름에 영문·숫자만 받습니다. 한글 이름은 여기서만 바꾸고,
        // 화면에 보이는 이름(f.name)은 원래 그대로 남겨둡니다.
        const ext = (f.name.match(/\.([A-Za-z0-9]{1,8})$/) || [, "dat"])[1].toLowerCase();
        const path = `${org}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
        const up = await sb.storage.from("board").upload(path, f, { cacheControl: "3600" });
        if (up.error) throw new Error(`${f.name} — ${up.error.message}`);
        out.push({ name: f.name, path, size: f.size, type: f.type || "" });
      }
      picked = [];
      files = out.slice();       // 올라간 것은 목록에 남깁니다 (저장이 실패해도 다시 올리지 않도록)
      return out;
    }

    /* ── 📅 캘린더 · 📷 앨범 연동 ─────────────────────────────────
       글쓰기·수정 화면 아래 두 단추로 켜고 끕니다.
       · 📅 캘린더 : 고른 날에 이 글이 달력에 실립니다 (posts.cal_date).
                    지난 날짜도 되고, 어느 게시판 글이든 됩니다.
                    끄면 예전처럼 달력이 제목·본문의 날짜를 스스로 읽습니다.
       · 📷 앨범   : 켜고 등록하면
                    ① 글을 저장하고  ② 글 제목과 같은 이름의 앨범을 갤러리에 만들고
                    ③ 붙인 사진을 그 앨범에 넣고  ④ 글과 앨범을 서로 잇습니다.
                    이미 이어진 글이면 앨범에 아직 없는 사진만 더합니다.
                    사진은 다시 올리지 않고 글에 붙은 파일을 그대로 가리킵니다
                    (글 화면의 「갤러리에 공유」와 같은 방식 — 빠르고 자리도 안 먹습니다). */
    const calOn = document.getElementById("calOn");
    const calTg = document.getElementById("calTg");
    const calDate = document.getElementById("calDate");
    const calTime = document.getElementById("calTime");
    const calHint = document.getElementById("calHint");
    const calSub = document.getElementById("calSub");
    const albOn = document.getElementById("albOn");
    const albTg = document.getElementById("albTg");
    const albCat = document.getElementById("albCat");
    const albDate = document.getElementById("albDate");
    const albHint = document.getElementById("albHint");
    const albSub = document.getElementById("albSub");
    const submitBtn = document.getElementById("submitBtn");
    const submitLabel = submitBtn ? submitBtn.textContent : "등록하기";
    let editPost = null;            // 고치는 글 (수정 모드에서 채워집니다)
    let linked = null;              // 이미 이어진 앨범 { key, cat, org, title, paths:Set, count }
    let albCatTouched = false;      // 앨범 분류를 손수 골랐는가
    let albDateTouched = false;     // 앨범 날짜를 손수 고쳤는가 (아니면 캘린더 날짜를 따라갑니다)
    const lesc = (s) => String(s == null ? "" : s)
      .replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
                          "-" + String(d.getDate()).padStart(2, "0");
    const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
    const dotDay = (v) => String(v || "").replace(/-/g, ".");

    /** 켜고 끄는 단추 모양을 숨은 체크칸에 맞춥니다 */
    function paintToggle(tg, box, panelId) {
      if (!tg) return;
      tg.classList.toggle("on", box.checked);
      tg.setAttribute("aria-pressed", box.checked ? "true" : "false");
      const pn = document.getElementById(panelId);
      if (pn) pn.hidden = !box.checked;
    }

    /** 글에 적힌 날짜 — 달력이 읽는 것과 같은 방식으로 */
    function guessDay() {
      try {
        const base = editPost && editPost.created_at ? new Date(editPost.created_at) : new Date();
        const h = findDates(document.getElementById("title").value,
                            document.getElementById("content").value, base,
                            { earliest: category === "condolence" })[0];
        return h ? h.key : "";
      } catch (e) { return ""; }
    }
    /** 이 글의 행사 날 — 고른 달력 날짜 → 글에 적힌 날짜 → 글 올린 날 */
    function eventDay() {
      if (calOn && calOn.checked && isDay(calDate.value)) return calDate.value;
      return guessDay() || (editPost && String(editPost.created_at || "").slice(0, 10)) || dayKey(new Date());
    }

    /** 앨범 날짜 — 손수 고친 날짜 → (캘린더 날짜 → 글에 적힌 날짜 → 글 올린 날) */
    function albumDay() {
      if (albDate && albDateTouched && isDay(albDate.value)) return albDate.value;
      return eventDay();
    }

    function paintCal() {
      if (!calOn) return;
      paintToggle(calTg, calOn, "calRow");
      const v = calDate.value;
      if (calOn.checked && isDay(v)) {
        const past = v < dayKey(new Date());
        calSub.textContent = `${dotDay(v)}${calTime.value ? " " + calTime.value : ""} 일정으로 달력에 실립니다` +
                             (past ? " (지난 날짜)" : "");
        calHint.innerHTML = `<b>${dotDay(v)}${calTime.value ? " " + lesc(calTime.value) : ""}</b> 에 달력에 실립니다` +
          (past ? " (지난 날짜도 그대로 실립니다)" : "") + " — 게시판 갈래와 상관없이 그날에 보입니다. 시각은 적지 않아도 됩니다.";
      } else if (calOn.checked) {
        calSub.textContent = "달력에 실을 날짜를 골라 주세요";
        calHint.textContent = "달력에 실을 날짜를 골라 주세요. 지난 날짜도 됩니다.";
      } else {
        calSub.textContent = "행사 날에 달력에 띄웁니다 · 지난 날짜도 됩니다";
        calHint.textContent = "";
      }
    }
    if (calOn) {
      calTg.addEventListener("click", () => {
        calOn.checked = !calOn.checked;
        if (calOn.checked && !isDay(calDate.value)) calDate.value = guessDay() || dayKey(new Date());
        paintCal();
        paintAlbum();                      // 앨범 날짜도 캘린더 날짜를 따라갑니다
        if (calOn.checked) setTimeout(() => calDate.focus(), 0);
      });
      [calDate, calTime].forEach(el => el.addEventListener("input", () => { paintCal(); paintAlbum(); }));
      // 달력에서 날짜를 눌러 오셨으면 그 날로 켜 둡니다
      const d0 = new URLSearchParams(location.search).get("date") || "";
      if (!editId && isDay(d0)) { calOn.checked = true; calDate.value = d0; }
      paintCal();
    }

    // 갤러리 갈래 — OB/gallery-lib.js · YB/gallery-lib.js 의 CATS 와 같게 둡니다
    const GCATS = {
      OB: [["assembly", "총회"], ["staff", "운영진"], ["club", "소모임"], ["faculty", "전공별모임"],
           ["forum", "포럼·세미나"], ["old", "옛날사진"], ["daily", "일상"]],
      YB: [["assembly", "총회"], ["event", "행사·소모임"], ["daily", "일상"], ["etc", "기타"]],
    };
    /** 게시판 갈래로 어림한 앨범 갈래 (고르개에서 바꿀 수 있습니다) */
    function defaultGcat() {
      const t = document.getElementById("title").value || "";
      if (org === "YB") {
        if (category === "notice") return /총회/.test(t) ? "assembly" : "event";
        return ({ assembly: "assembly", event: "event", club: "event", history: "event" })[category] || "daily";
      }
      if (category === "notice") return /총회/.test(t) ? "assembly" : "staff";
      return ({ assembly: "assembly", club: "club", major: "faculty", forum: "forum" })[category] || "daily";
    }
    const albumTitle = () => document.getElementById("title").value.trim().slice(0, 100);
    /** 앨범에 아직 안 들어간 사진 수 (올라간 것 + 새로 고른 것) */
    function freshImgs() {
      const have = linked ? linked.paths : new Set();
      return files.filter(f => isImg(f) && f.path && !have.has(f.path)).length +
             picked.filter(isImg).length;
    }
    function paintAlbum() {
      if (!albOn) return;
      paintToggle(albTg, albOn, "albRow");
      const gOrg = org === "YB" ? "YB" : "OB";
      const list = GCATS[gOrg];
      const want = albCatTouched ? albCat.value : defaultGcat();
      albCat.innerHTML = list.map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
      albCat.value = list.some(c => c[0] === want) ? want : "daily";
      // 이미 이어진 앨범이면 날짜·갈래는 그 앨범 것을 따릅니다
      const fl = document.getElementById("albFields"), cl = document.getElementById("albCatLine");
      if (fl) fl.style.display = linked ? "none" : "";
      if (cl) cl.style.display = linked ? "none" : "";
      if (albDate && (!albDateTouched || !isDay(albDate.value))) { albDate.value = eventDay(); albDateTouched = false; }
      const n = freshImgs();
      const on = albOn.checked;
      if (linked) {
        const href = `/${linked.org}/album.html?cat=${encodeURIComponent(linked.cat)}&id=${encodeURIComponent(linked.key)}`;
        albSub.textContent = "이어진 앨범이 있습니다 ✓ — 새 사진은 그 앨범에 더해집니다";
        albHint.innerHTML = `「<b>${lesc(linked.title)}</b>」 앨범과 이어져 있습니다 · ` +
          `<a href="${href}" target="_blank" rel="noopener">앨범 보기 →</a><br>` +
          (n ? `등록하면 새로 붙인 사진 <b>${n}장</b>을 그 앨범에 더합니다.`
             : "이 글의 사진은 모두 앨범에 들어 있습니다. 사진을 더 붙이면 함께 들어갑니다.");
      } else {
        albSub.textContent = on && n
          ? `사진 ${n}장으로 앨범을 만듭니다`
          : "글 제목으로 갤러리 앨범을 만들어 사진을 넣습니다";
        albHint.innerHTML = n
          ? `등록하면 <b>${dotDay(albumDay())}</b> 날짜로 「<b>${lesc(albumTitle() || "글 제목")}</b>」 앨범을 갤러리에 만들어 사진 <b>${n}장</b>을 넣고, 이 글과 서로 잇습니다.` +
            (albDateTouched ? "" : " 앨범 날짜는 따로 고치지 않으면 캘린더 날짜(없으면 제목의 날짜)를 따라갑니다.")
          : "위 「파일 첨부」에 사진을 붙여 주세요. 등록하면 글 제목과 같은 이름의 앨범에 들어갑니다.";
      }
      // 「사진을 붙여 주세요」 안내는 사진을 붙이거나 앨범을 끄면 거둡니다
      const m0 = document.getElementById("msg");
      if (m0 && m0.dataset.albErr && (n || !on)) { m0.className = "msg"; m0.textContent = ""; delete m0.dataset.albErr; }
      // 등록 단추에도 무엇이 함께 일어나는지 적어 둡니다
      if (submitBtn && !submitBtn.disabled) {
        submitBtn.textContent = on && (linked ? n > 0 : true)
          ? (linked ? "등록하고 앨범에 사진 더하기" : "등록하고 앨범 만들기")
          : submitLabel;
      }
    }
    if (albOn) {
      albTg.addEventListener("click", () => { albOn.checked = !albOn.checked; paintAlbum(); });
      albCat.addEventListener("change", () => { albCatTouched = true; });
      if (albDate) albDate.addEventListener("input", () => { albDateTouched = isDay(albDate.value); paintAlbum(); });
      document.getElementById("title").addEventListener("input", paintAlbum);
      catPick.addEventListener("click", () => setTimeout(paintAlbum, 0));        // 게시판을 바꾸면 갈래도 다시 어림
      document.querySelectorAll("#orgTabs a").forEach(a => a.addEventListener("click", () => setTimeout(paintAlbum, 0)));
      paintAlbum();
    }

    /** 고치는 글에 이미 이어진 앨범을 읽어 둡니다 */
    async function loadLinked(p) {
      linked = null;
      if (!p || !p.album_key) return;
      const key = p.album_key;
      const [a, ph] = await Promise.all([
        sb.from("gallery_albums").select("album_key,title,category,org").eq("album_key", key).maybeSingle(),
        sb.from("gallery_photos").select("storage_path").eq("album_key", key),
      ]);
      // 손으로 만든 앨범(custom:)이 지워졌으면 — 이어진 것이 없는 것으로 보고 새로 만듭니다
      if (!a.data && String(key).startsWith("custom:")) return;
      linked = {
        key,
        cat: (a.data && a.data.category) || p.album_cat || "daily",
        org: (a.data && a.data.org) || (p.org === "YB" ? "YB" : "OB"),
        title: (a.data && a.data.title) || "이어진 앨범",
        paths: new Set((ph.data || []).map(r => r.storage_path).filter(Boolean)),
        count: (ph.data || []).length,
      };
    }

    /** 앨범을 만들고(또는 이어진 앨범에) 사진을 넣고, 글과 잇습니다 */
    async function makeAlbum(pid, attached, anon) {
      const gOrg = org === "YB" ? "YB" : "OB";
      const isAdm = !!(profile && profile.is_admin);
      const who = { owner_name: (isAdm || anon) ? "" : (profile.name || ""), owner_admin: isAdm && !anon };
      const day = albumDay();
      let key = linked ? linked.key : "";
      const gcat = linked ? linked.cat : (albCat.value || "daily");
      if (!key) {
        key = "custom:" + (crypto.randomUUID ? crypto.randomUUID()
              : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
        const r = await sb.from("gallery_albums").insert({
          album_key: key, title: albumTitle() || "사진첩", category: gcat, event_date: day, org: gOrg,
          created_by: user.id, updated_by: user.id, ...who,
        });
        if (r.error) throw new Error("앨범을 만들지 못했습니다 — " + r.error.message);
        // 다음 단계에서 막혀 다시 누르셔도 앨범이 또 생기지 않도록 기억해 둡니다
        linked = { key, cat: gcat, org: gOrg, title: albumTitle() || "사진첩", paths: new Set(), count: 0 };
      }
      const have = linked ? linked.paths : new Set();
      const imgs = attached.filter(f => isImg(f) && f.path && !have.has(f.path));
      if (imgs.length) {
        const start = linked ? linked.count : 0;
        const rows = imgs.map((f, i) => ({
          org: gOrg, category: gcat, album_key: key,
          image_url: sb.storage.from("board").getPublicUrl(f.path).data.publicUrl,
          storage_path: f.path,          // 글에 붙은 파일을 그대로 가리킵니다
          taken_at: day, sort: start + i, created_by: user.id, ...who,
        }));
        const r = await sb.from("gallery_photos").insert(rows);
        if (r.error) throw new Error("사진을 앨범에 넣지 못했습니다 — " + r.error.message);
        if (linked) { imgs.forEach(f => linked.paths.add(f.path)); linked.count += imgs.length; }
      }
      const u = await sb.from("posts").update({ album_key: key, album_cat: gcat }).eq("id", pid);
      if (u.error) throw new Error(/album_key|album_cat/.test(u.error.message || "")
        ? "글과 앨범을 잇는 칸이 아직 없습니다 — auth/post_calendar_date.sql 을 한 번 실행해주세요."
        : "글과 앨범을 잇지 못했습니다 — " + u.error.message);
      return { key, cat: gcat, added: imgs.length };
    }

    // 수정 모드
    if (editId) {
      document.getElementById("pageTitle").textContent = "글 수정";
      const { data: p } = await sb.from("posts").select("*").eq("id", editId).single();
      if (p) {
        const m = (p.title || "").match(/^\s*\[([^\]]{1,12})\]\s*/);
        document.getElementById("title").value = m ? p.title.replace(m[0], "") : p.title;
        setOrg(p.org === "YB" ? "YB" : "OB");
        /* 원래 말머리를 먼저 기억해 둡니다 — 목록에서 빠진 옛 말머리라도
           고르개에 자리가 남아, 저장할 때 사라지지 않습니다. */
        origCat = p.category || "";
        origTag = m ? m[1].trim() : "";
        setCat(p.category);
        if (origTag && tagList().includes(origTag)) { headTag = origTag; renderTags(); }
        document.getElementById("content").value = p.content;
        let fs = p.files;
        if (typeof fs === "string") { try { fs = JSON.parse(fs); } catch (e) { fs = null; } }
        files = Array.isArray(fs) ? fs : [];
        drawFiles();
        editPost = p;
        if (calOn && p.cal_date) {
          calOn.checked = true;
          calDate.value = String(p.cal_date).slice(0, 10);
          calTime.value = String(p.cal_time || "").slice(0, 5);
        }
        paintCal();
        try { await loadLinked(p); } catch (err) { linked = null; }
        if (linked && albOn) albOn.checked = true;     // 이어진 앨범이 있으면 연동을 켜 둡니다
        paintAlbum();
        if ("is_anon" in p) {
          hasAnonCol = true;
          origAnon = !!p.is_anon;
          if (anonBox) anonBox.checked = origAnon;
        }
      }
    }

    // 돌아가기 — 지금 고른 게시판의 글 목록으로
    {
      const back = document.getElementById("backBtn");
      if (back) back.addEventListener("click", () => {
        location.href = HOME + "/board.html" + (category ? "?cat=" + category : "");
      });
    }

    let postId = editId;            // 저장된 글 (새 글은 처음 저장한 뒤 채워집니다)
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("submitBtn");
      const msg = document.getElementById("msg");
      // 📷 앨범 연동을 켰는데 넣을 사진이 없으면 먼저 알려 드립니다
      const albWant = !!(albOn && albOn.checked);
      if (albWant && !linked && freshImgs() === 0) {
        msg.className = "msg err";
        msg.textContent = "📷 앨범에 넣을 사진을 「파일 첨부」에 붙여 주세요. (앨범 없이 올리시려면 「앨범에도 올리기」를 끄세요)";
        msg.dataset.albErr = "1";
        document.getElementById("fdrop").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const doAlbum = albWant && (!linked || freshImgs() > 0);   // 앨범을 만들거나 사진을 더할 일이 있는가
      // 달력에 올리기를 켰는데 날짜가 없으면 먼저 알려 드립니다
      if (calOn && calOn.checked && !isDay(calDate.value)) {
        msg.className = "msg err"; msg.textContent = "📅 캘린더에 올릴 날짜를 골라 주세요.";
        calDate.focus();
        return;
      }
      if (!headTag) {
        // 아래에 글로 적기보다 말머리 자리에서 바로 알려드립니다
        msg.className = "msg"; msg.textContent = "";
        tagPick.classList.add("warn");
        const w = document.getElementById("tagWarn");
        if (w) w.classList.add("on");
        tagPick.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const wantAnon = !!(anonBox && anonBox.checked && !ANON_OFF.includes(category));
      if (editId && origAnon && !wantAnon &&
          !confirm("실명으로 바꾸면 이 글의 글쓴이가 모두에게 보입니다. 바꿀까요?")) return;
      btn.disabled = true;
      msg.className = "msg";
      let attached;
      try {
        attached = await uploadPicked(msg);
      } catch (err) {
        btn.disabled = false;
        drawFiles();
        msg.className = "msg err";
        msg.textContent = "파일을 올리지 못했습니다: " + err.message +
          " — YB/board/sql/post_files.sql 을 실행하셨는지 확인해주세요.";
        return;
      }
      msg.textContent = "";
      const rawTitle = document.getElementById("title").value.trim();
      const row = {
        title: (headTag ? `[${headTag}] ` : "") + rawTitle,
        org: org,
        category: category,
        visibility: PUBLIC_CATS.includes(category) ? "public" : "members",
        content: document.getElementById("content").value,
        files: attached.length ? attached : null,
      };
      // is_anon 칸이 아직 없는 DB 에서도 실명 글은 그대로 써지도록, 필요할 때만 보냅니다
      if (wantAnon || hasAnonCol) row.is_anon = wantAnon;
      // 📅 손으로 고른 달력 날짜 — 칸이 아직 없는 DB 에서도 평소 글쓰기는 그대로 되도록, 필요할 때만 보냅니다
      if (calOn && (calOn.checked || (editPost && "cal_date" in editPost))) {
        const on = calOn.checked && isDay(calDate.value);
        row.cal_date = on ? calDate.value : null;
        row.cal_time = on && calTime.value ? calTime.value : null;
      }
      let res;
      if (postId) {
        res = await sb.from("posts").update({ ...row, updated_at: new Date().toISOString() }).eq("id", postId).select("id").single();
      } else {
        res = await sb.from("posts").insert({ ...row, author_id: user.id, author_name: profile.name || "" }).select("id").single();
        // 익명 글은 참여 점수에 넣지 않습니다 — 점수가 오르는 것만으로 누가 썼는지 짐작할 수 있어서
        if (!res.error && !wantAnon) noteActivity("post", 1, res.data && res.data.id);
        if (!res.error && res.data) postId = res.data.id;
      }
      if (res.error) {
        btn.disabled = false;
        paintAlbum();
        msg.className = "msg err";
        msg.textContent = /is_anon/.test(res.error.message || "")
          ? "익명 쓰기가 아직 켜지지 않았습니다 — 운영진이 auth/anon_posting.sql 을 한 번 실행해주세요."
          : /cal_date|cal_time/.test(res.error.message || "")
          ? "캘린더 날짜 칸이 아직 없습니다 — 운영진이 auth/post_calendar_date.sql 을 한 번 실행해주세요. (📅 캘린더에 올리기를 끄면 저장됩니다)"
          : "등록 실패: " + res.error.message;
        return;
      }
      // 📷 글과 같은 이름의 앨범을 만들고 사진을 넣어 잇습니다
      if (doAlbum) {
        msg.className = "msg"; msg.style.display = "block";
        msg.textContent = linked ? "앨범에 사진을 더하는 중…" : "앨범을 만들고 사진을 넣는 중…";
        try {
          await makeAlbum(postId, attached, wantAnon);
        } catch (err) {
          btn.disabled = false;
          try { await loadLinked({ album_key: (editPost && editPost.album_key) || null }); } catch (e2) {}
          paintAlbum();
          msg.style.display = "";
          msg.className = "msg err";
          msg.textContent = "글은 저장했지만 " + err.message;
          return;
        }
      }
      location.href = HOME + "/post.html?id=" + postId;
    });
  }
}
