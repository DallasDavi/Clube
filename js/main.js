/* Cabeçalho, roteamento entre abas, eventos globais e inicialização */

/* ================= RENDERIZAÇÃO ================= */
function renderHeader() {
  const nav = document.getElementById("navActions");
  const user = getCurrentUser();
  const mod = isModerator(user);

  let html = "";
  if (mod) {
    html += `<button type="button" class="btn btn-mod btn-sm" id="btnAddBook">+ Adicionar livro</button>`;
  }

  if (user) {
    html += `
      <div class="user-menu-wrap" id="userMenuWrap">
        <button type="button" class="btn btn-outline btn-sm user-menu-trigger" id="btnMyProfile" aria-haspopup="true" aria-expanded="false">
          <span>${escapeHtml(user.display_name)}</span>
          ${mod ? `<span class="mod-tag">Mod</span>` : ""}
          <span class="user-menu-caret">▾</span>
        </button>
        <div class="user-menu-dropdown" id="userMenuDropdown" role="menu">
          <button type="button" class="user-menu-item" id="menuGoProfile" role="menuitem">👤 Ver perfil</button>
          <button type="button" class="user-menu-item" id="menuEditProfile" role="menuitem">✏️ Editar perfil</button>
          <button type="button" class="user-menu-item" id="menuAccountSettings" role="menuitem">🔐 Dados da conta e senha</button>
        </div>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="btnLogout">Sair</button>
    `;
  } else {
    html += `<button type="button" class="btn btn-primary btn-sm" id="btnOpenLogin">Entrar com e-mail</button>`;
  }

  nav.innerHTML = html;

  const addBtn = document.getElementById("btnAddBook");
  if (addBtn) addBtn.addEventListener("click", () => openAddBookModal());

  const myProfBtn = document.getElementById("btnMyProfile");
  const userDropdown = document.getElementById("userMenuDropdown");
  const closeUserDropdown = () => {
    if (userDropdown) userDropdown.classList.remove("open");
    if (myProfBtn) myProfBtn.setAttribute("aria-expanded", "false");
  };
  if (myProfBtn && userDropdown) {
    myProfBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !userDropdown.classList.contains("open");
      userDropdown.classList.toggle("open", willOpen);
      myProfBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    const goProf = document.getElementById("menuGoProfile");
    if (goProf) {
      goProf.addEventListener("click", () => {
        closeUserDropdown();
        state.view = "profile";
        state.activeProfileId = user.id;
        render();
      });
    }
    const editProf = document.getElementById("menuEditProfile");
    if (editProf) {
      editProf.addEventListener("click", () => {
        closeUserDropdown();
        openEditProfileModal();
      });
    }
    const accBtn = document.getElementById("menuAccountSettings");
    if (accBtn) {
      accBtn.addEventListener("click", () => {
        closeUserDropdown();
        openAccountModal();
      });
    }
  }

  const logoutBtn = document.getElementById("btnLogout");
  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

  const loginBtn = document.getElementById("btnOpenLogin");
  if (loginBtn) loginBtn.addEventListener("click", () => openModal("loginModal"));

  // Banner demo
  const demoBanner = document.getElementById("demoBanner");
  demoBanner.style.display = USE_SUPABASE ? "none" : "block";
  if (!USE_SUPABASE) {
    document.getElementById("btnQuickMod").classList.toggle("active", Boolean(user && user.id === "u_mod"));
    document.getElementById("btnQuickReader").classList.toggle("active", Boolean(user && user.id === "u_clara"));
  }

  // Atualizar abas principais (Clube 2027 / Cronograma / Recomendações)
  const clubCount = state.data.books.filter((b) => (b.section || "club") === "club").length;
  const scheduleCount = (state.data.schedule || []).length;
  const recsCount = state.data.books.filter((b) => b.section === "recommendations").length;
  const tabClub = document.getElementById("tabClub");
  const tabSchedule = document.getElementById("tabSchedule");
  const tabRecs = document.getElementById("tabRecs");
  if (tabClub && tabSchedule && tabRecs) {
    tabClub.classList.toggle("active", state.view === "catalog" && state.activeTab === "club");
    tabSchedule.classList.toggle("active", state.view === "catalog" && state.activeTab === "schedule");
    tabRecs.classList.toggle("active", state.view === "catalog" && state.activeTab === "recommendations");
    document.getElementById("tabClubCount").textContent = clubCount;
    document.getElementById("tabScheduleCount").textContent = scheduleCount;
    document.getElementById("tabRecsCount").textContent = recsCount;
  }

  const tabsFilters = document.getElementById("tabsFilters");
  if (tabsFilters) {
    const showFilters = state.view === "catalog" && (state.activeTab === "club" || state.activeTab === "recommendations");
    tabsFilters.style.display = showFilters ? "flex" : "none";
    const searchEl = document.getElementById("searchInput");
    const sortEl = document.getElementById("sortSelect");
    if (searchEl && searchEl.value !== state.search) searchEl.value = state.search;
    if (sortEl && sortEl.value !== state.sort) sortEl.value = state.sort;
  }

  const tabMissionsBadge = document.getElementById("tabMissionsBadge");
  if (tabMissionsBadge) {
    const current = getCurrentUser();
    const claimableCount = current ? getUserClaimableMissionsCount(current.id) : 0;
    tabMissionsBadge.textContent = claimableCount;
    tabMissionsBadge.style.display = claimableCount > 0 ? "inline-flex" : "none";
  }
}

