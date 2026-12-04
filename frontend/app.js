const main = document.querySelector("#main");
const topbarAction = document.querySelector("#topbar-action");
const toast = document.querySelector("#toast");

const SKILLS = ["Python 기초", "API·데이터 처리", "Git·GitHub", "LLM·AI Agent 활용", "코드 이해·오류 분석"];
// 영어 UI로 저장된 이전 프로필의 목표를 수정 화면에서 다시 선택하기 위한 대응표
const LEARNING_GOAL_LABELS_EN = {
  "AI Agent 웹서비스 개발": "AI agent web development",
  "Python 백엔드 개발": "Python backend development",
  "데이터 분석 자동화": "Data analysis automation",
  "웹 프론트엔드 개발": "Web frontend development",
  "나만의 프로젝트 완성": "Build a personal project",
};
const INTERESTS = ["Python", "HTML/CSS", "Git/GitHub", "JavaScript", "FastAPI", "LLM API", "RAG", "AI Agent"];
const state = { user: null, questions: [], assessmentId: null, answers: {}, assessmentResult: null, profile: null, plan: null, progress: null, progressView: "dashboard", selectedWeek: 1, selectedTask: null, taskDetail: null, missions: [], progressStats: null, activityRows: [], coachFeedback: null, agentHistory: [], agentBusy: false, agentDraft: "", agentError: "", githubAnalyses: [], githubResult: null, adminOverview: null, adminMissions: [], adminSearch: "", selectedAdminUserId: null, adminViewActive: false, boardCategory: "announcement", boardPosts: [], boardEditingId: null, boardFormOpen: false, profileReturnAction: null };

document.querySelector(".brand").addEventListener("click", (event) => {
  if (!state.user || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (state.adminViewActive && state.user.is_admin) openAdminView();
  else if (!state.user.profile_completed) continueLearnerView();
  else openLearnerDashboard();
});

// A response from a previous login must never update another user's screen.
let agentSessionVersion = 0;
let progressNavigationVersion = 0;

function resetAgentSession() {
  agentSessionVersion += 1;
  progressNavigationVersion += 1;
  state.agentHistory = [];
  state.agentBusy = false;
  state.agentDraft = "";
  state.agentError = "";
  state.githubAnalyses = [];
  state.githubResult = null;
  state.missions = [];
  state.adminMissions = [];
  state.adminOverview = null;
  state.adminSearch = "";
  state.selectedAdminUserId = null;
}

function isAgentSessionCurrent(version, userId) {
  return version === agentSessionVersion && userId === state.user?.id;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

// 날짜를 <time>으로 감싸 i18n.js가 언어 전환 시 현재 언어 형식으로 다시 포맷하게 한다.
function timeTag(value, dateOnly = false) {
  const date = new Date(value);
  const locale = window.odysseyI18n?.locale || "ko-KR";
  const text = dateOnly ? date.toLocaleDateString(locale) : date.toLocaleString(locale);
  return `<time datetime="${escapeHtml(value)}"${dateOnly ? ' data-format="date"' : ""}>${escapeHtml(text)}</time>`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
    ...options,
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof body.detail === "string"
      ? body.detail
      : Array.isArray(body.detail)
        ? body.detail.map((item) => {
          const text = String(item?.msg || "").replace(/^Value error, /, "");
          return window.odysseyI18n?.translate(text) || text;
        }).filter(Boolean).join(" ") || "입력값을 확인해 주세요."
        : body.detail?.errors?.map((item) => window.odysseyI18n?.translate(item) || item).join(" ") || body.detail?.message || "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    const error = new Error(window.odysseyI18n?.translate(message) || message);
    error.status = response.status;
    throw error;
  }
  return body;
}

function showToast(message) {
  toast.textContent = window.odysseyI18n?.translate(message) || message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}

// 첨부파일 다운로드: 오류 응답(503 등)을 화면 이동 대신 토스트로 보여주기 위해 fetch+blob을 사용한다.
document.addEventListener("click", async (event) => {
  const link = event.target.closest?.("a[data-download]");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.getAttribute("aria-busy") === "true") return;
  link.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(link.href, { credentials: "same-origin" });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const message = typeof body.detail === "string"
        ? body.detail
        : body.detail?.message || "첨부파일을 다운로드하지 못했습니다. 잠시 후 다시 시도해 주세요.";
      showToast(message);
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = link.dataset.download || "attachment";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    showToast("첨부파일을 다운로드하지 못했습니다. 네트워크 상태를 확인해 주세요.");
  } finally {
    link.removeAttribute("aria-busy");
  }
});

function setError(id, message) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = message;
    element.classList.add("show");
  } else showToast(message);
}

function setLoading(label = "불러오는 중...") {
  main.innerHTML = `<div class="loading"><div><div class="spinner"></div><p>${escapeHtml(label)}</p></div></div>`;
}

function setHeader(action = "") {
  const adminButton = state.user?.is_admin && !state.adminViewActive
    ? `<button class="account-link" id="admin-nav" ${state.adminViewActive ? 'aria-current="page"' : ""}>관리자</button>`
    : "";
  const activeLanguage = window.odysseyI18n?.language || "ko";
  topbarAction.innerHTML = `${action}${adminButton}<div class="language-switch" role="group" aria-label="언어 선택"><button type="button" data-language="ko" aria-pressed="${activeLanguage === "ko"}">한국어</button><button type="button" data-language="en" aria-pressed="${activeLanguage === "en"}">English</button></div>`;
  document.querySelector("#admin-nav")?.addEventListener("click", openAdminView);
  document.querySelectorAll("[data-language]").forEach((button) => {
    button.addEventListener("click", () => window.odysseyI18n?.setLanguage(button.dataset.language));
  });
}

function renderAuth(mode = "login", error = "") {
  const login = mode === "login";
  setHeader(`<button class="account-link" id="switch-auth">${login ? "계정 만들기" : "로그인"}</button>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="center">
        <div class="eyebrow">나만의 AI 개발 학습 코치</div>
        <h1>${login ? "다시 만나 반가워요" : "나만의 학습을 시작해요"}</h1>
        <p class="subtitle">${login ? "계정에 로그인하고 이어서 학습하세요." : "실력을 진단하고 미션을 시작해 보세요."}</p>
      </div>
      <form id="auth-form" class="card form-grid">
        <div id="auth-error" class="error ${error ? "show" : ""}">${escapeHtml(error)}</div>
        <div class="field"><label for="email">이메일 주소</label><input id="email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required maxlength="254" /></div>
        <div class="field"><label for="password">비밀번호</label><input id="password" name="password" type="password" autocomplete="${login ? "current-password" : "new-password"}" placeholder="8자 이상 입력" required minlength="8" maxlength="128" /></div>
        ${login ? "" : `
          <div class="field"><label class="check-row"><input type="checkbox" name="terms_agreed" required /><span>서비스 이용약관에 동의합니다. (필수)</span></label></div>
          <div class="field"><label class="check-row"><input type="checkbox" name="privacy_agreed" required /><span>개인정보 수집·이용에 동의합니다. (필수)</span></label></div>
          <p class="hint">가입 시 이메일 인증은 아직 연결되어 있지 않습니다. 계정은 이 서비스에서 안전하게 관리됩니다.</p>
        `}
        <button class="btn full" type="submit">${login ? "로그인" : "회원가입하고 계속하기"}</button>
        ${login ? `<button type="button" class="text-button" id="forgot-password">비밀번호를 잊으셨나요?</button>` : ""}
      </form>
    </section>`;
  document.querySelector("#switch-auth").addEventListener("click", () => renderAuth(login ? "signup" : "login"));
  document.querySelector("#forgot-password")?.addEventListener("click", () => renderPasswordResetRequest());
  document.querySelector("#auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const payload = { email: form.get("email"), password: form.get("password") };
      if (!login) {
        payload.terms_agreed = form.has("terms_agreed");
        payload.privacy_agreed = form.has("privacy_agreed");
      }
      const user = await api(`/api/auth/${login ? "login" : "signup"}`, { method: "POST", body: JSON.stringify(payload) });
      resetAgentSession();
      state.user = user;
      await continueUser();
    } catch (err) {
      button.disabled = false;
      setError("auth-error", err.message);
    }
  });
}

function renderPasswordResetRequest(email = "") {
  setHeader(`<button class="account-link" id="back-to-login">로그인</button>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="center">
        <div class="eyebrow">계정 복구</div>
        <h1>비밀번호 재설정</h1>
        <p class="subtitle">가입한 이메일 주소를 입력해 주세요. 계정이 있다면 재설정 링크를 보내드립니다.</p>
      </div>
      <form id="password-reset-request-form" class="card form-grid">
        <div id="password-reset-request-error" class="error"></div>
        <div class="field"><label for="reset-email">이메일 주소</label><input id="reset-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(email)}" required maxlength="254" /></div>
        <button class="btn full" type="submit">재설정 링크 보내기</button>
        <div id="password-reset-request-result" class="notice" hidden></div>
      </form>
    </section>`;
  document.querySelector("#back-to-login").addEventListener("click", () => renderAuth("login"));
  document.querySelector("#password-reset-request-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const result = await api("/api/auth/password-reset-requests", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email") }),
      });
      const message = document.querySelector("#password-reset-request-result");
      message.hidden = false;
      message.textContent = result.message;
      if (result.dev_reset_url) {
        const resetUrl = new URL(result.dev_reset_url, window.location.origin);
        if (resetUrl.origin === window.location.origin) {
          const link = document.createElement("a");
          link.href = resetUrl.href;
          link.className = "btn secondary full";
          link.textContent = "개발용 재설정 링크 열기";
          message.append(document.createElement("br"), link);
        }
      }
      button.disabled = false;
    } catch (err) {
      button.disabled = false;
      setError("password-reset-request-error", err.message);
    }
  });
}

function renderPasswordReset(token) {
  setHeader(`<button class="account-link" id="reset-back-to-login">로그인</button>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="center">
        <div class="eyebrow">계정 복구</div>
        <h1>새 비밀번호 설정</h1>
        <p class="subtitle">새 비밀번호를 입력해 주세요. 8자 이상이어야 합니다.</p>
      </div>
      <form id="password-reset-form" class="card form-grid">
        <div id="password-reset-error" class="error"></div>
        <div class="field"><label for="new-password">새 비밀번호</label><input id="new-password" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></div>
        <div class="field"><label for="confirm-password">새 비밀번호 확인</label><input id="confirm-password" name="confirm_password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></div>
        <button class="btn full" type="submit">비밀번호 변경</button>
      </form>
    </section>`;
  document.querySelector("#reset-back-to-login").addEventListener("click", () => renderAuth("login"));
  document.querySelector("#password-reset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    if (password !== form.get("confirm_password")) {
      return setError("password-reset-error", "새 비밀번호가 서로 일치하지 않습니다.");
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const result = await api("/api/auth/password-resets", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
      renderAuth("login");
      showToast(result.message);
    } catch (err) {
      button.disabled = false;
      setError("password-reset-error", err.message);
    }
  });
}

async function continueUser() {
  state.user = await api("/api/auth/me");
  if (state.user.is_admin) return openAdminView();
  return continueLearnerView();
}

async function continueLearnerView() {
  state.adminViewActive = false;
  if (!state.user.profile_completed) return renderProfile();
  const version = ++progressNavigationVersion;
  const userId = state.user.id;
  const profile = await api("/api/profiles/me");
  if (version !== progressNavigationVersion || userId !== state.user?.id) return;
  state.profile = profile;
  return openLearnerDashboard();
}

async function logout() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch (err) {
    showToast(err.message);
    return;
  }
  resetAgentSession();
  state.user = null;
  state.progressView = "dashboard";
  state.questions = [];
  state.assessmentId = null;
  state.answers = {};
  state.assessmentResult = null;
  state.profile = null;
  state.plan = null;
  state.progress = null;
  state.selectedWeek = 1;
  state.selectedTask = null;
  state.taskDetail = null;
  state.progressStats = null;
  state.activityRows = [];
  state.coachFeedback = null;
  renderAuth("login");
}

async function openProfileEditor(returnAction) {
  try {
    const profile = await api("/api/profiles/me");
    state.profileReturnAction = returnAction;
    renderProfile(profile, true);
  } catch (err) {
    if (err.status === 404) {
      state.profileReturnAction = returnAction;
      renderProfile(null, true);
      return;
    }
    showToast(err.message);
  }
}

function leaveProfileEditor() {
  const returnAction = state.profileReturnAction;
  state.profileReturnAction = null;
  return returnAction ? returnAction() : continueLearnerView();
}

