/* CONFIG */
const API = "http://127.0.0.1:8000"; // change if needed
const PAGE_SIZE = 6;

/* STATE */
let state = {
  page: 1,
  query: "",
  courses: [],
  currentCourse: null,
  currentLesson: null,
  saveIntervalId: null,
};

/* TOKEN HELPERS */
function setTokens({ access_token, refresh_token }) {
  localStorage.setItem("access_token", access_token);
  if (refresh_token) localStorage.setItem("refresh_token", refresh_token);
  refreshHeader();
}
function getAccess() { return localStorage.getItem("access_token"); }
function getRefresh() { return localStorage.getItem("refresh_token"); }
function clearTokens() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  refreshHeader();
}

/* UI refs */
const authSection = document.getElementById("auth");
const coursesSection = document.getElementById("courses-page");
const courseSection = document.getElementById("course-page");
const headerActions = document.getElementById("header-actions");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const toggleAuthBtn = document.getElementById("toggle-auth");
const authMsg = document.getElementById("auth-msg");

const courseGrid = document.getElementById("course-grid");
const btnLoadMore = document.getElementById("btn-load-more");
const searchInput = document.getElementById("search");
const btnRefresh = document.getElementById("btn-refresh");

const backBtn = document.getElementById("back-to-courses");
const courseTitle = document.getElementById("course-title");
const courseInstructor = document.getElementById("course-instructor");
const courseDesc = document.getElementById("course-desc");
const lessonsList = document.getElementById("lessons-list");
const videoEl = document.getElementById("video");
const playerMeta = document.getElementById("player-meta");
const btnSaveProgress = document.getElementById("btn-save-progress");
const btnMarkComplete = document.getElementById("btn-mark-complete");
const progressStats = document.getElementById("progress-stats");

/* UI: header actions */
function refreshHeader(){
  const token = getAccess();
  if(token){
    headerActions.innerHTML = `
      <div class="row">
        <div class="muted">signed in</div>
        <button class="btn ghost" id="btn-logout">Logout</button>
      </div>
    `;
    document.getElementById("btn-logout").onclick = () => {
      clearTokens();
      showAuth();
    };
  } else {
    headerActions.innerHTML = `<div class="row"><div class="muted">not signed in</div></div>`;
  }
}
refreshHeader();

/* Breadcrumbs */
const breadcrumbsNav = document.getElementById('breadcrumbs');
const breadcrumbList = document.querySelector('.breadcrumb-list');

function updateBreadcrumbs(items) {
  // Clear all items except home
  while (breadcrumbList.children.length > 1) {
    breadcrumbList.removeChild(breadcrumbList.lastChild);
  }
  
  // Add new items
  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'breadcrumb-item' + (index === items.length - 1 ? ' active' : '');
    
    const a = document.createElement('a');
    a.href = '#';
    a.textContent = item.text;
    a.dataset.page = item.page;
    if (item.data) {
      a.dataset.data = JSON.stringify(item.data);
    }
    
    a.onclick = (e) => {
      e.preventDefault();
      if (index === items.length - 1) return; // Don't navigate if clicking current page
      
      switch (item.page) {
        case 'home':
        case 'courses':
          showCourses();
          break;
        case 'course':
          const courseData = JSON.parse(a.dataset.data);
          openCourse(courseData);
          break;
      }
    };
    
    li.appendChild(a);
    breadcrumbList.appendChild(li);
  });
}

/* SIMPLE NAV */
function showAuth(){ 
  authSection.classList.remove("hidden"); 
  coursesSection.classList.add("hidden"); 
  courseSection.classList.add("hidden");
  breadcrumbsNav.classList.add("hidden");
  updateBreadcrumbs([{page: 'home', text: 'Home'}]);
}

function showCourses(){ 
  authSection.classList.add("hidden"); 
  coursesSection.classList.remove("hidden"); 
  courseSection.classList.add("hidden");
  breadcrumbsNav.classList.remove("hidden");
  updateBreadcrumbs([
    {page: 'home', text: 'Home'},
    {page: 'courses', text: 'Courses'}
  ]);
}

