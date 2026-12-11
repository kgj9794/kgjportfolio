const GOOGLE_SCRIPT_API_URL = "https://script.google.com/macros/s/AKfycbxBLP_PnF0CfpNmud-9cmhadguTuJeaaederTAkY9eGvwB_q6pb_scjKHp2cdPNlRKd/exec";

const DEFAULT_PROFILE_IMG = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop";
const DEFAULT_COMP_IMG = "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&auto=format&fit=crop";
const DEFAULT_PROJ_IMG = "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&auto=format&fit=crop";

// ========================================================
// 유틸리티: HTML 이스케이프 & 안전 URL / 아이콘 검증
// ========================================================
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeUrl(url, fallback = "") {
  if (typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("data:image/")) {
    return /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(trimmed) ? trimmed : fallback;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch (_) {
    return fallback;
  }
  return fallback;
}

function sanitizeIconClass(iconClass, fallback = "fa-solid fa-code") {
  if (typeof iconClass !== "string") return fallback;
  const cleaned = iconClass.trim();
  return /^fa-(solid|regular|brands)\s+fa-[a-z0-9-]+$/i.test(cleaned) ? cleaned : fallback;
}

function sanitizeDomId(prefix, id, index = 0) {
  const raw = String(id ?? index);
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${prefix}-${safe || index}`;
}

// ========================================================
// 1. 로딩 중 스크롤/터치/드래그 제어
// ========================================================
let isLoadingActive = true;

function preventDefaultScroll(e) {
  if (isLoadingActive) {
    e.preventDefault();
    return false;
  }
}

function preventScrollKeys(e) {
  if (!isLoadingActive) return;
  const scrollKeys = [" ", "Spacebar", "PageUp", "PageDown", "End", "Home", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"];
  const legacyCodes = [32, 33, 34, 35, 36, 37, 38, 39, 40];
  if (scrollKeys.includes(e.key) || legacyCodes.includes(e.keyCode)) {
    e.preventDefault();
    return false;
  }
}

window.addEventListener("wheel", preventDefaultScroll, { passive: false });
window.addEventListener("touchmove", preventDefaultScroll, { passive: false });
window.addEventListener("keydown", preventScrollKeys, false);

window.addEventListener("dragstart", (e) => {
  if (isLoadingActive || (e.target && e.target.tagName === "IMG")) {
    e.preventDefault();
    return false;
  }
}, { passive: false });

window.addEventListener("selectstart", (e) => {
  if (isLoadingActive) {
    e.preventDefault();
    return false;
  }
}, { passive: false });

// ========================================================
// 2. 시간 기반 자동 다크모드 및 수동 전환
// ========================================================
function initThemeMode() {
  const currentHour = new Date().getHours();
  const isNight = currentHour >= 18 || currentHour < 6;
  const savedPref = localStorage.getItem("user_theme_pref");

  if (savedPref === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else if (savedPref === "light") {
    document.documentElement.removeAttribute("data-theme");
  } else if (isNight) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }

  updateToggleIcon();
}

function updateToggleIcon() {
  const icon = document.getElementById("themeToggleIcon");
  if (!icon) return;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  icon.className = isDark ? "fa-solid fa-sun" : "fa-solid fa-moon";
}

initThemeMode();

// ========================================================
// 3. 로딩 화면 & 페이드 전환
// ========================================================
let hideLoaderTimer = null;

function showLoading(text = "데이터를 불러오는 중...") {
  if (hideLoaderTimer) {
    clearTimeout(hideLoaderTimer);
    hideLoaderTimer = null;
  }
  isLoadingActive = true;
  document.documentElement.classList.add("loading-locked");
  document.body.classList.add("loading-locked");
  window.scrollTo(0, 0);

  const loader = document.getElementById("globalLoader");
  const loaderText = document.getElementById("loaderText");
  if (loaderText) loaderText.innerText = text;
  if (loader) loader.classList.add("show");
}

function hideLoading() {
  const loader = document.getElementById("globalLoader");
  const mainContainer = document.getElementById("mainContainer");

  if (loader) {
    loader.classList.remove("show");
  }

  hideLoaderTimer = setTimeout(() => {
    isLoadingActive = false;
    document.documentElement.classList.remove("loading-locked");
    document.body.classList.remove("loading-locked");
    window.scrollTo(0, 0);

    if (mainContainer) {
      mainContainer.classList.add("loaded");
    }

    initScrollSpringReveal();
    handleTopThemeButtonVisibility();
    syncActiveNavByScroll();
    hideLoaderTimer = null;
  }, 300);
}

// ========================================================
// 4. 스크롤 위치 기반 상단 메뉴 싱크 & 테마 버튼 가시성
// ========================================================
function syncActiveNavByScroll() {
  if (isLoadingActive) return;

  const sections = Array.from(document.querySelectorAll(".section[id]"));
  const navLinks = document.querySelectorAll(".nav-link");
  const navDropdownBtn = document.getElementById("navDropdownBtn");
  if (sections.length === 0) return;

  const scrollPosition = window.scrollY;
  const viewportHeight = window.innerHeight;
  const docHeight = document.documentElement.scrollHeight;
  const navOffset = 140;

  let activeId = sections[0].getAttribute("id");

  if (scrollPosition + viewportHeight >= docHeight - 24) {
    activeId = sections[sections.length - 1].getAttribute("id");
  } else {
    for (const section of sections) {
      const top = section.getBoundingClientRect().top + scrollPosition - navOffset;
      if (scrollPosition >= top) {
        activeId = section.getAttribute("id");
      }
    }
  }

  navLinks.forEach(link => {
    const href = link.getAttribute("href");
    link.classList.toggle("active", href === `#${activeId}`);
  });

  if (navDropdownBtn) {
    navDropdownBtn.classList.toggle("active", activeId === "experience");
  }
}