function renderProfile(profile = null, editable = false) {
  progressNavigationVersion += 1;
  state.profile = profile;
  const editingProfile = editable && Boolean(profile);
  setHeader(editable
    ? `<div><span class="pill">${editingProfile ? "프로필 수정" : "프로필 등록"}</span> <button class="account-link" id="profile-return">돌아가기</button></div>`
    : `<span class="pill">STEP 2 / 3</span>`);
  const interest = profile?.interest_skills || ["Python"];
  main.innerHTML = `
    <section class="narrow">
      <div class="step-meta"><span>학습자 프로필</span><span>${editingProfile ? "수정" : editable ? "등록" : "2 / 3"}</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${editingProfile ? 100 : 34}%"></div></div>
      <h1>어떤 개발자가 되고 싶나요?</h1>
      <p class="subtitle">목표와 현재 경험을 알려주시면 역량 진단을 준비할게요.</p>
      <form id="profile-form" class="card form-grid">
        <div id="profile-error" class="error"></div>
        <div class="field"><label for="nickname">닉네임 <span class="muted">*</span></label><input id="nickname" name="nickname" required maxlength="50" value="${escapeHtml(profile?.nickname || "")}" placeholder="화면에 표시할 이름" /></div>
        <div class="field"><label for="goal">학습 목표 <span class="muted">*</span></label><select id="goal" name="learning_goal">
          ${["AI Agent 웹서비스 개발", "Python 백엔드 개발", "데이터 분석 자동화", "웹 프론트엔드 개발", "나만의 프로젝트 완성"].map((goal) => `<option value="${goal}" ${[goal, LEARNING_GOAL_LABELS_EN[goal]].includes(profile?.learning_goal) ? "selected" : ""}>${goal}</option>`).join("")}
        </select></div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="field-label">현재 개발 경험 <span class="muted">*</span></legend>
          ${[["beginner", "입문 — 처음 배우거나 간단한 실습 경험"], ["novice", "초급 — 작은 프로그램이나 프로젝트 구현 경험"], ["intermediate", "중급 이상 — API·배포 경험 보유"]].map(([value, label]) => `<label class="radio-row"><input type="radio" name="self_assessed_level" value="${value}" ${profile?.self_assessed_level === value || (!profile && value === "beginner") ? "checked" : ""} required /><span>${label}</span></label>`).join("")}
        </fieldset>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="field-label">관심 기술 (복수 선택)</legend>
          <div class="tag-list">${INTERESTS.map((item) => `<label class="tag-option"><input type="checkbox" name="interest_skills" value="${item}" ${interest.includes(item) ? "checked" : ""} /><span>${item}</span></label>`).join("")}</div>
        </fieldset>
        <div class="field"><label for="github">GitHub 사용자명 <span class="muted">(선택)</span></label><input id="github" name="github_username" value="${escapeHtml(profile?.github_username || "")}" maxlength="100" placeholder="예: my-github-id" /></div>
        <div class="field"><label for="notes">추가 학습 요청사항 <span class="muted">(선택)</span></label><textarea id="notes" name="learning_notes" maxlength="1000" placeholder="예: API 연동은 어렵고, 주말에 주로 학습합니다.">${escapeHtml(profile?.learning_notes || "")}</textarea></div>
        <button class="btn full" type="submit">${editingProfile ? "프로필 저장" : editable ? "프로필 등록" : "프로필 등록하고 진단 시작"}</button>
      </form>
    </section>`;
  document.querySelector("#profile-return")?.addEventListener("click", leaveProfileEditor);
  document.querySelector("#profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    const payload = {
      nickname: form.get("nickname"),
      learning_goal: form.get("learning_goal"),
      self_assessed_level: form.get("self_assessed_level"),
      interest_skills: form.getAll("interest_skills"),
      weekly_hours: profile?.weekly_hours ?? 8,
      duration_weeks: profile?.duration_weeks ?? 8,
      github_username: form.get("github_username"),
      learning_notes: form.get("learning_notes"),
    };
    try {
      state.profile = await api(editingProfile ? "/api/profiles/me" : "/api/profiles", { method: editingProfile ? "PATCH" : "POST", body: JSON.stringify(payload) });
      state.user.profile_completed = true;
      if (editable) {
        showToast(editingProfile ? "학습 프로필을 저장했습니다." : "학습 프로필을 등록했습니다.");
        await leaveProfileEditor();
      } else renderAssessmentIntro();
    } catch (err) {
      button.disabled = false;
      setError("profile-error", err.message);
    }
  });
}