function buildShareUrl(paramsObj = {}) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  Object.entries(paramsObj).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== "") {
      url.searchParams.set(k, String(v));
    }
  });
  return url.toString();
}

function buildRelativeUrlForState() {
  const basePath = window.location.pathname || "/";
  const params = new URLSearchParams();
  if (state.view === "book" && state.activeBookId) {
    params.set("livro", state.activeBookId);
  } else if (state.view === "profile" && state.activeProfileId) {
    params.set("perfil", state.activeProfileId);
  } else if (state.view === "catalog") {
    if (state.activeTab === "schedule") params.set("aba", "cronograma");
    else if (state.activeTab === "recommendations") params.set("aba", "recomendacoes");
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

function updateDocumentTitle() {
  const baseTitle = "Clube de Resenhas · Gente Lendo Gera Gente Lendo";
  if (state.view === "book" && state.activeBookId) {
    const b = (state.data.books || []).find((item) => item.id === state.activeBookId);
    document.title = b ? `${b.title} — Clube de Resenhas` : baseTitle;
  } else if (state.view === "profile" && state.activeProfileId) {
    const p = (state.data.profiles || []).find((item) => item.id === state.activeProfileId);
    document.title = p ? `${p.display_name} — Clube de Resenhas` : baseTitle;
  } else if (state.view === "catalog" && state.activeTab === "schedule") {
    document.title = "Cronograma — Clube de Resenhas";
  } else if (state.view === "catalog" && state.activeTab === "recommendations") {
    document.title = "Recomendações — Clube de Resenhas";
  } else {
    document.title = baseTitle;
  }
}

function syncUrlWithState(replace = false) {
  updateDocumentTitle();
  if (window.location.protocol === "file:" || !window.history || !window.history.pushState) return;
  const target = buildRelativeUrlForState();
  const current = (window.location.pathname || "/") + (window.location.search || "");
  if (target === current) return;
  try {
    if (replace) window.history.replaceState(null, "", target);
    else window.history.pushState(null, "", target);
  } catch (_) {}
}

function applyStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const livroId = params.get("livro");
  const perfilId = params.get("perfil");
  const aba = (params.get("aba") || "").toLowerCase();

  if (livroId) {
    const foundBook = (state.data.books || []).find((b) => String(b.id) === String(livroId));
    if (foundBook) {
      state.view = "book";
      state.activeBookId = foundBook.id;
      state.activeTab = foundBook.section === "recommendations" ? "recommendations" : "club";
      return;
    }
    showToast("Livro não encontrado.");
  }

  if (perfilId) {
    const foundProfile = (state.data.profiles || []).find((p) => String(p.id) === String(perfilId));
    if (foundProfile) {
      state.view = "profile";
      state.activeProfileId = foundProfile.id;
      return;
    }
    showToast("Perfil não encontrado.");
  }

  state.view = "catalog";
  state.activeBookId = null;
  if (aba === "cronograma" || aba === "schedule") state.activeTab = "schedule";
  else if (aba === "recomendacoes" || aba === "recommendations") state.activeTab = "recommendations";
  else state.activeTab = "club";
}

async function copyShareLink(url, successMsg = "Link copiado!") {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(successMsg);
      return;
    }
  } catch (_) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(successMsg);
  } catch (_) {
    showToast("Copie o endereço pela barra do navegador.");
  }
}

function render(options = {}) {
  renderHeader();
  if (state.view === "book") {
    renderBookDetail();
  } else if (state.view === "profile") {
    renderProfile();
  } else {
    renderCatalog();
  }
  if (!options || !options.skipUrlSync) {
    syncUrlWithState(Boolean(options && options.replaceUrl));
  } else {
    updateDocumentTitle();
  }
}

/* ================= EVENTOS GLOBAIS ================= */
document.getElementById("btnHome").addEventListener("click", () => {
  state.view = "catalog";
  state.activeTab = "club";
  render();
});