function showCourse(){ 
  authSection.classList.add("hidden"); 
  coursesSection.classList.add("hidden"); 
  courseSection.classList.remove("hidden");
  breadcrumbsNav.classList.remove("hidden");
}

/* FETCH WRAPPER with auto-refresh */
async function fetchWithAuth(path, opts = {}) {
  opts.headers = opts.headers || {};
  const token = getAccess();
  if (token) opts.headers["Authorization"] = `Bearer ${token}`;

  let res = await fetch(API + path, opts);
  if (res.status !== 401) return res;

  // 401 -> try to refresh
  const refresh_token = getRefresh();
  if (!refresh_token) {
    // force logout
    clearTokens();
    showAuth();
    throw new Error("Session expired");
  }

  // attempt refresh
  const form = new URLSearchParams();
  form.append("refresh_token", refresh_token);

  const refreshRes = await fetch(API + "/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });

  if (!refreshRes.ok) {
    // refresh failed -> logout
    clearTokens();
    showAuth();
    throw new Error("Session expired (refresh failed)");
  }

  const j = await refreshRes.json();
  // refresh returns new access_token only (token_type)
  if (j.access_token) {
    setTokens({ access_token: j.access_token, refresh_token });
    // retry original request
    opts.headers["Authorization"] = `Bearer ${j.access_token}`;
    res = await fetch(API + path, opts);
    return res;
  } else {
    clearTokens();
    showAuth();
    throw new Error("Refresh failed: no token");
  }
}

/* AUTH FORM HANDLING
   - Login uses x-www-form-urlencoded (OAuth2PasswordRequestForm)
   - Register uses form fields (Form) — in our FastAPI register expects form fields too.
*/
let isRegister = false;
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authBtnText = document.getElementById("auth-btn-text");
const authLoading = document.getElementById("auth-loading");

function setAuthLoading(isLoading) {
  authSubmitBtn.disabled = isLoading;
  authLoading.classList.toggle("hidden", !isLoading);
  authBtnText.textContent = isLoading ? (isRegister ? "Registering..." : "Logging in...") : (isRegister ? "Register" : "Login");
}

function validateForm(username, password) {
  // Username validation
  if (!username) return "Username is required";
  if (username.length < 3) return "Username must be at least 3 characters";
  if (username.length > 30) return "Username must be less than 30 characters";
  if (!/^[a-zA-Z0-9_-]+$/.test(username)) return "Username can only contain letters, numbers, underscore and hyphen";
  
  // Password validation
  if (!password) return "Password is required";
  if (password.length < 6) return "Password must be at least 6 characters";
  if (new TextEncoder().encode(password).length > 72) return "Password is too long (maximum 72 bytes)";
  
  return null;
}

authForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  authMsg.textContent = "";
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  const error = validateForm(username, password);
  if (error) {
    authMsg.textContent = error;
    return;
  }

  setAuthLoading(true);
  try {
    if (isRegister) {
      // register with form data
      const fd = new FormData();
      fd.append("username", username);
      fd.append("password", password);
      const r = await fetch(API + "/auth/register", { 
        method: "POST", 
        body: fd 
      });
      
      if (!r.ok) {
        const err = await r.json().catch(() => ({detail:"Registration failed"}));
        throw new Error(err.detail || "Registration failed - please try a different username");
      }

      // Success: autofill login form and switch view
      document.getElementById("username").value = username;
      document.getElementById("password").value = "";
      authMsg.classList.remove("auth-error");
      authMsg.classList.add("auth-success");
      authMsg.textContent = "Registration successful! Please login to continue";
      toggleAuth(false);
      return;
    } else {
      // login using x-www-form-urlencoded
      const body = new URLSearchParams();
      body.append("username", username);
      body.append("password", password);
      
      const r = await fetch(API + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString()
      });
      
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || "Login failed - please check your credentials");
      
      setTokens({ access_token: j.access_token, refresh_token: j.refresh_token });
      state.page = 1;
      state.courses = [];
      await loadMore(true);
      showCourses();
    }
  } catch (err) {
    authMsg.classList.add("auth-error");
    authMsg.classList.remove("auth-success");
    authMsg.textContent = err.message || "An error occurred. Please try again.";
  } finally {
    setAuthLoading(false);
  }
});