function renderAssessmentIntro() {
  progressNavigationVersion += 1;
  const hasAssessment = Boolean(state.assessmentResult || state.user?.assessment_completed);
  setHeader(hasAssessment
    ? `<div><button class="account-link" id="show-results">진단 결과</button> <button class="account-link" id="show-missions">미션</button> <button class="account-link" id="logout-action">로그아웃</button></div>`
    : `<span class="pill">STEP 3 / 3</span>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="center"><div class="eyebrow">현재 역량을 확인해요</div><h1>AI 개발 역량 진단</h1><p class="subtitle">현재 개발 역량을 확인합니다.</p></div>
      <div class="card">
        <div class="stats"><div class="stat"><strong>22문항</strong><span>진단 문제</span></div><div class="stat"><strong>약 30분</strong><span>예상 시간</span></div><div class="stat"><strong>5개</strong><span>평가 영역</span></div></div>
        <h3>평가 영역</h3><div class="tag-list">${SKILLS.map((skill) => `<span class="pill">${skill}</span>`).join("")}</div>
        <div class="notice">객관식 20문항과 코드 이해·오류 분석 서술형 2문항으로 구성됩니다. 답안은 자동 저장되어 나중에 이어 풀 수 있습니다.</div>
        <p class="tiny muted">객관식은 정답 기준으로 채점하고, 서술형 답변은 OpenAI에 전송해 평가 기준에 따라 AI가 의미를 평가합니다. OpenAI API 키가 없으면 서술형 답변을 채점할 수 없습니다. 진단 결과는 학습 추천용이며 공인된 자격이나 기술 인증을 의미하지 않습니다.</p>
        <div class="btn-row"><button class="btn secondary" id="edit-profile">프로필 확인</button><button class="btn" id="start-assessment">진단 시작 <span aria-hidden="true">→</span></button></div>
      </div>
    </section>`;
  document.querySelector("#edit-profile").addEventListener("click", () => openProfileEditor(renderAssessmentIntro));
  document.querySelector("#show-results")?.addEventListener("click", openAssessmentResults);
  document.querySelector("#show-missions")?.addEventListener("click", openMissionView);
  document.querySelector("#logout-action")?.addEventListener("click", logout);
  document.querySelector("#start-assessment").addEventListener("click", startAssessment);
}

async function startAssessment() {
  setLoading("진단 문항을 준비하고 있어요");
  try {
    const [session, questionData] = await Promise.all([
      api("/api/assessments/start", { method: "POST" }),
      api("/api/assessments/questions"),
    ]);
    state.assessmentId = session.id;
    state.answers = session.answers || {};
    state.questions = questionData.questions;
    renderQuestion(0);
  } catch (err) {
    renderAssessmentIntro();
    showToast(err.message);
  }
}

function renderQuestion(index) {
  const question = state.questions[index];
  const answered = Object.keys(state.answers).length;
  const progress = ((index + 1) / state.questions.length) * 100;
  setHeader(`<button class="account-link" id="save-exit">나중에 계속</button>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="step-meta"><span>수준 진단</span><span>${index + 1} / ${state.questions.length} 문항</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${progress}%"></div></div>
      <div class="step-meta"><span>${escapeHtml(question.category)}</span><span>답변 ${answered} / ${state.questions.length}</span></div>
      <article class="card question-card">
        <span class="eyebrow">Q${index + 1} · ${question.type === "written" ? "코드 분석" : "객관식"}</span>
        <h2 style="margin-top:12px">${escapeHtml(question.prompt)}</h2>
        ${question.code ? `<pre class="code-block">${escapeHtml(question.code)}</pre>` : ""}
        <div id="answer-area"></div>
        <div id="answer-error" class="error" style="margin-top:12px"></div>
        <div class="btn-row">
          <button class="btn secondary" id="previous" ${index === 0 ? "disabled" : ""}>이전</button>
          ${index === state.questions.length - 1
            ? `<button class="btn" id="submit-assessment">답안 제출</button>`
            : `<button class="btn" id="next">다음 문제 <span aria-hidden="true">→</span></button>`}
        </div>
      </article>
    </section>`;
  const area = document.querySelector("#answer-area");
  const currentAnswer = state.answers[question.id] || "";
  if (question.type === "written") {
    area.innerHTML = `<div class="field"><label for="written-answer">답변</label><textarea id="written-answer" maxlength="5000" placeholder="문제 원인과 해결 방법을 설명해 주세요.">${escapeHtml(currentAnswer)}</textarea></div>`;
    document.querySelector("#written-answer").addEventListener("blur", () => saveCurrentAnswer(question));
  } else {
    area.innerHTML = `<div class="answer-list">${question.options.map((option) => `<label class="answer-option"><input type="radio" name="answer" value="${escapeHtml(option.id)}" ${currentAnswer === option.id ? "checked" : ""} /><span>${escapeHtml(option.text)}</span></label>`).join("")}</div>`;
    area.querySelectorAll("input").forEach((input) => input.addEventListener("change", () => saveCurrentAnswer(question)));
  }
  document.querySelector("#save-exit").addEventListener("click", renderAssessmentIntro);
  document.querySelector("#previous").addEventListener("click", () => renderQuestion(index - 1));
  if (index < state.questions.length - 1) {
    document.querySelector("#next").addEventListener("click", async () => {
      try {
        await saveCurrentAnswer(question);
        renderQuestion(index + 1);
      } catch (err) { setError("answer-error", err.message); }
    });
  } else {
    document.querySelector("#submit-assessment").addEventListener("click", async () => {
      try {
        await saveCurrentAnswer(question);
        const unanswered = state.questions.length - Object.keys(state.answers).length;
        const confirmMessage = `${unanswered}개 문항에 답하지 않았습니다. 답안이 없는 문항은 0점으로 제출할까요?`;
        if (unanswered && !window.confirm(window.odysseyI18n?.translate(confirmMessage) || confirmMessage)) return;
        const result = await api(`/api/assessments/${state.assessmentId}/submit`, { method: "POST" });
        state.assessmentResult = { id: state.assessmentId, ...result };
        renderResults();
      } catch (err) { setError("answer-error", err.message); }
    });
  }
}

async function saveCurrentAnswer(question) {
  const answer = question.type === "written"
    ? document.querySelector("#written-answer")?.value || ""
    : document.querySelector('input[name="answer"]:checked')?.value || "";
  if (!answer && question.type === "objective") return;
  state.answers[question.id] = answer;
  await api(`/api/assessments/${state.assessmentId}/answers`, {
    method: "PATCH",
    body: JSON.stringify({ question_id: question.id, answer }),
  });
}

function renderResults() {
  progressNavigationVersion += 1;
  const result = state.assessmentResult;
  setHeader(`<div><button class="account-link" id="result-dashboard">대시보드</button> <button class="account-link" id="mission-action">미션</button> <button class="account-link" id="profile-action">프로필</button> <button class="account-link" id="logout-action">로그아웃</button></div>`);
  main.innerHTML = `
    <section>
      <div class="eyebrow">Odyssey DevCoach · 역량 진단 결과</div><h1>나의 다음 성장을 확인해요</h1>
      <div class="card">
        <div class="step-meta"><span>종합 진단 점수</span><span class="pill">${escapeHtml(result.level)}</span></div>
        <div class="result-score"><div class="score-ring" style="--score:${result.total_score}%"><strong>${result.total_score}</strong></div><div><h2>${result.level} 단계</h2><p class="muted" style="margin:0">${escapeHtml(result.feedback)}</p></div></div>
        <div class="notice">${escapeHtml(result.grading_method || "객관식은 정답 기준, 서술형은 OpenAI 루브릭 기반으로 채점했습니다.")}</div>
        <h3>영역별 역량 점수</h3>
        ${Object.entries(result.skill_scores).map(([skill, score]) => `<div class="skill-row"><header><span>${escapeHtml(skill)}</span><strong>${score}점</strong></header><div class="bar"><span style="width:${score}%"></span></div></div>`).join("")}
        <div class="notice"><strong>먼저 보완할 영역</strong><br />${(result.focus_areas || []).map(escapeHtml).join(" · ")}<br /><span class="tiny">강점 영역: ${(result.strengths || []).map(escapeHtml).join(" · ") || "진단 후속 학습으로 확인해 보세요."}</span></div>
        <div class="btn-row"><button class="btn secondary" id="retake">다시 진단</button><button class="btn" id="result-next">미션 보기 <span aria-hidden="true">→</span></button></div>
      </div>
    </section>`;
  document.querySelector("#profile-action").addEventListener("click", async () => {
    openProfileEditor(renderResults);
  });
  document.querySelector("#logout-action").addEventListener("click", logout);
  document.querySelector("#result-dashboard").addEventListener("click", openLearnerDashboard);
  document.querySelector("#mission-action").addEventListener("click", openMissionView);
  document.querySelector("#retake").addEventListener("click", renderAssessmentIntro);
  document.querySelector("#result-next").addEventListener("click", openMissionView);
}

async function openAssessmentResults() {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  try {
    const result = await api("/api/assessments/latest");
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    state.assessmentResult = result;
    renderResults();
  } catch (err) {
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    showToast(err.message);
  }
}

async function renderPlanSetup() {
  setLoading("프로필과 진단 결과를 불러오고 있어요");
  try {
    const context = await api("/api/plans/context");
    state.profile = context.profile;
    state.assessmentResult = { id: context.assessment_id, ...context.assessment };
  } catch (err) {
    renderResults();
    showToast(err.message);
    return;
  }
  const profile = state.profile;
  const result = state.assessmentResult;
  const selected = result.focus_areas?.length ? result.focus_areas : [];
  setHeader(`<span class="pill">FR-03 학습계획</span>`);
  main.innerHTML = `
    <section class="narrow">
      <div class="eyebrow">진단 결과를 바탕으로 설계합니다</div><h1>나만의 학습계획 만들기</h1><p class="subtitle">진단 결과와 목표를 확인하고 학습 조건을 설정해 주세요.</p>
      <div class="card">
        <div class="step-meta"><span>나의 진단 결과</span><span class="pill">${escapeHtml(result.level)}</span></div>
        <p style="font-size:24px;font-weight:700;margin:10px 0">${result.total_score}<span class="muted" style="font-size:14px"> / 100점</span></p>
        <p class="tiny muted">${Object.entries(result.skill_scores).map(([skill, score]) => `${escapeHtml(skill)} ${score}점`).join("　·　")}</p>
      </div>
      <form id="plan-form" class="card form-grid">
        <div id="plan-error" class="error"></div>
        <div class="field"><label for="plan-goal">학습 목표 *</label><input id="plan-goal" name="goal" required maxlength="100" value="${escapeHtml(profile.learning_goal)}" /></div>
        <div class="field"><span class="field-label">학습 기간 *</span><div class="choice-grid">${[4, 8, 12].map((weeks) => `<label class="answer-option"><input type="radio" name="duration_weeks" value="${weeks}" ${profile.duration_weeks === weeks ? "checked" : ""} /><span>${weeks}주</span></label>`).join("")}</div></div>
        <div class="field"><label for="plan-hours">주당 학습 가능 시간 <strong id="plan-hours-value">${profile.weekly_hours}시간</strong></label><input id="plan-hours" name="weekly_hours" type="range" min="2" max="40" value="${profile.weekly_hours}" /><div class="step-meta"><span>2시간</span><span>40시간</span></div></div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="field-label">우선 보완 기술 (선택)</legend><div class="tag-list">${SKILLS.map((skill) => `<label class="tag-option"><input type="checkbox" name="focus_skills" value="${skill}" ${selected.includes(skill) ? "checked" : ""} /><span>${skill}</span></label>`).join("")}</div></fieldset>
        <div class="field"><label for="difficulty">학습 난이도</label><select id="difficulty" name="difficulty"><option value="foundation">기초 중심 — 개념과 작은 실습 위주</option><option value="balanced" selected>균형형 — 개념 학습과 실습 병행</option><option value="challenge">도전형 — 프로젝트와 문제 해결 중심</option></select></div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="field-label">선호 학습 방식</legend>
          <label class="radio-row"><input type="radio" name="learning_style" value="project" checked /><span>프로젝트 기반 실습</span></label>
          <label class="radio-row"><input type="radio" name="learning_style" value="examples" /><span>예제 따라 하기</span></label>
          <label class="radio-row"><input type="radio" name="learning_style" value="self_paced" /><span>자기주도 탐구</span></label>
        </fieldset>
        <div class="field"><label for="requirements">추가 요청사항 <span class="muted">(선택)</span></label><textarea id="requirements" name="additional_requirements" maxlength="500" placeholder="예: GitHub는 처음이므로 기초부터 학습하고 싶습니다.">${escapeHtml(profile.learning_notes || "")}</textarea></div>
        <div id="plan-total" class="notice"></div>
        <button class="btn full" type="submit">✧ 샘플 학습계획 생성</button>
        <p class="tiny muted">계획은 프로필과 진단 점수를 반영한 규칙 기반 초안입니다. 실제 AI 호출이 아니며 승인 전 검토·수정할 수 있습니다.</p>
      </form>
    </section>`;
  const updateTotal = () => {
    const hours = Number(document.querySelector("#plan-hours").value);
    const weeks = Number(document.querySelector('input[name="duration_weeks"]:checked').value);
    document.querySelector("#plan-hours-value").textContent = `${hours}시간`;
    document.querySelector("#plan-total").innerHTML = `<strong>계획 학습 가능 시간</strong><br />${weeks * hours}시간 <span class="tiny">(${weeks}주 × 주 ${hours}시간)</span>`;
  };
  document.querySelector("#plan-hours").addEventListener("input", updateTotal);
  document.querySelectorAll('input[name="duration_weeks"]').forEach((input) => input.addEventListener("change", updateTotal));
  updateTotal();
  document.querySelector("#plan-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = "계획을 구성하고 검증하고 있어요...";
    try {
      state.plan = await api("/api/plans/generate", {
        method: "POST",
        body: JSON.stringify({
          goal: form.get("goal"),
          duration_weeks: Number(form.get("duration_weeks")),
          weekly_hours: Number(form.get("weekly_hours")),
          difficulty: form.get("difficulty"),
          learning_style: form.get("learning_style"),
          focus_skills: form.getAll("focus_skills"),
          additional_requirements: form.get("additional_requirements"),
        }),
      });
      renderPlanReview();
    } catch (err) {
      button.disabled = false;
      button.textContent = "✧ 샘플 학습계획 생성";
      setError("plan-error", err.message);
    }
  });
}

function renderPlanReview() {
  const plan = state.plan;
  setHeader(`<span class="pill">${plan.status === "approved" ? "확정된 계획" : "계획 검토 중"}</span>`);
  main.innerHTML = `
    <section>
      <div class="eyebrow">개인별 계획 초안 · v${plan.version}</div><h1>주차별 계획을 검토해요</h1>
      <p class="subtitle">${escapeHtml(plan.goal)} · ${plan.duration_weeks}주 · 주 ${plan.weekly_hours}시간</p>
      <div class="notice">${escapeHtml(plan.difficulty_note)} 우선 보완: ${plan.focus_skills.map(escapeHtml).join(" · ")}</div>
      <div id="plan-review-error" class="error"></div>
      <div id="weeks">${plan.weeks.map((week, wi) => `
        <article class="week">
          <header class="week-summary"><div><span class="pill">WEEK ${week.week_no}</span><p>${escapeHtml(week.weekly_goal)}</p></div><span class="tiny muted">${week.tasks.reduce((sum, task) => sum + Number(task.estimated_hours), 0)} / ${plan.weekly_hours}시간</span></header>
          ${week.tasks.map((task, ti) => `
            <div class="task">
              <div class="task-top"><strong>${ti + 1}. ${escapeHtml(task.title)}</strong><span class="pill">${escapeHtml(task.priority)} priority</span></div>
              <div class="task-fields">
                <div class="field"><label>과제명</label><input data-week="${wi}" data-task="${ti}" data-key="title" value="${escapeHtml(task.title)}" ${plan.status === "approved" ? "disabled" : ""} /></div>
                <div class="field"><label>예상 시간</label><input data-week="${wi}" data-task="${ti}" data-key="estimated_hours" type="number" min="1" max="${plan.weekly_hours}" value="${escapeHtml(task.estimated_hours)}" ${plan.status === "approved" ? "disabled" : ""} /></div>
              </div>
              <div class="task-fields">
                <div class="field"><label>결과물</label><input data-week="${wi}" data-task="${ti}" data-key="deliverable" value="${escapeHtml(task.deliverable)}" ${plan.status === "approved" ? "disabled" : ""} /></div>
                <div class="field"><label>완료 기준</label><input data-week="${wi}" data-task="${ti}" data-key="completion_criteria" value="${escapeHtml(task.completion_criteria)}" ${plan.status === "approved" ? "disabled" : ""} /></div>
              </div>
              <p class="tiny muted" style="margin:9px 0 0">학습 자료: ${task.learning_resources.map(escapeHtml).join(" · ")}</p>
            </div>`).join("")}
        </article>`).join("")}</div>
      <div class="card" style="margin-top:18px">
        <div class="step-meta"><span>시간·구조 검증</span><span id="validation-status" class="pill">확인 중</span></div>
        <p class="tiny muted" id="validation-message" style="margin:10px 0 0">모든 주차의 과제 시간과 필수 항목을 확인합니다.</p>
        <div class="btn-row">
          <button class="btn secondary" id="back-to-setup">조건 수정</button>
          ${plan.status === "approved" ? `<button class="btn" id="finish-plan">완료</button>` : `<button class="btn" id="save-plan">수정 저장</button><button class="btn" id="approve-plan">계획 승인</button>`}
        </div>
      </div>
    </section>`;
  document.querySelector("#back-to-setup").addEventListener("click", renderPlanSetup);
  if (plan.status === "approved") {
    document.querySelector("#finish-plan").addEventListener("click", renderDashboard);
  } else {
    document.querySelector("#save-plan").addEventListener("click", savePlanEdits);
    document.querySelector("#approve-plan").addEventListener("click", approvePlan);
  }
  validateCurrentPlan();
}

function readPlanEdits() {
  document.querySelectorAll("[data-week][data-task][data-key]").forEach((input) => {
    const week = state.plan.weeks[Number(input.dataset.week)];
    const task = week.tasks[Number(input.dataset.task)];
    task[input.dataset.key] = input.dataset.key === "estimated_hours" ? Number(input.value) : input.value;
  });
}

async function savePlanEdits() {
  readPlanEdits();
  try {
    state.plan = await api(`/api/plans/${state.plan.id}`, { method: "PATCH", body: JSON.stringify({ plan: state.plan }) });
    showToast("수정한 계획을 저장했습니다.");
    renderPlanReview();
  } catch (err) { setError("plan-review-error", err.message); }
}

async function validateCurrentPlan() {
  try {
    const result = await api(`/api/plans/${state.plan.id}/validate`, { method: "POST" });
    const status = document.querySelector("#validation-status");
    if (status) {
      status.textContent = result.valid ? "검증 통과" : "수정 필요";
      status.style.color = result.valid ? "var(--green)" : "var(--red)";
      document.querySelector("#validation-message").textContent = result.valid ? "주차별 과제, 필수 결과물 및 가용 학습 시간이 모두 확인되었습니다." : result.errors.join(" ");
      const approve = document.querySelector("#approve-plan");
      if (approve) approve.disabled = !result.valid;
    }
  } catch (err) { setError("plan-review-error", err.message); }
}

async function approvePlan() {
  readPlanEdits();
  try {
    const updated = await api(`/api/plans/${state.plan.id}`, { method: "PATCH", body: JSON.stringify({ plan: state.plan }) });
    state.plan = await api(`/api/plans/${updated.id}/approve`, { method: "POST" });
    showToast("학습계획을 확정했습니다.");
    renderPlanReview();
  } catch (err) { setError("plan-review-error", err.message); }
}

async function renderDashboard() {
  const plan = state.plan;
  if (plan?.status === "approved") return openProgressView("dashboard");
  setHeader(`<div>${plan ? `<button class="account-link" id="dashboard-assessment-intro">수준 진단</button> <button class="account-link" id="dashboard-assessment-results">진단 결과</button> ` : ""}<button class="account-link" id="logout-action">로그아웃</button></div>`);
  main.innerHTML = `
    <section>
      <div class="eyebrow">학습자 대시보드</div><h1>${escapeHtml(state.profile?.nickname || "학습자")}님, 좋은 학습을 시작해요</h1>
      <p class="subtitle">진단과 학습계획을 확인하고 다음 단계를 준비해 보세요.</p>
      <div class="stats"><div class="stat"><strong>${state.assessmentResult?.total_score ?? "—"}점</strong><span>최근 진단 결과</span></div><div class="stat"><strong>${plan?.duration_weeks ?? "—"}주</strong><span>학습계획</span></div><div class="stat"><strong>${plan?.weekly_hours ?? "—"}시간</strong><span>주당 학습 목표</span></div></div>
      ${plan ? `<div class="card"><div class="step-meta"><span>나의 학습계획</span><span class="pill">초안</span></div><h2 style="margin-top:14px">${escapeHtml(plan.goal)}</h2><p class="muted">총 ${plan.weeks.length}주 · 계획을 승인하면 과제별 진도 기록을 시작할 수 있습니다.</p><div class="btn-row"><button class="btn secondary" id="edit-profile">프로필 수정</button><button class="btn" id="review-plan">계획 다시 보기</button></div></div>` : `<div class="card"><h2>학습계획이 아직 없습니다</h2><p class="muted">진단 결과와 학습 목표에 맞춰 주차별 계획을 만들어 보세요.</p><button class="btn" id="create-plan">학습계획 만들기</button></div>`}
    </section>`;
  document.querySelector("#logout-action").addEventListener("click", logout);
  document.querySelector("#dashboard-assessment-intro")?.addEventListener("click", renderAssessmentIntro);
  document.querySelector("#dashboard-assessment-results")?.addEventListener("click", openAssessmentResults);
  document.querySelector("#edit-profile")?.addEventListener("click", () => openProfileEditor(renderDashboard));
  document.querySelector("#review-plan")?.addEventListener("click", renderPlanReview);
  document.querySelector("#create-plan")?.addEventListener("click", renderPlanSetup);
}

function progressNavigation(activeView) {
  setHeader(`<nav class="progress-nav" aria-label="학습 메뉴">${[["dashboard", "대시보드"], ["missions", "미션"], ["agent", "AI 코칭"], ["github", "GitHub 진단"], ["announcements", "공지사항"], ["community", "자유게시판"]].map(([view, label]) => `<button class="${view === activeView ? "active" : ""}" data-progress-view="${view}" aria-current="${view === activeView ? "page" : "false"}">${label}</button>`).join("")}<button class="account-link" id="learner-profile">프로필</button><button class="account-link" id="logout-action">로그아웃</button></nav>`);
  document.querySelectorAll("[data-progress-view]").forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.progressView === "dashboard") openLearnerDashboard();
    else if (button.dataset.progressView === "missions") openMissionView();
    else if (button.dataset.progressView === "announcements") openBoardView("announcement");
    else if (button.dataset.progressView === "community") openBoardView("community");
    else openProgressView(button.dataset.progressView);
  }));
  document.querySelector("#learner-profile").addEventListener("click", async () => {
    const returnAction = () => {
      if (activeView === "dashboard") return openLearnerDashboard();
      if (activeView === "missions") return openMissionView();
      if (activeView === "announcements") return openBoardView("announcement");
      if (activeView === "community") return openBoardView("community");
      return openProgressView(activeView);
    };
    openProfileEditor(returnAction);
  });
  document.querySelector("#logout-action").addEventListener("click", logout);
}