document.querySelectorAll("[data-main-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.activeTab = btn.dataset.mainTab;
    state.view = "catalog";
    state.search = "";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

document.getElementById("btnQuickMod").addEventListener("click", () => {
  if (USE_SUPABASE) return;
  state.data.currentUserId = "u_mod";
  saveDemoState();
  showToast("Modo Moderador ativado — você pode adicionar e editar livros.");
  render();
});

document.getElementById("btnQuickReader").addEventListener("click", () => {
  if (USE_SUPABASE) return;
  state.data.currentUserId = "u_clara";
  saveDemoState();
  showToast("Logado como Clara Mendes (leitora comum).");
  render();
});

document.getElementById("closeLoginModal").addEventListener("click", () => closeModal("loginModal"));
document.getElementById("closeBookModal").addEventListener("click", () => closeModal("bookModal"));
document.getElementById("closeProfileModal").addEventListener("click", () => closeModal("profileModal"));
const closeAccountModalBtn = document.getElementById("closeAccountModal");
if (closeAccountModalBtn) closeAccountModalBtn.addEventListener("click", () => closeModal("accountModal"));
document.getElementById("closeUserBookModal").addEventListener("click", () => closeModal("userBookModal"));
document.getElementById("closeRecBookModal").addEventListener("click", () => closeModal("recBookModal"));
document.getElementById("closeStartDateModal").addEventListener("click", () => closeModal("startDateModal"));
document.getElementById("closeReadingStatusModal").addEventListener("click", () => closeModal("readingStatusModal"));
document.getElementById("closeScheduleModal").addEventListener("click", () => closeModal("scheduleModal"));
document.getElementById("closeCoinConfigModal").addEventListener("click", () => closeModal("coinConfigModal"));
document.getElementById("closeCoinsModal").addEventListener("click", () => closeModal("coinsModal"));
document.getElementById("closeAnnouncementModal").addEventListener("click", () => closeModal("announcementModal"));
document.getElementById("closeAnnouncementHistoryModal").addEventListener("click", () => closeModal("announcementHistoryModal"));
document.getElementById("tabMissionsBtn").addEventListener("click", () => {
  const current = getCurrentUser();
  if (!current) {
    showToast("Entre na sua conta para acompanhar e resgatar suas missões.");
    openModal("loginModal");
    return;
  }
  openMissionsDrawer(current.id);
});
const tabGoalsBtn = document.getElementById("tabGoalsBtn");
if (tabGoalsBtn) {
  tabGoalsBtn.addEventListener("click", () => {
    const current = getCurrentUser();
    if (!current) {
      showToast("Entre na sua conta para criar e acompanhar suas metas.");
      openModal("loginModal");
      return;
    }
    openGoalsDrawer(current.id);
  });
}
document.getElementById("closeMissionsDrawer").addEventListener("click", closeMissionsDrawer);
document.getElementById("missionsDrawerBackdrop").addEventListener("click", closeMissionsDrawer);
document.getElementById("btnOpenMissionsManagerFromDrawer").addEventListener("click", openMissionsManagerModal);
document.getElementById("closeMissionsManagerModal").addEventListener("click", () => closeModal("missionsManagerModal"));
document.getElementById("btnResetMissionForm").addEventListener("click", resetMissionForm);
document.getElementById("missionForm").addEventListener("submit", handleSaveMission);
document.getElementById("missionMetricSelect").addEventListener("change", (e) => {
  document.getElementById("missionGenreGroup").style.display = e.target.value === "genero" ? "block" : "none";
});

["loginModal", "bookModal", "profileModal", "accountModal", "userBookModal", "recBookModal", "startDateModal", "readingStatusModal", "scheduleModal", "coinConfigModal", "coinsModal", "announcementModal", "announcementHistoryModal", "missionsManagerModal"].forEach((id) => {
  const modalEl = document.getElementById(id);
  if (modalEl) {
    modalEl.addEventListener("click", (e) => {
      if (e.target.id === id) closeModal(id);
    });
  }
});

document.querySelectorAll("[data-auth-mode]").forEach((btn) => {
  btn.addEventListener("click", () => setAuthMode(btn.dataset.authMode));
});
document.getElementById("loginForm").addEventListener("submit", handleLoginSubmit);
document.getElementById("bookForm").addEventListener("submit", handleSaveBook);
document.getElementById("profileForm").addEventListener("submit", handleSaveProfile);
const accountPwdForm = document.getElementById("accountPasswordForm");
if (accountPwdForm) accountPwdForm.addEventListener("submit", handleUpdateAccountPassword);

const profileBioEl = document.getElementById("profileBio");
if (profileBioEl) {
  profileBioEl.addEventListener("input", () => {
    if (profileBioEl.value.length > 90) {
      profileBioEl.value = profileBioEl.value.slice(0, 90);
    }
    const counter = document.getElementById("profileBioCounter");
    if (counter) {
      counter.textContent = `${profileBioEl.value.length} / 90`;
      counter.style.color = profileBioEl.value.length >= 90 ? "var(--danger)" : "";
    }
  });
}

const manageGoalsFromProfileBtn = document.getElementById("btnManageGoalsFromProfile");
if (manageGoalsFromProfileBtn) {
  manageGoalsFromProfileBtn.addEventListener("click", () => {
    const u = getCurrentUser();
    if (!u) return;
    closeModal("profileModal");
    openGoalsDrawer(u.id);
  });
}

const openCurrentReadingBookBtn = document.getElementById("btnOpenCurrentReadingBook");
if (openCurrentReadingBookBtn) {
  openCurrentReadingBookBtn.addEventListener("click", () => {
    const currEl = document.getElementById("profileCurrentReading");
    const typedTitle = currEl ? currEl.value.trim() : "";
    closeModal("profileModal");
    openUserBookModal(null, "reading", typedTitle);
  });
}

const userBookStatusEl = document.getElementById("userBookStatus");
if (userBookStatusEl) {
  userBookStatusEl.addEventListener("change", () => {
    if (typeof syncUserBookModalLabels === "function") syncUserBookModalLabels();
  });
}

document.addEventListener("click", (e) => {
  const wrap = document.getElementById("userMenuWrap");
  const dd = document.getElementById("userMenuDropdown");
  const btn = document.getElementById("btnMyProfile");
  if (dd && dd.classList.contains("open") && wrap && !wrap.contains(e.target)) {
    dd.classList.remove("open");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const dd = document.getElementById("userMenuDropdown");
    const btn = document.getElementById("btnMyProfile");
    if (dd && dd.classList.contains("open")) {
      dd.classList.remove("open");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }
  }
});
document.getElementById("userBookForm").addEventListener("submit", handleSaveUserBook);
document.getElementById("recBookForm").addEventListener("submit", handleSaveRecBook);

document.getElementById("btnUseTodayDate").addEventListener("click", () => {
  const bookId = document.getElementById("startDateBookId").value;
  const today = getTodayISO();
  document.getElementById("startDateInput").value = today;
  saveBookStartDate(bookId, today);
});

document.getElementById("btnClearStartDate").addEventListener("click", () => {
  const bookId = document.getElementById("startDateBookId").value;
  saveBookStartDate(bookId, null);
});

document.getElementById("startDateForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const bookId = document.getElementById("startDateBookId").value;
  const val = document.getElementById("startDateInput").value || null;
  saveBookStartDate(bookId, val);
});

