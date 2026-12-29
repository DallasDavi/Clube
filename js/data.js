/* Estado global, persistência Supabase/Demo, autenticação e helpers base */

const state = {
  view: "catalog", // "catalog" | "book" | "profile"
  activeBookId: null,
  activeProfileId: null,
  search: "",
  sort: "recent",
  activeTab: "club", // 'club' | 'schedule' | 'recommendations'
  scheduleYear: 2027,
  replyingToId: null,
  replyingRootId: null,
  replyingToName: "",
  confirmDeleteBookId: null,
  confirmDeleteUserBookId: null,
  confirmDeleteScheduleId: null,
  confirmDeleteCommentId: null,
  authMode: "login",
  coinsModalProfileId: null,
  coinsEditMode: false,
  coinsDraftIds: [],
  missionsDrawerProfileId: null,
  supabase: null,
  authUser: null,
  data: USE_SUPABASE
    ? { currentUserId: null, profiles: [], books: [], ratings: [], comments: [], commentReactions: [], userGoals: [], goalCompletions: [], userBooks: [], schedule: [], participations: [], announcements: [], announcementClaims: [], customMissions: [], missionClaims: [] }
    : defaultDemoData()
};

/* ================= PERSISTÊNCIA DEMO ================= */
function loadDemoState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.books)) {
        state.data = parsed;
      }
    }
  } catch (err) {
    // Segue em memória se localStorage estiver indisponível
  }
}

function saveDemoState() {
  if (USE_SUPABASE) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch (err) {
    // Ignora silenciosamente
  }
}

/* ================= INTEGRAÇÃO SUPABASE ================= */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function initSupabase() {
  try {
    await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
    const cleanUrl = CONFIG.SUPABASE_URL.trim().replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
    state.supabase = window.supabase.createClient(cleanUrl, CONFIG.SUPABASE_ANON_KEY.trim());

    const { data: sessionData } = await state.supabase.auth.getSession();
    if (sessionData && sessionData.session && sessionData.session.user) {
      state.authUser = sessionData.session.user;
      state.data.currentUserId = sessionData.session.user.id;
    } else {
      state.authUser = null;
      state.data.currentUserId = null;
    }

    state.supabase.auth.onAuthStateChange(async (_event, session) => {
      state.authUser = session && session.user ? session.user : null;
      state.data.currentUserId = state.authUser ? state.authUser.id : null;
      await fetchSupabaseData();
      render();
    });

    await fetchSupabaseData();
  } catch (err) {
    console.error("Erro ao inicializar Supabase:", err);
    showToast("Erro ao conectar ao Supabase: " + (err && err.message ? err.message : err));
  }
}

async function fetchSupabaseData() {
  if (!state.supabase) return;
  const [booksRes, profilesRes, ratingsRes, commentsRes, reactionsRes, goalsRes, goalCompRes, userBooksRes, scheduleRes, partRes, annRes, annClaimsRes, missionsRes, missionClaimsRes] = await Promise.all([
    state.supabase.from("books").select("*").order("created_at", { ascending: false }),
    state.supabase.from("profiles").select("*"),
    state.supabase.from("ratings").select("*"),
    state.supabase.from("comments").select("*").order("created_at", { ascending: true }),
    state.supabase.from("comment_reactions").select("*"),
    state.supabase.from("user_goals").select("*").order("created_at", { ascending: false }),
    state.supabase.from("goal_completions").select("*").order("completed_date", { ascending: false }),
    state.supabase.from("user_books").select("*").order("created_at", { ascending: false }),
    state.supabase.from("reading_schedule").select("*").order("start_date", { ascending: true }),
    state.supabase.from("book_participations").select("*").order("created_at", { ascending: true }),
    state.supabase.from("announcements").select("*").order("created_at", { ascending: false }),
    state.supabase.from("announcement_claims").select("*").order("claimed_at", { ascending: true }),
    state.supabase.from("missions").select("*").order("created_at", { ascending: true }),
    state.supabase.from("mission_claims").select("*").order("claimed_at", { ascending: true })
  ]);

  state.data.books = (booksRes.data || []).map((b, idx) => ({
    ...b,
    gradient: COVER_GRADIENTS[idx % COVER_GRADIENTS.length]
  }));
  state.data.profiles = profilesRes.data || [];
  state.data.ratings = ratingsRes.data || [];
  state.data.comments = commentsRes.data || [];
  state.data.commentReactions = reactionsRes && !reactionsRes.error ? (reactionsRes.data || []) : [];
  state.data.userGoals = goalsRes && !goalsRes.error ? (goalsRes.data || []) : [];
  state.data.goalCompletions = goalCompRes && !goalCompRes.error ? (goalCompRes.data || []) : [];
  state.data.userBooks = (userBooksRes.data || []).map((b, idx) => ({
    ...b,
    gradient: COVER_GRADIENTS[(idx + 2) % COVER_GRADIENTS.length]
  }));
  state.data.schedule = scheduleRes.data || [];
  state.data.participations = partRes.data || [];
  state.data.announcements = annRes.data || [];
  state.data.announcementClaims = annClaimsRes.data || [];
  state.data.customMissions = missionsRes && !missionsRes.error ? (missionsRes.data || []) : [];
  state.data.missionClaims = missionClaimsRes && !missionClaimsRes.error ? (missionClaimsRes.data || []) : [];
}