function handleTopThemeButtonVisibility() {
  const btn = document.getElementById("themeToggleBtn");
  if (!btn || isLoadingActive) return;

  if (window.scrollY <= 40) {
    btn.classList.add("visible");
  } else {
    btn.classList.remove("visible");
  }
}

window.addEventListener("scroll", () => {
  handleTopThemeButtonVisibility();
  syncActiveNavByScroll();
}, { passive: true });

window.addEventListener("resize", syncActiveNavByScroll, { passive: true });

// ========================================================
// 5. 스크롤 슬라이드 옵저버
// ========================================================
let scrollRevealObserver;

function initScrollSpringReveal() {
  if (scrollRevealObserver) {
    scrollRevealObserver.disconnect();
  }

  const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const revealElements = document.querySelectorAll(".reveal-spring-left, .reveal-spring-right");

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealElements.forEach(el => el.classList.add("revealed"));
    return;
  }

  scrollRevealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("revealed");
        scrollRevealObserver.unobserve(entry.target);
      }
    });
  }, {
    root: null,
    threshold: 0.08,
    rootMargin: "0px 0px -30px 0px"
  });

  revealElements.forEach(el => scrollRevealObserver.observe(el));
}

// ========================================================
// 6. 데이터 렌더링 함수들
// ========================================================
function renderProfile(profile) {
  const container = document.getElementById("profileContent");
  if (!container) return;

  if (!profile) {
    container.innerHTML = `<p style="color: var(--text-muted); text-align: center; grid-column: 1 / -1; padding: 20px;">등록된 프로필 정보가 없습니다.</p>`;
    return;
  }

  const profileImg = sanitizeUrl(profile.profile_image, DEFAULT_PROFILE_IMG);
  const name = escapeHtml(profile.name || "이름 미입력");
  const bio = escapeHtml(profile.bio || "사용자 경험과 엔지니어링의 완벽한 조화를 추구하는 개발자입니다.");
  const gender = escapeHtml(profile.gender || "-");
  const bloodType = escapeHtml(profile.blood_type || "-");
  const education = escapeHtml(profile.education || "-");
  const residence = escapeHtml(profile.residence || "-");
  const hobby = escapeHtml(profile.hobby || "-");

  container.innerHTML = `
    <div class="profile-img-wrap">
      <img src="${escapeHtml(profileImg)}" alt="${name}" draggable="false" onerror="this.onerror=null;this.src='${escapeHtml(DEFAULT_PROFILE_IMG)}';">
    </div>
    <div class="profile-info">
      <div class="profile-header-row">
        <h1 class="profile-name">${name}</h1>
        <div class="status-badge">
          <span class="status-dot"></span>
          <span>Open for Work</span>
        </div>
      </div>
      <p class="profile-bio">${bio}</p>

      <div class="info-grid">
        <div class="info-item">
          <div class="info-icon"><i class="fa-solid fa-venus-mars" aria-hidden="true"></i></div>
          <span class="info-label">성별</span>
          <span class="info-value">${gender}</span>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="fa-solid fa-droplet" aria-hidden="true"></i></div>
          <span class="info-label">혈액형</span>
          <span class="info-value">${bloodType}</span>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i></div>
          <span class="info-label">학력</span>
          <span class="info-value">${education}</span>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="fa-solid fa-location-dot" aria-hidden="true"></i></div>
          <span class="info-label">거주지</span>
          <span class="info-value">${residence}</span>
        </div>
        <div class="info-item" style="grid-column: 1 / -1;">
          <div class="info-icon"><i class="fa-solid fa-heart" aria-hidden="true"></i></div>
          <span class="info-label">취미 및 관심사</span>
          <span class="info-value">${hobby}</span>
        </div>
      </div>
    </div>
  `;
}