async function openAdminView() {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  state.adminViewActive = true;
  setLoading("사용자별 학습 현황을 불러오고 있어요");
  try {
    const [overview, missions] = await Promise.all([api("/api/admin/mission-overview"), api("/api/admin/missions")]);
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    state.adminOverview = overview;
    state.adminMissions = missions;
    if (!state.selectedAdminUserId || !state.adminOverview.users.some((user) => user.id === state.selectedAdminUserId)) {
      state.selectedAdminUserId = state.adminOverview.users[0]?.id || null;
    }
    renderAdminView();
  } catch (err) {
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    setHeader(`<button class="account-link" id="logout-action">로그아웃</button>`);
    main.innerHTML = `<section class="narrow center"><h2>관리자 현황을 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-admin" class="btn">다시 시도</button></section>`;
    document.querySelector("#retry-admin").addEventListener("click", openAdminView);
    document.querySelector("#logout-action").addEventListener("click", logout);
  }
}

const SELF_LEVEL_NAMES = { beginner: "입문", novice: "초급", intermediate: "중급 이상" };

function renderAdminProfile(member) {
  if (!member.self_assessed_level) return "";
  const skills = member.interest_skills || [];
  return `<div class="admin-task-heading"><h3>학습자 프로필</h3></div>
    <div class="admin-member-meta admin-profile-meta">
      <div><span>본인 평가 수준</span><p>${escapeHtml(SELF_LEVEL_NAMES[member.self_assessed_level] || member.self_assessed_level)}</p></div>
      <div><span>관심 기술</span><p>${skills.length ? skills.map(escapeHtml).join(" · ") : "미등록"}</p></div>
      <div><span>주당 학습 가능 시간</span><p>${Number(member.weekly_hours) || 0}시간</p></div>
      <div><span>학습 기간</span><p>${Number(member.duration_weeks) || 0}주</p></div>
      <div><span>GitHub 사용자명</span>${member.github_username ? `<strong>${escapeHtml(member.github_username)}</strong>` : "<p>미등록</p>"}</div>
      <div class="admin-meta-wide"><span>학습 메모</span>${member.learning_notes ? `<strong>${escapeHtml(member.learning_notes)}</strong>` : "<p>미등록</p>"}</div>
    </div>`;
}

function renderAdminAssessment(assessment) {
  const heading = `<div class="admin-task-heading"><h3>사전평가 결과</h3>${assessment?.completed_at ? `<span><time datetime="${escapeHtml(assessment.completed_at)}" data-format="date">${escapeHtml(new Date(assessment.completed_at).toLocaleDateString(window.odysseyI18n?.locale || "ko-KR"))}</time></span>` : ""}</div>`;
  if (!assessment) return `${heading}<p class="empty-progress">아직 사전평가를 완료하지 않았습니다.</p>`;
  const scores = Object.entries(assessment.skill_scores || {});
  const list = (items) => (items?.length ? items.map(escapeHtml).join(" · ") : "없음");
  return `${heading}
    <div class="admin-member-meta admin-profile-meta">
      <div><span>종합 점수</span><p>${Number(assessment.total_score) || 0}점</p></div>
      <div><span>진단 수준</span><p>${escapeHtml(assessment.level || "-")}</p></div>
      <div><span>강점 영역</span><p>${list(assessment.strengths)}</p></div>
      <div><span>보완 영역</span><p>${list(assessment.focus_areas)}</p></div>
    </div>
    ${scores.length ? `<div class="admin-assessment-scores">${scores.map(([skill, score]) => `<div class="skill-row"><header><span>${escapeHtml(skill)}</span><strong>${Number(score) || 0}점</strong></header><div class="bar"><span style="width:${Math.max(0, Math.min(100, Number(score) || 0))}%"></span></div></div>`).join("")}</div>` : ""}`;
}

function renderAdminView() {
  const overview = state.adminOverview;
  const search = state.adminSearch.trim().toLowerCase();
  const members = overview.users.filter((user) => [user.email, user.nickname, user.learning_goal]
    .some((value) => String(value || "").toLowerCase().includes(search)));
  const selected = overview.users.find((user) => user.id === state.selectedAdminUserId);
  const missionCount = overview.mission_count * overview.users.length;
  const completedCount = overview.users.reduce((total, user) => total + user.completed_missions, 0);
  const statusNames = { todo: "시작 전", submitted: "제출됨", evaluating: "평가 중", evaluated: "평가됨", evaluation_failed: "평가 실패", revision_required: "수정 필요", completed: "완료" };
  const missionStatuses = { published: "공개", draft: "초안", archived: "보관" };
  const availableNumbers = [1, 2, 3, 4].filter((number) => !state.adminMissions.some((mission) => mission.mission_no === number));
  state.adminViewActive = true;
  setHeader(`<nav class="admin-nav" aria-label="관리자 메뉴"><button class="account-link" id="admin-announcements">공지사항</button><button class="account-link" id="admin-community">자유게시판</button><button class="account-link" id="learner-view">학습하기</button><button class="account-link" id="logout-action">로그아웃</button></nav>`);
  main.innerHTML = `
    <section class="admin-page">
      <div class="eyebrow">운영 현황</div><h1>관리자 대시보드</h1>
      <p class="subtitle">공개 미션과 사용자별 제출 현황을 확인합니다.</p>
      <div class="admin-kpis">
        <div><span>등록 사용자</span><strong>${overview.user_count}</strong></div>
        <div><span>공개 미션</span><strong>${overview.mission_count}</strong></div>
        <div><span>전체 완료율</span><strong>${missionCount ? Math.round(completedCount / missionCount * 100) : 0}%</strong></div>
        <div><span>완료한 미션</span><strong>${completedCount}</strong></div>
      </div>
      <section class="admin-mission-section" aria-labelledby="admin-missions-title"><div class="admin-task-heading"><h2 id="admin-missions-title">미션 목록</h2><button class="btn secondary" id="admin-add-mission" ${availableNumbers.length ? "" : "disabled"}>미션 추가</button></div>
        ${state.adminMissions.length ? `<div class="admin-mission-list">${state.adminMissions.map((mission) => `<div class="admin-mission-row"><span class="admin-week-label">${mission.start_week}–${mission.end_week}주차</span><strong>${escapeHtml(mission.title)}</strong><span class="admin-mission-status">${escapeHtml(missionStatuses[mission.status] || mission.status)}</span><button type="button" class="text-button" data-edit-mission="${mission.mission_no}">수정</button></div>`).join("")}</div>` : `<p class="empty-progress">등록된 미션이 없습니다.</p>`}
        ${availableNumbers.length ? "" : `<p class="tiny muted">등록 가능한 4개 미션이 모두 사용 중입니다.</p>`}
      </section>
      <details class="task-detail" id="admin-mission-editor"><summary>미션 등록</summary>
        <form id="admin-mission-form" class="progress-form" data-mode="create">
          <div class="form-columns"><div class="field"><label for="mission-number">미션</label><select id="mission-number" name="mission_no" required><option value="">선택</option>${[1, 2, 3, 4].map((number) => `<option value="${number}" ${availableNumbers.includes(number) ? "" : "disabled"}>${number}번 (${number * 2 - 1}–${number * 2}주차)</option>`).join("")}</select></div><div class="field"><label for="mission-title">미션 제목</label><input id="mission-title" name="title" maxlength="200" required /></div></div>
          <div class="field"><label for="mission-description">미션 설명</label><textarea id="mission-description" name="description" maxlength="4000" required></textarea></div>
          <div class="field"><label for="mission-requirements">요구사항</label><textarea id="mission-requirements" name="requirements" maxlength="4000" required></textarea></div>
          <div class="field"><label for="mission-criteria">평가 기준 (한 줄에 하나씩)</label><textarea id="mission-criteria" name="evaluation_criteria" required></textarea></div>
          <div class="field"><label for="mission-attachment">첨부파일 (선택, 최대 1MB)</label><input id="mission-attachment" name="attachment" type="file" /><span id="mission-attachment-current" class="tiny muted"></span><label id="mission-attachment-remove-label" class="check-row" hidden><input type="checkbox" name="remove_attachment" /><span>기존 첨부파일 삭제</span></label></div>
          <button class="btn" type="submit">미션 공개 저장</button>
        </form>
      </details>
      <form class="admin-filters" id="admin-search-form">
        <label for="admin-search">사용자 검색</label>
        <input id="admin-search" name="search" type="search" placeholder="이메일, 이름 또는 학습 목표" value="${escapeHtml(state.adminSearch)}" />
        <button class="btn secondary" type="submit">검색</button>
        <button class="btn ghost" type="button" id="admin-refresh" title="현황 새로고침" aria-label="현황 새로고침">↻</button>
      </form>
      <div class="admin-layout">
        <section class="admin-members" aria-label="사용자 목록">
          <div class="admin-list-heading"><strong>사용자</strong><span>${members.length}명</span></div>
          ${members.length ? members.map((user) => `<button type="button" class="admin-user-row ${user.id === selected?.id ? "selected" : ""}" data-admin-user-id="${escapeHtml(user.id)}">
            <span class="admin-avatar" aria-hidden="true">${escapeHtml((user.nickname || user.email).slice(0, 1).toUpperCase())}</span>
            <span class="admin-user-copy"><strong>${escapeHtml(user.nickname || user.email)}</strong><small>${escapeHtml(user.email)}</small></span>
            <span class="admin-user-progress"><strong>${user.completion_rate}%</strong><small>완료 ${user.completed_missions}/${overview.mission_count}</small></span>
          </button>`).join("") : `<p class="empty-progress">검색 결과가 없습니다.</p>`}
        </section>
        ${selected ? `<section class="admin-detail" aria-label="선택한 사용자 상세">
          <header class="admin-detail-heading"><div><div class="eyebrow">사용자 상세</div><h2>${escapeHtml(selected.nickname || selected.email)}</h2><p>${escapeHtml(selected.email)}</p></div></header>
          <div class="admin-member-meta"><div><span>학습 목표</span>${selected.learning_goal ? `<strong>${escapeHtml(selected.learning_goal)}</strong>` : "<p>미등록</p>"}</div><div><span>완료한 미션</span><p>${selected.completed_missions}/${overview.mission_count} · ${selected.completion_rate}%</p></div></div>
          ${renderAdminProfile(selected)}
          ${renderAdminAssessment(selected.assessment)}
          <div class="admin-task-heading"><h3>개인별 미션 수행 현황</h3><span>${selected.missions.length}개 미션</span></div>
          ${selected.missions.length ? `<div class="admin-task-list">${selected.missions.map((mission) => `<article class="admin-task-row"><div class="admin-task-main"><span class="admin-week-label">${mission.start_week}–${mission.end_week}주차</span><strong>${escapeHtml(mission.title)}</strong><span class="task-state state-${escapeHtml(mission.status)}">${statusNames[mission.status] || escapeHtml(mission.status)}</span></div><div class="admin-task-meta">${mission.submission?.github_url && /^https:\/\/(www\.)?github\.com\//i.test(mission.submission.github_url) ? `<a href="${escapeHtml(mission.submission.github_url)}" target="_blank" rel="noopener noreferrer">제출물 보기</a>` : `<span class="muted">미제출</span>`}${mission.submission?.explanation ? `<span>${escapeHtml(mission.submission.explanation)}</span>` : ""}</div></article>`).join("")}</div>` : `<p class="empty-progress">공개된 미션이 없습니다.</p>`}
        </section>` : `<section class="admin-detail empty-progress">사용자를 선택하면 미션 수행 현황을 볼 수 있습니다.</section>`}
      </div>
    </section>`;
  document.querySelector("#logout-action").addEventListener("click", logout);
  document.querySelector("#admin-announcements").addEventListener("click", () => openBoardView("announcement"));
  document.querySelector("#admin-community").addEventListener("click", () => openBoardView("community"));
  document.querySelector("#learner-view").addEventListener("click", async () => {
    try { await continueLearnerView(); } catch (err) { showToast(err.message); }
  });
  document.querySelector("#admin-add-mission").addEventListener("click", () => {
    const form = document.querySelector("#admin-mission-form");
    form.reset();
    form.dataset.mode = "create";
    document.querySelector("#mission-attachment-current").innerHTML = "";
    document.querySelector("#mission-attachment-remove-label").hidden = true;
    form.elements.mission_no.disabled = false;
    [...form.elements.mission_no.options].forEach((option) => { option.disabled = option.value !== "" && !availableNumbers.includes(Number(option.value)); });
    form.elements.mission_no.value = String(availableNumbers[0]);
    document.querySelector("#admin-mission-editor").open = true;
    form.elements.title.focus();
  });
  document.querySelectorAll("[data-edit-mission]").forEach((button) => button.addEventListener("click", () => {
    const mission = state.adminMissions.find((item) => item.mission_no === Number(button.dataset.editMission));
    if (!mission) return;
    const form = document.querySelector("#admin-mission-form");
    form.dataset.mode = "edit";
    form.elements.attachment.value = "";
    form.elements.remove_attachment.checked = false;
    document.querySelector("#mission-attachment-current").innerHTML = mission.attachment_name
      ? `<a href="/api/missions/${encodeURIComponent(mission.id)}/attachment" download data-download="${escapeHtml(mission.attachment_name)}">${escapeHtml(mission.attachment_name)} <span class="download-action">다운로드</span></a>`
      : "";
    document.querySelector("#mission-attachment-remove-label").hidden = !mission.attachment_name;
    [...form.elements.mission_no.options].forEach((option) => { option.disabled = false; });
    form.elements.mission_no.value = String(mission.mission_no);
    form.elements.mission_no.disabled = true;
    form.elements.title.value = mission.title;
    form.elements.description.value = mission.description;
    form.elements.requirements.value = mission.requirements;
    form.elements.evaluation_criteria.value = Array.isArray(mission.evaluation_criteria) ? mission.evaluation_criteria.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join("\n") : "";
    document.querySelector("#admin-mission-editor").open = true;
    form.elements.title.focus();
  }));
  document.querySelector("#admin-mission-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const attachment = event.currentTarget.elements.attachment.files[0];
    if (attachment && attachment.size > 1024 * 1024) return showToast("첨부파일은 1MB 이하여야 합니다.");
    const button = event.currentTarget.querySelector("button[type=submit]");
    const version = progressNavigationVersion;
    const userId = state.user?.id;
    button.disabled = true;
    try {
      const saved = await api(`/api/admin/missions${event.currentTarget.dataset.mode === "create" ? "?create_only=true" : ""}`, { method: "POST", body: JSON.stringify({
        mission_no: Number(event.currentTarget.elements.mission_no.value), title: form.get("title"), description: form.get("description"),
        requirements: form.get("requirements"), evaluation_criteria: form.get("evaluation_criteria").split("\n").map((item) => item.trim()).filter(Boolean),
      }) });
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      if (attachment || form.has("remove_attachment")) {
        try {
          const path = `/api/admin/missions/${encodeURIComponent(saved.id)}/attachment`;
          if (attachment) await api(`${path}?filename=${encodeURIComponent(attachment.name)}`, {
            method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: attachment,
          });
          else await api(path, { method: "DELETE" });
        } catch (err) {
          if (version !== progressNavigationVersion || userId !== state.user?.id) return;
          await openAdminView();
          const message = "미션은 저장했지만 첨부파일을 변경하지 못했습니다.";
          showToast(`${window.odysseyI18n?.translate(message) || message} ${err.message}`);
          return;
        }
      }
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      showToast("미션을 공개했습니다.");
      await openAdminView();
    } catch (err) { if (version === progressNavigationVersion && userId === state.user?.id) showToast(err.message); }
    finally { button.disabled = false; }
  });
  document.querySelector("#admin-search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    state.adminSearch = new FormData(event.currentTarget).get("search");
    renderAdminView();
  });
  document.querySelector("#admin-refresh").addEventListener("click", openAdminView);
  document.querySelectorAll("[data-admin-user-id]").forEach((button) => button.addEventListener("click", () => {
    state.selectedAdminUserId = button.dataset.adminUserId;
    renderAdminView();
  }));
}