/* ================= HELPERS ================= */
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBookMeta(book) {
  const parts = [];
  if (book.author) parts.push(escapeHtml(book.author));
  if (book.publisher) parts.push(escapeHtml(book.publisher));
  if (book.pages) parts.push(`${escapeHtml(book.pages)} págs.`);
  return parts.join(" · ");
}

function isBookLocked(book) {
  if (!book) return false;
  if (book.section === "recommendations") return false;
  return Boolean(book.is_locked);
}

function lockIconSvg(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`;
}

function lockOverlayHtml() {
  return `
    <div class="lock-overlay" title="Livro bloqueado pela moderação">
      <span class="lock-overlay-badge">${lockIconSvg(20)}</span>
      <span class="lock-overlay-label">Bloqueado</span>
    </div>
  `;
}

function formatDateTimeBR(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} às ${hh}:${mi}`;
}

function toLocalDatetimeInputValue(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function getMonthLabelFromIso(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  return `${SHORT_MONTHS_PT[d.getMonth()]}/${d.getFullYear()}`;
}

function stripAccents(str) {
  return String(str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function genreSlug(genre) {
  return stripAccents(String(genre || "")).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function normalizeGenre(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "Outros";
  const low = stripAccents(clean).toLowerCase();
  const exact = CLUB_GENRES.find((g) => stripAccents(g).toLowerCase() === low);
  if (exact) return exact;
  if (low.includes("cientif") || low.includes("sci-fi") || low.includes("scifi")) return "Ficção Científica";
  if (low.includes("terror") || low.includes("horror")) return "Horror/Terror";
  if (low.includes("suspens") || low.includes("thriller")) return "Suspense";
  if (low.includes("fantas")) return "Fantasia";
  if (low.includes("classic")) return "Clássico";
  if (low.includes("romanc")) return "Romance";
  if (low.includes("filosof")) return "Filosofia";
  if (low.includes("manga") || low.includes("hq") || low.includes("quadrinho")) return "Mangá/Quadrinhos";
  if (low.includes("poes") || low.includes("poema")) return "Poesia";
  if (low.includes("infant")) return "Infantil";
  if (low.includes("mitolog")) return "Mitologia";
  if (low.includes("psicolog")) return "Psicologia";
  if (low.includes("pessoal") || low.includes("autoajuda")) return "Des. Pessoal";
  if (low.includes("politic")) return "Política";
  if (low.includes("histor")) return "História";
  if (low.includes("conto")) return "Conto";
  if (low.includes("biograf")) return "Biografia";
  if (low.includes("cienc")) return "Ciência";
  if (low.includes("ficc")) return "Ficção";
  return "Outros";
}

function populateGenreSelect(selectId, value = "", allowEmpty = false, emptyLabel = "Selecione um gênero...") {
  const el = document.getElementById(selectId);
  if (!el) return;
  const trimmed = String(value || "").trim();
  const normalized = trimmed ? normalizeGenre(trimmed) : "";
  const opts = [];
  if (allowEmpty) {
    opts.push(`<option value="">${escapeHtml(emptyLabel)}</option>`);
  }
  CLUB_GENRES.forEach((g) => {
    const selected = g === normalized ? "selected" : "";
    opts.push(`<option value="${escapeHtml(g)}" ${selected}>${escapeHtml(g)}</option>`);
  });
  el.innerHTML = opts.join("");
  if (!allowEmpty && normalized && CLUB_GENRES.includes(normalized)) {
    el.value = normalized;
  } else if (allowEmpty) {
    el.value = normalized && CLUB_GENRES.includes(normalized) ? normalized : "";
  }
}

function formatDateBR(isoDateStr) {
  if (!isoDateStr) return "";
  const m = String(isoDateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return escapeHtml(isoDateStr);
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getEffectiveReadingStartDate(book) {
  if (!book) return null;
  const entries = (state.data.schedule || [])
    .filter((s) => s.book_id === book.id && s.start_date)
    .map((s) => String(s.start_date).slice(0, 10))
    .sort();
  if (entries.length) return entries[0];
  return book.reading_start_date ? String(book.reading_start_date).slice(0, 10) : null;
}

function renderCoverTopMeta(book) {
  if (!book || book.section === "recommendations") return "";
  const effectiveStart = getEffectiveReadingStartDate(book);
  const hasStart = Boolean(effectiveStart);
  const hasStatus = Boolean((book.reading_status || "").trim());
  if (!hasStart && !hasStatus) return "";
  return `
    <div class="book-cover-top-meta">
      ${hasStart ? `<span class="cover-top-pill" title="Início da leitura">Início: ${formatDateBR(effectiveStart)}</span>` : "<span></span>"}
      ${hasStatus ? `<span class="cover-top-pill status-pill" title="Status da leitura">${escapeHtml(book.reading_status)}</span>` : ""}
    </div>
  `;
}

function getCurrentUser() {
  if (!state.data.currentUserId) return null;
  const found = state.data.profiles.find((p) => p.id === state.data.currentUserId);
  if (found) return found;
  if (state.authUser && state.authUser.id === state.data.currentUserId) {
    const email = state.authUser.email || "";
    const fallbackName = (state.authUser.user_metadata && state.authUser.user_metadata.display_name) ||
      (email ? email.split("@")[0] : "Leitor");
    return {
      id: state.authUser.id,
      email,
      display_name: fallbackName,
      bio: "",
      is_moderator: email.toLowerCase() === CONFIG.MODERATOR_EMAIL.toLowerCase()
    };
  }
  return null;
}

function isModerator(user) {
  if (!user) return false;
  return Boolean(user.is_moderator) || (user.email || "").toLowerCase() === CONFIG.MODERATOR_EMAIL.toLowerCase();
}

function getProfile(userId) {
  return state.data.profiles.find((p) => p.id === userId) || {
    id: userId,
    display_name: "Leitor",
    email: "",
    bio: "",
    is_moderator: false
  };
}

function getInitials(name) {
  const parts = String(name || "L").trim().split(/\s+/);
  return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
}

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  } catch (e) {
    return "";
  }
}

function getBookStats(bookId) {
  const bookRatings = state.data.ratings.filter((r) => r.book_id === bookId);
  const count = bookRatings.length;
  const avg = count ? bookRatings.reduce((acc, r) => acc + Number(r.score), 0) / count : null;
  const commentsCount = state.data.comments.filter((c) => c.book_id === bookId).length;
  return { count, avg, commentsCount };
}

function getUserRating(bookId, userId) {
  if (!userId) return null;
  const found = state.data.ratings.find((r) => r.book_id === bookId && r.user_id === userId);
  return found ? Number(found.score) : null;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

function coverStyle(book) {
  if (book.cover_url) {
    return `background-image: url('${escapeHtml(book.cover_url)}'); background-color: #2C3E50;`;
  }
  return `background: ${book.gradient || COVER_GRADIENTS[0]};`;
}

/* ================= AÇÕES ================= */
function setAuthMode(mode) {
  state.authMode = mode === "signup" ? "signup" : "login";
  const isSignup = state.authMode === "signup";
  document.getElementById("tabAuthLogin").classList.toggle("active", !isSignup);
  document.getElementById("tabAuthSignup").classList.toggle("active", isSignup);
  document.getElementById("loginNameGroup").style.display = isSignup ? "block" : "none";
  document.getElementById("loginSubmitBtn").textContent = isSignup ? "Criar conta e entrar" : "Entrar";
  document.getElementById("loginPassword").setAttribute("autocomplete", isSignup ? "new-password" : "current-password");
  document.getElementById("loginModalDesc").textContent = isSignup
    ? "Crie sua conta com e-mail e uma senha curta (mín. 6 caracteres) — entra na hora."
    : "Entre direto com seu e-mail e senha — sem precisar abrir o e-mail.";
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim().toLowerCase();
  const password = document.getElementById("loginPassword").value;
  const displayNameInput = document.getElementById("loginName").value.trim();
  if (!email || !password) return;

  if (password.length < 6) {
    showToast("A senha precisa ter pelo menos 6 caracteres.");
    return;
  }

  if (USE_SUPABASE) {
    const submitBtn = document.getElementById("loginSubmitBtn");
    const isSignup = state.authMode === "signup";
    submitBtn.disabled = true;
    submitBtn.textContent = isSignup ? "Criando conta..." : "Entrando...";
    try {
      if (isSignup) {
        const { data, error } = await state.supabase.auth.signUp({
          email,
          password,
          options: {
            data: displayNameInput ? { display_name: displayNameInput } : undefined
          }
        });
        if (error) {
          const msg = /already registered/i.test(error.message)
            ? "Este e-mail já tem conta. Troque para a aba Entrar."
            : error.message;
          showToast("Erro ao criar conta: " + msg);
          return;
        }
        if (!data.session) {
          closeModal("loginModal");
          showToast("Conta criada! Desative 'Confirm email' no Supabase para entrar na hora sem confirmar e-mail.");
          return;
        }
        state.authUser = data.session.user;
        state.data.currentUserId = data.session.user.id;
        await fetchSupabaseData();
        closeModal("loginModal");
        document.getElementById("loginForm").reset();
        showToast("Conta criada! Bem-vindo(a) ao clube.");
        render();
        return;
      } else {
        const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
        if (error) {
          const msg = /invalid login credentials/i.test(error.message)
            ? "E-mail ou senha incorretos (se ainda não tem conta, clique em Criar conta)."
            : error.message;
          showToast(msg);
          return;
        }
        state.authUser = data.session.user;
        state.data.currentUserId = data.session.user.id;
        await fetchSupabaseData();
        closeModal("loginModal");
        document.getElementById("loginForm").reset();
        showToast("Login realizado!");
        render();
        return;
      }
    } catch (err) {
      showToast("Erro ao autenticar: " + (err && err.message ? err.message : err));
      return;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = state.authMode === "signup" ? "Criar conta e entrar" : "Entrar";
    }
  }

  // Modo Demonstração
  let profile = state.data.profiles.find((p) => (p.email || "").toLowerCase() === email);
  if (!profile) {
    const fallbackName = displayNameInput || email.split("@")[0].replace(/[._-]/g, " ");
    profile = {
      id: "u_" + Date.now(),
      email,
      display_name: fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1),
      bio: "",
      is_moderator: email === CONFIG.MODERATOR_EMAIL.toLowerCase()
    };
    state.data.profiles.push(profile);
  } else if (displayNameInput) {
    profile.display_name = displayNameInput;
  }
  state.data.currentUserId = profile.id;
  saveDemoState();
  closeModal("loginModal");
  document.getElementById("loginForm").reset();
  showToast("Bem-vindo(a), " + profile.display_name + "!");
  render();
}

async function handleLogout() {
  if (USE_SUPABASE && state.supabase) {
    await state.supabase.auth.signOut();
  }
  state.data.currentUserId = null;
  saveDemoState();
  showToast("Você saiu da sua conta.");
  render();
}

/* ================= MODAIS ================= */
function openModal(id) {
  document.getElementById(id).classList.add("open");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}
