/* Sistema de Metas individuais (Diárias, Mensais, Anuais), Resumos Visuais e Calendário do Perfil */

const GOAL_PERIOD_LABELS = {
  daily: "Diária",
  monthly: "Mensal",
  annual: "Anual"
};

const GOAL_TYPE_META = {
  books: { label: "Livros", defaultUnit: "livros", step: [1, 2, 5] },
  pages: { label: "Páginas", defaultUnit: "págs.", step: [5, 10, 25] },
  time: { label: "Tempo", defaultUnit: "min", step: [10, 15, 30] },
  other: { label: "Outro", defaultUnit: "unid.", step: [1, 5, 10] }
};

function getGoalPeriodKey(period, dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  if (period === "daily") return `${y}-${m}-${d}`;
  if (period === "monthly") return `${y}-${m}`;
  return `${y}`;
}

function getGoalUnit(goal) {
  if (!goal) return "";
  if (goal.goal_type === "other" && (goal.custom_unit || "").trim()) {
    return goal.custom_unit.trim();
  }
  return (GOAL_TYPE_META[goal.goal_type] && GOAL_TYPE_META[goal.goal_type].defaultUnit) || "";
}

function getVisibleGoalsForUser(profileId) {
  const current = getCurrentUser();
  const isOwner = Boolean(current && String(current.id) === String(profileId));
  return (state.data.userGoals || []).filter(
    (g) => String(g.user_id) === String(profileId) && (isOwner || g.is_public !== false)
  );
}

function getVisibleGoalCompletionsForUser(profileId) {
  const visibleIds = new Set(getVisibleGoalsForUser(profileId).map((g) => String(g.id)));
  return (state.data.goalCompletions || []).filter(
    (c) => String(c.user_id) === String(profileId) && visibleIds.has(String(c.goal_id))
  );
}

function isGoalCompletedForCurrentPeriod(goal) {
  if (!goal) return false;
  const periodKey = getGoalPeriodKey(goal.period);
  const completions = (state.data.goalCompletions || []).filter(
    (c) => String(c.goal_id) === String(goal.id)
  );
  if (goal.period === "daily") {
    return completions.some((c) => String(c.completed_date).slice(0, 10) === periodKey);
  }
  if (goal.period === "monthly") {
    return completions.some((c) => String(c.completed_date).slice(0, 7) === periodKey);
  }
  return completions.some((c) => String(c.completed_date).slice(0, 4) === periodKey);
}

function getGoalCurrentProgress(goal) {
  if (!goal) return 0;
  const periodKey = getGoalPeriodKey(goal.period);
  const target = Math.max(1, Number(goal.target) || 1);
  if (isGoalCompletedForCurrentPeriod(goal)) {
    const stored = goal.progress_period_key === periodKey ? Number(goal.current_progress) || 0 : 0;
    return Math.max(stored, target);
  }
  if (goal.progress_period_key && goal.progress_period_key !== periodKey) {
    return 0;
  }
  return Math.max(0, Number(goal.current_progress) || 0);
}