document.getElementById("btnClearReadingStatus").addEventListener("click", () => {
  const bookId = document.getElementById("readingStatusBookId").value;
  saveBookReadingStatus(bookId, "");
});

document.getElementById("readingStatusForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const bookId = document.getElementById("readingStatusBookId").value;
  const val = document.getElementById("readingStatusInput").value;
  saveBookReadingStatus(bookId, val);
});

document.getElementById("scheduleForm").addEventListener("submit", handleSaveSchedule);
document.getElementById("coinConfigForm").addEventListener("submit", handleSaveCoinConfig);
document.getElementById("coinConfigImageUrl").addEventListener("input", updateCoinConfigPreview);
document.getElementById("coinConfigName").addEventListener("input", updateCoinConfigPreview);

document.getElementById("searchInput").addEventListener("input", (e) => {
  state.search = e.target.value;
  if (state.view === "catalog") renderCatalog();
});

document.getElementById("sortSelect").addEventListener("change", (e) => {
  state.sort = e.target.value;
  if (state.view === "catalog") renderCatalog();
});

document.getElementById("announcementForm").addEventListener("submit", handleSaveAnnouncement);
document.getElementById("announcementHasCoin").addEventListener("change", (e) => {
  document.getElementById("announcementCoinFields").style.display = e.target.checked ? "block" : "none";
  updateAnnouncementCoinPreview();
});
document.getElementById("announcementCoinImage").addEventListener("input", updateAnnouncementCoinPreview);
document.getElementById("announcementCoinName").addEventListener("input", updateAnnouncementCoinPreview);
document.querySelectorAll("[data-ann-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const hours = Number(btn.dataset.annPreset) || 24;
    const target = new Date(Date.now() + hours * 60 * 60 * 1000);
    document.getElementById("announcementExpiresInput").value = toLocalDatetimeInputValue(target);
  });
});

/* ================= INICIALIZAÇÃO ================= */
window.addEventListener("popstate", () => {
  applyStateFromUrl();
  render({ skipUrlSync: true });
});