async function openProgressView(view) {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  state.adminViewActive = false;
  state.progressView = view;
  state.taskDetail = null;
  if (view === "board") return openBoardView();
  if (view === "agent") return openAgentChatView();
  if (view === "github") {
    setLoading("GitHub 분석 이력을 불러오고 있어요");
    try {
      const analyses = await api("/api/github/analyses");
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      state.githubAnalyses = analyses;
      renderGithubAnalysis();
    } catch (err) {
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      main.innerHTML = `<section class="narrow card center"><h2>GitHub 분석을 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-github" class="btn">다시 시도</button></section>`;
      document.querySelector("#retry-github").addEventListener("click", () => openProgressView("github"));
    }
    return;
  }
  setLoading("학습 진도를 불러오고 있어요");
  try {
    state.progress = await api("/api/progress/dashboard");
    if (view === "agent") {
      state.agentHistory = (await api("/api/agent/history")).messages;
      return renderAgentChat();
    }
    if (view === "history") {
      [state.progressStats, state.activityRows] = await Promise.all([
        api("/api/progress/statistics"), api("/api/progress/activities"),
      ]);
    } else if (view === "coach") {
      state.coachFeedback = await api("/api/coach/progress-feedback", { method: "POST" });
    } else if (view === "tasks") {
      state.missions = await api(`/api/missions?week=${encodeURIComponent(state.selectedWeek)}`);
      if (state.selectedTask) state.taskDetail = await api(`/api/tasks/${encodeURIComponent(state.selectedTask)}`);
    }
    if (view === "tasks") return renderProgressTasks();
    if (view === "history") return renderProgressHistory();
    if (view === "coach") return renderProgressCoach();
    renderProgressDashboard();
  } catch (err) {
    main.innerHTML = `<section class="narrow card center"><h2>진도를 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-progress" class="btn">다시 시도</button></section>`;
    document.querySelector("#retry-progress").addEventListener("click", () => openProgressView(view));
  }
}

async function openBoardView(category = state.boardCategory) {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  state.adminViewActive = false;
  state.progressView = "board";
  state.boardCategory = category;
  state.boardEditingId = null;
  state.boardFormOpen = false;
  setLoading("게시판을 불러오고 있어요");
  try {
    state.boardPosts = await api(`/api/board?category=${encodeURIComponent(category)}`);
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    renderBoardView();
  } catch (err) {
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    main.innerHTML = `<section class="narrow center"><h2>게시판을 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-board" class="btn">다시 시도</button></section>`;
    document.querySelector("#retry-board").addEventListener("click", () => openBoardView(category));
  }
}