toggleAuthBtn.addEventListener("click", () => toggleAuth(!isRegister));
function toggleAuth(setRegister) {
  isRegister = setRegister;
  authTitle.textContent = isRegister ? "Register" : "Login";
  toggleAuthBtn.textContent = isRegister ? "Back to login" : "Register instead";
}

/* COURSES: load + render + pagination */
btnLoadMore.addEventListener("click", () => loadMore());
btnRefresh.addEventListener("click", () => { state.page = 1; state.courses = []; loadMore(true); });
searchInput.addEventListener("input", () => {
  state.query = searchInput.value.trim();
  state.page = 1; state.courses = [];
  debounceLoadMore();
});

let debounceTimer = null;
function debounceLoadMore(){ clearTimeout(debounceTimer); debounceTimer = setTimeout(()=> loadMore(true), 300); }

async function loadMore(force=false) {
  if (!getAccess()) { showAuth(); return; }
  try {
    const q = state.query ? `&q=${encodeURIComponent(state.query)}` : "";
    const res = await fetchWithAuth(`/courses?page=${state.page}&limit=${PAGE_SIZE}${q}`);
    if (!res.ok) {
      console.error("Failed loading courses", await res.text());
      return;
    }
    const arr = await res.json();
    if (state.page === 1 || force) state.courses = arr.slice();
    else state.courses = state.courses.concat(arr);
    renderCourses();
    state.page += 1;
  } catch (err) {
    console.error(err);
  }
}

function renderCourses(){
  courseGrid.innerHTML = "";
  state.courses.forEach(c => {
    const el = document.createElement("div");
    el.className = "course";
    el.innerHTML = `
      <div class="course-main">
        <img src="${c.thumbnail}" alt="" />
        <h3>${escapeHtml(c.title)}</h3>
        <div class="muted">${escapeHtml(c.instructor)}</div>
        <p class="muted" style="font-size:.9rem">${escapeHtml(c.description)}</p>
        <button class="btn ghost btn-preview">
          <span class="preview-text">Preview Course</span>
          <svg class="preview-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M19 9l-7 7-7-7"/>
          </svg>
        </button>
      </div>
      <div class="course-preview hidden">
        <div class="preview-section">
          <h4>What you'll learn</h4>
          <ul class="learning-points">
            <li>Understand Python fundamentals and core programming concepts</li>
            <li>Build practical applications using Python</li>
            <li>Master object-oriented programming principles</li>
          </ul>
        </div>
        <div class="preview-section">
          <h4>Course Content</h4>
          <ul class="module-list">
            ${c.lessons.slice(0, 3).map(lesson => `
              <li>${escapeHtml(lesson.name)}</li>
            `).join('')}
            ${c.lessons.length > 3 ? `<li class="more-modules">+${c.lessons.length - 3} more modules</li>` : ''}
          </ul>
        </div>
        <div class="preview-actions">
          <button class="btn primary start-course">Start Course</button>
        </div>
      </div>
    `;
    
    // Preview toggle
    const btnPreview = el.querySelector('.btn-preview');
    const coursePreview = el.querySelector('.course-preview');
    const courseMain = el.querySelector('.course-main');
    
    btnPreview.onclick = (e) => {
      e.stopPropagation();
      const wasHidden = coursePreview.classList.contains('hidden');
      
      // Close any other open previews first
      document.querySelectorAll('.course-preview:not(.hidden)').forEach(preview => {
        preview.classList.add('hidden');
        preview.closest('.course').classList.remove('preview-open');
        preview.previousElementSibling.querySelector('.btn-preview').classList.remove('active');
      });
      
      if (wasHidden) {
        coursePreview.classList.remove('hidden');
        btnPreview.classList.add('active');
        el.classList.add('preview-open');
        
        // Click outside to close
        const closeHandler = (event) => {
          if (!coursePreview.contains(event.target) && !btnPreview.contains(event.target)) {
            coursePreview.classList.add('hidden');
            btnPreview.classList.remove('active');
            el.classList.remove('preview-open');
            document.removeEventListener('click', closeHandler);
          }
        };
        setTimeout(() => document.addEventListener('click', closeHandler), 0);
      } else {
        coursePreview.classList.add('hidden');
        btnPreview.classList.remove('active');
        el.classList.remove('preview-open');
      }
    };
    
    // Start course button
    el.querySelector('.start-course').onclick = (e) => {
      e.stopPropagation();
      openCourse(c);
    };
    
    // Main card click
    courseMain.onclick = () => openCourse(c);
    courseGrid.appendChild(el);
  });
}