/* ================= BUSCA AUTOMÁTICA DE LIVROS EM PORTUGUÊS (BRASILAPI / GOOGLE BOOKS / OPEN LIBRARY) ================= */
function mapExternalCategoriesToClubGenre(categories) {
  const joined = (Array.isArray(categories) ? categories.join(" ") : String(categories || "")).toLowerCase();
  if (!joined.trim()) return "";

  const rules = [
    [/manga|mang[aá]|comics|graphic novel|quadrinhos/, "Mangá"],
    [/science fiction|sci-fi|fic[cç][aã]o cient/, "Ficção Científica"],
    [/fantasy|fantasia/, "Fantasia"],
    [/horror|terror/, "Horror/Terror"],
    [/thriller|suspense|mystery|mist[eé]rio|detective|crime/, "Suspense"],
    [/romance|love stor/, "Romance"],
    [/mythology|mitologia/, "Mitologia"],
    [/poetry|poesia/, "Poesia"],
    [/juvenile|children|infantil|infanto/, "Infantil"],
    [/philosophy|filosofia/, "Filosofia"],
    [/psychology|psicologia/, "Psicologia"],
    [/self-help|autoajuda|personal growth|desenvolvimento pessoal/, "Des. Pessoal"],
    [/politic|pol[ií]tica/, "Política"],
    [/biography|autobiography|memoir|biografia/, "Biografia"],
    [/history|hist[oó]ria/, "História"],
    [/short stor|conto/, "Conto"],
    [/classic|cl[aá]ssico/, "Clássico"],
    [/science|ci[eê]ncia|nature|physics|biology/, "Ciência"],
    [/fiction|fic[cç][aã]o|literary/, "Ficção"]
  ];

  for (const [regex, clubGenre] of rules) {
    if (regex.test(joined)) return clubGenre;
  }
  return "";
}