function renderSkills(skills) {
  const container = document.getElementById("skillsContent");
  if (!container) return;

  if (!Array.isArray(skills) || skills.length === 0) {
    container.innerHTML = `<p style="color: var(--text-light); text-align: center; padding: 30px;">등록된 기술 스택 및 자격증이 없습니다.</p>`;
    return;
  }

  const grouped = {};
  skills.forEach(s => {
    const cat = (s && s.category) ? String(s.category).trim() : "Etc";
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(s);
  });

  const categoryTitles = {
    Language: "Programming Languages",
    Framework: "Frameworks & Libraries",
    DevOps: "DevOps & Tools",
    Certificate: "Certifications & Awards",
    Etc: "Other Skills"
  };

  const categoryIcons = {
    Language: "fa-solid fa-code",
    Framework: "fa-solid fa-layer-group",
    DevOps: "fa-solid fa-server",
    Certificate: "fa-solid fa-award",
    Etc: "fa-solid fa-circle-nodes"
  };

  let globalSkillIndex = 0;

  container.innerHTML = Object.keys(grouped).map(cat => {
    const items = grouped[cat];
    const displayTitle = escapeHtml(categoryTitles[cat] || cat);
    const catIcon = sanitizeIconClass(categoryIcons[cat], "fa-solid fa-check");
    const isCert = cat.toLowerCase().includes("cert") || cat.includes("자격");

    return `
      <div class="skill-category-block">
        <h3 class="skill-category-title reveal-spring-left">
          <i class="${catIcon}" aria-hidden="true"></i> ${displayTitle} (${items.length})
        </h3>
        <div class="skills-grid">
          ${items.map(item => {
            const rawIcon = typeof item.icon === "string" ? item.icon.trim() : "";
            const safeImgUrl = sanitizeUrl(rawIcon, "");
            const iconHTML = safeImgUrl
              ? `<img src="${escapeHtml(safeImgUrl)}" alt="${escapeHtml(item.name || "")}" draggable="false" onerror="this.style.display='none';">`
              : `<i class="${sanitizeIconClass(rawIcon, isCert ? "fa-solid fa-award" : "fa-solid fa-code")}" aria-hidden="true"></i>`;

            const motionDirection = (globalSkillIndex++ % 2 === 0) ? "reveal-spring-left" : "reveal-spring-right";

            return `
              <div class="skill-card spring-hover ${isCert ? "cert-card" : ""} ${motionDirection}">
                <div class="skill-icon-box">
                  ${iconHTML}
                </div>
                <div class="skill-details">
                  <div class="skill-header-row">
                    <span class="skill-name">${escapeHtml(item.name || "이름 미입력")}</span>
                    <span class="skill-tag">${escapeHtml(cat)}</span>
                  </div>
                  <p class="skill-desc">${escapeHtml(item.description || "")}</p>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }).join("");
}