/* COURSE DETAIL */
async function openCourse(course) {
  state.currentCourse = course;
  state.currentLesson = null;
  courseTitle.textContent = course.title;
  courseInstructor.textContent = `Instructor: ${course.instructor}`;
  courseDesc.textContent = course.description;
  lessonsList.innerHTML = "";
  progressStats.textContent = "";
  
  // Update breadcrumbs for course page
  updateBreadcrumbs([
    {page: 'home', text: 'Home'},
    {page: 'courses', text: 'Courses'},
    {page: 'course', text: course.title, data: course}
  ]);
  // render lessons
  course.lessons.forEach((lesson, i) => {
    const div = document.createElement("div");
    div.className = "lesson-item";
    div.dataset.index = i;
    div.textContent = lesson.name;
    div.onclick = () => selectLesson(lesson, div);
    lessonsList.appendChild(div);
  });
  // fetch progress stats if available
  try {
    const res = await fetchWithAuth(`/progress/${course.id}`);
    if (res.ok) {
      const j = await res.json();
      progressStats.textContent = `Completed: ${j.completed_lessons}/${j.total_lessons}`;
    } else {
      progressStats.textContent = "";
    }
  } catch (err) { console.warn("progress fetch error", err) }

  showCourse();
}

/* SELECT LESSON -> load YouTube video */
async function selectLesson(lesson, lessonNode) {
  // UI
  document.querySelectorAll(".lesson-item").forEach(n => n.classList.remove("active"));
  lessonNode.classList.add("active");
  state.currentLesson = lesson;
  playerMeta.textContent = lesson.name;
  
  // Update breadcrumbs to include current lesson
  updateBreadcrumbs([
    {page: 'home', text: 'Home'},
    {page: 'courses', text: 'Courses'},
    {page: 'course', text: state.currentCourse.title, data: state.currentCourse},
    {page: 'lesson', text: lesson.name}
  ]);

  const youtubeEmbed = document.getElementById("youtube-embed");
  youtubeEmbed.src = lesson.video_url;
  youtubeEmbed.style.display = "block";
}

// Remove video state tracking since we're using YouTube embed
function startPeriodicSave() {} // Placeholder for API compatibility
function stopPeriodicSave() {} // Placeholder for API compatibility

/* SAVE resume timestamp to server */
async function saveResume() {
  if (!state.currentCourse || !state.currentLesson) return;
  try {
    const body = { timestamp: videoEl.currentTime };
    await fetchWithAuth(`/resume/${state.currentCourse.id}/${encodeURIComponent(state.currentLesson.name)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch (err) {
    console.warn("saveResume error", err);
  }
}

/* MARK lesson completed locally & push progress to /progress */
async function markLessonCompleted() {
  if (!state.currentCourse) return;
  // Here we simply increment completed count by 1 if not already counted.
  // For clarity, we fetch server progress, compute new numbers, and POST.
  try {
    const res = await fetchWithAuth(`/progress/${state.currentCourse.id}`);
    let j = { completed_lessons: 0, total_lessons: state.currentCourse.lessons.length };
    if (res.ok) j = await res.json();
    // naive increment
    const newCompleted = Math.min(j.completed_lessons + 1, j.total_lessons);
    await fetchWithAuth(`/progress/${state.currentCourse.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed_lessons: newCompleted, total_lessons: j.total_lessons })
    });
    progressStats.textContent = `Completed: ${newCompleted}/${j.total_lessons}`;
  } catch (err) { console.warn("mark progress error", err); }
}