function normalizeGoogleCoverUrl(imageLinks) {
  if (!imageLinks) return "";
  const raw = imageLinks.large || imageLinks.medium || imageLinks.thumbnail || imageLinks.smallThumbnail || "";
  if (!raw) return "";
  return raw
    .replace(/^http:\/\//i, "https://")
    .replace(/&edge=curl/gi, "");
}

function pickBrazilianIsbn(isbns) {
  if (!Array.isArray(isbns)) return "";
  const cleaned = isbns.map((x) => String(x || "").replace(/[^0-9Xx]/g, "")).filter(Boolean);
  const br13 = cleaned.find((x) => /^978(85|65)\d{8}$/.test(x));
  if (br13) return br13;
  const any13 = cleaned.find((x) => /^97[89]\d{10}$/.test(x));
  return any13 || cleaned[0] || "";
}

async function fetchBrasilApiByIsbn(isbn) {
  const digits = String(isbn || "").replace(/[^0-9]/g, "");
  if (!digits || digits.length !== 13) return null;
  const resp = await fetch(`https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(digits)}`);
  if (!resp.ok) return null;
  const d = await resp.json();
  if (!d || !d.title) return null;
  const cover = d.cover_url ? String(d.cover_url).replace(/^http:\/\//i, "https://") : "";
  return {
    id: d.isbn || digits,
    isbn: d.isbn || digits,
    title: d.title + (d.subtitle ? `: ${d.subtitle}` : ""),
    author: Array.isArray(d.authors) ? d.authors.join(", ") : "",
    publisher: d.publisher || "",
    pages: d.page_count && Number(d.page_count) > 0 ? Number(d.page_count) : "",
    genre: mapExternalCategoriesToClubGenre(d.subjects),
    thumb_url: cover,
    cover_url: cover,
    synopsis: d.synopsis ? String(d.synopsis).replace(/<[^>]*>/g, "").trim() : "",
    source: "BrasilAPI (CBL)"
  };
}

async function fetchGoogleBooksPt(queryParam, maxResults = 6, strictPt = true) {
  const langParam = strictPt ? "&langRestrict=pt" : "";
  const url = `https://www.googleapis.com/books/v1/volumes?q=${queryParam}${langParam}&maxResults=${maxResults}&printType=books`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Google Books HTTP " + resp.status);
  const data = await resp.json();
  const items = Array.isArray(data.items) ? data.items : [];
  return items
    .map((item) => {
      const info = item.volumeInfo || {};
      if (!info.title) return null;
      if (strictPt && info.language && !String(info.language).toLowerCase().startsWith("pt")) {
        return null;
      }
      const thumb = normalizeGoogleCoverUrl(info.imageLinks);
      const ids = Array.isArray(info.industryIdentifiers)
        ? info.industryIdentifiers.map((x) => x.identifier)
        : [];
      return {
        id: item.id || "",
        isbn: pickBrazilianIsbn(ids),
        title: info.title + (info.subtitle ? `: ${info.subtitle}` : ""),
        author: Array.isArray(info.authors) ? info.authors.join(", ") : "",
        publisher: info.publisher || "",
        pages: info.pageCount && Number(info.pageCount) > 0 ? Number(info.pageCount) : "",
        genre: mapExternalCategoriesToClubGenre(info.categories),
        thumb_url: thumb,
        cover_url: thumb,
        synopsis: info.description ? String(info.description).replace(/<[^>]*>/g, "").trim() : "",
        source: "Google Books"
      };
    })
    .filter(Boolean);
}

async function fetchOpenLibraryBooksPt(rawQuery, isIsbn) {
  const qStr = isIsbn
    ? `isbn:${rawQuery}`
    : `${rawQuery} language:por`;
  const fields = "key,title,author_name,subject,number_of_pages_median,cover_i,editions,editions.key,editions.title,editions.subtitle,editions.publisher,editions.number_of_pages,editions.cover_i,editions.language,editions.isbn";
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(qStr)}&lang=pt&fields=${fields}&limit=6`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Open Library HTTP " + resp.status);
  const data = await resp.json();
  const docs = Array.isArray(data.docs) ? data.docs : [];
  return docs
    .map((d) => {
      const edDocs = d.editions && Array.isArray(d.editions.docs) ? d.editions.docs : [];
      const ptEd =
        edDocs.find((ed) => Array.isArray(ed.language) && ed.language.includes("por")) ||
        edDocs[0] ||
        null;

      // Exigir edição em português quando a busca for por título/autor
      if (!isIsbn && ptEd && Array.isArray(ptEd.language) && ptEd.language.length && !ptEd.language.includes("por")) {
        return null;
      }

      const rawTitle = (ptEd && ptEd.title) || d.title || "";
      if (!rawTitle) return null;
      const fullTitle = rawTitle + (ptEd && ptEd.subtitle ? `: ${ptEd.subtitle}` : "");

      const coverId = (ptEd && ptEd.cover_i) || d.cover_i || null;
      const thumbUrl = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : "";
      const coverUrl = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : "";

      const edPublishers = ptEd && Array.isArray(ptEd.publisher) ? ptEd.publisher : [];
      const publisher = edPublishers.length ? edPublishers[0] : "";
      const pages =
        (ptEd && ptEd.number_of_pages && Number(ptEd.number_of_pages) > 0 ? Number(ptEd.number_of_pages) : "") ||
        (d.number_of_pages_median && Number(d.number_of_pages_median) > 0 ? Number(d.number_of_pages_median) : "");

      const edKey = ptEd && ptEd.key ? String(ptEd.key).replace(/^\/books\//, "") : "";
      const isbn = pickBrazilianIsbn(ptEd && ptEd.isbn ? ptEd.isbn : []);

      return {
        id: d.key || "",
        edition_key: edKey,
        isbn,
        title: fullTitle,
        author: Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(", ") : "",
        publisher,
        pages,
        genre: mapExternalCategoriesToClubGenre(d.subject),
        thumb_url: thumbUrl,
        cover_url: coverUrl,
        synopsis: "",
        source: "Open Library (PT)"
      };
    })
    .filter(Boolean);
}

async function enrichPickedBook(picked) {
  const result = { ...picked };

  // 1. Se tiver ISBN-13 brasileiro, tentar BrasilAPI (CBL / Mercado Editorial) para editora, páginas, capa e sinopse oficiais
  if ((!result.publisher || !result.pages || !result.cover_url || !result.synopsis) && result.isbn && result.source !== "BrasilAPI (CBL)") {
    try {
      const br = await fetchBrasilApiByIsbn(result.isbn);
      if (br) {
        if (!result.publisher && br.publisher) result.publisher = br.publisher;
        if (!result.pages && br.pages) result.pages = br.pages;
        if (!result.cover_url && br.cover_url) result.cover_url = br.cover_url;
        if (!result.synopsis && br.synopsis) result.synopsis = br.synopsis;
        if (!result.genre && br.genre) result.genre = br.genre;
      }
    } catch (_) {}
  }

  // 2. Detalhe individual do Google Books
  if ((!result.publisher || !result.pages) && result.source === "Google Books" && result.id) {
    try {
      const resp = await fetch(`https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(result.id)}`);
      if (resp.ok) {
        const data = await resp.json();
        const info = (data && data.volumeInfo) || {};
        if (!result.publisher && info.publisher) result.publisher = info.publisher;
        if (!result.pages && info.pageCount && Number(info.pageCount) > 0) result.pages = Number(info.pageCount);
        if (!result.synopsis && info.description) result.synopsis = String(info.description).replace(/<[^>]*>/g, "").trim();
      }
    } catch (_) {}
  }

  // 3. Edição específica da Open Library (traz publishers e number_of_pages)
  if ((!result.publisher || !result.pages) && result.source === "Open Library (PT)" && result.edition_key) {
    try {
      const resp = await fetch(`https://openlibrary.org/books/${encodeURIComponent(result.edition_key)}.json`);
      if (resp.ok) {
        const ed = await resp.json();
        if (!result.publisher && Array.isArray(ed.publishers) && ed.publishers.length) {
          result.publisher = ed.publishers[0];
        }
        if (!result.pages && ed.number_of_pages && Number(ed.number_of_pages) > 0) {
          result.pages = Number(ed.number_of_pages);
        }
      }
    } catch (_) {}
  }

  return result;
}