function renderTrainings(trainings) {
  const container = document.getElementById("trainingContent");
  if (!container) return;

  if (!Array.isArray(trainings) || trainings.length === 0) {
    container.innerHTML = `<p style="color: var(--text-light); text-align: center; grid-column: 1 / -1; padding: 30px;">등록된 이수 교육 내역이 없습니다.</p>`;
    return;
  }

  container.innerHTML = trainings.map((t, idx) => {
    const title = escapeHtml(t.title || "교육 과정명 미입력");
    const inst = escapeHtml(t.institution || "교육 기관 미입력");
    const period = escapeHtml(t.period || "-");
    const badge = t.badge_text ? escapeHtml(t.badge_text) : "수료";
    const desc = escapeHtml(t.description || "");
    const safeFileUrl = sanitizeUrl(t.file_url, "");
    const motionDirection = (idx % 2 === 0) ? "reveal-spring-left" : "reveal-spring-right";

    return `
      <div class="training-card spring-hover ${motionDirection}">
        <div class="training-top-row">
          <span class="training-inst-badge"><i class="fa-solid fa-building-columns" aria-hidden="true"></i> ${inst}</span>
          ${badge ? `<span class="training-status-tag">${badge}</span>` : ""}
        </div>
        <h3 class="training-title">${title}</h3>
        <div class="training-period"><i class="fa-regular fa-calendar-check" aria-hidden="true"></i> ${period}</div>
        <p class="training-desc">${desc}</p>
        ${safeFileUrl ? `
          <a href="${escapeHtml(safeFileUrl)}" target="_blank" rel="noopener noreferrer" class="training-btn spring-hover">
            <i class="fa-solid fa-file-arrow-down" aria-hidden="true"></i> 수료증 / 이수 자료 확인
          </a>
        ` : ""}
      </div>
    `;
  }).join("");
}

