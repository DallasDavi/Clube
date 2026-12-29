/* Perfil do leitor, estante pessoal, recomendações do perfil e modal de colecionáveis */

function openCoinsModal(profileId, startInEditMode = false) {
  state.coinsModalProfileId = profileId;
  const currentUser = getCurrentUser();
  const isOwn = Boolean(currentUser && currentUser.id === profileId);
  state.coinsEditMode = isOwn && startInEditMode;
  if (state.coinsEditMode) {
    state.coinsDraftIds = getUserFeaturedCoins(profileId).map((c) => c.coinKey);
  }
  renderCoinsModal();
  openModal("coinsModal");
}

async function handleSaveFeaturedCoins() {
  const currentUser = getCurrentUser();
  if (!currentUser || currentUser.id !== state.coinsModalProfileId) return;
  const cleanIds = state.coinsDraftIds.slice(0, 10);

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("profiles")
      .update({ featured_coin_ids: cleanIds })
      .eq("id", currentUser.id);
    if (error) {
      showToast("Erro ao salvar colecionáveis em destaque: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const prof = state.data.profiles.find((p) => p.id === currentUser.id);
    if (prof) prof.featured_coin_ids = cleanIds;
    saveDemoState();
  }

  state.coinsEditMode = false;
  showToast("Destaques de colecionáveis atualizados no seu perfil!");
  renderCoinsModal();
  render();
}

function renderCoinsModal() {
  const container = document.getElementById("coinsModalContent");
  const titleEl = document.getElementById("coinsModalTitle");
  if (!container || !state.coinsModalProfileId) return;

  const profile = getProfile(state.coinsModalProfileId);
  const currentUser = getCurrentUser();
  const isOwn = Boolean(currentUser && currentUser.id === profile.id);
  const earned = getUserEarnedCoins(profile.id);

  titleEl.textContent = `Colecionáveis de ${profile.display_name}`;

  if (!earned.length) {
    container.innerHTML = `<div class="empty-state">${
      isOwn
        ? "Você ainda não conquistou nenhum colecionável. Clique em <strong>Participar</strong> no livro em destaque do Clube 2027 ou resgate nos comunicados!"
        : `${escapeHtml(profile.display_name)} ainda não conquistou colecionáveis no clube.`
    }</div>`;
    return;
  }

  const toolbarHtml = isOwn
    ? state.coinsEditMode
      ? `
        <div class="coins-modal-toolbar">
          <div style="font-size:0.84rem; color:var(--ink-soft);">
            Clique nos itens na ordem desejada (<strong>${state.coinsDraftIds.length}/10</strong>). O <strong>1º item</strong> aparece ao lado do seu nome.
          </div>
          <div style="display:flex; gap:0.45rem;">
            <button type="button" class="btn btn-outline btn-sm" id="btnCancelEditCoins">Cancelar</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnSaveFeaturedCoins">Salvar destaques</button>
          </div>
        </div>
      `
      : `
        <div class="coins-modal-toolbar">
          <div style="font-size:0.84rem; color:var(--ink-soft);">
            Total: <strong>${earned.length} ${earned.length === 1 ? "colecionável" : "colecionáveis"}</strong> conquistados.
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnStartEditCoins">Escolher destaques (até 10)</button>
        </div>
      `
    : `
      <div class="coins-modal-toolbar">
        <div style="font-size:0.84rem; color:var(--ink-soft);">
          Total: <strong>${earned.length} ${earned.length === 1 ? "colecionável" : "colecionáveis"}</strong> conquistados no Clube 2027.
        </div>
      </div>
    `;

  const groupsMap = new Map();
  for (const coin of earned) {
    const category = getCollectibleCategory(coin);
    if (!groupsMap.has(category)) groupsMap.set(category, []);
    groupsMap.get(category).push(coin);
  }

  const preferredOrder = ["Moedas", "Selos", "Medalhas", "Adesivos"];
  const sortedCategories = Array.from(groupsMap.keys()).sort((a, b) => {
    const ia = preferredOrder.indexOf(a);
    const ib = preferredOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, "pt-BR");
  });

  const sectionsHtml = sortedCategories
    .map((category) => {
      const items = groupsMap.get(category);
      const cardsHtml = items
        .map((coin) => {
          const monthLabel = coin.monthLabel || "";
          const draftIdx = state.coinsEditMode ? state.coinsDraftIds.indexOf(coin.coinKey) : -1;
          const isSelected = draftIdx !== -1;
          const subLabel = coin.kind === "announcement" ? `Comunicado: ${coin.title}` : coin.kind === "mission" ? `Missão: ${coin.title}` : coin.title;
          return `
            <div class="coin-collection-card ${state.coinsEditMode ? "selectable" : ""} ${isSelected ? "selected" : ""}" ${
              state.coinsEditMode ? `data-toggle-draft-coin="${escapeHtml(coin.coinKey)}"` : ""
            } title="${escapeHtml(getCoinTooltipPlain(coin))}">
              ${
                state.coinsEditMode && isSelected
                  ? `<span class="coin-order-badge ${draftIdx === 0 ? "primary" : ""}">${draftIdx === 0 ? "1º · Nome" : `${draftIdx + 1}º`}</span>`
                  : ""
              }
              <div class="coin-collection-art">${renderCoinVisual(coin)}</div>
              <div class="coin-collection-name">${escapeHtml(getCoinTitle(coin))}</div>
              ${
                state.coinsEditMode || coin.kind === "announcement" || coin.kind === "mission"
                  ? `<span style="font-size:0.78rem; color:var(--ink-soft);">${escapeHtml(subLabel)}</span>`
                  : `<button type="button" class="coin-collection-book" data-coin-go-book="${escapeHtml(coin.id)}">${escapeHtml(coin.title)}</button>`
              }
              ${monthLabel ? `<span class="coin-collection-month">${escapeHtml(monthLabel)}</span>` : ""}
            </div>
          `;
        })
        .join("");

      return `
        <div class="collectible-section">
          <div class="collectible-section-header">
            <h3 class="collectible-section-title">${escapeHtml(category)}</h3>
            <span class="collectible-section-count">${items.length}</span>
            <span class="collectible-section-line"></span>
          </div>
          <div class="coins-modal-grid">${cardsHtml}</div>
        </div>
      `;
    })
    .join("");

  container.innerHTML = `${toolbarHtml}<div class="collectibles-modal-scroll">${sectionsHtml}</div>`;

  const startEdit = document.getElementById("btnStartEditCoins");
  if (startEdit) {
    startEdit.addEventListener("click", () => {
      state.coinsEditMode = true;
      state.coinsDraftIds = getUserFeaturedCoins(profile.id).map((c) => c.coinKey);
      renderCoinsModal();
    });
  }

  const cancelEdit = document.getElementById("btnCancelEditCoins");
  if (cancelEdit) {
    cancelEdit.addEventListener("click", () => {
      state.coinsEditMode = false;
      renderCoinsModal();
    });
  }

  const saveBtn = document.getElementById("btnSaveFeaturedCoins");
  if (saveBtn) {
    saveBtn.addEventListener("click", handleSaveFeaturedCoins);
  }

  container.querySelectorAll("[data-toggle-draft-coin]").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.toggleDraftCoin;
      const idx = state.coinsDraftIds.indexOf(id);
      if (idx !== -1) {
        state.coinsDraftIds.splice(idx, 1);
      } else {
        if (state.coinsDraftIds.length >= 10) {
          showToast("Você pode destacar no máximo 10 colecionáveis no perfil.");
          return;
        }
        state.coinsDraftIds.push(id);
      }
      renderCoinsModal();
    });
  });

  container.querySelectorAll("[data-coin-go-book]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeModal("coinsModal");
      state.view = "book";
      state.activeBookId = btn.dataset.coinGoBook;
      state.replyingToId = null;
      state.confirmDeleteBookId = null;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

async function handleSaveProfile(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;
  const display_name = document.getElementById("profileDisplayName").value.trim();
  const bio = document.getElementById("profileBio").value.trim().slice(0, 90);
  const favorite_genre = document.getElementById("profileFavoriteGenre").value.trim();
  const current_reading = document.getElementById("profileCurrentReading").value.trim();
  const featuredGoalEl = document.getElementById("profileFeaturedGoal");
  const featured_goal_id = featuredGoalEl && featuredGoalEl.value ? featuredGoalEl.value : null;
  if (!display_name) return;

  const updateFields = { display_name, bio, favorite_genre, current_reading, featured_goal_id };

  if (USE_SUPABASE) {
    const btn = document.getElementById("profileSubmitBtn");
    btn.disabled = true;
    btn.textContent = "Salvando...";
    try {
      let { error } = await state.supabase
        .from("profiles")
        .update(updateFields)
        .eq("id", user.id);
      if (error && /featured_goal_id|column/i.test(error.message || "")) {
        const fallbackFields = { display_name, bio, favorite_genre, current_reading };
        const retry = await state.supabase.from("profiles").update(fallbackFields).eq("id", user.id);
        error = retry.error;
        if (!error) {
          showToast("Perfil salvo! (Rode o SQL de featured_goal_id para salvar a meta em destaque.)");
        }
      }
      if (error) {
        showToast("Erro ao atualizar perfil: " + error.message);
        return;
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao atualizar perfil: " + (err && err.message ? err.message : err));
      return;
    } finally {
      btn.disabled = false;
      btn.textContent = "Salvar perfil";
    }
  } else {
    Object.assign(user, updateFields);
    saveDemoState();
  }

  closeModal("profileModal");
  showToast("Perfil atualizado!");
  render();
}

function openAccountModal() {
  const user = getCurrentUser();
  if (!user) return;
  const email = (state.authUser && state.authUser.email) || user.email || "Não disponível";
  const roleLabel = isModerator(user) ? "Moderador" : "Leitor(a)";
  const box = document.getElementById("accountSummaryBox");
  if (box) {
    box.innerHTML = `
      <div class="account-info-row"><span>Nome de exibição</span><strong>${escapeHtml(user.display_name)}</strong></div>
      <div class="account-info-row"><span>E-mail da conta</span><strong>${escapeHtml(email)}</strong></div>
      <div class="account-info-row"><span>Tipo de conta</span><strong>${roleLabel}</strong></div>
    `;
  }
  const p1 = document.getElementById("accountNewPassword");
  const p2 = document.getElementById("accountConfirmPassword");
  if (p1) p1.value = "";
  if (p2) p2.value = "";
  openModal("accountModal");
}

async function handleUpdateAccountPassword(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;
  const p1 = document.getElementById("accountNewPassword").value;
  const p2 = document.getElementById("accountConfirmPassword").value;
  if (p1.length < 6) {
    showToast("A nova senha precisa ter pelo menos 6 caracteres.");
    return;
  }
  if (p1 !== p2) {
    showToast("As duas senhas não coincidem.");
    return;
  }

  if (!USE_SUPABASE) {
    closeModal("accountModal");
    showToast("Senha atualizada (modo demonstração).");
    return;
  }

  const btn = document.getElementById("accountPasswordSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Atualizando...";
  try {
    const { error } = await state.supabase.auth.updateUser({ password: p1 });
    if (error) {
      showToast("Erro ao atualizar senha: " + error.message);
      return;
    }
    closeModal("accountModal");
    showToast("Senha atualizada com sucesso!");
  } catch (err) {
    showToast("Erro ao atualizar senha: " + (err && err.message ? err.message : err));
  } finally {
    btn.disabled = false;
    btn.textContent = "Atualizar senha";
  }
}

async function handleFinishUserBook(userBookId) {
  const user = getCurrentUser();
  if (!user || !userBookId) return;
  const ub = (state.data.userBooks || []).find((b) => String(b.id) === String(userBookId) && String(b.user_id) === String(user.id));
  if (!ub) return;

  if (USE_SUPABASE) {
    try {
      const { error } = await state.supabase
        .from("user_books")
        .update({ status: "finished" })
        .eq("id", ub.id)
        .eq("user_id", user.id);
      if (error) {
        showToast("Erro ao mover livro para a estante: " + error.message);
        return;
      }
      if (user.current_reading && user.current_reading.trim().toLowerCase() === (ub.title || "").trim().toLowerCase()) {
        await state.supabase.from("profiles").update({ current_reading: "" }).eq("id", user.id);
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao mover livro: " + (err && err.message ? err.message : err));
      return;
    }
  } else {
    ub.status = "finished";
    if (user.current_reading && user.current_reading.trim().toLowerCase() === (ub.title || "").trim().toLowerCase()) {
      user.current_reading = "";
    }
    saveDemoState();
  }

  showToast(`🎉 "${ub.title}" movido para sua estante pessoal!`);
  render();
}

async function handleSaveUserBook(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    return;
  }

  const editId = document.getElementById("userBookEditId").value;
  const scoreRaw = document.getElementById("userBookScore").value;
  const payload = {
    title: document.getElementById("userBookTitle").value.trim(),
    author: document.getElementById("userBookAuthor").value.trim(),
    publisher: document.getElementById("userBookPublisher").value.trim(),
    pages: Number(document.getElementById("userBookPages").value) || null,
    genre: document.getElementById("userBookGenre").value.trim(),
    cover_url: document.getElementById("userBookCoverUrl").value.trim(),
    score: scoreRaw === "" ? null : Number(scoreRaw),
    notes: document.getElementById("userBookNotes").value.trim(),
    status: (document.getElementById("userBookStatus") && document.getElementById("userBookStatus").value === "reading") ? "reading" : "finished"
  };

  if (!payload.title || !payload.author) return;

  if (USE_SUPABASE) {
    const btn = document.getElementById("userBookSubmitBtn");
    const prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Salvando...";
    try {
      const query = editId
        ? state.supabase.from("user_books").update(payload).eq("id", editId).eq("user_id", user.id)
        : state.supabase.from("user_books").insert([{ ...payload, user_id: user.id }]);
      const { error } = await query;
      if (error) {
        showToast("Erro ao salvar leitura: " + error.message);
        return;
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao salvar leitura: " + (err && err.message ? err.message : err));
      return;
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  } else {
    if (!Array.isArray(state.data.userBooks)) state.data.userBooks = [];
    if (editId) {
      const idx = state.data.userBooks.findIndex((b) => b.id === editId && b.user_id === user.id);
      if (idx !== -1) state.data.userBooks[idx] = { ...state.data.userBooks[idx], ...payload };
    } else {
      state.data.userBooks.unshift({
        id: "ub_" + Date.now(),
        user_id: user.id,
        ...payload,
        gradient: COVER_GRADIENTS[(state.data.userBooks.length + 2) % COVER_GRADIENTS.length],
        created_at: new Date().toISOString()
      });
    }
    saveDemoState();
  }

  closeModal("userBookModal");
  document.getElementById("userBookForm").reset();
  document.getElementById("userBookEditId").value = "";
  showToast(editId ? "Leitura atualizada!" : (payload.status === "reading" ? "Livro adicionado em Leitura em andamento!" : "Leitura adicionada à sua estante pessoal!"));
  render();
}

async function handleDeleteUserBook(userBookId) {
  const user = getCurrentUser();
  if (!user) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("user_books")
      .delete()
      .eq("id", userBookId)
      .eq("user_id", user.id);
    if (error) {
      showToast("Erro ao remover leitura: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.userBooks = (state.data.userBooks || []).filter(
      (b) => !(b.id === userBookId && b.user_id === user.id)
    );
    saveDemoState();
  }

  state.confirmDeleteUserBookId = null;
  showToast("Leitura removida do seu perfil.");
  render();
}

async function handleRecommendFromProfile(userBook, triggerBtn = null) {
  const user = getCurrentUser();
  if (!user || !userBook) return;

  const existing = state.data.books.find(
    (b) =>
      b.section === "recommendations" &&
      b.created_by === user.id &&
      (b.title || "").trim().toLowerCase() === (userBook.title || "").trim().toLowerCase() &&
      (b.author || "").trim().toLowerCase() === (userBook.author || "").trim().toLowerCase()
  );
  if (existing) {
    state.activeTab = "recommendations";
    state.view = "book";
    state.activeBookId = existing.id;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  const payload = {
    title: (userBook.title || "").trim(),
    author: (userBook.author || "").trim(),
    publisher: (userBook.publisher || "").trim(),
    pages: Number(userBook.pages) || null,
    genre: (userBook.genre || "").trim() || "Recomendação",
    cover_url: (userBook.cover_url || "").trim(),
    synopsis: (userBook.notes || "").trim() || "Recomendação de leitura compartilhada pela comunidade."
  };

  const hasScore = userBook.score !== null && userBook.score !== undefined && userBook.score !== "";
  const scoreVal = hasScore ? Number(userBook.score) : null;

  if (USE_SUPABASE) {
    if (!state.supabase) {
      showToast("Conexão com o Supabase não inicializada. Recarregue a página.");
      return;
    }
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Enviando...";
    }
    try {
      const { data, error } = await state.supabase
        .from("books")
        .insert([{ ...payload, section: "recommendations", created_by: user.id }])
        .select("id")
        .single();
      if (error) {
        showToast("Erro ao recomendar livro: " + error.message);
        return;
      }
      const newBookId = data && data.id ? data.id : null;
      if (newBookId && scoreVal !== null) {
        await state.supabase
          .from("ratings")
          .upsert(
            [{ book_id: newBookId, user_id: user.id, score: scoreVal, updated_at: new Date().toISOString() }],
            { onConflict: "book_id,user_id" }
          );
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao recomendar livro: " + (err && err.message ? err.message : err));
      return;
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = "Recomendar";
      }
    }
  } else {
    const newBookId = "b_" + Date.now();
    state.data.books.unshift({
      id: newBookId,
      section: "recommendations",
      created_by: user.id,
      ...payload,
      gradient: COVER_GRADIENTS[state.data.books.length % COVER_GRADIENTS.length],
      created_at: new Date().toISOString()
    });
    if (scoreVal !== null) {
      state.data.ratings.push({ book_id: newBookId, user_id: user.id, score: scoreVal });
    }
    saveDemoState();
  }

  showToast("Livro enviado para a aba Recomendações!");
  render();
}

function openEditProfileModal() {
  const user = getCurrentUser();
  if (!user) return;
  document.getElementById("profileDisplayName").value = user.display_name || "";
  const bioVal = (user.bio || "").slice(0, 90);
  document.getElementById("profileBio").value = bioVal;
  const counter = document.getElementById("profileBioCounter");
  if (counter) counter.textContent = `${bioVal.length} / 90`;
  populateGenreSelect("profileFavoriteGenre", user.favorite_genre || "", true, "Nenhum selecionado");
  document.getElementById("profileCurrentReading").value = user.current_reading || "";

  const goalSelect = document.getElementById("profileFeaturedGoal");
  if (goalSelect) {
    const myGoals = (state.data.userGoals || []).filter((g) => String(g.user_id) === String(user.id));
    const periodNames = { daily: "Diária", monthly: "Mensal", annual: "Anual" };
    let opts = `<option value="">Nenhuma meta em destaque</option>`;
    myGoals.forEach((g) => {
      const pLabel = periodNames[g.period] || "Meta";
      const selected = String(user.featured_goal_id || "") === String(g.id) ? "selected" : "";
      opts += `<option value="${escapeHtml(g.id)}" ${selected}>${escapeHtml(g.title)} (${pLabel})</option>`;
    });
    goalSelect.innerHTML = opts;
  }

  openModal("profileModal");
}

function syncUserBookModalLabels() {
  const isEdit = Boolean(document.getElementById("userBookEditId").value);
  const statusEl = document.getElementById("userBookStatus");
  const isReading = statusEl && statusEl.value === "reading";
  document.getElementById("userBookModalTitle").textContent = isEdit
    ? (isReading ? "Editar leitura em andamento" : "Editar leitura feita")
    : (isReading ? "Adicionar leitura em andamento" : "Adicionar leitura feita");
  document.getElementById("userBookSubmitBtn").textContent = isEdit
    ? "Salvar alterações"
    : (isReading ? "Salvar em andamento" : "Salvar na minha estante");
}

function openUserBookModal(userBook = null, defaultStatus = "finished", prefillTitle = "") {
  const statusVal = userBook ? (userBook.status === "reading" ? "reading" : "finished") : (defaultStatus === "reading" ? "reading" : "finished");
  document.getElementById("userBookEditId").value = userBook ? userBook.id : "";
  const statusEl = document.getElementById("userBookStatus");
  if (statusEl) statusEl.value = statusVal;
  syncUserBookModalLabels();
  document.getElementById("userBookTitle").value = userBook ? userBook.title || "" : (prefillTitle || "");
  document.getElementById("userBookAuthor").value = userBook ? userBook.author || "" : "";
  document.getElementById("userBookPublisher").value = userBook ? userBook.publisher || "" : "";
  document.getElementById("userBookPages").value = userBook && userBook.pages ? userBook.pages : "";
  populateGenreSelect("userBookGenre", userBook ? userBook.genre || "" : "", true, "Selecione um gênero...");
  document.getElementById("userBookScore").value =
    userBook && userBook.score !== null && userBook.score !== undefined ? String(userBook.score) : "";
  document.getElementById("userBookCoverUrl").value = userBook ? userBook.cover_url || "" : "";
  document.getElementById("userBookNotes").value = userBook ? userBook.notes || "" : "";
  openModal("userBookModal");
}

function openUserBookDetailModal(ub, profile) {
  if (!ub) return;
  let backdrop = document.getElementById("userBookDetailModal");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "userBookDetailModal";
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal ub-detail-modal" role="dialog" aria-modal="true" aria-labelledby="ubDetailTitle">
        <div class="modal-header">
          <h2 id="ubDetailHeaderTitle">Detalhes da leitura</h2>
          <button type="button" class="modal-close" data-close-modal="userBookDetailModal" aria-label="Fechar">&times;</button>
        </div>
        <div id="ubDetailContent"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop || e.target.closest("[data-close-modal='userBookDetailModal']")) {
        closeModal("userBookDetailModal");
      }
    });
  }

  const hasScore = ub.score !== null && ub.score !== undefined && ub.score !== "";
  const ownerName = profile && profile.display_name ? profile.display_name : "Leitor";
  const content = document.getElementById("ubDetailContent");
  content.innerHTML = `
    <div class="ub-detail-hero">
      <div class="ub-detail-cover" style="${coverStyle(ub)}">
        <span class="genre-tag">${escapeHtml(ub.genre || "Leitura pessoal")}</span>
      </div>
      <div>
        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <span class="mod-tag">Estante de ${escapeHtml(ownerName)}</span>
          ${
            hasScore
              ? `<span class="score-badge ${Number(ub.score) === 11 ? "perfect" : ""}">Nota ${escapeHtml(ub.score)} / 11</span>`
              : `<span class="score-badge">Sem nota</span>`
          }
        </div>
        <h3 class="ub-detail-title" id="ubDetailTitle">${escapeHtml(ub.title)}</h3>
        <div class="ub-detail-meta">
          <span><strong>Autor(a):</strong> ${escapeHtml(ub.author || "—")}</span>
          ${ub.publisher ? `<span><strong>Editora:</strong> ${escapeHtml(ub.publisher)}</span>` : ""}
          ${ub.pages ? `<span><strong>Páginas:</strong> ${escapeHtml(ub.pages)}</span>` : ""}
          <span><strong>Gênero:</strong> ${escapeHtml(ub.genre || "Leitura pessoal")}</span>
        </div>
      </div>
    </div>
    <div class="ub-detail-review-box">
      <div class="ub-detail-review-label">Resenha / Anotações</div>
      <div class="ub-detail-review-text">${
        (ub.notes || "").trim()
          ? escapeHtml(ub.notes)
          : `<span style="color:var(--ink-muted);">Nenhuma resenha registrada para este livro.</span>`
      }</div>
    </div>
  `;
  openModal("userBookDetailModal");
}

function renderProfile() {
  const app = document.getElementById("app");
  const profile = getProfile(state.activeProfileId);
  const currentUser = getCurrentUser();
  const isOwnProfile = Boolean(currentUser && currentUser.id === profile.id);

  const userRatings = state.data.ratings.filter((r) => r.user_id === profile.id);
  const userComments = state.data.comments.filter((c) => c.user_id === profile.id && !c.parent_id);

  // Reúne todos os livros avaliados OU resenhados por esse usuário
  const bookIds = Array.from(
    new Set([...userRatings.map((r) => r.book_id), ...userComments.map((c) => c.book_id)])
  );

  const entries = bookIds
    .map((bookId) => {
      const book = state.data.books.find((b) => b.id === bookId);
      if (!book) return null;
      const rating = userRatings.find((r) => r.book_id === bookId);
      const reviews = userComments.filter((c) => c.book_id === bookId);
      return { book, score: rating ? rating.score : null, reviews };
    })
    .filter(Boolean);

  const avgGiven = userRatings.length
    ? (userRatings.reduce((a, r) => a + Number(r.score), 0) / userRatings.length).toFixed(1)
    : "—";

  const entriesHtml = entries.length
    ? entries
        .map(({ book, score, reviews }) => {
          const reviewsHtml = reviews.length
            ? reviews
                .map(
                  (rev) => `
                    <div class="comment-item" style="margin-top:0.25rem;">
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.3rem;">
                        <div class="comment-date" style="margin-bottom:0;">Resenha publicada em ${formatDate(rev.created_at)}</div>
                        ${
                          isModerator(currentUser)
                            ? state.confirmDeleteCommentId === rev.id
                              ? `
                                <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                                  <button type="button" class="btn btn-danger btn-sm" data-confirm-del-comment="${escapeHtml(rev.id)}">Confirmar exclusão</button>
                                  <button type="button" class="btn btn-outline btn-sm" data-cancel-del-comment>Cancelar</button>
                                </div>
                              `
                              : `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-ask-del-comment="${escapeHtml(rev.id)}">Excluir</button>`
                            : ""
                        }
                      </div>
                      ${renderCommentBodyHtml(rev, true)}
                      ${renderCommentReactionsHtml(rev.id)}
                    </div>
                  `
                )
                .join("")
            : `<p style="font-size:0.86rem; color:var(--ink-muted);">Livro avaliado sem resenha escrita nos comentários.</p>`;

          return `
            <article class="profile-review-card">
              <div class="profile-review-top">
                <div>
                  <button type="button" class="profile-book-link" data-go-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</button>
                  <div class="book-card-author">${formatBookMeta(book)}</div>
                </div>
                <div style="display:flex; align-items:center; gap:0.5rem;">
                  ${
                    score !== null
                      ? `<span class="score-badge ${score === 11 ? "perfect" : ""}">Nota ${score} / 11</span>`
                      : `<span class="score-badge">Sem nota</span>`
                  }
                  <button type="button" class="btn btn-outline btn-sm" data-go-book="${escapeHtml(book.id)}">Abrir discussão</button>
                </div>
              </div>
              ${reviewsHtml}
            </article>
          `;
        })
        .join("")
    : `<div class="empty-state">${escapeHtml(profile.display_name)} ainda não avaliou nem resenhou nenhum livro.</div>`;

  const allUserBooks = (state.data.userBooks || []).filter((b) => b.user_id === profile.id);
  const readingBooks = allUserBooks.filter((b) => b.status === "reading");
  const personalBooks = allUserBooks.filter((b) => b.status !== "reading");
  const recFinishedBooks = personalBooks.filter((b) => b.source === "recommendation");
  const manualFinishedBooks = personalBooks.filter((b) => b.source !== "recommendation");

  const clubParticipatingBooks = (state.data.books || []).filter(
    (b) => (b.section || "club") === "club" && isUserParticipating(b.id, profile.id)
  );
  const clubReadingBooks = clubParticipatingBooks.filter((b) => !Boolean(b.is_read));
  const clubReadBooks = clubParticipatingBooks.filter((b) => Boolean(b.is_read));

  // Unifica livros lidos (Estante: Clube + Recomendações + Pessoal) sem duplicar mesmo título+autor nas estatísticas
  const unifiedReadMap = new Map();
  const addUnifiedRead = (b) => {
    const key = `${(b.title || "").trim().toLowerCase()}|${(b.author || "").trim().toLowerCase()}`;
    if (!unifiedReadMap.has(key)) unifiedReadMap.set(key, b);
  };
  personalBooks.forEach(addUnifiedRead);
  clubReadBooks.forEach(addUnifiedRead);
  const unifiedReadBooks = Array.from(unifiedReadMap.values());
  const totalPersonalPages = unifiedReadBooks.reduce((sum, b) => sum + (Number(b.pages) || 0), 0);

  const nowDate = new Date();
  const currentYear = nowDate.getFullYear();
  const currentMonthIdx = nowDate.getMonth();
  const currentMonthKey = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, "0")}`;

  const booksThisYearArr = unifiedReadBooks.filter((b) => {
    if (!b.created_at) return false;
    const d = new Date(b.created_at);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === currentYear;
  });
  const booksThisYear = booksThisYearArr.length;
  const pagesThisYear = booksThisYearArr.reduce((sum, b) => sum + (Number(b.pages) || 0), 0);
  const booksWithPagesCount = unifiedReadBooks.filter((b) => Number(b.pages) > 0).length;
  const avgPagesPerBook = booksWithPagesCount ? Math.round(totalPersonalPages / booksWithPagesCount) : 0;

  let monthsActive = 1;
  if (booksThisYearArr.length) {
    const earliestMonth = booksThisYearArr.reduce((minM, b) => {
      const m = new Date(b.created_at).getMonth();
      return m < minM ? m : minM;
    }, currentMonthIdx);
    monthsActive = Math.max(1, currentMonthIdx - earliestMonth + 1);
  }
  const pagesPerMonth = Math.round(pagesThisYear / monthsActive);
  const booksPerMonth = (booksThisYear / monthsActive).toFixed(1).replace(".", ",");

  const goalStreak = typeof getUserGoalStreak === "function" ? getUserGoalStreak(profile.id) : 0;
  const visibleGoalIdsForMonth = new Set(
    (typeof getVisibleGoalsForUser === "function" ? getVisibleGoalsForUser(profile.id) : []).map((g) => String(g.id))
  );
  const completedDaysThisMonth = new Set(
    (state.data.goalCompletions || [])
      .filter((c) => {
        if (String(c.user_id) !== String(profile.id)) return false;
        if (visibleGoalIdsForMonth.size && !visibleGoalIdsForMonth.has(String(c.goal_id))) return false;
        return String(c.completed_date || "").slice(0, 7) === currentMonthKey;
      })
      .map((c) => String(c.completed_date).slice(0, 10))
  ).size;

  const genreCounts = {};
  const addGenreCount = (g) => {
    const clean = (g || "").trim();
    if (!clean || clean === "Recomendação" || clean === "Leitura pessoal") return;
    genreCounts[clean] = (genreCounts[clean] || 0) + 1;
  };
  personalBooks.forEach((b) => addGenreCount(b.genre));
  userRatings.forEach((r) => {
    const clubBook = state.data.books.find((b) => b.id === r.book_id);
    if (clubBook) addGenreCount(clubBook.genre);
  });
  const topGenreEntry = Object.entries(genreCounts).sort((a, b) => b[1] - a[1])[0] || null;
  const userReviewsCount = (state.data.comments || []).filter((c) => c.user_id === profile.id && !c.parent_id).length;

  const defaultBioText = isOwnProfile
    ? 'Leitor(a) participante do Clube de Resenhas. (Para alterar este e outros campos, clique no seu nome no topo e em "Editar perfil")'
    : "Leitor(a) participante do Clube de Resenhas.";

  const profilePills = [];
  const readingTitles = [...clubReadingBooks.map((b) => b.title), ...readingBooks.map((b) => b.title)].filter(Boolean);
  if (profile.current_reading && !readingTitles.some((t) => t.trim().toLowerCase() === profile.current_reading.trim().toLowerCase())) {
    readingTitles.push(profile.current_reading.trim());
  }
  if (readingTitles.length) {
    profilePills.push(`<span class="profile-pill"><strong>Lendo agora:</strong> ${escapeHtml(readingTitles.join(", "))}</span>`);
  }
  if (profile.favorite_genre) {
    profilePills.push(`<span class="profile-pill"><strong>Gênero favorito:</strong> ${escapeHtml(profile.favorite_genre)}</span>`);
  }
  const visibleGoalsList = typeof getVisibleGoalsForUser === "function" ? getVisibleGoalsForUser(profile.id) : [];
  const featuredGoal = profile.featured_goal_id
    ? visibleGoalsList.find((g) => String(g.id) === String(profile.featured_goal_id))
    : null;
  if (featuredGoal) {
    const fCurr = typeof getGoalCurrentProgress === "function" ? getGoalCurrentProgress(featuredGoal) : (Number(featuredGoal.current_progress) || 0);
    const fTarget = Math.max(1, Number(featuredGoal.target) || 1);
    const fUnit = typeof getGoalUnit === "function" ? getGoalUnit(featuredGoal) : "";
    profilePills.push(`<span class="profile-pill is-featured-goal"><strong>⭐ Meta:</strong> ${escapeHtml(featuredGoal.title)} (${fCurr}/${fTarget} ${escapeHtml(fUnit)})</span>`);
  }

  const renderUserShelfCard = (ub, originLabel, originClass) => {
    const hasScore = ub.score !== null && ub.score !== undefined && ub.score !== "";
    const isConfirming = state.confirmDeleteUserBookId === ub.id;
    const isRecOrigin = ub.source === "recommendation";
    const existingRec = !isRecOrigin
      ? state.data.books.find(
          (b) =>
            b.section === "recommendations" &&
            b.created_by === ub.user_id &&
            (b.title || "").trim().toLowerCase() === (ub.title || "").trim().toLowerCase() &&
            (b.author || "").trim().toLowerCase() === (ub.author || "").trim().toLowerCase()
        )
      : null;
    return `
      <article class="personal-book-card">
        <div class="book-cover-banner" style="${coverStyle(ub)}" data-open-ub-detail="${escapeHtml(ub.id)}" title="Abrir detalhes e resenha">
          <div class="book-cover-meta">
            <span class="genre-tag">${escapeHtml(ub.genre || originLabel)}</span>
            ${
              hasScore
                ? `<span class="score-badge ${Number(ub.score) === 11 ? "perfect" : ""}">${escapeHtml(ub.score)} / 11</span>`
                : ""
            }
          </div>
        </div>
        <div class="personal-book-body">
          <div style="margin-bottom:0.2rem;"><span class="reading-origin-badge ${originClass}">${originLabel}</span></div>
          <div class="personal-book-title clickable" data-open-ub-detail="${escapeHtml(ub.id)}">${escapeHtml(ub.title)}</div>
          <div class="personal-book-meta">${formatBookMeta(ub)}</div>
          ${ub.notes ? `<div class="personal-book-notes">${escapeHtml(ub.notes)}</div>` : ""}
          <div class="personal-book-readmore-row">
            <button type="button" class="btn-read-more" data-open-ub-detail="${escapeHtml(ub.id)}">Ler mais</button>
          </div>
          ${
            isOwnProfile
              ? `
                <div class="personal-book-actions">
                  ${
                    isConfirming
                      ? `
                        <button type="button" class="btn btn-danger btn-sm" data-confirm-del-ub="${escapeHtml(ub.id)}">Confirmar exclusão</button>
                        <button type="button" class="btn btn-outline btn-sm" data-cancel-del-ub>Cancelar</button>
                      `
                      : `
                        ${
                          !isRecOrigin
                            ? (existingRec
                                ? `<button type="button" class="btn btn-outline btn-sm" data-go-book="${escapeHtml(existingRec.id)}">✓ Recomendado</button>`
                                : `<button type="button" class="btn btn-primary btn-sm" data-recommend-ub="${escapeHtml(ub.id)}">Recomendar</button>`)
                            : ""
                        }
                        <button type="button" class="btn btn-outline btn-sm" data-edit-ub="${escapeHtml(ub.id)}">Editar</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-ask-del-ub="${escapeHtml(ub.id)}">Excluir</button>
                      `
                  }
                </div>
              `
              : ""
          }
        </div>
      </article>
    `;
  };

  const renderClubReadShelfCard = (book) => {
    const ratingObj = userRatings.find((r) => r.book_id === book.id);
    const hasScore = ratingObj && ratingObj.score !== null && ratingObj.score !== undefined;
    return `
      <article class="personal-book-card">
        <div class="book-cover-banner" style="${coverStyle(book)}" data-go-book="${escapeHtml(book.id)}" title="Abrir página do livro no Clube 2027">
          <div class="book-cover-meta">
            <span class="genre-tag">${escapeHtml(book.genre || "Clube 2027")}</span>
            ${
              hasScore
                ? `<span class="score-badge ${Number(ratingObj.score) === 11 ? "perfect" : ""}">${escapeHtml(ratingObj.score)} / 11</span>`
                : ""
            }
          </div>
        </div>
        <div class="personal-book-body">
          <div style="margin-bottom:0.2rem;"><span class="reading-origin-badge is-club">Clube 2027</span></div>
          <div class="personal-book-title clickable" data-go-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</div>
          <div class="personal-book-meta">${formatBookMeta(book)}</div>
          ${book.synopsis ? `<div class="personal-book-notes">${escapeHtml(book.synopsis)}</div>` : ""}
          <div class="personal-book-actions" style="margin-top:auto;">
            <button type="button" class="btn btn-outline btn-sm" data-go-book="${escapeHtml(book.id)}">Ver no Clube 2027 →</button>
          </div>
        </div>
      </article>
    `;
  };

  const totalShelfCount = clubReadBooks.length + recFinishedBooks.length + manualFinishedBooks.length;
  const shelfSectionsHtml = totalShelfCount
    ? `
      ${
        clubReadBooks.length
          ? `
            <div class="shelf-subgroup">
              <div class="shelf-subgroup-header">
                <span class="reading-origin-badge is-club">Clube 2027</span>
                <span class="shelf-subgroup-count">${clubReadBooks.length} ${clubReadBooks.length === 1 ? "livro" : "livros"}</span>
              </div>
              <div class="personal-shelf-grid">${clubReadBooks.map(renderClubReadShelfCard).join("")}</div>
            </div>
          `
          : ""
      }
      ${
        recFinishedBooks.length
          ? `
            <div class="shelf-subgroup">
              <div class="shelf-subgroup-header">
                <span class="reading-origin-badge is-rec">Recomendações</span>
                <span class="shelf-subgroup-count">${recFinishedBooks.length} ${recFinishedBooks.length === 1 ? "livro" : "livros"}</span>
              </div>
              <div class="personal-shelf-grid">${recFinishedBooks.map((ub) => renderUserShelfCard(ub, "Recomendação", "is-rec")).join("")}</div>
            </div>
          `
          : ""
      }
      ${
        manualFinishedBooks.length
          ? `
            <div class="shelf-subgroup">
              <div class="shelf-subgroup-header">
                <span class="reading-origin-badge is-personal">Leitura Pessoal</span>
                <span class="shelf-subgroup-count">${manualFinishedBooks.length} ${manualFinishedBooks.length === 1 ? "livro" : "livros"}</span>
              </div>
              <div class="personal-shelf-grid">${manualFinishedBooks.map((ub) => renderUserShelfCard(ub, "Leitura Pessoal", "is-personal")).join("")}</div>
            </div>
          `
          : ""
      }
    `
    : `<div class="empty-state" style="margin-bottom:2rem;">${
        isOwnProfile
          ? "Sua estante ainda está vazia. Participe de leituras no Clube 2027, comece uma recomendação ou clique em <strong>+ Adicionar leitura feita</strong>."
          : `${escapeHtml(profile.display_name)} ainda não possui livros registrados na estante.`
      }</div>`;

  const totalInProgressCount = clubReadingBooks.length + readingBooks.length;

  app.innerHTML = `
    <div class="back-row">
      <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" id="btnBackFromProfile">← Voltar à estante do clube</button>
        <button type="button" class="btn btn-outline btn-sm" id="btnCopyProfileLink" title="Copiar link direto deste perfil">🔗 Copiar link</button>
      </div>
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
        ${(() => {
          const claimable = isOwnProfile ? getUserClaimableMissionsCount(profile.id) : 0;
          return `
            <button type="button" class="btn btn-outline btn-sm profile-missions-btn" id="btnOpenMissionsDrawer">🎯 Missões${claimable > 0 ? `<span class="missions-badge-dot">${claimable}</span>` : ""}</button>
            <button type="button" class="btn btn-outline btn-sm profile-missions-btn" id="btnOpenGoalsDrawer">📈 Metas</button>
          `;
        })()}
        ${
          isOwnProfile
            ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddUserBook">+ Adicionar leitura feita</button>`
            : ""
        }
      </div>
    </div>

    <div class="profile-top-grid">
    <section class="profile-card">
      <div class="profile-id">
        <div class="avatar lg">${escapeHtml(getInitials(profile.display_name))}</div>
        <div style="min-width:0; flex:1;">
          <h1 style="display:flex; align-items:center; flex-wrap:wrap; gap:0.25rem;">${escapeHtml(profile.display_name)}${renderInlinePrimaryCoin(profile.id, true)} ${isModerator(profile) ? `<span class="mod-tag">Moderador</span>` : ""}</h1>
          <p class="profile-bio-text">
            ${profile.bio ? escapeHtml(profile.bio) : escapeHtml(defaultBioText)}
          </p>
          ${profilePills.length ? `<div class="profile-meta-pills">${profilePills.join("")}</div>` : ""}
        </div>
      </div>

      <div class="profile-stats-grid">
        <div class="profile-stat-card">
          <div class="stat-label">Livros lidos</div>
          <div class="stat-value">${unifiedReadBooks.length}</div>
          <div class="profile-stat-sub">${booksThisYear} em ${currentYear}</div>
        </div>
        <div class="profile-stat-card">
          <div class="stat-label">Páginas lidas</div>
          <div class="stat-value">${totalPersonalPages.toLocaleString("pt-BR")}</div>
          <div class="profile-stat-sub">${avgPagesPerBook ? `~${avgPagesPerBook.toLocaleString("pt-BR")} pág./livro` : "sem páginas"}</div>
        </div>
        <div class="profile-stat-card">
          <div class="stat-label">Sequência da meta</div>
          <div class="stat-value">🔥 ${goalStreak}d</div>
          <div class="profile-stat-sub">${completedDaysThisMonth} ${completedDaysThisMonth === 1 ? "dia" : "dias"} no mês</div>
        </div>
        <div class="profile-stat-card">
          <div class="stat-label">Gênero mais lido</div>
          <div class="stat-value is-text">${topGenreEntry ? escapeHtml(topGenreEntry[0]) : "—"}</div>
          <div class="profile-stat-sub">${topGenreEntry ? `${topGenreEntry[1]} ${topGenreEntry[1] === 1 ? "livro" : "livros"}` : "sem registros"}</div>
        </div>
        <div class="profile-stat-card">
          <div class="stat-label">Ritmo (${currentYear})</div>
          <div class="stat-value is-compact">${pagesPerMonth.toLocaleString("pt-BR")} <span class="profile-stat-unit">pág/mês</span></div>
          <div class="profile-stat-sub">${booksPerMonth} liv/mês</div>
        </div>
        <div class="profile-stat-card">
          <div class="stat-label">Clube</div>
          <div class="stat-value">${userRatings.length} <span class="profile-stat-unit">${userRatings.length === 1 ? "nota" : "notas"}</span></div>
          <div class="profile-stat-sub">${userReviewsCount} ${userReviewsCount === 1 ? "resenha" : "resenhas"}</div>
        </div>
      </div>

      ${(() => {
        const earnedCoins = getUserEarnedCoins(profile.id);
        const featuredCoins = getUserFeaturedCoins(profile.id);
        return `
          <div class="profile-coins-inline" id="btnOpenCoinsModal" role="button" tabindex="0" aria-label="Abrir todos os colecionáveis">
            <div class="profile-coins-header">
              <div class="profile-coins-title-wrap">
                <h2 class="profile-coins-title">Colecionáveis</h2>
                <span class="profile-coins-count">${earnedCoins.length} ${earnedCoins.length === 1 ? "item" : "itens"}</span>
              </div>
              <div style="display:flex; align-items:center; gap:0.55rem;">
                ${
                  isOwnProfile && earnedCoins.length
                    ? `<button type="button" class="btn btn-outline btn-sm" id="btnEditCoinsShowcase">Editar destaques</button>`
                    : ""
                }
                <span class="profile-coins-cta">Ver todos →</span>
              </div>
            </div>
            ${
              featuredCoins.length
                ? `
                  <div class="coins-showcase-row">
                    ${featuredCoins
                      .map(
                        (cb, idx) => `
                          <div class="coin-showcase-item ${idx === 0 ? "is-primary" : ""}" title="${escapeHtml(getCoinTooltipPlain(cb))}">
                            ${renderCoinVisual(cb)}
                            ${getCoinTooltipHtml(cb)}
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                `
                : `<p style="font-size:0.84rem; color:var(--ink-muted); margin:0;">${
                    isOwnProfile
                      ? "Nenhum colecionável conquistado ainda. Clique em Participar no livro em destaque do Clube 2027!"
                      : `${escapeHtml(profile.display_name)} ainda não conquistou colecionáveis no clube.`
                  }</p>`
            }
          </div>
        `;
      })()}
    </section>
    ${renderProfileGoalsCalendar(profile, isOwnProfile)}
    </div>

    ${
      totalInProgressCount || isOwnProfile
        ? `
          <section style="margin-bottom:1.75rem;">
            <div class="section-header-row">
              <div>
                <h2 class="panel-title">📖 Leitura em andamento</h2>
                <p style="font-size:0.86rem; color:var(--ink-muted);">Livros que ${isOwnProfile ? "você está lendo agora" : escapeHtml(profile.display_name) + " está lendo agora"} — ao finalizar, eles vão para a Estante.</p>
              </div>
              ${isOwnProfile ? `<button type="button" class="btn btn-outline btn-sm" id="btnAddReadingBook">+ Adicionar leitura em andamento</button>` : ""}
            </div>
            ${
              totalInProgressCount
                ? `
                  <div class="reading-now-grid">
                    ${clubReadingBooks
                      .map((book) => `
                        <article class="reading-now-card">
                          <div class="reading-now-cover" style="${coverStyle(book)}" data-go-book="${escapeHtml(book.id)}" title="Abrir livro no Clube 2027"></div>
                          <div class="reading-now-body">
                            <div class="reading-now-badges-col">
                              <span class="reading-origin-badge is-club">Clube 2027</span>
                              <span class="reading-now-badge">Em andamento</span>
                            </div>
                            <div class="personal-book-title clickable" data-go-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</div>
                            <div class="personal-book-meta">${formatBookMeta(book)}</div>
                            ${book.synopsis ? `<div class="reading-now-notes">${escapeHtml(book.synopsis)}</div>` : ""}
                            <div class="reading-now-actions">
                              <button type="button" class="btn btn-outline btn-sm" data-go-book="${escapeHtml(book.id)}">Ver no Clube 2027 →</button>
                            </div>
                          </div>
                        </article>
                      `)
                      .join("")}
                    ${readingBooks
                      .map((ub) => {
                        const isConfirming = state.confirmDeleteUserBookId === ub.id;
                        const isRec = ub.source === "recommendation";
                        const originLabel = isRec ? "Recomendação" : "Leitura Pessoal";
                        const originClass = isRec ? "is-rec" : "is-personal";
                        return `
                          <article class="reading-now-card">
                            <div class="reading-now-cover" style="${coverStyle(ub)}" data-open-ub-detail="${escapeHtml(ub.id)}" title="Ver detalhes"></div>
                            <div class="reading-now-body">
                              <div class="reading-now-badges-col">
                                <span class="reading-origin-badge ${originClass}">${originLabel}</span>
                                <span class="reading-now-badge">Em andamento</span>
                              </div>
                              <div class="personal-book-title clickable" data-open-ub-detail="${escapeHtml(ub.id)}">${escapeHtml(ub.title)}</div>
                              <div class="personal-book-meta">${formatBookMeta(ub)}</div>
                              ${ub.notes ? `<div class="reading-now-notes">${escapeHtml(ub.notes)}</div>` : ""}
                              ${
                                isOwnProfile
                                  ? `
                                    <div class="reading-now-actions">
                                      ${
                                        isConfirming
                                          ? `
                                            <button type="button" class="btn btn-danger btn-sm" data-confirm-del-ub="${escapeHtml(ub.id)}">Confirmar exclusão</button>
                                            <button type="button" class="btn btn-outline btn-sm" data-cancel-del-ub>Cancelar</button>
                                          `
                                          : `
                                            <button type="button" class="btn btn-primary btn-sm" data-finish-ub="${escapeHtml(ub.id)}">✓ Mover para estante</button>
                                            <button type="button" class="btn btn-outline btn-sm" data-edit-ub="${escapeHtml(ub.id)}">Editar</button>
                                            <button type="button" class="btn btn-ghost btn-sm" data-ask-del-ub="${escapeHtml(ub.id)}">Excluir</button>
                                          `
                                      }
                                    </div>
                                  `
                                  : ""
                              }
                            </div>
                          </article>
                        `;
                      })
                      .join("")}
                  </div>
                `
                : `<div class="reading-now-empty">Nenhuma leitura em andamento. Participe de um livro do Clube 2027, comece uma recomendação ou clique em <strong>+ Adicionar leitura em andamento</strong>.</div>`
            }
          </section>
        `
        : ""
    }

    <section style="margin-bottom:2rem;">
      <div class="section-header-row">
        <div>
          <h2 class="panel-title">Estante de ${escapeHtml(profile.display_name)}</h2>
          <p style="font-size:0.86rem; color:var(--ink-muted);">Livros concluídos separados por Clube 2027, Recomendações e Leitura Pessoal.</p>
        </div>
        ${isOwnProfile ? `<button type="button" class="btn btn-primary btn-sm" id="btnAddUserBookInline">+ Adicionar leitura feita</button>` : ""}
      </div>
      ${shelfSectionsHtml}
    </section>

    <section>
      <h2 class="panel-title" style="margin-bottom:0.85rem;">Avaliações e resenhas no clube</h2>
      <div class="profile-review-list">${entriesHtml}</div>
    </section>
  `;

  document.getElementById("btnBackFromProfile").addEventListener("click", () => {
    state.view = "catalog";
    render();
  });

  const copyProfileLinkBtn = document.getElementById("btnCopyProfileLink");
  if (copyProfileLinkBtn) {
    copyProfileLinkBtn.addEventListener("click", () => {
      copyShareLink(buildShareUrl({ perfil: profile.id }), "Link direto do perfil copiado!");
    });
  }

  const openMissionsBtn = document.getElementById("btnOpenMissionsDrawer");
  if (openMissionsBtn) openMissionsBtn.addEventListener("click", () => openMissionsDrawer(profile.id));

  const editProfBtn = document.getElementById("btnEditProfile");
  if (editProfBtn) editProfBtn.addEventListener("click", openEditProfileModal);

  const coinsCardBtn = document.getElementById("btnOpenCoinsModal");
  if (coinsCardBtn) {
    coinsCardBtn.addEventListener("click", () => openCoinsModal(profile.id, false));
    coinsCardBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openCoinsModal(profile.id, false);
      }
    });
  }

  const editCoinsBtn = document.getElementById("btnEditCoinsShowcase");
  if (editCoinsBtn) {
    editCoinsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCoinsModal(profile.id, true);
    });
  }

  const addUbBtn = document.getElementById("btnAddUserBook");
  if (addUbBtn) addUbBtn.addEventListener("click", () => openUserBookModal(null));

  const addUbInlineBtn = document.getElementById("btnAddUserBookInline");
  if (addUbInlineBtn) addUbInlineBtn.addEventListener("click", () => openUserBookModal(null, "finished"));

  const addReadingBtn = document.getElementById("btnAddReadingBook");
  if (addReadingBtn) addReadingBtn.addEventListener("click", () => openUserBookModal(null, "reading"));

  app.querySelectorAll("[data-finish-ub]").forEach((btn) => {
    btn.addEventListener("click", () => handleFinishUserBook(btn.dataset.finishUb));
  });

  app.querySelectorAll("[data-recommend-ub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = personalBooks.find((b) => b.id === btn.dataset.recommendUb);
      if (found) handleRecommendFromProfile(found, btn);
    });
  });

  app.querySelectorAll("[data-edit-ub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = allUserBooks.find((b) => b.id === btn.dataset.editUb);
      if (found) openUserBookModal(found);
    });
  });

  app.querySelectorAll("[data-ask-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteCommentId = btn.dataset.askDelComment;
      renderProfile();
    });
  });

  app.querySelectorAll("[data-cancel-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteCommentId = null;
      renderProfile();
    });
  });

  app.querySelectorAll("[data-confirm-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteComment(btn.dataset.confirmDelComment));
  });

  app.querySelectorAll("[data-ask-del-ub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteUserBookId = btn.dataset.askDelUb;
      render();
    });
  });

  app.querySelectorAll("[data-cancel-del-ub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteUserBookId = null;
      render();
    });
  });

  app.querySelectorAll("[data-confirm-del-ub]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteUserBook(btn.dataset.confirmDelUb));
  });

  app.querySelectorAll("[data-open-ub-detail]").forEach((el) => {
    el.addEventListener("click", () => {
      const found = state.data.userBooks.find((u) => u.id === el.dataset.openUbDetail);
      if (found) openUserBookDetailModal(found, profile);
    });
  });

  app.querySelectorAll("[data-go-book]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = "book";
      state.activeBookId = btn.dataset.goBook;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const openGoalsBtn = document.getElementById("btnOpenGoalsDrawer");
  if (openGoalsBtn) openGoalsBtn.addEventListener("click", () => openGoalsDrawer(profile.id));

  attachProfileGoalsCalendarHandlers(app, profile);
  attachCommentDisplayHandlers(app);
}