/* Save progress button -> pushes current completed count (client decides) */
btnSaveProgress.addEventListener("click", async () => {
  if (!state.currentCourse) return;
  // ask server for current progress
  try {
    const res = await fetchWithAuth(`/progress/${state.currentCourse.id}`);
    let current = { completed_lessons: 0, total_lessons: state.currentCourse.lessons.length };
    if (res.ok) current = await res.json();
    // naive: use number of lessons that are 'ended' or completed local marker
    const newCompleted = current.completed_lessons; // in a richer UI, you'd compute per-lesson checkboxes
    await fetchWithAuth(`/progress/${state.currentCourse.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed_lessons: newCompleted, total_lessons: current.total_lessons })
    });
    alert("Progress saved");
  } catch (err) {
    console.warn(err);
    alert("Failed to save progress");
  }
});

/* Mark complete button: sets completed_lessons = total */
btnMarkComplete.addEventListener("click", async () => {
  if (!state.currentCourse) return;
  btnMarkComplete.disabled = true;
  btnMarkComplete.textContent = "Marking...";
  const total = state.currentCourse.lessons.length;
  try {
    await fetchWithAuth(`/progress/${state.currentCourse.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed_lessons: total, total_lessons: total })
    });
    progressStats.textContent = `Completed: ${total}/${total}`;
    btnMarkComplete.textContent = "Marked Complete";
    btnMarkComplete.classList.add("success");
    setTimeout(() => {
      btnMarkComplete.textContent = "Mark Complete";
      btnMarkComplete.classList.remove("success");
      btnMarkComplete.disabled = false;
    }, 2000);
  } catch (err) {
    btnMarkComplete.textContent = "Failed";
    btnMarkComplete.classList.add("error");
    setTimeout(() => {
      btnMarkComplete.textContent = "Mark Complete";
      btnMarkComplete.classList.remove("error");
      btnMarkComplete.disabled = false;
    }, 2000);
    console.warn(err);
  }
});

/* BACK to courses */
backBtn.addEventListener("click", () => {
  stopPeriodicSave();
  showCourses();
});

/* COURSE DETAILS MODAL */
const modal = document.getElementById('course-details-modal');
const closeModal = document.getElementById('close-modal');
const modalCourseTitle = document.getElementById('modal-course-title');
const modalCourseImg = document.getElementById('modal-course-img');
const modalCourseDesc = document.getElementById('modal-course-desc');
const modalCourseContent = document.getElementById('modal-course-content');

function showCourseDetails(course) {
  modalCourseTitle.textContent = course.title;
  modalCourseImg.src = course.thumbnail;
  modalCourseDesc.textContent = course.description;
  
  // Render course content/lessons
  modalCourseContent.innerHTML = `
    <div class="course-lessons">
      ${course.lessons.map((lesson, index) => `
        <div class="lesson-preview">
          <span class="lesson-number">${index + 1}</span>
          <span class="lesson-name">${escapeHtml(lesson.name)}</span>
        </div>
      `).join('')}
    </div>
  `;
  
  modal.classList.remove('hidden');
}

// Close modal when clicking close button or outside modal
closeModal.onclick = () => modal.classList.add('hidden');
modal.onclick = (e) => {
  if (e.target === modal) modal.classList.add('hidden');
};

// Prevent closing when clicking modal content
modal.querySelector('.modal-content').onclick = (e) => e.stopPropagation();

/* UTILS */
function escapeHtml(s=""){ return String(s).replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

/* BOOT: if token exists, load courses */
(function init(){
  if (getAccess()) {
    state.page = 1; state.courses = [];
    loadMore(true).then(()=> showCourses());
  } else {
    showAuth();
  }
})();

/* Helpers for opening course from grid */
// ...existing code...
// Remove duplicate openCourse functions and use the main openCourse function above