function getUserGoalStreak(profileId) {
  const completions = getVisibleGoalCompletionsForUser(profileId);
  if (!completions.length) return 0;
  const dateSet = new Set(completions.map((c) => String(c.completed_date).slice(0, 10)));
  let streak = 0;
  const cursor = new Date();
  const todayIso = getGoalPeriodKey("daily", cursor);
  if (!dateSet.has(todayIso)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dateSet.has(getGoalPeriodKey("daily", cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function getReaderVisualSummary(profileId) {
  const personal = (state.data.userBooks || []).filter((b) => String(b.user_id) === String(profileId));
  const clubRatings = (state.data.ratings || []).filter((r) => String(r.user_id) === String(profileId));
  const totalPages = personal.reduce((sum, b) => sum + (Number(b.pages) || 0), 0);

  const scores = [];
  personal.forEach((b) => {
    if (b.score !== null && b.score !== undefined && b.score !== "") scores.push(Number(b.score));
  });
  clubRatings.forEach((r) => {
    if (r.score !== null && r.score !== undefined) scores.push(Number(r.score));
  });
  const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "—";

  const genreCounts = {};
  personal.forEach((b) => {
    const g = normalizeGenre(b.genre) || "Outros";
    genreCounts[g] = (genreCounts[g] || 0) + 1;
  });
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return {
    totalBooks: personal.length,
    totalPages,
    avgScore,
    topGenres
  };
}

/* ================= CALENDÁRIO DE METAS NO PERFIL ================= */
function renderProfileGoalsCalendar(profile, isOwnProfile) {
  const now = new Date();
  if (!state.goalCalendarYear) state.goalCalendarYear = now.getFullYear();
  if (state.goalCalendarMonth === undefined || state.goalCalendarMonth === null) {
    state.goalCalendarMonth = now.getMonth();
  }

  const year = state.goalCalendarYear;
  const month = state.goalCalendarMonth;
  const monthNames = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const goals = getVisibleGoalsForUser(profile.id);
  const goalById = new Map(goals.map((g) => [String(g.id), g]));
  const completions = getVisibleGoalCompletionsForUser(profile.id);

  const dayMap = new Map();
  completions.forEach((c) => {
    const iso = String(c.completed_date).slice(0, 10);
    const g = goalById.get(String(c.goal_id));
    if (!dayMap.has(iso)) dayMap.set(iso, []);
    dayMap.get(iso).push(g ? g.title : "Meta cumprida");
  });

  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay(); // 0 = Dom
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = getTodayISO();

  let greenDaysInMonth = 0;
  const cells = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push(`<div class="goal-cal-day is-empty"></div>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const doneList = dayMap.get(iso) || [];
    const isDone = doneList.length > 0;
    if (isDone) greenDaysInMonth += 1;
    const isToday = iso === todayIso;
    const titleAttr = isDone
      ? `${formatDateBR(iso)} — ${doneList.join(", ")}`
      : formatDateBR(iso);
    cells.push(`
      <div class="goal-cal-day ${isDone ? "is-done" : ""} ${isToday ? "is-today" : ""}" title="${escapeHtml(titleAttr)}">
        ${d}
      </div>
    `);
  }

  const streak = getUserGoalStreak(profile.id);

  return `
    <aside class="profile-goals-cal-card">
      <div class="goal-cal-header">
        <div>
          <div class="goal-cal-title">Calendário de Metas</div>
          <div class="goal-cal-sub">${greenDaysInMonth} ${greenDaysInMonth === 1 ? "dia batido" : "dias batidos"} em ${monthNames[month]}${streak > 0 ? ` · 🔥 ${streak}d` : ""}</div>
        </div>
        <div class="goal-cal-nav">
          <button type="button" class="goal-cal-nav-btn" id="btnGoalCalPrev" aria-label="Mês anterior">‹</button>
          <span class="goal-cal-month-label">${SHORT_MONTHS_PT[month]} ${year}</span>
          <button type="button" class="goal-cal-nav-btn" id="btnGoalCalNext" aria-label="Próximo mês">›</button>
        </div>
      </div>

      <div class="goal-cal-weekdays">
        <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
      </div>
      <div class="goal-cal-grid">
        ${cells.join("")}
      </div>

      <div class="goal-cal-footer">
        <span class="goal-cal-legend"><span class="goal-cal-dot"></span> Dia com meta batida</span>
        <button type="button" class="btn-read-more" id="btnOpenGoalsFromCal" style="margin-top:0;">
          ${isOwnProfile ? "Gerenciar metas →" : `Ver metas (${goals.length}) →`}
        </button>
      </div>
    </aside>
  `;
}

function attachProfileGoalsCalendarHandlers(app, profile) {
  const prevBtn = document.getElementById("btnGoalCalPrev");
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      state.goalCalendarMonth -= 1;
      if (state.goalCalendarMonth < 0) {
        state.goalCalendarMonth = 11;
        state.goalCalendarYear -= 1;
      }
      renderProfile();
    });
  }
  const nextBtn = document.getElementById("btnGoalCalNext");
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      state.goalCalendarMonth += 1;
      if (state.goalCalendarMonth > 11) {
        state.goalCalendarMonth = 0;
        state.goalCalendarYear += 1;
      }
      renderProfile();
    });
  }
  const openBtn = document.getElementById("btnOpenGoalsFromCal");
  if (openBtn) {
    openBtn.addEventListener("click", () => openGoalsDrawer(profile.id));
  }
}

/* ================= PAINEL LATERAL DE METAS ================= */
function ensureGoalsDrawerDom() {
  const toastEl = document.getElementById("toast");
  if (toastEl) toastEl.style.zIndex = "200";
  if (document.getElementById("goalsDrawer")) return;

  const backdrop = document.createElement("div");
  backdrop.className = "missions-drawer-backdrop";
  backdrop.id = "goalsDrawerBackdrop";

  const drawer = document.createElement("aside");
  drawer.className = "missions-drawer";
  drawer.id = "goalsDrawer";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-labelledby", "goalsDrawerTitle");
  drawer.innerHTML = `
    <div class="missions-drawer-header">
      <div>
        <h2 id="goalsDrawerTitle" style="font-family:var(--font-serif); font-size:1.3rem; line-height:1.15;">📈 Metas de Leitura</h2>
        <div id="goalsDrawerSub" style="font-size:0.8rem; color:var(--ink-muted); margin-top:0.2rem;"></div>
      </div>
      <div style="display:flex; align-items:center; gap:0.4rem;">
        <button type="button" class="btn btn-primary btn-sm" id="btnToggleGoalForm" style="display:none;">+ Nova meta</button>
        <button type="button" class="modal-close" id="closeGoalsDrawer" aria-label="Fechar">Fechar</button>
      </div>
    </div>
    <div class="missions-drawer-body" id="goalsDrawerBody"></div>
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);

  backdrop.addEventListener("click", closeGoalsDrawer);
  document.getElementById("closeGoalsDrawer").addEventListener("click", closeGoalsDrawer);
  document.getElementById("btnToggleGoalForm").addEventListener("click", () => {
    state.goalFormOpen = !state.goalFormOpen;
    state.editingGoalId = null;
    renderGoalsDrawer();
  });
}

function openGoalsDrawer(profileId) {
  ensureGoalsDrawerDom();
  const current = getCurrentUser();
  state.goalsDrawerProfileId = profileId || (current ? current.id : null);
  if (!state.goalsDrawerProfileId) {
    showToast("Entre na sua conta para criar e acompanhar suas metas.");
    openModal("loginModal");
    return;
  }
  if (!state.goalFilterPeriod) state.goalFilterPeriod = "all";
  state.goalFormOpen = false;
  state.editingGoalId = null;
  renderGoalsDrawer();
  document.getElementById("goalsDrawerBackdrop").classList.add("open");
  document.getElementById("goalsDrawer").classList.add("open");
}

function closeGoalsDrawer() {
  const b = document.getElementById("goalsDrawerBackdrop");
  const d = document.getElementById("goalsDrawer");
  if (b) b.classList.remove("open");
  if (d) d.classList.remove("open");
}

function showGoalFormError(message) {
  const box = document.getElementById("goalFormError");
  if (box) {
    box.textContent = message;
    box.style.display = "block";
  }
  showToast(message);
}

function clearGoalFormError() {
  const box = document.getElementById("goalFormError");
  if (box) {
    box.textContent = "";
    box.style.display = "none";
  }
}

function formatGoalSupabaseError(error, fallbackPrefix) {
  const msg = (error && error.message) ? String(error.message) : "erro desconhecido";
  const details = (error && error.details) ? ` (${error.details})` : "";
  const code = (error && error.code) ? `[${error.code}] ` : "";
  const raw = `${code}${msg}${details}`;
  if (
    error && (error.code === "42P01" || error.code === "PGRST205") ||
    /Could not find the table|relation "[^"]*(user_goals|goal_completions)[^"]*" does not exist/i.test(msg)
  ) {
    return `Tabela de metas não encontrada no Supabase (${raw}).`;
  }
  return `${fallbackPrefix}: ${raw}`;
}

async function handleSaveGoal(e) {
  e.preventDefault();
  clearGoalFormError();

  const user = getCurrentUser();
  if (!user) {
    showGoalFormError("Você precisa estar logado para salvar uma meta.");
    return;
  }

  const editIdEl = document.getElementById("goalEditId");
  const titleEl = document.getElementById("goalTitleInput");
  const periodEl = document.getElementById("goalPeriodSelect");
  const typeEl = document.getElementById("goalTypeSelect");
  const customUnitEl = document.getElementById("goalCustomUnitInput");
  const targetEl = document.getElementById("goalTargetInput");
  const progressEl = document.getElementById("goalProgressInput");
  const publicEl = document.getElementById("goalPublicCheckbox");
  const submitBtn = document.getElementById("btnSaveGoalSubmit");

  const editId = editIdEl ? editIdEl.value : "";
  const title = titleEl ? titleEl.value.trim() : "";
  const period = periodEl ? periodEl.value : "daily";
  const goal_type = typeEl ? typeEl.value : "pages";
  const custom_unit = goal_type === "other" && customUnitEl ? customUnitEl.value.trim() : "";
  const target = Math.max(1, Number(targetEl ? targetEl.value : 1) || 1);
  const current_progress = Math.max(0, Number(progressEl ? progressEl.value : 0) || 0);
  const is_public = publicEl ? publicEl.checked : true;

  if (!title) {
    showGoalFormError("Informe um nome para a meta.");
    if (titleEl) titleEl.focus();
    return;
  }

  const originalBtnText = submitBtn ? submitBtn.textContent : "";
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Salvando...";
  }

  try {
    const periodKey = getGoalPeriodKey(period);
    const payload = {
      user_id: user.id,
      title,
      period,
      goal_type,
      custom_unit: custom_unit || null,
      target,
      current_progress,
      progress_period_key: periodKey,
      is_public
    };

    let savedGoalId = editId || null;

    if (USE_SUPABASE) {
      if (editId) {
        const { error } = await state.supabase
          .from("user_goals")
          .update(payload)
          .eq("id", editId)
          .eq("user_id", user.id);
        if (error) {
          showGoalFormError(formatGoalSupabaseError(error, "Erro ao salvar meta"));
          return;
        }
      } else {
        const { data, error } = await state.supabase
          .from("user_goals")
          .insert([payload])
          .select("id");
        if (error) {
          showGoalFormError(formatGoalSupabaseError(error, "Erro ao criar meta"));
          return;
        }
        savedGoalId = Array.isArray(data) && data[0] ? data[0].id : (data && data.id ? data.id : null);
      }

      if (savedGoalId && current_progress >= target) {
        const { error: compErr } = await state.supabase
          .from("goal_completions")
          .upsert([{ goal_id: savedGoalId, user_id: user.id, completed_date: getTodayISO() }], { onConflict: "goal_id,completed_date" });
        if (compErr) {
          console.warn("Aviso ao registrar conclusão de meta:", compErr);
        }
      }
      await fetchSupabaseData();
    } else {
      if (!Array.isArray(state.data.userGoals)) state.data.userGoals = [];
      if (!Array.isArray(state.data.goalCompletions)) state.data.goalCompletions = [];
      if (editId) {
        const idx = state.data.userGoals.findIndex((g) => g.id === editId);
        if (idx !== -1) state.data.userGoals[idx] = { ...state.data.userGoals[idx], ...payload };
      } else {
        savedGoalId = "g_" + Date.now();
        state.data.userGoals.push({ id: savedGoalId, ...payload, created_at: new Date().toISOString() });
      }
      if (savedGoalId && current_progress >= target) {
        const today = getTodayISO();
        const exists = state.data.goalCompletions.some((c) => c.goal_id === savedGoalId && c.completed_date === today);
        if (!exists) {
          state.data.goalCompletions.push({ id: "gc_" + Date.now(), goal_id: savedGoalId, user_id: user.id, completed_date: today });
        }
      }
      saveDemoState();
    }

    state.goalFormOpen = false;
    state.editingGoalId = null;
    showToast(editId ? "Meta atualizada!" : "Meta criada!");
    renderGoalsDrawer();
    render({ skipUrlSync: true });
  } catch (err) {
    console.error("Erro inesperado ao salvar meta:", err);
    showGoalFormError("Erro ao salvar meta: " + (err && err.message ? err.message : String(err)));
  } finally {
    if (submitBtn && document.body.contains(submitBtn)) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText || (editId ? "Salvar alterações" : "Salvar meta");
    }
  }
}

async function handleDeleteGoal(goalId) {
  const user = getCurrentUser();
  if (!user || !goalId) return;

  try {
    if (USE_SUPABASE) {
      const { error } = await state.supabase
        .from("user_goals")
        .delete()
        .eq("id", goalId)
        .eq("user_id", user.id);
      if (error) {
        showToast(formatGoalSupabaseError(error, "Erro ao excluir meta"));
        return;
      }
      await fetchSupabaseData();
    } else {
      state.data.userGoals = (state.data.userGoals || []).filter((g) => g.id !== goalId);
      state.data.goalCompletions = (state.data.goalCompletions || []).filter((c) => c.goal_id !== goalId);
      saveDemoState();
    }

    showToast("Meta removida.");
    renderGoalsDrawer();
    render({ skipUrlSync: true });
  } catch (err) {
    console.error("Erro ao excluir meta:", err);
    showToast("Erro ao excluir meta: " + (err && err.message ? err.message : String(err)));
  }
}

async function handleToggleGoalCompleted(goalId) {
  const user = getCurrentUser();
  if (!user) return;
  const goal = (state.data.userGoals || []).find((g) => String(g.id) === String(goalId) && String(g.user_id) === String(user.id));
  if (!goal) return;

  const today = getTodayISO();
  const periodKey = getGoalPeriodKey(goal.period);
  const alreadyDone = isGoalCompletedForCurrentPeriod(goal);
  const target = Math.max(1, Number(goal.target) || 1);

  try {
    if (USE_SUPABASE) {
      if (alreadyDone) {
        const toRemove = (state.data.goalCompletions || []).filter((c) => {
          if (String(c.goal_id) !== String(goal.id)) return false;
          if (goal.period === "daily") return String(c.completed_date).slice(0, 10) === periodKey;
          if (goal.period === "monthly") return String(c.completed_date).slice(0, 7) === periodKey;
          return String(c.completed_date).slice(0, 4) === periodKey;
        });
        for (const item of toRemove) {
          await state.supabase.from("goal_completions").delete().eq("id", item.id).eq("user_id", user.id);
        }
        await state.supabase
          .from("user_goals")
          .update({ current_progress: 0, progress_period_key: periodKey })
          .eq("id", goal.id)
          .eq("user_id", user.id);
      } else {
        const { error } = await state.supabase
          .from("goal_completions")
          .upsert([{ goal_id: goal.id, user_id: user.id, completed_date: today }], { onConflict: "goal_id,completed_date" });
        if (error) {
          showToast(formatGoalSupabaseError(error, "Erro ao marcar meta como cumprida"));
          return;
        }
        await state.supabase
          .from("user_goals")
          .update({ current_progress: target, progress_period_key: periodKey })
          .eq("id", goal.id)
          .eq("user_id", user.id);
      }
      await fetchSupabaseData();
    } else {
      if (!Array.isArray(state.data.goalCompletions)) state.data.goalCompletions = [];
      if (alreadyDone) {
        state.data.goalCompletions = state.data.goalCompletions.filter((c) => {
          if (String(c.goal_id) !== String(goal.id)) return true;
          if (goal.period === "daily") return String(c.completed_date).slice(0, 10) !== periodKey;
          if (goal.period === "monthly") return String(c.completed_date).slice(0, 7) !== periodKey;
          return String(c.completed_date).slice(0, 4) !== periodKey;
        });
        goal.current_progress = 0;
        goal.progress_period_key = periodKey;
      } else {
        state.data.goalCompletions.push({ id: "gc_" + Date.now(), goal_id: goal.id, user_id: user.id, completed_date: today });
        goal.current_progress = target;
        goal.progress_period_key = periodKey;
      }
      saveDemoState();
    }

    showToast(alreadyDone ? "Validação desmarcada." : `🎉 Meta "${goal.title}" cumprida!`);
    renderGoalsDrawer();
    render({ skipUrlSync: true });
  } catch (err) {
    console.error("Erro ao validar meta:", err);
    showToast("Erro ao validar meta: " + (err && err.message ? err.message : String(err)));
  }
}

async function handleIncrementGoalProgress(goalId, delta) {
  const user = getCurrentUser();
  if (!user) return;
  const goal = (state.data.userGoals || []).find((g) => String(g.id) === String(goalId) && String(g.user_id) === String(user.id));
  if (!goal) return;

  const periodKey = getGoalPeriodKey(goal.period);
  const currentVal = getGoalCurrentProgress(goal);
  const nextVal = Math.max(0, currentVal + Number(delta));
  const target = Math.max(1, Number(goal.target) || 1);
  const today = getTodayISO();

  try {
    if (USE_SUPABASE) {
      const { error } = await state.supabase
        .from("user_goals")
        .update({ current_progress: nextVal, progress_period_key: periodKey })
        .eq("id", goal.id)
        .eq("user_id", user.id);
      if (error) {
        showToast(formatGoalSupabaseError(error, "Erro ao atualizar progresso"));
        return;
      }
      if (nextVal >= target) {
        await state.supabase
          .from("goal_completions")
          .upsert([{ goal_id: goal.id, user_id: user.id, completed_date: today }], { onConflict: "goal_id,completed_date" });
      }
      await fetchSupabaseData();
    } else {
      goal.current_progress = nextVal;
      goal.progress_period_key = periodKey;
      if (nextVal >= target) {
        if (!Array.isArray(state.data.goalCompletions)) state.data.goalCompletions = [];
        if (!state.data.goalCompletions.some((c) => c.goal_id === goal.id && c.completed_date === today)) {
          state.data.goalCompletions.push({ id: "gc_" + Date.now(), goal_id: goal.id, user_id: user.id, completed_date: today });
        }
      }
      saveDemoState();
    }

    if (currentVal < target && nextVal >= target) {
      showToast(`🎉 Meta "${goal.title}" batida!`);
    }
    renderGoalsDrawer();
    render({ skipUrlSync: true });
  } catch (err) {
    console.error("Erro ao atualizar progresso:", err);
    showToast("Erro ao atualizar progresso: " + (err && err.message ? err.message : String(err)));
  }
}


async function handleToggleFeaturedGoal(goalId) {
  const user = getCurrentUser();
  if (!user || !goalId) return;
  const isAlreadyFeatured = String(user.featured_goal_id || "") === String(goalId);
  const nextGoalId = isAlreadyFeatured ? null : goalId;

  try {
    if (USE_SUPABASE) {
      const { error } = await state.supabase
        .from("profiles")
        .update({ featured_goal_id: nextGoalId })
        .eq("id", user.id);
      if (error) {
        if (/featured_goal_id|column/i.test(error.message || "")) {
          showToast("Falta adicionar a coluna featured_goal_id na tabela profiles no Supabase.");
        } else {
          showToast("Erro ao destacar meta: " + error.message);
        }
        return;
      }
      await fetchSupabaseData();
    } else {
      user.featured_goal_id = nextGoalId;
      saveDemoState();
    }
    showToast(nextGoalId ? "⭐ Meta destacada no seu perfil!" : "Meta removida do destaque.");
    renderGoalsDrawer();
    render({ skipUrlSync: true });
  } catch (err) {
    console.error("Erro ao destacar meta:", err);
    showToast("Erro ao destacar meta: " + (err && err.message ? err.message : String(err)));
  }
}

function renderGoalsDrawer() {
  ensureGoalsDrawerDom();
  const profileId = state.goalsDrawerProfileId;
  const profile = getProfile(profileId);
  const current = getCurrentUser();
  const isOwner = Boolean(current && String(current.id) === String(profileId));

  const subEl = document.getElementById("goalsDrawerSub");
  const toggleFormBtn = document.getElementById("btnToggleGoalForm");
  const bodyEl = document.getElementById("goalsDrawerBody");
  if (!bodyEl) return;

  subEl.textContent = isOwner
    ? "Defina suas metas opcionais e marque quando cumprir"
    : `Metas públicas de ${profile.display_name}`;
  toggleFormBtn.style.display = isOwner ? "inline-flex" : "none";
  toggleFormBtn.textContent = state.goalFormOpen ? "Cancelar" : "+ Nova meta";

  const goals = getVisibleGoalsForUser(profileId);
  const completedNowCount = goals.filter((g) => isGoalCompletedForCurrentPeriod(g)).length;
  const streak = getUserGoalStreak(profileId);
  const readerStats = getReaderVisualSummary(profileId);

  const editingGoal = state.editingGoalId
    ? goals.find((g) => String(g.id) === String(state.editingGoalId))
    : null;

  const formHtml = isOwner && state.goalFormOpen
    ? `
      <form id="goalForm" class="goal-form-card">
        <div style="font-weight:700; font-size:0.9rem; margin-bottom:0.65rem;">
          ${editingGoal ? "Editar meta" : "Criar nova meta"}
        </div>
        <input type="hidden" id="goalEditId" value="${editingGoal ? escapeHtml(editingGoal.id) : ""}" />
        <div class="form-group">
          <label class="label" for="goalTitleInput">Nome da meta</label>
          <input class="input" type="text" id="goalTitleInput" required placeholder="Ex.: Ler 20 páginas por dia" value="${editingGoal ? escapeHtml(editingGoal.title) : ""}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label" for="goalPeriodSelect">Período</label>
            <select class="select" id="goalPeriodSelect">
              <option value="daily" ${!editingGoal || editingGoal.period === "daily" ? "selected" : ""}>Diária (renova todo dia)</option>
              <option value="monthly" ${editingGoal && editingGoal.period === "monthly" ? "selected" : ""}>Mensal</option>
              <option value="annual" ${editingGoal && editingGoal.period === "annual" ? "selected" : ""}>Anual</option>
            </select>
          </div>
          <div class="form-group">
            <label class="label" for="goalTypeSelect">Tipo</label>
            <select class="select" id="goalTypeSelect">
              <option value="books" ${editingGoal && editingGoal.goal_type === "books" ? "selected" : ""}>Livros</option>
              <option value="pages" ${!editingGoal || editingGoal.goal_type === "pages" ? "selected" : ""}>Páginas</option>
              <option value="time" ${editingGoal && editingGoal.goal_type === "time" ? "selected" : ""}>Tempo (minutos)</option>
              <option value="other" ${editingGoal && editingGoal.goal_type === "other" ? "selected" : ""}>Outro</option>
            </select>
          </div>
        </div>
        <div class="form-group" id="goalCustomUnitGroup" style="display:${editingGoal && editingGoal.goal_type === "other" ? "block" : "none"};">
          <label class="label" for="goalCustomUnitInput">Unidade personalizada</label>
          <input class="input" type="text" id="goalCustomUnitInput" placeholder="Ex.: capítulos, resenhas, audiolivros" value="${editingGoal ? escapeHtml(editingGoal.custom_unit || "") : ""}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="label" for="goalTargetInput">Objetivo (meta)</label>
            <input class="input" type="number" id="goalTargetInput" min="1" step="1" required value="${editingGoal ? Number(editingGoal.target) : 20}" />
          </div>
          <div class="form-group">
            <label class="label" for="goalProgressInput">Progresso atual</label>
            <input class="input" type="number" id="goalProgressInput" min="0" step="1" value="${editingGoal ? getGoalCurrentProgress(editingGoal) : 0}" />
          </div>
        </div>
        <label style="display:flex; align-items:center; gap:0.5rem; font-size:0.84rem; color:var(--ink-soft); margin-bottom:0.8rem; cursor:pointer;">
          <input type="checkbox" id="goalPublicCheckbox" ${!editingGoal || editingGoal.is_public !== false ? "checked" : ""} />
          <span>Meta <strong>pública</strong> (visível no meu perfil e calendário para outros leitores)</span>
        </label>
        <div id="goalFormError" style="display:none; margin-bottom:0.7rem; padding:0.55rem 0.7rem; border-radius:8px; background:rgba(166,58,43,0.1); border:1px solid rgba(166,58,43,0.35); color:var(--danger); font-size:0.8rem; line-height:1.4;"></div>
        <div style="display:flex; gap:0.5rem;">
          <button type="submit" id="btnSaveGoalSubmit" class="btn btn-primary btn-sm" style="flex:1;">${editingGoal ? "Salvar alterações" : "Salvar meta"}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnCancelGoalForm">Cancelar</button>
        </div>
      </form>
    `
    : "";

  const filterPeriod = state.goalFilterPeriod || "all";
  const filteredGoals = filterPeriod === "all" ? goals : goals.filter((g) => g.period === filterPeriod);

  const maxGenreCount = readerStats.topGenres.length ? readerStats.topGenres[0][1] : 1;
  const genreBarsHtml = readerStats.topGenres.length
    ? `
      <div class="goal-genre-bars">
        <div class="goal-section-label">Gêneros mais lidos</div>
        ${readerStats.topGenres
          .map(([gName, gCount]) => {
            const pct = Math.round((gCount / maxGenreCount) * 100);
            return `
              <div class="goal-genre-row">
                <span class="goal-genre-name">${escapeHtml(gName)}</span>
                <div class="goal-genre-track"><div class="goal-genre-fill" style="width:${pct}%"></div></div>
                <span class="goal-genre-val">${gCount}</span>
              </div>
            `;
          })
          .join("")}
      </div>
    `
    : "";

  const goalsListHtml = filteredGoals.length
    ? filteredGoals
        .map((g) => {
          const done = isGoalCompletedForCurrentPeriod(g);
          const currentVal = getGoalCurrentProgress(g);
          const targetVal = Math.max(1, Number(g.target) || 1);
          const pct = Math.min(100, Math.round((currentVal / targetVal) * 100));
          const unit = getGoalUnit(g);
          const typeInfo = GOAL_TYPE_META[g.goal_type] || GOAL_TYPE_META.other;
          const steps = typeInfo.step || [1, 5, 10];
          const periodLabel = GOAL_PERIOD_LABELS[g.period] || "Meta";

          return `
            <article class="goal-card ${done ? "is-done" : ""}">
              <div class="goal-card-top">
                <div class="goal-card-badges">
                  <span class="goal-period-badge">${periodLabel}</span>
                  <span class="goal-type-badge">${typeInfo.label}</span>
                  ${isOwner ? `<span class="goal-vis-badge">${g.is_public !== false ? "🌐 Pública" : "🔒 Privada"}</span>` : ""}
                </div>
                ${
                  isOwner
                    ? (() => {
                        const isFeatured = Boolean(current && String(current.featured_goal_id || "") === String(g.id));
                        return `
                          <div style="display:flex; gap:0.25rem; align-items:center;">
                            <button type="button" class="goal-feature-btn ${isFeatured ? "active" : ""}" data-feature-goal="${escapeHtml(g.id)}" title="${isFeatured ? "Remover destaque do perfil" : "Colocar esta meta em destaque no perfil"}">${isFeatured ? "★ Destaque" : "☆ Destacar"}</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="padding:0.15rem 0.4rem; font-size:0.75rem;" data-edit-goal="${escapeHtml(g.id)}">Editar</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="padding:0.15rem 0.4rem; font-size:0.75rem; color:var(--danger);" data-del-goal="${escapeHtml(g.id)}">Excluir</button>
                          </div>
                        `;
                      })()
                    : ""
                }
              </div>

              <div class="goal-card-title">${escapeHtml(g.title)}</div>

              <div class="goal-progress-meta">
                <span><strong>${currentVal}</strong> / ${targetVal} ${escapeHtml(unit)}</span>
                <span class="goal-pct ${done ? "is-done" : ""}">${pct}%</span>
              </div>
              <div class="goal-progress-track">
                <div class="goal-progress-fill ${done ? "is-done" : ""}" style="width:${pct}%"></div>
              </div>

              ${
                isOwner
                  ? `
                    <div class="goal-card-actions">
                      <button type="button" class="btn btn-sm ${done ? "btn-goal-done" : "btn-outline"}" data-toggle-goal-done="${escapeHtml(g.id)}">
                        ${done ? "✓ Cumprida" : g.period === "daily" ? "✓ Feito hoje" : "✓ Marcar cumprida"}
                      </button>
                      <div class="goal-step-group">
                        ${steps
                          .map((st) => `<button type="button" class="goal-step-btn" data-inc-goal="${escapeHtml(g.id)}" data-inc-delta="${st}">+${st}</button>`)
                          .join("")}
                      </div>
                    </div>
                  `
                  : done
                    ? `<div style="margin-top:0.45rem; font-size:0.78rem; font-weight:700; color:#1f7a4c;">✓ Meta cumprida neste período</div>`
                    : ""
              }
            </article>
          `;
        })
        .join("")
    : `<div class="empty-state" style="padding:1.5rem 1rem;">${
        isOwner
          ? "Nenhuma meta cadastrada neste filtro. Clique em <strong>+ Nova meta</strong> para criar uma meta diária, mensal ou anual."
          : "Nenhuma meta pública cadastrada neste filtro."
      }</div>`;

  bodyEl.innerHTML = `
    <div class="goal-summary-grid">
      <div class="goal-summary-box">
        <div class="goal-summary-label">Metas ativas</div>
        <div class="goal-summary-val">${goals.length}</div>
      </div>
      <div class="goal-summary-box">
        <div class="goal-summary-label">Cumpridas</div>
        <div class="goal-summary-val" style="color:#1f7a4c;">${completedNowCount}</div>
      </div>
      <div class="goal-summary-box">
        <div class="goal-summary-label">Sequência</div>
        <div class="goal-summary-val">🔥 ${streak}d</div>
      </div>
    </div>

    <div class="goal-reader-xray">
      <div class="goal-xray-row">
        <span>📚 <strong>${readerStats.totalBooks}</strong> livros</span>
        <span>📄 <strong>${readerStats.totalPages.toLocaleString("pt-BR")}</strong> págs.</span>
        <span>⭐ Média <strong>${readerStats.avgScore}</strong></span>
      </div>
      ${genreBarsHtml}
    </div>

    ${formHtml}

    <div class="goal-filter-tabs">
      ${[
        ["all", "Todas"],
        ["daily", "Diárias"],
        ["monthly", "Mensais"],
        ["annual", "Anuais"]
      ]
        .map(
          ([k, label]) =>
            `<button type="button" class="goal-filter-btn ${filterPeriod === k ? "active" : ""}" data-goal-filter="${k}">${label}</button>`
        )
        .join("")}
    </div>

    <div class="goal-list">
      ${goalsListHtml}
    </div>
  `;

  const goalForm = document.getElementById("goalForm");
  if (goalForm) {
    goalForm.addEventListener("submit", handleSaveGoal);
    const typeSelect = document.getElementById("goalTypeSelect");
    if (typeSelect) {
      typeSelect.addEventListener("change", () => {
        document.getElementById("goalCustomUnitGroup").style.display = typeSelect.value === "other" ? "block" : "none";
      });
    }
    const cancelBtn = document.getElementById("btnCancelGoalForm");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        state.goalFormOpen = false;
        state.editingGoalId = null;
        renderGoalsDrawer();
      });
    }
  }

  bodyEl.querySelectorAll("[data-goal-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.goalFilterPeriod = btn.dataset.goalFilter;
      renderGoalsDrawer();
    });
  });

  bodyEl.querySelectorAll("[data-toggle-goal-done]").forEach((btn) => {
    btn.addEventListener("click", () => handleToggleGoalCompleted(btn.dataset.toggleGoalDone));
  });

  bodyEl.querySelectorAll("[data-inc-goal]").forEach((btn) => {
    btn.addEventListener("click", () => handleIncrementGoalProgress(btn.dataset.incGoal, Number(btn.dataset.incDelta)));
  });

  bodyEl.querySelectorAll("[data-edit-goal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.editingGoalId = btn.dataset.editGoal;
      state.goalFormOpen = true;
      renderGoalsDrawer();
    });
  });

  bodyEl.querySelectorAll("[data-feature-goal]").forEach((btn) => {
    btn.addEventListener("click", () => handleToggleFeaturedGoal(btn.dataset.featureGoal));
  });

  bodyEl.querySelectorAll("[data-del-goal]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteGoal(btn.dataset.delGoal));
  });
}