function renderBoardView() {
  const isAdmin = state.user?.is_admin;
  const categoryName = state.boardCategory === "announcement" ? "공지사항" : "자유게시판";
  const canEdit = (post) => isAdmin || (post.category === "community" && post.author_id === state.user?.id);
  const activeMenu = state.boardCategory === "announcement" ? "announcements" : "community";
  const editingPost = state.boardPosts.find((post) => post.id === state.boardEditingId);
  progressNavigation(activeMenu);
  main.innerHTML = `
    <section class="progress-page board-page">
      <div class="eyebrow">커뮤니티</div><h1>${categoryName}</h1>
      ${state.boardFormOpen ? `<form id="board-form" class="progress-form board-form">
        <h2>${state.boardEditingId ? "게시글 수정" : `${categoryName} 글쓰기`}</h2>
        ${isAdmin ? `<div class="field"><label for="board-category">게시판</label><select id="board-category" name="category" ${editingPost ? "disabled" : ""}><option value="announcement" ${state.boardCategory === "announcement" ? "selected" : ""}>공지사항</option><option value="community" ${state.boardCategory === "community" ? "selected" : ""}>자유게시판</option></select></div>` : `<input type="hidden" name="category" value="community" />`}
        <div class="field"><label for="board-title">제목</label><input id="board-title" name="title" maxlength="200" required /></div>
        <div class="field"><label for="board-content">내용</label><textarea id="board-content" name="content" maxlength="10000" required></textarea></div>
        ${isAdmin ? `<div class="field" id="board-attachment-field" ${state.boardCategory === "announcement" ? "" : "hidden"}><label for="board-attachments">첨부파일 (최대 2개, 각각 2MB)</label><input id="board-attachments" name="attachments" type="file" multiple />${(editingPost?.attachments || []).length ? `<div class="board-edit-attachments" aria-label="기존 첨부파일">${editingPost.attachments.map((file) => `<div class="board-edit-attachment"><a href="/api/board/${encodeURIComponent(editingPost.id)}/attachments/${encodeURIComponent(file.id)}" download data-download="${escapeHtml(file.filename)}">${escapeHtml(file.filename)} <span class="download-action">다운로드</span></a><label class="check-row"><input type="checkbox" name="remove_attachment" value="${escapeHtml(file.id)}" /><span>첨부파일 삭제</span></label></div>`).join("")}</div>` : ""}</div>` : ""}
        <div class="btn-row"><button class="btn" type="submit">${state.boardEditingId ? "수정 저장" : "게시글 등록"}</button><button class="btn secondary" type="button" id="cancel-board-edit">취소</button></div>
      </form>` : ""}
      <section class="board-posts" aria-label="${categoryName} 게시글">
        <div class="progress-section-heading"><div><div class="eyebrow">${categoryName}</div><h2>게시글</h2></div><div class="board-list-actions">${(state.boardCategory === "community" || isAdmin) && !state.boardFormOpen ? `<button type="button" class="btn secondary" id="new-board-post">글쓰기</button>` : ""}<span class="tiny muted">최신 100개</span></div></div>
        ${state.boardPosts.length ? state.boardPosts.map((post) => `<article class="board-post"><header><div class="board-post-heading"><h3>${escapeHtml(post.title)}</h3><div class="board-post-meta"><span>${escapeHtml(post.author_name)}</span><time datetime="${escapeHtml(post.created_at)}">${new Date(post.created_at).toLocaleString("ko-KR")}</time>${post.updated_at !== post.created_at ? `<span>수정됨</span>` : ""}</div></div>${canEdit(post) ? `<div class="board-post-actions"><button type="button" class="text-button" data-edit-board="${escapeHtml(post.id)}">수정</button><button type="button" class="text-button" data-delete-board="${escapeHtml(post.id)}">삭제</button></div>` : ""}</header><p class="board-post-content">${escapeHtml(post.content)}</p>${(post.attachments || []).length ? `<div class="board-attachments" aria-label="첨부파일"><strong>첨부파일</strong>${post.attachments.map((file) => `<a href="/api/board/${encodeURIComponent(post.id)}/attachments/${encodeURIComponent(file.id)}" download data-download="${escapeHtml(file.filename)}">${escapeHtml(file.filename)} <span class="download-action">다운로드</span></a>`).join("")}</div>` : ""}</article>`).join("") : `<p class="empty-progress">아직 게시글이 없습니다.</p>`}
      </section>
    </section>`;
  document.querySelector("#new-board-post")?.addEventListener("click", () => {
    state.boardEditingId = null;
    state.boardFormOpen = true;
    renderBoardView();
    document.querySelector("#board-title").focus();
  });
  document.querySelector("#board-category")?.addEventListener("change", (event) => {
    document.querySelector("#board-attachment-field").hidden = event.currentTarget.value !== "announcement";
  });
  document.querySelector("#board-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const button = formElement.querySelector("button[type=submit]");
    const version = progressNavigationVersion;
    const userId = state.user?.id;
    const postId = state.boardEditingId;
    const category = formElement.elements.category.value;
    const files = category === "announcement" ? [...(formElement.elements.attachments?.files || [])] : [];
    const removed = category === "announcement" ? form.getAll("remove_attachment") : [];
    if (files.some((file) => file.size > 2 * 1024 * 1024)) return showToast("첨부파일은 각각 2MB 이하여야 합니다.");
    if ((editingPost?.attachments?.length || 0) - removed.length + files.length > 2) return showToast("공지사항 첨부파일은 최대 2개입니다.");
    button.disabled = true;
    try {
      const saved = await api(postId ? `/api/board/${encodeURIComponent(postId)}` : "/api/board", {
        method: postId ? "PATCH" : "POST",
        body: JSON.stringify({ title: form.get("title"), content: form.get("content"), category }),
      });
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      try {
        const path = `/api/board/${encodeURIComponent(saved.id)}/attachments`;
        for (const id of removed) await api(`${path}/${encodeURIComponent(id)}`, { method: "DELETE" });
        for (const file of files) await api(`${path}?filename=${encodeURIComponent(file.name)}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
      } catch (err) {
        if (version !== progressNavigationVersion || userId !== state.user?.id) return;
        await openBoardView(category);
        const message = "게시글은 저장했지만 첨부파일을 변경하지 못했습니다.";
        showToast(`${window.odysseyI18n?.translate(message) || message} ${err.message}`);
        return;
      }
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      showToast(postId ? "게시글을 수정했습니다." : "게시글을 등록했습니다.");
      await openBoardView(category);
    } catch (err) {
      if (version === progressNavigationVersion && userId === state.user?.id) showToast(err.message);
    } finally { button.disabled = false; }
  });
  document.querySelector("#cancel-board-edit")?.addEventListener("click", () => {
    state.boardEditingId = null;
    state.boardFormOpen = false;
    renderBoardView();
  });
  document.querySelectorAll("[data-edit-board]").forEach((button) => button.addEventListener("click", () => {
    const post = state.boardPosts.find((item) => item.id === button.dataset.editBoard);
    if (!post) return;
    state.boardEditingId = post.id;
    state.boardFormOpen = true;
    renderBoardView();
    const form = document.querySelector("#board-form");
    form.elements.title.value = post.title;
    form.elements.content.value = post.content;
    if (form.elements.category) form.elements.category.value = post.category;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    form.elements.title.focus({ preventScroll: true });
  }));
  document.querySelectorAll("[data-delete-board]").forEach((button) => button.addEventListener("click", async () => {
    const confirmMessage = "이 게시글을 삭제할까요?";
    if (!window.confirm(window.odysseyI18n?.translate(confirmMessage) || confirmMessage)) return;
    try {
      await api(`/api/board/${encodeURIComponent(button.dataset.deleteBoard)}`, { method: "DELETE" });
      showToast("게시글을 삭제했습니다.");
      await openBoardView();
    } catch (err) { showToast(err.message); }
  }));
}

function renderGithubAnalysis() {
  progressNavigation("github");
  const result = state.githubResult;
  const history = state.githubAnalyses;
  const review = result?.review;
  const statusLabels = {
    fulfilled: "충족 가능", partially_fulfilled: "일부 충족", needs_review: "추가 검증 필요", cannot_assess: "확인 불가",
  };
  main.innerHTML = `
    <section class="progress-page github-page">
      <div class="eyebrow">프로젝트 증거 기반 분석</div><h1>GitHub 프로젝트 분석</h1>
      <p class="subtitle">공개 저장소의 구조, 문서, 최근 커밋을 확인합니다. 정적 분석은 실행 동작이나 과제 완료를 확정하지 않습니다.</p>
      <form id="github-analysis-form" class="github-form">
        <div id="github-analysis-error" class="error"></div>
        <div class="field"><label for="github-repo-url">GitHub 저장소 URL</label><input id="github-repo-url" name="repo_url" type="url" placeholder="https://github.com/owner/repository" required maxlength="500" /></div>
        <div class="form-columns">
          <div class="field"><label for="github-branch">Branch <span class="muted">(비우면 기본 Branch)</span></label><input id="github-branch" name="branch" maxlength="255" placeholder="main" /></div>
          <div class="field"><label for="github-task-criteria">연계 과제 완료 기준 <span class="muted">(선택)</span></label><input id="github-task-criteria" name="task_criteria" maxlength="2000" placeholder="예: GET·POST API 구현" /></div>
        </div>
        <button class="btn" type="submit">저장소 분석</button>
        <p class="tiny muted">MVP는 공개 저장소를 대상으로 합니다. 분석 시 README와 최대 3개의 핵심 소스 파일만 선택하며, 탐지된 비밀정보 포함 파일은 AI 입력에서 제외합니다.</p>
      </form>
      ${result ? `
        <section class="github-report" aria-live="polite">
          <div class="github-report-heading"><div><div class="eyebrow">${result.analysis_source === "openai" ? "AI 분석" : "규칙 기반 분석"}</div><h2><a href="${escapeHtml(result.repository.html_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(result.repository.full_name)}</a></h2><p class="muted">${escapeHtml(result.repository.description || "저장소 설명이 없습니다.")}</p></div><button class="text-button" id="clear-github-result">결과 닫기</button></div>
          <div class="github-meta"><span>${escapeHtml(result.repository.branch)} Branch</span><span>기준 SHA <code>${escapeHtml(result.commit_sha.slice(0, 12))}</code></span><span>${timeTag(result.created_at)}</span></div>
          <div class="progress-kpis github-kpis"><div class="progress-kpi"><span>파일</span><strong>${result.file_count}</strong><small>${result.tree_truncated ? "목록 일부" : "수집 완료"}</small></div><div class="progress-kpi"><span>기술 스택</span><strong>${result.tech_stack.length}</strong><small>${result.tech_stack.map(escapeHtml).join(" · ") || "확인 불가"}</small></div><div class="progress-kpi"><span>최근 커밋</span><strong>${result.commits.length}</strong><small>최근 최대 10건 · 품질 점수 아님</small></div><div class="progress-kpi"><span>과제 검증</span><strong class="github-status">${escapeHtml(statusLabels[review.task_verification])}</strong><small>${escapeHtml(review.task_feedback)}</small></div></div>
          <section class="github-section"><div class="step-meta"><h3>프로젝트 진단</h3><span>${escapeHtml(review.summary)}</span></div>${review.strengths.length ? `<ul class="github-list">${review.strengths.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}${review.implemented_features.length ? `<h4>확인된 구현 단서</h4><ul class="github-list">${review.implemented_features.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}${review.findings.length ? `<h4>개선 제안</h4><div class="github-findings">${review.findings.map((item) => `<article class="github-finding"><div class="step-meta"><strong>${escapeHtml(item.category)}</strong><span class="finding-severity severity-${item.severity}">${escapeHtml(item.severity)}</span></div><p>${escapeHtml(item.description)}</p><p class="muted">${escapeHtml(item.recommendation)}</p>${item.evidence_files.length ? `<small>근거 파일: ${item.evidence_files.map(escapeHtml).join(", ")}</small>` : `<small>파일 근거를 특정하지 못했습니다.</small>`}</article>`).join("")}</div>` : `<p class="muted">수집한 정적 증거에서 등록된 개선 항목이 없습니다.</p>`}</section>
          <section class="github-section"><div class="step-meta"><h3>README 평가</h3><strong>${result.readme.present ? `${result.readme.score} / 100` : "README 없음"}</strong></div>${result.readme.present ? `<div class="readme-checks">${result.readme.sections.map((item) => `<div><span class="${item.met ? "check-met" : "check-missing"}" aria-label="${item.met ? "확인됨" : "보완 필요"}">${item.met ? "✓" : "!"}</span><span>${escapeHtml(item.name)}</span><small>${item.points}점</small></div>`).join("")}</div><details><summary>README 발췌</summary><pre class="code-block">${escapeHtml(result.readme.excerpt)}</pre></details>` : `<p class="muted">README 파일을 찾지 못했습니다. 기능 및 실행 안내를 추가해 보세요.</p>`}</section>
          <section class="github-section"><div class="step-meta"><h3>기술 스택</h3><span>저장소 파일 및 GitHub 언어 데이터</span></div><div class="tag-list github-tags">${Object.entries(result.languages).map(([name, bytes]) => `<span class="pill">${escapeHtml(name)} · ${Number(bytes).toLocaleString()} B</span>`).join("")}${result.tech_stack.map((name) => `<span class="pill">${escapeHtml(name)}</span>`).join("")}</div></section>
          <section class="github-section"><div class="step-meta"><h3>프로젝트 구조</h3><span>${result.files.length}개 경로 표시${result.tree_truncated ? " · 결과 제한됨" : ""}</span></div><div class="github-file-list">${result.files.slice(0, 100).map((path) => `<code>${escapeHtml(path)}</code>`).join("")}</div><p class="tiny muted">분석 대상 Commit: ${escapeHtml(result.commit_sha)} · AI 입력 파일: ${result.analyzed_source_files.map(escapeHtml).join(", ") || "없음"}</p></section>
          <section class="github-section"><div class="step-meta"><h3>최근 커밋</h3><span>최대 10건 · 개발 활동 참고 지표</span></div><div class="github-commits">${result.commits.map((item) => `<div><span><strong>${escapeHtml(item.message)}</strong><small>${escapeHtml(item.author)} · ${item.committed_at ? timeTag(item.committed_at, true) : "날짜 확인 불가"}</small></span><code>${escapeHtml((item.sha || "").slice(0, 8))}</code></div>`).join("") || `<p class="muted">커밋을 확인할 수 없습니다.</p>`}</div></section>
        </section>` : ""}
      <section class="github-history"><div class="step-meta"><h2>분석 이력</h2><span>최신 20건</span></div>${history.length ? `<div class="github-history-list">${history.map((item) => `<button data-github-analysis-id="${escapeHtml(item.id)}"><span><strong>${escapeHtml(item.owner)}/${escapeHtml(item.repo_name)}</strong><small>${escapeHtml(item.branch)} · ${timeTag(item.created_at)}</small><small>${escapeHtml(item.summary)}</small></span><span aria-hidden="true">›</span></button>`).join("")}</div>` : `<p class="muted">저장된 분석이 없습니다.</p>`}</section>
    </section>`;
  document.querySelector("#clear-github-result")?.addEventListener("click", () => { state.githubResult = null; renderGithubAnalysis(); });
  document.querySelectorAll("[data-github-analysis-id]").forEach((button) => button.addEventListener("click", async () => {
    const version = progressNavigationVersion;
    const userId = state.user?.id;
    try {
      const result = await api(`/api/github/analyses/${encodeURIComponent(button.dataset.githubAnalysisId)}`);
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      state.githubResult = result;
      renderGithubAnalysis();
    } catch (err) { if (version === progressNavigationVersion && userId === state.user?.id) showToast(err.message); }
  }));
  document.querySelector("#github-analysis-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    const version = progressNavigationVersion;
    const userId = state.user?.id;
    button.disabled = true;
    button.textContent = "GitHub 데이터 수집 및 분석 중...";
    try {
      const result = await api("/api/github/analyses", {
        method: "POST",
        body: JSON.stringify({
          repo_url: form.get("repo_url"),
          branch: form.get("branch"),
          task_criteria: form.get("task_criteria"),
        }),
      });
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      const analyses = await api("/api/github/analyses");
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      state.githubResult = result;
      state.githubAnalyses = analyses;
      renderGithubAnalysis();
    } catch (err) {
      if (version !== progressNavigationVersion || userId !== state.user?.id) return;
      button.disabled = false;
      button.textContent = "저장소 분석";
      setError("github-analysis-error", err.message);
    }
  });
}

function renderProgressDashboard() {
  const progress = state.progress;
  progressNavigation("dashboard");
  main.innerHTML = `
    <section class="progress-page">
      <div class="eyebrow">개인별 학습진도</div><h1>나의 학습 현황</h1>
      <p class="subtitle">${escapeHtml(progress.goal)} · ${state.plan.duration_weeks}주 학습계획</p>
      <div class="progress-kpis">
        <div class="progress-kpi"><span>전체 과제 완료율</span><strong>${progress.completion_rate}%</strong><small>${progress.completed_tasks}/${progress.total_tasks}개 완료</small></div>
        <div class="progress-kpi"><span>누적 학습시간</span><strong>${(progress.actual_minutes / 60).toFixed(1)}h</strong><small>계획 ${(progress.planned_minutes / 60).toFixed(1)}h</small></div>
        <div class="progress-kpi"><span>진행 중 과제</span><strong>${progress.in_progress_tasks}개</strong><small>현재 수행 상태</small></div>
        <div class="progress-kpi"><span>보류 과제</span><strong>${progress.blocked_tasks}개</strong><small>도움이 필요한 과제</small></div>
      </div>
      <div class="progress-overview"><div class="step-meta"><strong>전체 학습 진도</strong><span>${progress.completed_tasks}/${progress.total_tasks} 과제</span></div><div class="progress-track"><div class="progress-fill" style="width:${progress.completion_rate}%"></div></div><p class="tiny muted">완료율은 완료로 확정한 과제만 반영합니다. 학습시간 달성률과는 별도로 계산됩니다.</p></div>
      <div class="progress-section-heading"><div><div class="eyebrow">주차별 계획</div><h2>이번 계획의 흐름</h2></div><button class="text-button" id="open-tasks">과제 관리 보기</button></div>
      <div class="week-progress-list">${progress.weeks.map((week) => `<button class="week-progress-row" data-week-no="${week.week_no}"><span class="week-progress-title"><strong>${week.week_no}주차</strong><small>${escapeHtml(week.weekly_goal)}</small></span><span class="week-progress-value">${week.completed_tasks}/${week.total_tasks} 완료 · ${week.completion_rate}%</span><span class="week-progress-track"><i style="width:${week.completion_rate}%"></i></span></button>`).join("")}</div>
      <div class="coach-strip"><div><span class="eyebrow">학습 코칭</span><p>${progress.blocked_tasks ? `보류 과제 ${progress.blocked_tasks}개가 있습니다. 막힌 지점을 정리해 다음 행동을 정해 보세요.` : progress.in_progress_tasks ? `진행 중인 과제 ${progress.in_progress_tasks}개를 완료 기준에 맞춰 이어가 보세요.` : "가장 앞선 미완료 과제부터 작게 시작해 보세요."}</p></div><button class="btn secondary" id="open-coach">진도 분석 보기</button></div>
    </section>`;
  document.querySelector("#open-tasks").addEventListener("click", () => openProgressView("tasks"));
  document.querySelector("#open-coach").addEventListener("click", () => openProgressView("coach"));
  document.querySelectorAll("[data-week-no]").forEach((button) => button.addEventListener("click", () => {
    state.selectedWeek = Number(button.dataset.weekNo);
    state.selectedTask = null;
    openProgressView("tasks");
  }));
}

function renderProgressTasks() {
  progressNavigation("tasks");
  const week = state.progress.weeks.find((item) => item.week_no === state.selectedWeek) || state.progress.weeks[0];
  state.selectedWeek = week.week_no;
  const statusNames = { todo: "시작 전", in_progress: "진행 중", completed: "완료", blocked: "보류" };
  main.innerHTML = `
    <section class="progress-page">
      <div class="eyebrow">과제 관리</div><h1>주차별 학습 현황</h1><p class="subtitle">주차를 선택하고 과제별 수행 내용과 실제 학습시간을 기록합니다.</p>
      <div class="week-tabs" role="tablist" aria-label="학습 주차">${state.progress.weeks.map((item) => `<button role="tab" aria-selected="${item.week_no === week.week_no}" data-select-week="${item.week_no}">${item.week_no}주차</button>`).join("")}</div>
      <div class="week-progress-heading"><div><span class="eyebrow">${week.week_no}주차 목표</span><h2>${escapeHtml(week.weekly_goal)}</h2></div><span class="pill">${week.completed_tasks}/${week.total_tasks} 완료</span></div>
      <p class="tiny muted">계획 ${(week.planned_minutes / 60).toFixed(1)}시간 · 실제 ${(week.actual_minutes / 60).toFixed(1)}시간</p>
      <div class="task-progress-list">${week.tasks.map((task) => `<button class="task-progress-row ${task.id === state.selectedTask ? "selected" : ""}" data-task-id="${escapeHtml(task.id)}"><span class="task-state state-${task.status}">${statusNames[task.status]}</span><span class="task-progress-copy"><strong>${escapeHtml(task.title)}</strong><small>계획 ${(task.planned_minutes / 60).toFixed(1)}h · 실제 ${(task.actual_minutes / 60).toFixed(1)}h</small></span><span class="task-progress-arrow" aria-hidden="true">›</span></button>`).join("")}</div>
      ${state.taskDetail ? renderTaskDetailMarkup(state.taskDetail, statusNames) : `<div class="empty-progress">과제를 선택하면 상세 기록과 완료 기준을 확인할 수 있습니다.</div>`}
      <div class="progress-section-heading"><div><div class="eyebrow">MISSION</div><h2>이번 주 미션</h2></div></div>
      ${state.missions.length ? state.missions.map(renderMissionMarkup).join("") : `<div class="empty-progress">이번 주에 공개된 미션이 없습니다.</div>`}
    </section>`;
  document.querySelectorAll("[data-select-week]").forEach((button) => button.addEventListener("click", () => {
    state.selectedWeek = Number(button.dataset.selectWeek);
    state.selectedTask = null;
    openProgressView("tasks");
  }));
  document.querySelectorAll("[data-task-id]").forEach((button) => button.addEventListener("click", async () => {
    state.selectedTask = button.dataset.taskId;
    await openProgressView("tasks");
  }));
  bindTaskForms();
  bindMissionForms();
}

function renderMissionView(selectedMissionId = null) {
  const selectedMission = state.missions.find((mission) => mission.id === selectedMissionId);
  main.innerHTML = `<section class="progress-page mission-page"><div class="eyebrow">미션 학습</div><h1>나의 미션</h1>${state.missions.length ? `<section class="mission-picker" aria-labelledby="mission-list-title"><div class="progress-section-heading"><h2 id="mission-list-title">미션 목록</h2></div><div class="dashboard-mission-list">${state.missions.map((mission) => `<button type="button" class="dashboard-mission-row" data-select-mission="${escapeHtml(mission.id)}" aria-pressed="${mission.id === selectedMission?.id}"><span><strong>${escapeHtml(mission.title)}</strong><small>${mission.start_week}–${mission.end_week}주차</small></span><span class="mission-selection-label">${mission.id === selectedMission?.id ? "선택됨" : "선택하기"}</span></button>`).join("")}</div></section>${selectedMission ? `<section class="selected-mission" aria-label="선택한 미션">${renderMissionMarkup(selectedMission)}</section>` : `<p class="empty-progress">미션을 선택해 주세요.</p>`}` : `<div class="empty-progress">아직 공개된 미션이 없습니다.</div>`}</section>`;
  document.querySelectorAll("[data-select-mission]").forEach((button) => button.addEventListener("click", () => {
    renderMissionView(button.dataset.selectMission);
  }));
  bindMissionForms(selectedMission?.id || null);
}

async function openMissionView(selectedMissionId = null) {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  state.adminViewActive = false;
  setLoading("미션을 불러오고 있어요");
  try {
    const missions = await api("/api/missions");
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    state.missions = missions;
    progressNavigation("missions");
    if (!missions.some((mission) => mission.id === selectedMissionId)) selectedMissionId = null;
    renderMissionView(selectedMissionId);
  } catch (err) {
    if (version !== progressNavigationVersion || userId !== state.user?.id) return;
    main.innerHTML = `<section class="narrow center"><h2>미션을 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-missions" class="btn">다시 시도</button></section>`;
    document.querySelector("#retry-missions").addEventListener("click", openMissionView);
  }
}

async function openLearnerDashboard() {
  const version = ++progressNavigationVersion;
  const userId = state.user?.id;
  state.adminViewActive = false;
  state.progressView = "dashboard";
  progressNavigation("dashboard");
  setLoading("학습 현황을 불러오고 있어요");
  const [missionsResult, assessmentResult] = await Promise.allSettled([
    api("/api/missions"), api("/api/assessments/latest"),
  ]);
  if (version !== progressNavigationVersion || userId !== state.user?.id) return;
  const missions = missionsResult.status === "fulfilled" ? missionsResult.value : null;
  const assessment = assessmentResult.status === "fulfilled" ? assessmentResult.value : null;
  state.missions = missions || [];
  state.assessmentResult = assessment;
  const completed = missions?.filter((mission) => mission.latest_submission?.status === "completed").length || 0;
  const submitted = missions?.filter((mission) => mission.latest_submission && mission.latest_submission.status !== "completed").length || 0;
  const assessmentMissing = assessmentResult.status === "rejected" && assessmentResult.reason.status === 404;
  main.innerHTML = `<section class="progress-page learner-dashboard">
    <div class="eyebrow">LEARNING DASHBOARD</div><h1>${escapeHtml(state.profile?.nickname || "학습자")}님의 학습 현황</h1>
    <div class="dashboard-summary" aria-label="학습 요약">
      <div><span>완료한 미션</span><strong>${missions ? `${completed} / ${missions.length}` : "—"}</strong></div>
      <div><span>제출 후 진행 중</span><strong>${missions ? `${submitted}개` : "—"}</strong></div>
      <div><span>사전진단 점수</span><strong>${assessment ? `${escapeHtml(assessment.total_score)}점` : "—"}</strong></div>
    </div>
    <div class="dashboard-columns"><section class="dashboard-section"><div class="progress-section-heading"><div><div class="eyebrow">MISSION</div><h2>미션 수행현황</h2></div><button class="text-button" id="dashboard-missions">미션 전체 보기</button></div>
      ${missions ? missions.length ? `<div class="dashboard-mission-list">${missions.map((mission) => `<button class="dashboard-mission-row" data-open-mission="${escapeHtml(mission.id)}"><span><strong>${escapeHtml(mission.title)}</strong><small>${mission.start_week}–${mission.end_week}주차</small></span><span class="task-state ${mission.latest_submission?.status === "completed" ? "state-completed" : ""}">${escapeHtml(missionStatusName(mission.latest_submission))}</span></button>`).join("")}</div>` : `<p class="empty-progress">아직 공개된 미션이 없습니다.</p>` : `<p class="dashboard-error">미션 현황을 불러오지 못했습니다.</p>`}
    </section><section class="dashboard-section"><div class="progress-section-heading"><div><div class="eyebrow">ASSESSMENT</div><h2>사전진단 결과</h2></div>${assessment ? `<button class="text-button" id="dashboard-results">결과 상세</button>` : ""}</div>
      ${assessment ? `<div class="dashboard-assessment"><div class="dashboard-score"><strong>${escapeHtml(assessment.total_score)}</strong><span>점 · ${escapeHtml(assessment.level)}</span></div><p>${escapeHtml(assessment.feedback || "")}</p>${Object.entries(assessment.skill_scores || {}).map(([skill, score]) => `<div class="dashboard-skill"><span>${escapeHtml(skill)}</span><strong>${escapeHtml(score)}점</strong></div>`).join("")}</div>` : assessmentMissing ? `<div class="dashboard-empty"><p>사전진단 결과가 없습니다.</p><button class="btn secondary" id="dashboard-assess">사전진단 시작</button></div>` : `<p class="dashboard-error">사전진단 결과를 불러오지 못했습니다.</p>`}
    </section></div>
    <div class="dashboard-actions"><button class="btn secondary" id="dashboard-agent">AI 코칭</button><button class="btn secondary" id="dashboard-github">GitHub 진단</button>${!missions || (!assessment && !assessmentMissing) ? `<button class="text-button" id="dashboard-retry">다시 불러오기</button>` : ""}</div>
  </section>`;
  document.querySelector("#dashboard-missions").addEventListener("click", openMissionView);
  document.querySelectorAll("[data-open-mission]").forEach((button) => button.addEventListener("click", async () => {
    await openMissionView(button.dataset.openMission);
    document.getElementById(`mission-${button.dataset.openMission}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  document.querySelector("#dashboard-results")?.addEventListener("click", openAssessmentResults);
  document.querySelector("#dashboard-assess")?.addEventListener("click", renderAssessmentIntro);
  document.querySelector("#dashboard-agent").addEventListener("click", () => openProgressView("agent"));
  document.querySelector("#dashboard-github").addEventListener("click", () => openProgressView("github"));
  document.querySelector("#dashboard-retry")?.addEventListener("click", openLearnerDashboard);
}

function missionStatusName(submission) {
  const names = { submitted: "제출됨", evaluating: "평가 중", evaluated: "평가됨", evaluation_failed: "평가 실패", revision_required: "수정 필요", completed: "완료" };
  return submission ? names[submission.status] || submission.status : "시작 전";
}

function renderMissionMarkup(mission) {
  const latest = mission.latest_submission;
  const completed = latest?.status === "completed";
  const criteria = Array.isArray(mission.evaluation_criteria)
    ? mission.evaluation_criteria.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join(" · ")
    : JSON.stringify(mission.evaluation_criteria);
  return `<article class="task-detail" id="mission-${escapeHtml(mission.id)}">
    <div class="task-detail-heading"><div><span class="eyebrow">${mission.start_week}–${mission.end_week}주차 미션</span><h2>${escapeHtml(mission.title)}</h2></div><span class="task-state ${completed ? "state-completed" : ""}">${escapeHtml(missionStatusName(latest))}</span></div>
    <p class="mission-text">${escapeHtml(mission.description)}</p><div class="completion-criteria"><strong>요구사항</strong><p class="mission-text">${escapeHtml(mission.requirements)}</p><strong>평가 기준</strong><p class="mission-text">${escapeHtml(criteria)}</p></div>
    ${mission.attachment_name ? `<p class="mission-attachment"><strong>첨부파일</strong><a href="/api/missions/${encodeURIComponent(mission.id)}/attachment" download data-download="${escapeHtml(mission.attachment_name)}">${escapeHtml(mission.attachment_name)} <span class="download-action">다운로드</span></a></p>` : ""}
    ${latest ? `<p class="tiny muted">${latest.attempt_no}차 제출 · <a href="${escapeHtml(latest.github_url)}" target="_blank" rel="noopener noreferrer">GitHub 결과 보기</a>${latest.explanation ? ` · ${escapeHtml(latest.explanation)}` : ""}</p>` : ""}
    ${completed ? "<details class=\"mission-resubmit\"><summary>결과 다시 제출</summary>" : ""}<form class="progress-form mission-submission-form" data-mission-id="${escapeHtml(mission.id)}"><div class="field"><label for="mission-url-${escapeHtml(mission.id)}">GitHub URL</label><input id="mission-url-${escapeHtml(mission.id)}" name="github_url" type="url" placeholder="https://github.com/username/repository" maxlength="500" required /></div><div class="field"><label for="mission-result-${escapeHtml(mission.id)}">미션 결과 설명 <span class="muted">(선택)</span></label><textarea id="mission-result-${escapeHtml(mission.id)}" name="explanation" maxlength="2000"></textarea></div><button class="btn" type="submit">${completed ? "다시 제출" : "제출하고 미션 완료"}</button></form>${completed ? "</details>" : ""}
  </article>`;
}

function bindMissionForms(selectedMissionId = null) {
  document.querySelectorAll(".mission-submission-form").forEach((form) => form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await api(`/api/missions/${encodeURIComponent(form.dataset.missionId)}/submissions`, {
        method: "POST",
        body: JSON.stringify({ github_url: data.get("github_url"), explanation: data.get("explanation") || null }),
      });
      showToast("미션 결과를 제출해 미션을 완료했습니다.");
      await openMissionView(selectedMissionId);
    } catch (err) { button.disabled = false; showToast(err.message); }
  }));
}

function renderTaskDetailMarkup(task, statusNames) {
  const latest = task.submissions[0];
  return `<article class="task-detail" id="task-detail">
    <div class="task-detail-heading"><div><span class="eyebrow">${task.week_no}주차 과제</span><h2>${escapeHtml(task.title)}</h2></div><span class="task-state state-${task.status}">${statusNames[task.status]}</span></div>
    <div class="completion-criteria"><strong>추천 학습 자료</strong><p>${(task.learning_resources || []).map(escapeHtml).join(" · ") || "등록된 학습 자료가 없습니다."}</p></div>
    <div class="completion-criteria"><strong>완료 기준</strong><p>${escapeHtml(task.completion_criteria)}</p><span class="tiny muted">결과물: ${escapeHtml(task.deliverable)}</span></div>
    <details><summary>학습 기록과 시간 관리</summary><form id="task-progress-form" class="progress-form">
      <div class="field"><label for="task-status">과제 상태</label><select id="task-status" name="status" ${task.status === "completed" ? "disabled" : ""}><option value="todo" ${task.status === "todo" ? "selected" : ""}>시작 전</option><option value="in_progress" ${task.status === "in_progress" ? "selected" : ""}>진행 중</option><option value="blocked" ${task.status === "blocked" ? "selected" : ""}>보류</option></select></div>
      <div class="field"><label for="learning-start-date">학습 시작일</label><input id="learning-start-date" name="learning_start_date" type="date" value="${escapeHtml(task.learning_start_date || "")}" /></div>
      <div class="field"><label for="learning-notes">학습 내용</label><textarea id="learning-notes" name="learning_notes" maxlength="2000">${escapeHtml(task.learning_notes)}</textarea></div>
      <div class="field"><label for="difficulty-notes">어려웠던 점</label><textarea id="difficulty-notes" name="difficulty_notes" maxlength="2000">${escapeHtml(task.difficulty_notes)}</textarea></div>
      <div class="field"><label for="learner-memo">학습자 메모</label><textarea id="learner-memo" name="learner_memo" maxlength="2000">${escapeHtml(task.learner_memo)}</textarea></div>
      <button class="btn secondary" type="submit">과제 기록 저장</button>
    </form>
    <form id="time-log-form" class="progress-form compact-form"><h3>학습시간 기록</h3><input type="hidden" name="log_id" /><div class="form-columns"><div class="field"><label for="time-date">학습 날짜</label><input id="time-date" name="learning_date" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></div><div class="field"><label for="time-minutes">실제 학습시간 (분)</label><input id="time-minutes" name="duration_minutes" type="number" min="1" max="1440" step="1" required /></div></div><div class="field"><label for="time-notes">학습 메모</label><input id="time-notes" name="notes" maxlength="2000" /></div><button class="btn secondary" type="submit">시간 추가</button><p class="tiny muted">누적 실제 학습시간: ${(task.actual_minutes / 60).toFixed(1)}시간</p><div class="time-log-list">${task.time_logs.map((log) => `<div class="time-log-row"><span><strong>${escapeHtml(log.learning_date)} · ${log.duration_minutes}분</strong><small>${escapeHtml(log.notes || "메모 없음")}</small></span><button type="button" class="text-button" data-edit-time-log="${escapeHtml(log.id)}">수정</button></div>`).join("") || `<p class="tiny muted">아직 기록된 학습시간이 없습니다.</p>`}</div></form>
    </details><form id="submission-form" class="progress-form compact-form"><h3>학습 결과 등록</h3><div class="field"><label for="submission-url">GitHub URL</label><input id="submission-url" name="github_url" type="url" placeholder="https://github.com/username/repository" maxlength="500" required /></div><div class="field"><label for="submission-explanation">학습 결과 설명 <span class="muted">(선택)</span></label><textarea id="submission-explanation" name="explanation" maxlength="2000" placeholder="구현한 내용이나 결과를 기록해 주세요."></textarea></div>${task.status !== "completed" ? `<label class="check-row"><input type="checkbox" name="complete" /><span>완료 기준을 확인하고 함께 완료 처리</span></label>` : ""}<button class="btn secondary" type="submit">학습 결과 등록</button>${latest ? `<p class="tiny muted">최근 제출 ${timeTag(latest.submitted_at)} · ${latest.github_url ? `<a href="${escapeHtml(latest.github_url)}" target="_blank" rel="noopener noreferrer">GitHub 열기</a>` : "설명 기록"}</p>` : ""}</form>
    <form id="completion-form" class="completion-form"><label class="check-row"><input type="checkbox" name="completion_criteria_confirmed" ${task.status === "completed" ? "checked disabled" : ""} /><span>위 완료 기준을 확인했고 과제를 완료했습니다.</span></label><button class="btn" type="submit" ${task.status === "completed" ? "disabled" : ""}>${task.status === "completed" ? "과제 완료" : "완료 요청"}</button></form>
  </article>`;
}

function bindTaskForms() {
  const taskId = state.selectedTask;
  if (!taskId || !state.taskDetail) return;
  document.querySelector("#task-progress-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.status = document.querySelector("#task-status").value;
    try {
      await api(`/api/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", body: JSON.stringify(payload) });
      showToast("과제 기록을 저장했습니다.");
      await openProgressView("tasks");
    } catch (err) { showToast(err.message); }
  });
  document.querySelector("#time-log-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const logId = form.get("log_id");
    try {
      await api(`/api/tasks/${encodeURIComponent(taskId)}/time-logs${logId ? `/${encodeURIComponent(logId)}` : ""}`, { method: logId ? "PATCH" : "POST", body: JSON.stringify({
        learning_date: form.get("learning_date"), duration_minutes: Number(form.get("duration_minutes")), notes: form.get("notes"),
      }) });
      showToast(logId ? "학습시간 기록을 수정했습니다." : "학습시간을 기록했습니다.");
      await openProgressView("tasks");
    } catch (err) { showToast(err.message); }
  });
  document.querySelectorAll("[data-edit-time-log]").forEach((button) => button.addEventListener("click", () => {
    const log = state.taskDetail.time_logs.find((item) => item.id === button.dataset.editTimeLog);
    if (!log) return;
    const form = document.querySelector("#time-log-form");
    form.elements.log_id.value = log.id;
    form.elements.learning_date.value = log.learning_date;
    form.elements.duration_minutes.value = log.duration_minutes;
    form.elements.notes.value = log.notes;
    form.querySelector("button[type=submit]").textContent = "시간 수정 저장";
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    form.elements.duration_minutes.focus();
  }));
  document.querySelector("#submission-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    let submitted = false;
    try {
      await api(`/api/tasks/${encodeURIComponent(taskId)}/submissions`, { method: "POST", body: JSON.stringify({
        github_url: form.get("github_url") || null, explanation: form.get("explanation") || null,
      }) });
      submitted = true;
      if (form.has("complete")) await api(`/api/tasks/${encodeURIComponent(taskId)}/completion-request`, { method: "POST", body: JSON.stringify({ completion_criteria_confirmed: true }) });
      showToast(form.has("complete") ? "학습 결과 등록과 완료 처리를 마쳤습니다." : "학습 결과를 등록했습니다.");
      await openProgressView("tasks");
    } catch (err) { button.disabled = false; showToast(submitted ? `결과는 등록되었으나 완료 처리에 실패했습니다: ${err.message}` : err.message); }
  });
  document.querySelector("#completion-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/api/tasks/${encodeURIComponent(taskId)}/completion-request`, { method: "POST", body: JSON.stringify({
        completion_criteria_confirmed: form.has("completion_criteria_confirmed"),
      }) });
      showToast("과제를 완료 처리했습니다.");
      await openProgressView("tasks");
    } catch (err) { showToast(err.message); }
  });
}

