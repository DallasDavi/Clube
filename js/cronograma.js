/* Aba Cronograma anual e vínculo automático com início da leitura */

function getBookScheduleMonthLabel(bookId) {
  const entries = (state.data.schedule || []).filter((s) => s.book_id === bookId && s.start_date);
  if (!entries.length) return "";
  const sorted = [...entries].sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
  const parts = String(sorted[0].start_date).slice(0, 10).split("-");
  if (parts.length !== 3) return "";
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11 || !year) return "";
  return `${SHORT_MONTHS_PT[monthIdx]}/${year}`;
}

function openScheduleModal(entry = null) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  const clubBooks = state.data.books.filter((b) => (b.section || "club") === "club");
  if (!clubBooks.length) {
    showToast("Adicione primeiro pelo menos um livro na aba Clube 2027.");
    return;
  }

  const select = document.getElementById("scheduleBookSelect");
  select.innerHTML = clubBooks
    .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.title)} — ${escapeHtml(b.author)}</option>`)
    .join("");

  document.getElementById("scheduleModalTitle").textContent = entry
    ? "Editar leitura no cronograma"
    : "Adicionar leitura ao cronograma";
  document.getElementById("scheduleSubmitBtn").textContent = entry
    ? "Salvar alterações"
    : "Salvar no cronograma";
  document.getElementById("scheduleEditId").value = entry ? entry.id : "";
  if (entry && entry.book_id) select.value = entry.book_id;
  document.getElementById("scheduleStartDate").value = entry && entry.start_date ? String(entry.start_date).slice(0, 10) : `${state.scheduleYear}-01-01`;
  document.getElementById("scheduleEndDate").value = entry && entry.end_date ? String(entry.end_date).slice(0, 10) : `${state.scheduleYear}-01-31`;
  openModal("scheduleModal");
}

async function syncBookStartDateFromSchedule(bookId, scheduleList) {
  if (!bookId) return;
  const dates = (scheduleList || [])
    .filter((s) => s.book_id === bookId && s.start_date)
    .map((s) => String(s.start_date).slice(0, 10))
    .sort();
  const nextStartDate = dates.length ? dates[0] : null;
  if (USE_SUPABASE) {
    await state.supabase
      .from("books")
      .update({ reading_start_date: nextStartDate })
      .eq("id", bookId);
  } else {
    const book = (state.data.books || []).find((b) => b.id === bookId);
    if (book) book.reading_start_date = nextStartDate;
  }
}

async function handleSaveSchedule(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!isModerator(user)) return;

  const editId = document.getElementById("scheduleEditId").value;
  const book_id = document.getElementById("scheduleBookSelect").value;
  const start_date = document.getElementById("scheduleStartDate").value;
  const end_date = document.getElementById("scheduleEndDate").value;
  if (!book_id || !start_date || !end_date) return;

  if (end_date < start_date) {
    showToast("A data fim precisa ser igual ou posterior à data de início.");
    return;
  }

  const existingEntry = editId
    ? (state.data.schedule || []).find((s) => s.id === editId)
    : null;
  const prevBookId = existingEntry ? existingEntry.book_id : null;
  const payload = { book_id, start_date, end_date };

  if (USE_SUPABASE) {
    const btn = document.getElementById("scheduleSubmitBtn");
    const prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Salvando...";
    try {
      const query = editId
        ? state.supabase.from("reading_schedule").update(payload).eq("id", editId)
        : state.supabase.from("reading_schedule").insert([payload]);
      const { error } = await query;
      if (error) {
        showToast("Erro ao salvar no cronograma: " + error.message);
        return;
      }
      await fetchSupabaseData();
      await syncBookStartDateFromSchedule(book_id, state.data.schedule);
      if (prevBookId && prevBookId !== book_id) {
        await syncBookStartDateFromSchedule(prevBookId, state.data.schedule);
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao salvar no cronograma: " + (err && err.message ? err.message : err));
      return;
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  } else {
    if (!Array.isArray(state.data.schedule)) state.data.schedule = [];
    if (editId) {
      const idx = state.data.schedule.findIndex((s) => s.id === editId);
      if (idx !== -1) state.data.schedule[idx] = { ...state.data.schedule[idx], ...payload };
    } else {
      state.data.schedule.push({ id: "sc_" + Date.now(), ...payload, created_at: new Date().toISOString() });
    }
    await syncBookStartDateFromSchedule(book_id, state.data.schedule);
    if (prevBookId && prevBookId !== book_id) {
      await syncBookStartDateFromSchedule(prevBookId, state.data.schedule);
    }
    saveDemoState();
  }

  const startYear = Number(start_date.slice(0, 4));
  if (startYear) state.scheduleYear = startYear;
  closeModal("scheduleModal");
  document.getElementById("scheduleForm").reset();
  document.getElementById("scheduleEditId").value = "";
  showToast(editId ? "Cronograma e data de início atualizados!" : "Leitura adicionada ao cronograma e vinculada ao livro!");
  render();
}

async function handleDeleteSchedule(scheduleId) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;

  const removedEntry = (state.data.schedule || []).find((s) => s.id === scheduleId);
  const affectedBookId = removedEntry ? removedEntry.book_id : null;

  if (USE_SUPABASE) {
    const { error } = await state.supabase.from("reading_schedule").delete().eq("id", scheduleId);
    if (error) {
      showToast("Erro ao remover do cronograma: " + error.message);
      return;
    }
    await fetchSupabaseData();
    if (affectedBookId) {
      await syncBookStartDateFromSchedule(affectedBookId, state.data.schedule);
      await fetchSupabaseData();
    }
  } else {
    state.data.schedule = (state.data.schedule || []).filter((s) => s.id !== scheduleId);
    if (affectedBookId) {
      await syncBookStartDateFromSchedule(affectedBookId, state.data.schedule);
    }
    saveDemoState();
  }

  state.confirmDeleteScheduleId = null;
  showToast("Leitura removida do cronograma.");
  render();
}

function renderSchedule() {
  const app = document.getElementById("app");
  const user = getCurrentUser();
  const mod = isModerator(user);
  const year = state.scheduleYear || 2027;

  const MONTH_NAMES = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const scheduleItems = (state.data.schedule || []).slice().sort((a, b) =>
    String(a.start_date || "").localeCompare(String(b.start_date || ""))
  );

  const monthsHtml = MONTH_NAMES.map((monthName, monthIdx) => {
    const monthStart = new Date(year, monthIdx, 1);
    const monthEnd = new Date(year, monthIdx + 1, 0);

    const itemsInMonth = scheduleItems.filter((item) => {
      if (!item.start_date || !item.end_date) return false;
      const [sy, sm, sd] = String(item.start_date).slice(0, 10).split("-").map(Number);
      const [ey, em, ed] = String(item.end_date).slice(0, 10).split("-").map(Number);
      const sDate = new Date(sy, sm - 1, sd);
      const eDate = new Date(ey, em - 1, ed);
      return sDate <= monthEnd && eDate >= monthStart;
    });

    const entriesHtml = itemsInMonth.length
      ? itemsInMonth
          .map((item) => {
            const book = state.data.books.find((b) => b.id === item.book_id);
            const bookTitle = book ? book.title : "Livro removido";
            const bookAuthor = book ? book.author : "";
            const isConfirming = state.confirmDeleteScheduleId === item.id;
            return `
              <div class="schedule-entry">
                ${
                  book
                    ? `<button type="button" class="schedule-book-btn" data-open-book="${escapeHtml(book.id)}">${escapeHtml(bookTitle)}</button>`
                    : `<div style="font-weight:700; font-size:0.9rem;">${escapeHtml(bookTitle)}</div>`
                }
                ${bookAuthor ? `<div style="font-size:0.78rem; color:var(--ink-soft);">${escapeHtml(bookAuthor)}</div>` : ""}
                <div class="schedule-dates">${formatDateBR(item.start_date)} até ${formatDateBR(item.end_date)}</div>
                ${
                  mod
                    ? `
                      <div class="schedule-mod-actions">
                        ${
                          isConfirming
                            ? `
                              <button type="button" class="btn btn-danger btn-sm" data-confirm-del-sc="${escapeHtml(item.id)}">Confirmar</button>
                              <button type="button" class="btn btn-outline btn-sm" data-cancel-del-sc>Cancelar</button>
                            `
                            : `
                              <button type="button" class="btn btn-outline btn-sm" data-edit-sc="${escapeHtml(item.id)}">Editar</button>
                              <button type="button" class="btn btn-ghost btn-sm" data-ask-del-sc="${escapeHtml(item.id)}">Remover</button>
                            `
                        }
                      </div>
                    `
                    : ""
                }
              </div>
            `;
          })
          .join("")
      : `<div class="month-empty">Sem leitura programada</div>`;

    return `
      <article class="month-card ${itemsInMonth.length ? "has-items" : ""}">
        <div class="month-header">
          <span class="month-title">${monthName}</span>
          <span class="month-count">${itemsInMonth.length ? `${itemsInMonth.length} ${itemsInMonth.length === 1 ? "leitura" : "leituras"}` : "—"}</span>
        </div>
        ${entriesHtml}
      </article>
    `;
  }).join("");

  app.innerHTML = `
    <section class="catalog-header">
      <div>
        <h1>Cronograma ${year}</h1>
        <p>Calendário anual das leituras programadas no Clube 2027.</p>
      </div>
      ${mod ? `<button type="button" class="btn btn-mod" id="btnAddSchedule">+ Adicionar leitura</button>` : ""}
    </section>

    <div class="schedule-toolbar">
      <div class="year-switcher">
        <button type="button" class="btn btn-ghost btn-sm" id="btnPrevYear" aria-label="Ano anterior">←</button>
        <span class="year-label">${year}</span>
        <button type="button" class="btn btn-ghost btn-sm" id="btnNextYear" aria-label="Próximo ano">→</button>
      </div>
      <span style="font-size:0.84rem; color:var(--ink-muted);">Clique em qualquer livro do cronograma para abrir a discussão.</span>
    </div>

    <section class="calendar-months-grid">${monthsHtml}</section>
  `;

  const addScBtn = document.getElementById("btnAddSchedule");
  if (addScBtn) addScBtn.addEventListener("click", () => openScheduleModal(null));

  document.getElementById("btnPrevYear").addEventListener("click", () => {
    state.scheduleYear = year - 1;
    renderSchedule();
  });
  document.getElementById("btnNextYear").addEventListener("click", () => {
    state.scheduleYear = year + 1;
    renderSchedule();
  });

  app.querySelectorAll("[data-open-book]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = "book";
      state.activeBookId = btn.dataset.openBook;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  app.querySelectorAll("[data-edit-sc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = scheduleItems.find((s) => s.id === btn.dataset.editSc);
      if (entry) openScheduleModal(entry);
    });
  });

  app.querySelectorAll("[data-ask-del-sc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteScheduleId = btn.dataset.askDelSc;
      renderSchedule();
    });
  });

  app.querySelectorAll("[data-cancel-del-sc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteScheduleId = null;
      renderSchedule();
    });
  });

  app.querySelectorAll("[data-confirm-del-sc]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteSchedule(btn.dataset.confirmDelSc));
  });
}