function renderNavDropdown(experiences) {
  const dropdownMenu = document.getElementById("dropdownMenu");
  if (!dropdownMenu) return;

  if (!Array.isArray(experiences) || experiences.length === 0) {
    dropdownMenu.innerHTML = `<div class="dropdown-empty">등록된 회사/프로젝트가 없습니다.</div>`;
    return;
  }

  dropdownMenu.innerHTML = experiences.map((exp, idx) => {
    const compName = escapeHtml(exp.company_name || `회사 #${exp.id ?? idx + 1}`);
    const compId = sanitizeDomId("company", exp.id, idx + 1);
    const compLogo = sanitizeUrl(exp.logo_url, "");
    const projects = Array.isArray(exp.projects) ? exp.projects : [];

    return `
      <div class="dropdown-group">
        <a href="#${compId}" class="dropdown-company-link nav-target-link spring-hover">
          ${compLogo ? `<img src="${escapeHtml(compLogo)}" alt="logo" style="width:15px;height:15px;object-fit:contain;border-radius:3px;" draggable="false" onerror="this.style.display='none';">` : `<i class="fa-solid fa-building" aria-hidden="true"></i>`}
          <span>${compName}</span>
        </a>
        ${projects.length > 0 ? `
          <div class="dropdown-project-list">
            ${projects.map((proj, pIdx) => {
              const projName = escapeHtml(proj.project_name || `프로젝트 #${proj.id ?? pIdx + 1}`);
              const projId = sanitizeDomId("project", proj.id, `${idx + 1}-${pIdx + 1}`);
              return `
                <a href="#${projId}" class="dropdown-project-link nav-target-link spring-hover">
                  <i class="fa-solid fa-arrow-turn-down-right" aria-hidden="true"></i>
                  <span>${projName}</span>
                </a>
              `;
            }).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");

  const targetLinks = dropdownMenu.querySelectorAll(".nav-target-link");
  targetLinks.forEach(link => {
    link.addEventListener("click", closeMenus);
  });
}

function renderExperiencesWithProjects(experiences) {
  const container = document.getElementById("experienceContent");
  if (!container) return;

  if (!Array.isArray(experiences) || experiences.length === 0) {
    container.innerHTML = `<p style="color: var(--text-muted); text-align: center; padding: 40px;">등록된 회사 및 프로젝트 이력이 없습니다.</p>`;
    return;
  }

  container.innerHTML = experiences.map((exp, compIdx) => {
    const compName = escapeHtml(exp.company_name || "회사명 미입력");
    const compLogo = sanitizeUrl(exp.logo_url, "");
    const compPeriod = escapeHtml(exp.period || "-");
    const compRole = escapeHtml(exp.role || "직무 미입력");
    const compDesc = escapeHtml(exp.description || "");
    const compImg = sanitizeUrl(exp.image_url, DEFAULT_COMP_IMG);
    const projects = Array.isArray(exp.projects) ? exp.projects : [];
    const compElementId = sanitizeDomId("company", exp.id, compIdx + 1);
    const compMotionDirection = (compIdx % 2 === 0) ? "reveal-spring-left" : "reveal-spring-right";

    return `
      <div class="company-block ${compMotionDirection}" id="${compElementId}">
        <div class="company-header-card">
          <div class="comp-img-wrap">
            <img src="${escapeHtml(compImg)}" alt="${compName}" draggable="false" onerror="this.onerror=null;this.src='${escapeHtml(DEFAULT_COMP_IMG)}';">
          </div>
          <div class="comp-info">
            <div class="comp-title-row">
              <div class="comp-title-left">
                ${compLogo ? `<img src="${escapeHtml(compLogo)}" alt="${compName} 로고" class="comp-logo-img" draggable="false" onerror="this.style.display='none';">` : ""}
                <h3 class="comp-name">${compName}</h3>
              </div>
              <span class="comp-period"><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${compPeriod}</span>
            </div>
            <div class="comp-role"><i class="fa-solid fa-id-badge" aria-hidden="true"></i> ${compRole}</div>
            <p class="comp-desc">${compDesc}</p>
          </div>
        </div>

        <div class="nested-projects-wrapper">
          <div class="nested-projects-title">
            <i class="fa-solid fa-code-commit" aria-hidden="true"></i> 수행 프로젝트 (${projects.length})
          </div>

          ${projects.length > 0 ? `
            <div class="project-grid">
              ${projects.map((proj, projIdx) => {
                const projName = escapeHtml(proj.project_name || "프로젝트명 미입력");
                const projPeriod = escapeHtml(proj.period || "-");
                const projDesc = escapeHtml(proj.description || "");
                const projImg = sanitizeUrl(proj.image_url, DEFAULT_PROJ_IMG);
                const safeRefLink = sanitizeUrl(proj.ref_link, "");
                const projElementId = sanitizeDomId("project", proj.id, `${compIdx + 1}-${projIdx + 1}`);
                const projMotionDirection = (projIdx % 2 === 0) ? "reveal-spring-left" : "reveal-spring-right";

                return `
                  <div class="project-card spring-hover ${projMotionDirection}" id="${projElementId}">
                    <div class="project-img-wrap">
                      <img src="${escapeHtml(projImg)}" alt="${projName}" draggable="false" onerror="this.onerror=null;this.src='${escapeHtml(DEFAULT_PROJ_IMG)}';">
                    </div>
                    <div class="project-body">
                      <span class="project-period"><i class="fa-regular fa-clock" aria-hidden="true"></i> ${projPeriod}</span>
                      <h4 class="project-name">${projName}</h4>
                      <p class="project-desc">${projDesc}</p>
                      ${safeRefLink ? `
                        <a href="${escapeHtml(safeRefLink)}" target="_blank" rel="noopener noreferrer" class="project-btn spring-hover">
                          <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> 참고 자료 / 배포 링크
                        </a>
                      ` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : `
            <p class="no-projects">등록된 프로젝트가 없습니다.</p>
          `}
        </div>
      </div>
    `;
  }).join("");
}

function renderFetchErrorState() {
  const errorHtml = `
    <div class="state-message-box" style="grid-column: 1 / -1;">
      <p><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> 데이터를 불러오는 중 문제가 발생했습니다. 네트워크 또는 API 상태를 확인해 주세요.</p>
      <button type="button" class="retry-btn spring-hover" onclick="fetchPortfolioData()">
        <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> 다시 시도
      </button>
    </div>
  `;

  ["profileContent", "skillsContent", "trainingContent", "experienceContent"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = errorHtml;
  });

  const dropdownMenu = document.getElementById("dropdownMenu");
  if (dropdownMenu) {
    dropdownMenu.innerHTML = `<div class="dropdown-empty">불러오기 실패</div>`;
  }
}

// ========================================================
// 7. 모바일 메뉴 및 드롭다운 컨트롤
// ========================================================
function setDropdownOpen(isOpen) {
  const navDropdown = document.getElementById("navDropdown");
  const navDropdownBtn = document.getElementById("navDropdownBtn");
  if (navDropdown) navDropdown.classList.toggle("open", isOpen);
  if (navDropdownBtn) navDropdownBtn.setAttribute("aria-expanded", String(isOpen));
}

function closeMenus() {
  const navMenu = document.getElementById("navMenu");
  const navOverlay = document.getElementById("navOverlay");
  const hamburger = document.getElementById("hamburger");
  const hamburgerIcon = document.getElementById("hamburgerIcon");

  if (navMenu) navMenu.classList.remove("open");
  if (navOverlay) navOverlay.classList.remove("active");
  if (hamburger) hamburger.setAttribute("aria-expanded", "false");
  if (hamburgerIcon) {
    hamburgerIcon.className = "fa-solid fa-bars-staggered";
  }
  setDropdownOpen(false);
}

// ========================================================
// 8. Fetch & 이벤트 초기화
// ========================================================
async function fetchPortfolioData() {
  showLoading("포트폴리오 데이터를 불러오는 중...");
  try {
    const res = await fetch(`${GOOGLE_SCRIPT_API_URL}?action=get_portfolio&_t=${Date.now()}`, {
      cache: "no-store"
    });
    if (!res.ok) throw new Error(`서버 응답 오류 (${res.status})`);
    const data = await res.json();

    renderProfile(data.profile);
    renderSkills(data.skills);
    renderTrainings(data.trainings);
    renderExperiencesWithProjects(data.experiences);
    renderNavDropdown(data.experiences);
  } catch (err) {
    console.error("데이터 로드 실패:", err);
    renderFetchErrorState();
  } finally {
    hideLoading();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateToggleIcon();
  fetchPortfolioData();

  const themeToggleBtn = document.getElementById("themeToggleBtn");
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("user_theme_pref", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("user_theme_pref", "dark");
      }
      updateToggleIcon();
    });
  }

  const hamburger = document.getElementById("hamburger");
  const navMenu = document.getElementById("navMenu");
  const navOverlay = document.getElementById("navOverlay");
  const hamburgerIcon = document.getElementById("hamburgerIcon");
  const navDropdown = document.getElementById("navDropdown");
  const navDropdownBtn = document.getElementById("navDropdownBtn");

  if (hamburger && navMenu) {
    hamburger.addEventListener("click", () => {
      const isOpen = navMenu.classList.toggle("open");
      hamburger.setAttribute("aria-expanded", String(isOpen));
      if (navOverlay) navOverlay.classList.toggle("active", isOpen);
      if (hamburgerIcon) {
        hamburgerIcon.className = isOpen ? "fa-solid fa-xmark" : "fa-solid fa-bars-staggered";
      }
    });
  }

  if (navOverlay) {
    navOverlay.addEventListener("click", closeMenus);
  }

  if (navDropdownBtn && navDropdown) {
    navDropdownBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !navDropdown.classList.contains("open");
      setDropdownOpen(willOpen);
    });

    document.addEventListener("click", (e) => {
      if (!navDropdown.contains(e.target)) {
        setDropdownOpen(false);
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeMenus();
    }
  });

  const navLinks = document.querySelectorAll(".nav-link");
  navLinks.forEach(link => {
    link.addEventListener("click", () => {
      closeMenus();
      const targetHref = link.getAttribute("href");
      if (targetHref && targetHref.startsWith("#")) {
        const targetId = targetHref.slice(1);
        navLinks.forEach(item => item.classList.toggle("active", item === link));
        if (navDropdownBtn) {
          navDropdownBtn.classList.toggle("active", targetId === "experience");
        }
      }
    });
  });

  syncActiveNavByScroll();
});