function renderProgressHistory() {
  progressNavigation("history");
  const stats = state.progressStats;
  const eventNames = { status_changed: "과제 상태 변경", time_logged: "학습시간 기록", submission_created: "결과물 제출", task_completed: "과제 완료" };
  main.innerHTML = `<section class="progress-page"><div class="eyebrow">학습 통계</div><h1>학습 기록과 통계</h1><p class="subtitle">${escapeHtml(state.progress.goal)}의 실적을 누적 기록 기준으로 확인합니다.</p>
    <div class="progress-kpis stats-kpis"><div class="progress-kpi"><span>과제 완료율</span><strong>${stats.completion_rate}%</strong><small>${state.progress.completed_tasks}/${state.progress.total_tasks}개 완료</small></div><div class="progress-kpi"><span>학습시간 달성률</span><strong>${stats.learning_time_rate}%</strong><small>실제 ${(state.progress.actual_minutes / 60).toFixed(1)}h / 계획 ${(state.progress.planned_minutes / 60).toFixed(1)}h</small></div><div class="progress-kpi"><span>결과물 제출률</span><strong>${stats.submission_rate}%</strong><small>${state.progress.submitted_tasks}/${state.progress.submission_tasks}개 제출</small></div><div class="progress-kpi"><span>학습 연속일</span><strong>${stats.learning_streak_days}일</strong><small>학습시간 기록 기준</small></div></div>
    <div class="progress-overview"><div class="step-meta"><strong>주차별 실적</strong><span>계획 대비 실제</span></div>${state.progress.weeks.map((week) => `<div class="history-week"><div class="step-meta"><span>${week.week_no}주차 · ${week.completed_tasks}/${week.total_tasks} 완료</span><span>${(week.actual_minutes / 60).toFixed(1)}h / ${(week.planned_minutes / 60).toFixed(1)}h</span></div><div class="week-progress-track"><i style="width:${week.completion_rate}%"></i></div></div>`).join("")}<p class="tiny muted">완료 과제 평균 수행시간: ${(stats.average_completed_task_minutes / 60).toFixed(1)}시간</p></div>
    <div class="progress-section-heading"><div><div class="eyebrow">최근 활동</div><h2>학습 이력</h2></div></div><div class="activity-list">${state.activityRows.length ? state.activityRows.map((activity) => `<article class="activity-row"><span class="activity-mark"></span><div><strong>${escapeHtml(eventNames[activity.event_type] || activity.event_type)}</strong><p>${activity.week_no}주차 · ${escapeHtml(activity.title)}</p><small>${timeTag(activity.created_at)}</small></div></article>`).join("") : `<p class="empty-progress">아직 기록된 학습 활동이 없습니다.</p>`}</div>
    <div class="coach-strip"><div><span class="eyebrow">다음 행동</span><p>현재 기록을 바탕으로 다음 학습 행동을 확인해 보세요.</p></div><button class="btn secondary" id="open-coach">학습 코칭 보기</button></div></section>`;
  document.querySelector("#open-coach").addEventListener("click", () => openProgressView("coach"));
}