async function searchExternalBooks(rawQuery) {
  const clean = String(rawQuery || "").trim();
  if (!clean) return [];
  const digitsOnly = clean.replace(/[-\s]/g, "");
  const isIsbn = /^(97[89])?\d{9}[\dXx]$/.test(digitsOnly);

  let results = [];

  // Para ISBN-13, BrasilAPI (CBL) vem primeiro com dados brasileiros exatos
  if (isIsbn && digitsOnly.length === 13) {
    try {
      const brItem = await fetchBrasilApiByIsbn(digitsOnly);
      if (brItem) results.push(brItem);
    } catch (_) {}
  }

  // Google Books estritamente em português
  if (!results.length) {
    try {
      results = isIsbn
        ? await fetchGoogleBooksPt(`isbn:${encodeURIComponent(digitsOnly)}`, 5, false)
        : await fetchGoogleBooksPt(encodeURIComponent(clean), 6, true);
    } catch (_) {}
  }

  // Open Library filtrando somente edições em português
  if (results.length < 3) {
    try {
      const olItems = await fetchOpenLibraryBooksPt(isIsbn ? digitsOnly : clean, isIsbn);
      const seen = new Set(results.map((r) => (r.title + "|" + r.author).toLowerCase()));
      olItems.forEach((item) => {
        const key = (item.title + "|" + item.author).toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          results.push(item);
        }
      });
    } catch (_) {}
  }

  return results.slice(0, 5);
}