function renderProgressCoach() {
  progressNavigation("coach");
  const coach = state.coachFeedback;
  main.innerHTML = `<section class="progress-page"><div class="eyebrow">학습 코칭</div><h1>다음 학습 행동</h1><p class="subtitle">저장된 과제 상태와 학습시간 기록으로 만든 추천입니다. 기록되지 않은 학습은 추정하지 않습니다.</p>
    <div class="coach-panel"><span class="coach-label">현재 진도 ${coach.completion_rate}% · 보류 ${coach.blocked_tasks}개</span><h2>${escapeHtml(coach.summary)}</h2><ul>${coach.actions.map((action) => `<li>${escapeHtml(action)}</li>`).join("")}</ul><small>기록 기반 규칙 추천 · ${timeTag(coach.generated_at)}</small></div>
    <button class="text-button" id="back-progress">진도 대시보드로 돌아가기</button></section>`;
  document.querySelector("#back-progress").addEventListener("click", () => openProgressView("dashboard"));
}

async function openAgentChatView() {
  const sessionVersion = agentSessionVersion;
  const navigationVersion = progressNavigationVersion;
  const userId = state.user?.id;
  progressNavigation("agent");
  // Revisiting while sending must not replace the pending message with older history.
  if (state.agentBusy) return renderAgentChat();
  main.innerHTML = `<section id="agent-history-loading" class="loading"><p>저장된 AI 코치 대화를 불러오는 중...</p></section>`;
  const isCurrentView = () => isAgentSessionCurrent(sessionVersion, userId)
    && navigationVersion === progressNavigationVersion
    && state.progressView === "agent" && !state.adminViewActive
    && document.querySelector("#agent-history-loading");
  try {
    const history = await api("/api/agent/history");
    if (!isCurrentView()) return;
    state.agentHistory = history.messages;
    renderAgentChat();
  } catch (err) {
    if (!isCurrentView()) return;
    main.innerHTML = `<section class="narrow card center"><h2>대화 기록을 불러오지 못했습니다</h2><p class="muted">${escapeHtml(err.message)}</p><button id="retry-agent-history" class="btn">다시 시도</button></section>`;
    document.querySelector("#retry-agent-history").addEventListener("click", () => openProgressView("agent"));
  }
}

function renderAgentChat() {
  progressNavigation("agent");
  const messages = state.agentHistory.map((item) => `<article class="agent-message ${item.role === "assistant" ? "assistant" : "user"}">
    <span>${item.role === "assistant" ? "AI 코치" : "나"}</span>
    <p>${escapeHtml(item.content).replace(/\n/g, "<br>")}</p>
    ${item.sources?.length ? `<div class="agent-sources"><small>참고 자료</small>${item.sources.map((source) => `<span>[${escapeHtml(source.source_id)}] ${escapeHtml(source.title)}</span>`).join("")}</div>` : ""}
  </article>`).join("");
  main.innerHTML = `<section class="progress-page agent-page">
    <div class="eyebrow">검색 증강 학습 지원</div><h1>AI 학습 코치</h1>
    <p class="subtitle">완료된 질문과 답변은 계정별로 저장되며, 다시 로그인한 뒤 AI 코치를 열면 불러옵니다.</p>
    <div class="agent-chat-log" id="agent-chat-log" aria-live="polite">${messages || `<div class="agent-empty">무엇을 학습하고 있나요?</div>`}</div>
    <div id="agent-chat-error" class="error ${state.agentError ? "show" : ""}" role="alert">${escapeHtml(state.agentError)}</div>
    <form class="agent-composer" id="agent-chat-form">
      <label for="agent-message">메시지</label>
      <textarea id="agent-message" name="message" maxlength="2000" placeholder="예: RAG에서 출처를 표시해야 하는 이유를 알려줘" required ${state.agentBusy ? "disabled" : ""}>${escapeHtml(state.agentDraft)}</textarea>
      <div class="agent-composer-footer"><span class="tiny muted">로그아웃하면 이 화면은 비워지지만 저장된 대화는 유지됩니다.</span><button class="btn" type="submit" ${state.agentBusy ? "disabled" : ""}>${state.agentBusy ? "답변 생성 중..." : "보내기"}</button></div>
    </form>
  </section>`;
  const log = document.querySelector("#agent-chat-log");
  log.scrollTop = log.scrollHeight;
  document.querySelector("#agent-message").addEventListener("input", (event) => {
    state.agentDraft = event.target.value;
  });
  document.querySelector("#agent-chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.agentBusy || !state.user) return;
    const form = new FormData(event.currentTarget);
    const message = String(form.get("message") || "").trim();
    if (!message) return;
    const sessionVersion = agentSessionVersion;
    const userId = state.user.id;
    const pendingMessage = { role: "user", content: message };
    state.agentHistory.push(pendingMessage);
    state.agentBusy = true;
    state.agentDraft = "";
    state.agentError = "";
    renderAgentChat();
    try {
      const response = await api("/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({ message, language: window.odysseyI18n?.language || "ko" }),
      });
      if (!isAgentSessionCurrent(sessionVersion, userId)) return;
      state.agentHistory.push({ role: "assistant", content: response.reply, sources: response.sources });
    } catch (err) {
      if (!isAgentSessionCurrent(sessionVersion, userId)) return;
      // Transport errors are not saved AI answers. Keep the draft for an explicit retry.
      state.agentHistory = state.agentHistory.filter((item) => item !== pendingMessage);
      state.agentDraft = message;
      state.agentError = `${err.message} 전송 결과가 확실하지 않으면 AI 코치를 다시 열어 저장 내역을 확인한 후 재시도해 주세요.`;
    } finally {
      if (isAgentSessionCurrent(sessionVersion, userId)) {
        state.agentBusy = false;
        // Do not navigate back to chat after the learner opened another screen.
        if (state.progressView === "agent" && !state.adminViewActive && document.querySelector("#agent-chat-form")) {
          renderAgentChat();
        }
      }
    }
  });
}

async function bootstrap() {
  const resetToken = new URLSearchParams(window.location.hash.slice(1)).get("reset_token");
  if (resetToken) {
    window.history.replaceState({}, "", window.location.pathname + window.location.search);
    return renderPasswordReset(resetToken);
  }
  return renderAuth("login");
}

bootstrap();