function attachBookLookupWidget({ formId, fields, fillSynopsis = false }) {
  const form = document.getElementById(formId);
  if (!form || form.querySelector(".book-lookup-box")) return;

  const modalCard = form.closest(".modal");
  if (modalCard) {
    modalCard.style.maxWidth = "700px";
    modalCard.style.width = "95%";
  }

  const box = document.createElement("div");
  box.className = "book-lookup-box";
  box.style.cssText = "background:var(--surface-alt,#f5f0e8);border:1px solid var(--border,#e5dfd5);border-radius:10px;padding:0.7rem 0.85rem;margin-bottom:1rem;";
  box.innerHTML = `
    <label class="book-lookup-label" for="${formId}_lookupInput" style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:0.4rem;">🔍 Buscar edição em português (título, autor ou ISBN)</label>
    <div class="book-lookup-row" style="display:flex;gap:0.45rem;align-items:center;">
      <input type="text" class="input" id="${formId}_lookupInput" placeholder="Ex.: A Cadeira de Prata ou 9788535914849" autocomplete="off" style="flex:1;min-width:0;" />
      <button type="button" class="btn btn-outline btn-sm" id="${formId}_lookupBtn" style="flex-shrink:0;">Buscar</button>
    </div>
    <div class="book-lookup-status" id="${formId}_lookupStatus" style="display:none;font-size:0.78rem;margin-top:0.4rem;color:var(--ink-muted,#6b6258);"></div>
    <div class="book-lookup-results" id="${formId}_lookupResults" style="display:none;flex-direction:column;gap:0.35rem;margin-top:0.5rem;max-height:210px;overflow-y:auto;overflow-x:hidden;"></div>
  `;

  form.insertBefore(box, form.firstChild);

  const input = document.getElementById(`${formId}_lookupInput`);
  const btn = document.getElementById(`${formId}_lookupBtn`);
  const statusEl = document.getElementById(`${formId}_lookupStatus`);
  const resultsEl = document.getElementById(`${formId}_lookupResults`);

  const clearLookup = () => {
    input.value = "";
    statusEl.style.display = "none";
    statusEl.textContent = "";
    resultsEl.style.display = "none";
    resultsEl.innerHTML = "";
  };

  form.addEventListener("reset", clearLookup);

  const runSearch = async () => {
    const q = input.value.trim();
    if (q.length < 2) {
      statusEl.style.display = "block";
      statusEl.textContent = "Digite pelo menos 2 caracteres (título, autor ou ISBN).";
      resultsEl.style.display = "none";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Buscando...";
    statusEl.style.display = "block";
    statusEl.textContent = "Buscando edições em português...";
    resultsEl.style.display = "none";
    resultsEl.innerHTML = "";

    const items = await searchExternalBooks(q);
    btn.disabled = false;
    btn.textContent = "Buscar";

    if (!items.length) {
      statusEl.textContent = "Nenhuma edição em português encontrada. Tente buscar pelo ISBN (código de barras) ou preencha manualmente abaixo.";
      return;
    }

    statusEl.textContent = "Clique em uma edição em português para preencher:";
    resultsEl.style.display = "flex";
    resultsEl.innerHTML = items
      .map((item, idx) => {
        const metaParts = [item.author, item.publisher, item.pages ? `${item.pages} págs.` : ""].filter(Boolean);
        return `
          <button type="button" class="book-lookup-item" data-lookup-idx="${idx}" style="display:flex;align-items:center;gap:0.6rem;width:100%;text-align:left;padding:0.38rem 0.5rem;border-radius:8px;border:1px solid var(--border,#e5dfd5);background:var(--surface,#fff);cursor:pointer;">
            ${
              item.thumb_url
                ? `<img class="book-lookup-thumb" src="${escapeHtml(item.thumb_url)}" alt="" width="32" height="46" loading="lazy" style="width:32px;height:46px;min-width:32px;max-width:32px;object-fit:cover;border-radius:4px;flex-shrink:0;" />`
                : `<div class="book-lookup-thumb-placeholder" style="width:32px;height:46px;min-width:32px;border-radius:4px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:var(--surface-alt,#f5f0e8);font-size:0.95rem;">📖</div>`
            }
            <div class="book-lookup-info" style="min-width:0;flex:1;">
              <div class="book-lookup-title" style="font-size:0.84rem;font-weight:700;color:var(--ink,#1f1b16);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.title)}</div>
              <div class="book-lookup-meta" style="font-size:0.74rem;color:var(--ink-muted,#6b6258);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:0.08rem;">${escapeHtml(metaParts.join(" · ") || item.source)}</div>
            </div>
          </button>
        `;
      })
      .join("");

    resultsEl.querySelectorAll("[data-lookup-idx]").forEach((itemBtn) => {
      itemBtn.addEventListener("click", async () => {
        const basePicked = items[Number(itemBtn.dataset.lookupIdx)];
        if (!basePicked) return;

        statusEl.textContent = "Carregando editora e número de páginas...";
        resultsEl.style.display = "none";

        const picked = await enrichPickedBook(basePicked);

        // Sempre limpar/substituir os campos principais para não sobrar dados de outro livro
        const setOrClear = (id, val) => {
          const el = id ? document.getElementById(id) : null;
          if (!el) return;
          el.value = val !== null && val !== undefined ? String(val) : "";
        };

        setOrClear(fields.title, picked.title || "");
        setOrClear(fields.author, picked.author || "");
        setOrClear(fields.publisher, picked.publisher || "");
        setOrClear(fields.pages, picked.pages || "");
        setOrClear(fields.coverUrl, picked.cover_url || "");

        if (fields.genre) {
          const genreEl = document.getElementById(fields.genre);
          if (genreEl) {
            const hasOpt = picked.genre && Array.from(genreEl.options).some((o) => o.value === picked.genre);
            genreEl.value = hasOpt ? picked.genre : (genreEl.options[0] ? genreEl.options[0].value : "");
          }
        }
        if (fillSynopsis && fields.synopsis) {
          setOrClear(fields.synopsis, picked.synopsis || "");
        }

        const missing = [];
        if (!picked.publisher) missing.push("editora");
        if (!picked.pages) missing.push("páginas");
        statusEl.textContent = missing.length
          ? `Preenchido com "${picked.title}". Esta edição não informou ${missing.join(" e ")} — complete abaixo se quiser.`
          : `Preenchido com "${picked.title}" (${picked.source}). Você pode editar qualquer campo abaixo.`;
        showToast("Dados do livro preenchidos!");
      });
    });
  };

  btn.addEventListener("click", runSearch);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runSearch();
    }
  });
}

function initBookLookupWidgets() {
  attachBookLookupWidget({
    formId: "bookForm",
    fillSynopsis: true,
    fields: {
      title: "bookTitle",
      author: "bookAuthor",
      publisher: "bookPublisher",
      pages: "bookPages",
      genre: "bookGenre",
      coverUrl: "bookCoverUrl",
      synopsis: "bookSynopsis"
    }
  });

  attachBookLookupWidget({
    formId: "userBookForm",
    fillSynopsis: false,
    fields: {
      title: "userBookTitle",
      author: "userBookAuthor",
      publisher: "userBookPublisher",
      pages: "userBookPages",
      genre: "userBookGenre",
      coverUrl: "userBookCoverUrl"
    }
  });
}

async function boot() {
  initBookLookupWidgets();
  if (USE_SUPABASE) {
    const banner = document.getElementById("demoBanner");
    if (banner) banner.style.display = "none";
    setAuthMode("login");
    await initSupabase();
  } else {
    loadDemoState();
  }
  applyStateFromUrl();
  render({ replaceUrl: true });
}

boot();
