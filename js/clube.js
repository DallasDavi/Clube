/* Abas Clube 2027 e Recomendações, comunicados e página de detalhes do livro */

function isAnnouncementActive(ann) {
  if (!ann || ann.is_active === false || !ann.expires_at) return false;
  return new Date(ann.expires_at).getTime() > Date.now();
}

function getActiveAnnouncements() {
  return (state.data.announcements || []).filter(isAnnouncementActive);
}

function hasUserClaimedAnnouncement(annId, userId) {
  if (!annId || !userId) return false;
  return (state.data.announcementClaims || []).some(
    (c) => c.announcement_id === annId && c.user_id === userId
  );
}

function getAnnouncementClaimsCount(annId) {
  return (state.data.announcementClaims || []).filter((c) => c.announcement_id === annId).length;
}

function isUserParticipating(bookId, userId) {
  if (!bookId || !userId) return false;
  return (state.data.participations || []).some((p) => p.book_id === bookId && p.user_id === userId);
}

function getBookParticipantsCount(bookId) {
  return (state.data.participations || []).filter((p) => p.book_id === bookId).length;
}

async function handleSaveBook(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!isModerator(user)) {
    showToast("Apenas o moderador pode gerenciar livros.");
    return;
  }

  const editId = document.getElementById("bookEditId").value;
  const payload = {
    title: document.getElementById("bookTitle").value.trim(),
    author: document.getElementById("bookAuthor").value.trim(),
    publisher: document.getElementById("bookPublisher").value.trim(),
    pages: Number(document.getElementById("bookPages").value) || null,
    genre: document.getElementById("bookGenre").value.trim(),
    cover_url: document.getElementById("bookCoverUrl").value.trim(),
    coin_name: document.getElementById("bookCoinName").value.trim(),
    coin_image_url: document.getElementById("bookCoinImageUrl").value.trim(),
    synopsis: document.getElementById("bookSynopsis").value.trim(),
    is_locked: document.getElementById("bookIsLocked").checked,
    is_featured: document.getElementById("bookIsFeatured").checked,
    is_read: document.getElementById("bookIsFeatured").checked ? false : document.getElementById("bookIsRead").checked
  };

  if (!payload.title || !payload.author || !payload.synopsis) return;
  if (!isValidCoinPng(payload.coin_image_url)) {
    showToast("A imagem do colecionável precisa ser um arquivo .png (ex.: moedas/item.png).");
    return;
  }

  if (USE_SUPABASE) {
    if (!state.supabase) {
      showToast("Conexão com o Supabase não inicializada. Recarregue a página.");
      return;
    }
    const submitBtn = document.getElementById("bookSubmitBtn");
    const prevText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Publicando...";
    try {
      if (payload.is_featured) {
        await state.supabase
          .from("books")
          .update({ is_featured: false })
          .eq("section", "club")
          .eq("is_featured", true);
      }
      const query = editId
        ? state.supabase.from("books").update(payload).eq("id", editId)
        : state.supabase.from("books").insert([{ ...payload, section: "club", created_by: user.id }]);
      const { error } = await query;
      if (error) {
        showToast("Erro ao salvar livro: " + error.message);
        return;
      }
      await fetchSupabaseData();
    } catch (err) {
      console.error("Erro ao salvar livro:", err);
      showToast("Erro ao salvar livro: " + (err && err.message ? err.message : err));
      return;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText;
    }
  } else {
    if (payload.is_featured) {
      state.data.books.forEach((b) => {
        if ((b.section || "club") === "club") b.is_featured = false;
      });
    }
    if (editId) {
      const idx = state.data.books.findIndex((b) => b.id === editId);
      if (idx !== -1) state.data.books[idx] = { ...state.data.books[idx], ...payload };
    } else {
      const newBook = {
        id: "b_" + Date.now(),
        section: "club",
        created_by: user.id,
        ...payload,
        gradient: COVER_GRADIENTS[state.data.books.length % COVER_GRADIENTS.length],
        created_at: new Date().toISOString()
      };
      state.data.books.unshift(newBook);
      state.view = "book";
      state.activeBookId = newBook.id;
    }
    saveDemoState();
  }

  closeModal("bookModal");
  document.getElementById("bookForm").reset();
  document.getElementById("bookEditId").value = "";
  showToast(editId ? "Livro atualizado!" : "Livro publicado para discussão!");
  render();
}

function canManageBook(book, user) {
  if (!user || !book) return false;
  if (isModerator(user)) return true;
  return (book.section === "recommendations") && book.created_by === user.id;
}

async function handleSaveRecBook(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    return;
  }

  const editId = document.getElementById("recBookEditId").value;
  const scoreRaw = document.getElementById("recBookScore").value;
  const scoreVal = scoreRaw === "" ? null : Number(scoreRaw);
  const notesText = document.getElementById("recBookNotes").value.trim();

  const payload = {
    title: document.getElementById("recBookTitle").value.trim(),
    author: document.getElementById("recBookAuthor").value.trim(),
    publisher: document.getElementById("recBookPublisher").value.trim(),
    pages: Number(document.getElementById("recBookPages").value) || null,
    genre: document.getElementById("recBookGenre").value.trim() || "Recomendação",
    cover_url: document.getElementById("recBookCoverUrl").value.trim(),
    synopsis: notesText || "Recomendação de leitura compartilhada pela comunidade."
  };

  if (!payload.title || !payload.author) return;

  let targetBookId = editId || null;

  if (USE_SUPABASE) {
    if (!state.supabase) {
      showToast("Conexão com o Supabase não inicializada. Recarregue a página.");
      return;
    }
    const btn = document.getElementById("recBookSubmitBtn");
    const prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Publicando...";
    try {
      if (editId) {
        const { error } = await state.supabase
          .from("books")
          .update(payload)
          .eq("id", editId);
        if (error) {
          showToast("Erro ao atualizar recomendação: " + error.message);
          return;
        }
      } else {
        const { data, error } = await state.supabase
          .from("books")
          .insert([{ ...payload, section: "recommendations", created_by: user.id }])
          .select("id")
          .single();
        if (error) {
          showToast("Erro ao publicar recomendação: " + error.message);
          return;
        }
        targetBookId = data && data.id ? data.id : null;
      }

      if (targetBookId && scoreVal !== null) {
        await state.supabase
          .from("ratings")
          .upsert(
            [{ book_id: targetBookId, user_id: user.id, score: scoreVal, updated_at: new Date().toISOString() }],
            { onConflict: "book_id,user_id" }
          );
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao salvar recomendação: " + (err && err.message ? err.message : err));
      return;
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  } else {
    if (editId) {
      const idx = state.data.books.findIndex((b) => b.id === editId);
      if (idx !== -1) state.data.books[idx] = { ...state.data.books[idx], ...payload };
    } else {
      targetBookId = "b_" + Date.now();
      state.data.books.unshift({
        id: targetBookId,
        section: "recommendations",
        created_by: user.id,
        ...payload,
        gradient: COVER_GRADIENTS[state.data.books.length % COVER_GRADIENTS.length],
        created_at: new Date().toISOString()
      });
    }
    if (targetBookId && scoreVal !== null) {
      const existing = state.data.ratings.find((r) => r.book_id === targetBookId && r.user_id === user.id);
      if (existing) existing.score = scoreVal;
      else state.data.ratings.push({ book_id: targetBookId, user_id: user.id, score: scoreVal });
    }
    saveDemoState();
  }

  closeModal("recBookModal");
  document.getElementById("recBookForm").reset();
  document.getElementById("recBookEditId").value = "";
  state.activeTab = "recommendations";
  if (!editId && targetBookId) {
    state.view = "book";
    state.activeBookId = targetBookId;
  }
  showToast(editId ? "Recomendação atualizada!" : "Recomendação publicada!");
  render();
}

async function handleDeleteBook(bookId) {
  const user = getCurrentUser();
  const book = state.data.books.find((b) => b.id === bookId);
  if (!canManageBook(book, user)) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase.from("books").delete().eq("id", bookId);
    if (error) {
      showToast("Erro ao remover livro: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.books = state.data.books.filter((b) => b.id !== bookId);
    state.data.ratings = state.data.ratings.filter((r) => r.book_id !== bookId);
    state.data.comments = state.data.comments.filter((c) => c.book_id !== bookId);
    saveDemoState();
  }

  state.confirmDeleteBookId = null;
  state.view = "catalog";
  state.activeBookId = null;
  showToast("Livro removido do clube.");
  render();
}

async function handleToggleLock(bookId) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  const book = state.data.books.find((b) => b.id === bookId);
  if (!book) return;
  const nextLocked = !Boolean(book.is_locked);

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("books")
      .update({ is_locked: nextLocked })
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao alterar bloqueio: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    book.is_locked = nextLocked;
    saveDemoState();
  }

  showToast(nextLocked ? "Livro bloqueado para avaliações e comentários." : "Livro desbloqueado! Discussão liberada.");
  render();
}

async function handleToggleFeatured(bookId) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  const book = state.data.books.find((b) => b.id === bookId);
  if (!book) return;
  const nextFeatured = !Boolean(book.is_featured);

  if (USE_SUPABASE) {
    if (nextFeatured) {
      const { error: clearErr } = await state.supabase
        .from("books")
        .update({ is_featured: false })
        .eq("section", "club")
        .eq("is_featured", true);
      if (clearErr) {
        showToast("Erro ao atualizar destaque: " + clearErr.message);
        return;
      }
    }
    const updateFields = nextFeatured ? { is_featured: true, is_read: false } : { is_featured: false };
    const { error } = await state.supabase
      .from("books")
      .update(updateFields)
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao atualizar destaque: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    if (nextFeatured) {
      state.data.books.forEach((b) => {
        if ((b.section || "club") === "club") b.is_featured = false;
      });
      book.is_read = false;
    }
    book.is_featured = nextFeatured;
    saveDemoState();
  }

  showToast(nextFeatured ? "Livro colocado em destaque no topo do Clube 2027!" : "Destaque removido.");
  render();
}

async function handleToggleRead(bookId) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  const book = state.data.books.find((b) => b.id === bookId);
  if (!book) return;
  const nextRead = !Boolean(book.is_read);
  const updateFields = nextRead ? { is_read: true, is_featured: false } : { is_read: false };

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("books")
      .update(updateFields)
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao atualizar status de leitura: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    book.is_read = nextRead;
    if (nextRead) book.is_featured = false;
    saveDemoState();
  }

  showToast(nextRead ? "Livro movido para a seção Lidos!" : "Livro movido para a seção Próximos.");
  render();
}

async function handleToggleParticipation(bookId) {
  const user = getCurrentUser();
  if (!user) {
    showToast("Entre na sua conta para participar desta leitura.");
    openModal("loginModal");
    return;
  }
  const book = state.data.books.find((b) => b.id === bookId);
  if (!book || (book.section || "club") !== "club" || !book.is_featured) {
    showToast("As participações só ficam abertas enquanto o livro está em Destaque.");
    return;
  }

  const participating = isUserParticipating(bookId, user.id);
  if (USE_SUPABASE) {
    if (participating) {
      const { error } = await state.supabase
        .from("book_participations")
        .delete()
        .eq("book_id", bookId)
        .eq("user_id", user.id);
      if (error) {
        showToast("Erro ao sair da leitura: " + error.message);
        return;
      }
    } else {
      const { error } = await state.supabase
        .from("book_participations")
        .insert([{ book_id: bookId, user_id: user.id }]);
      if (error) {
        showToast("Erro ao confirmar participação: " + error.message);
        return;
      }
    }
    await fetchSupabaseData();
  } else {
    if (!Array.isArray(state.data.participations)) state.data.participations = [];
    if (participating) {
      state.data.participations = state.data.participations.filter(
        (p) => !(p.book_id === bookId && p.user_id === user.id)
      );
    } else {
      state.data.participations.push({
        book_id: bookId,
        user_id: user.id,
        created_at: new Date().toISOString()
      });
    }
    saveDemoState();
  }

  showToast(
    participating
      ? "Participação removida — livro retirado de Leitura em andamento."
      : "🎉 Participação confirmada! O livro já está em Leitura em andamento no seu perfil."
  );
  render();
}

async function handleLeaveParticipation(bookId) {
  const user = getCurrentUser();
  if (!user || !bookId) return;
  const participating = isUserParticipating(bookId, user.id);
  if (!participating) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("book_participations")
      .delete()
      .eq("book_id", bookId)
      .eq("user_id", user.id);
    if (error) {
      showToast("Erro ao sair da leitura: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.participations = (state.data.participations || []).filter(
      (p) => !(p.book_id === bookId && p.user_id === user.id)
    );
    saveDemoState();
  }

  showToast("Tudo bem, fica para outra hora! Participação removida e livro retirado do seu perfil.");
  render();
}

function getUserRecBookMatch(recBook, userId) {
  if (!recBook || !userId) return null;
  const t = (recBook.title || "").trim().toLowerCase();
  const a = (recBook.author || "").trim().toLowerCase();
  return (state.data.userBooks || []).find(
    (ub) =>
      String(ub.user_id) === String(userId) &&
      (ub.title || "").trim().toLowerCase() === t &&
      (ub.author || "").trim().toLowerCase() === a
  ) || null;
}

async function handleStartRecReading(recBookId, btnEl) {
  const user = getCurrentUser();
  if (!user) {
    showToast("Entre na sua conta para começar esta leitura.");
    openModal("loginModal");
    return;
  }
  const book = state.data.books.find((b) => String(b.id) === String(recBookId));
  if (!book) return;

  const existing = getUserRecBookMatch(book, user.id);
  if (existing) {
    showToast(existing.status === "reading" ? "Este livro já está em Leitura em andamento no seu perfil." : "Este livro já está na sua Estante!");
    return;
  }

  const payload = {
    user_id: user.id,
    title: book.title || "",
    author: book.author || "",
    publisher: book.publisher || "",
    pages: Number(book.pages) || null,
    genre: book.genre || "",
    cover_url: book.cover_url || "",
    score: null,
    notes: "",
    status: "reading",
    source: "recommendation"
  };

  if (USE_SUPABASE) {
    const prevText = btnEl ? btnEl.textContent : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "Adicionando...";
    }
    try {
      let { error } = await state.supabase.from("user_books").insert([payload]);
      if (error && /source|column/i.test(error.message || "")) {
        const fallbackPayload = { ...payload };
        delete fallbackPayload.source;
        const retry = await state.supabase.from("user_books").insert([fallbackPayload]);
        error = retry.error;
      }
      if (error) {
        showToast("Erro ao iniciar leitura: " + error.message);
        return;
      }
      await fetchSupabaseData();
    } catch (err) {
      showToast("Erro ao iniciar leitura: " + (err && err.message ? err.message : err));
      return;
    } finally {
      if (btnEl && document.body.contains(btnEl)) {
        btnEl.disabled = false;
        btnEl.textContent = prevText;
      }
    }
  } else {
    if (!Array.isArray(state.data.userBooks)) state.data.userBooks = [];
    state.data.userBooks.unshift({
      id: "ub_" + Date.now(),
      ...payload,
      gradient: book.gradient || COVER_GRADIENTS[0],
      created_at: new Date().toISOString()
    });
    saveDemoState();
  }

  showToast(`📖 "${book.title}" adicionado em Leitura em andamento no seu perfil!`);
  render();
}

function openCoinConfigModal(book) {
  if (!book) return;
  document.getElementById("coinConfigBookId").value = book.id;
  document.getElementById("coinConfigBookTitle").textContent = book.title;
  document.getElementById("coinConfigName").value = book.coin_name || "";
  document.getElementById("coinConfigImageUrl").value = book.coin_image_url || "";
  updateCoinConfigPreview();
  openModal("coinConfigModal");
}

function updateCoinConfigPreview() {
  const box = document.getElementById("coinConfigPreview");
  if (!box) return;
  const url = document.getElementById("coinConfigImageUrl").value.trim();
  const name = document.getElementById("coinConfigName").value.trim();
  box.innerHTML = renderCoinVisual({ coin_image_url: url, coin_name: name, title: "Moeda" });
}

async function handleSaveCoinConfig(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  const bookId = document.getElementById("coinConfigBookId").value;
  const coinName = document.getElementById("coinConfigName").value.trim();
  const coinImageUrl = document.getElementById("coinConfigImageUrl").value.trim();

  if (!isValidCoinPng(coinImageUrl)) {
    showToast("A imagem do colecionável precisa ser um arquivo .png (ex.: moedas/item.png).");
    return;
  }

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("books")
      .update({ coin_name: coinName, coin_image_url: coinImageUrl })
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao salvar colecionável: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const book = state.data.books.find((b) => b.id === bookId);
    if (book) {
      book.coin_name = coinName;
      book.coin_image_url = coinImageUrl;
    }
    saveDemoState();
  }

  closeModal("coinConfigModal");
  showToast("Colecionável do livro atualizado!");
  render();
}

/* ================= COMUNICADOS DO MODERADOR ================= */
function updateAnnouncementCoinPreview() {
  const box = document.getElementById("announcementCoinPreview");
  if (!box) return;
  const url = document.getElementById("announcementCoinImage").value.trim();
  const name = document.getElementById("announcementCoinName").value.trim();
  box.innerHTML = renderCoinVisual({ coin_image_url: url, coin_name: name, title: "Moeda" });
}

function openAnnouncementModal(ann = null) {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  document.getElementById("announcementEditId").value = ann ? ann.id : "";
  document.getElementById("announcementModalTitle").textContent = ann ? "Editar comunicado" : "Novo comunicado";
  document.getElementById("announcementSubmitBtn").textContent = ann ? "Salvar alterações" : "Publicar comunicado";
  document.getElementById("announcementTitleInput").value = ann ? ann.title || "" : "";
  document.getElementById("announcementBodyInput").value = ann ? ann.body || "" : "";

  const defaultEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const expDate = ann && ann.expires_at ? new Date(ann.expires_at) : defaultEnd;
  document.getElementById("announcementExpiresInput").value = toLocalDatetimeInputValue(expDate);

  const hasCoin = ann ? Boolean(ann.has_coin) : false;
  document.getElementById("announcementHasCoin").checked = hasCoin;
  document.getElementById("announcementCoinFields").style.display = hasCoin ? "block" : "none";
  document.getElementById("announcementCoinName").value = ann ? ann.coin_name || "" : "";
  document.getElementById("announcementCoinImage").value = ann ? ann.coin_image_url || "" : "";
  updateAnnouncementCoinPreview();
  openModal("announcementModal");
}

async function handleSaveAnnouncement(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!isModerator(user)) return;

  const editId = document.getElementById("announcementEditId").value;
  const title = document.getElementById("announcementTitleInput").value.trim();
  const body = document.getElementById("announcementBodyInput").value.trim();
  const expRaw = document.getElementById("announcementExpiresInput").value;
  const hasCoin = document.getElementById("announcementHasCoin").checked;
  const coinName = hasCoin ? document.getElementById("announcementCoinName").value.trim() : "";
  const coinImage = hasCoin ? document.getElementById("announcementCoinImage").value.trim() : "";

  if (!title || !body || !expRaw) {
    showToast("Preencha título, texto e prazo do comunicado.");
    return;
  }
  const expDate = new Date(expRaw);
  if (Number.isNaN(expDate.getTime())) {
    showToast("Data de validade inválida.");
    return;
  }
  if (hasCoin && !isValidCoinPng(coinImage)) {
    showToast("A imagem do colecionável precisa ser um arquivo .png (ex.: moedas/evento.png).");
    return;
  }

  const payload = {
    title,
    body,
    has_coin: hasCoin,
    coin_name: coinName,
    coin_image_url: coinImage,
    expires_at: expDate.toISOString(),
    is_active: true
  };

  if (USE_SUPABASE) {
    const query = editId
      ? state.supabase.from("announcements").update(payload).eq("id", editId)
      : state.supabase.from("announcements").insert([{ ...payload, created_by: user.id }]);
    const { error } = await query;
    if (error) {
      showToast("Erro ao salvar comunicado: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    if (!Array.isArray(state.data.announcements)) state.data.announcements = [];
    if (editId) {
      const idx = state.data.announcements.findIndex((a) => a.id === editId);
      if (idx !== -1) state.data.announcements[idx] = { ...state.data.announcements[idx], ...payload };
    } else {
      state.data.announcements.unshift({
        id: "ann_" + Date.now(),
        created_by: user.id,
        created_at: new Date().toISOString(),
        ...payload
      });
    }
    saveDemoState();
  }

  closeModal("announcementModal");
  showToast(editId ? "Comunicado atualizado!" : "Comunicado publicado no Clube 2027!");
  render();
}

async function handleEndAnnouncement(annId) {
  const user = getCurrentUser();
  if (!isModerator(user) || !annId) return;
  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("announcements")
      .update({ is_active: false })
      .eq("id", annId);
    if (error) {
      showToast("Erro ao encerrar comunicado: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const ann = (state.data.announcements || []).find((a) => a.id === annId);
    if (ann) ann.is_active = false;
    saveDemoState();
  }
  showToast("Comunicado encerrado e movido para o seu histórico.");
  render();
  if (document.getElementById("announcementHistoryModal").classList.contains("open")) {
    renderAnnouncementHistoryModal();
  }
}

async function handleDeleteAnnouncement(annId) {
  const user = getCurrentUser();
  if (!isModerator(user) || !annId) return;
  if (USE_SUPABASE) {
    const { error } = await state.supabase.from("announcements").delete().eq("id", annId);
    if (error) {
      showToast("Erro ao excluir comunicado: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.announcements = (state.data.announcements || []).filter((a) => a.id !== annId);
    state.data.announcementClaims = (state.data.announcementClaims || []).filter((c) => c.announcement_id !== annId);
    saveDemoState();
  }
  showToast("Comunicado excluído.");
  render();
  if (document.getElementById("announcementHistoryModal").classList.contains("open")) {
    renderAnnouncementHistoryModal();
  }
}

async function handleClaimAnnouncementCoin(annId) {
  const user = getCurrentUser();
  if (!user) {
    showToast("Entre na sua conta para resgatar este colecionável.");
    openModal("loginModal");
    return;
  }
  const ann = (state.data.announcements || []).find((a) => a.id === annId);
  if (!ann || !ann.has_coin || !isAnnouncementActive(ann)) {
    showToast("O prazo para resgatar o colecionável deste comunicado já encerrou.");
    render();
    return;
  }
  if (hasUserClaimedAnnouncement(annId, user.id)) {
    showToast("Você já resgatou este colecionável!");
    return;
  }

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("announcement_claims")
      .insert([{ announcement_id: annId, user_id: user.id }]);
    if (error) {
      showToast("Não foi possível resgatar o colecionável: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    if (!Array.isArray(state.data.announcementClaims)) state.data.announcementClaims = [];
    state.data.announcementClaims.push({
      announcement_id: annId,
      user_id: user.id,
      claimed_at: new Date().toISOString()
    });
    saveDemoState();
  }

  showToast("Colecionável resgatado! Ele já está disponível no seu perfil.");
  render();
}

function openAnnouncementHistoryModal() {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  renderAnnouncementHistoryModal();
  openModal("announcementHistoryModal");
}

function renderAnnouncementHistoryModal() {
  const box = document.getElementById("announcementHistoryContent");
  if (!box) return;
  const all = (state.data.announcements || []).slice().sort((a, b) =>
    new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );

  if (!all.length) {
    box.innerHTML = `<div class="empty-state">Nenhum comunicado criado ainda.</div>`;
    return;
  }

  box.innerHTML = `
    <div class="history-list">
      ${all
        .map((ann) => {
          const active = isAnnouncementActive(ann);
          const statusClass = active ? "active" : ann.is_active === false ? "ended" : "expired";
          const statusLabel = active ? "Ativo" : ann.is_active === false ? "Encerrado" : "Expirado";
          const claimsCount = getAnnouncementClaimsCount(ann.id);
          return `
            <div class="history-item">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.4rem;">
                <span class="history-status ${statusClass}">${statusLabel}</span>
                <span style="font-size:0.78rem; color:var(--ink-muted);">
                  Criado: ${formatDateTimeBR(ann.created_at)} · Expira: ${formatDateTimeBR(ann.expires_at)}
                </span>
              </div>
              <div style="font-family:var(--font-serif); font-size:1.05rem; font-weight:700; color:var(--ink); margin-bottom:0.25rem;">
                ${escapeHtml(ann.title)}
              </div>
              <p style="font-size:0.86rem; color:var(--ink-soft); white-space:pre-line; margin:0 0 0.6rem 0;">${escapeHtml(ann.body)}</p>
              ${
                ann.has_coin
                  ? `
                    <div style="display:flex; align-items:center; gap:0.5rem; font-size:0.82rem; color:var(--ink-soft); margin-bottom:0.65rem;">
                      <span style="width:24px; height:24px; display:inline-flex;">${renderCoinVisual(ann)}</span>
                      <span><strong>${escapeHtml(getCoinTitle(ann))}</strong> · ${claimsCount} ${claimsCount === 1 ? "resgate" : "resgates"}</span>
                    </div>
                  `
                  : ""
              }
              <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" data-hist-edit-ann="${escapeHtml(ann.id)}">Editar / Reativar</button>
                ${active ? `<button type="button" class="btn btn-ghost btn-sm" data-hist-end-ann="${escapeHtml(ann.id)}">Encerrar agora</button>` : ""}
                <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-hist-del-ann="${escapeHtml(ann.id)}">Excluir</button>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  box.querySelectorAll("[data-hist-edit-ann]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = all.find((a) => a.id === btn.dataset.histEditAnn);
      closeModal("announcementHistoryModal");
      if (found) openAnnouncementModal(found);
    });
  });

  box.querySelectorAll("[data-hist-end-ann]").forEach((btn) => {
    btn.addEventListener("click", () => handleEndAnnouncement(btn.dataset.histEndAnn));
  });

  box.querySelectorAll("[data-hist-del-ann]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteAnnouncement(btn.dataset.histDelAnn));
  });
}

function openStartDateModal(book) {
  if (!book) return;
  const effectiveStart = getEffectiveReadingStartDate(book);
  document.getElementById("startDateBookId").value = book.id;
  document.getElementById("startDateInput").value = effectiveStart ? String(effectiveStart).slice(0, 10) : "";
  openModal("startDateModal");
}

async function saveBookStartDate(bookId, isoDateOrNull) {
  const user = getCurrentUser();
  if (!isModerator(user) || !bookId) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("books")
      .update({ reading_start_date: isoDateOrNull })
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao salvar data de início: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const book = state.data.books.find((b) => b.id === bookId);
    if (book) book.reading_start_date = isoDateOrNull;
    saveDemoState();
  }

  closeModal("startDateModal");
  showToast(isoDateOrNull ? `Início da leitura definido para ${formatDateBR(isoDateOrNull)}.` : "Data de início removida.");
  render();
}

function openReadingStatusModal(book) {
  if (!book) return;
  document.getElementById("readingStatusBookId").value = book.id;
  document.getElementById("readingStatusInput").value = book.reading_status || "";
  openModal("readingStatusModal");
}

async function saveBookReadingStatus(bookId, statusText) {
  const user = getCurrentUser();
  if (!isModerator(user) || !bookId) return;
  const clean = (statusText || "").trim();

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("books")
      .update({ reading_status: clean })
      .eq("id", bookId);
    if (error) {
      showToast("Erro ao salvar status: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const book = state.data.books.find((b) => b.id === bookId);
    if (book) book.reading_status = clean;
    saveDemoState();
  }

  closeModal("readingStatusModal");
  showToast(clean ? "Status da leitura atualizado!" : "Status da leitura removido.");
  render();
}

async function handleDeleteComment(commentId) {
  const user = getCurrentUser();
  if (!isModerator(user) || !commentId) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("comments")
      .delete()
      .eq("id", commentId);
    if (error) {
      showToast("Erro ao excluir comentário: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.comments = state.data.comments.filter(
      (c) => c.id !== commentId && c.parent_id !== commentId
    );
    saveDemoState();
  }

  state.confirmDeleteCommentId = null;
  showToast("Comentário excluído.");
  render();
}

async function handleRateBook(bookId, score) {
  const book = state.data.books.find((b) => b.id === bookId);
  if (isBookLocked(book)) {
    showToast("Este livro está bloqueado pela moderação.");
    return;
  }
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    showToast("Entre com seu e-mail para avaliar este livro.");
    return;
  }

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("ratings")
      .upsert({ book_id: bookId, user_id: user.id, score }, { onConflict: "book_id,user_id" });
    if (error) {
      showToast("Erro ao salvar nota: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    const existing = state.data.ratings.find((r) => r.book_id === bookId && r.user_id === user.id);
    if (existing) {
      existing.score = score;
    } else {
      state.data.ratings.push({ book_id: bookId, user_id: user.id, score });
    }
    saveDemoState();
  }

  showToast(score === 11 ? "Nota máxima 11/11 registrada!" : `Sua nota ${score}/11 foi salva!`);
  render();
}

const COMMENT_REACTIONS = [
  { key: "love", emoji: "❤️", label: "Amei" },
  { key: "agree", emoji: "🤝", label: "Concordo" },
  { key: "disagree", emoji: "🤔", label: "Discordo" },
  { key: "convinced", emoji: "👀", label: "Me convenceu" },
  { key: "thoughtful", emoji: "💡", label: "Faz pensar" }
];

function renderCommentReactionsHtml(commentId) {
  const user = getCurrentUser();
  const all = (state.data.commentReactions || []).filter((r) => String(r.comment_id) === String(commentId));
  return `
    <div class="comment-reactions-bar" data-reactions-for="${escapeHtml(commentId)}">
      ${COMMENT_REACTIONS.map((rx) => {
        const matches = all.filter((r) => r.reaction === rx.key);
        const count = matches.length;
        const active = Boolean(user && matches.some((r) => String(r.user_id) === String(user.id)));
        const names = matches
          .map((r) => {
            const p = getProfile(r.user_id);
            return p ? p.display_name : "";
          })
          .filter(Boolean);
        const titleText = names.length ? `${rx.label}: ${names.join(", ")}` : rx.label;
        return `
          <button type="button" class="reaction-pill ${active ? "active" : ""}" data-react-comment="${escapeHtml(commentId)}" data-react-key="${rx.key}" title="${escapeHtml(titleText)}">
            <span class="reaction-pill-emoji">${rx.emoji}</span>
            <span>${rx.label}</span>
            ${count > 0 ? `<span class="reaction-pill-count">${count}</span>` : ""}
          </button>
        `;
      }).join("")}
    </div>
  `;
}

async function handleToggleCommentReaction(commentId, reactionKey) {
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    showToast("Entre com seu e-mail para reagir aos comentários.");
    return;
  }

  if (!Array.isArray(state.data.commentReactions)) state.data.commentReactions = [];
  const existing = state.data.commentReactions.find(
    (r) => String(r.comment_id) === String(commentId) && String(r.user_id) === String(user.id) && r.reaction === reactionKey
  );
  const oppositeKey = reactionKey === "agree" ? "disagree" : reactionKey === "disagree" ? "agree" : null;
  const oppositeExisting = oppositeKey
    ? state.data.commentReactions.find(
        (r) => String(r.comment_id) === String(commentId) && String(r.user_id) === String(user.id) && r.reaction === oppositeKey
      )
    : null;

  if (USE_SUPABASE) {
    if (existing) {
      const { error } = await state.supabase
        .from("comment_reactions")
        .delete()
        .eq("comment_id", commentId)
        .eq("user_id", user.id)
        .eq("reaction", reactionKey);
      if (error) {
        showToast("Erro ao remover reação: " + error.message);
        return;
      }
    } else {
      if (oppositeExisting) {
        await state.supabase
          .from("comment_reactions")
          .delete()
          .eq("comment_id", commentId)
          .eq("user_id", user.id)
          .eq("reaction", oppositeKey);
      }
      const { error } = await state.supabase
        .from("comment_reactions")
        .insert([{ comment_id: commentId, user_id: user.id, reaction: reactionKey }]);
      if (error) {
        if (/comment_reactions/i.test(error.message || "")) {
          showToast("Falta criar a tabela comment_reactions no Supabase.");
        } else {
          showToast("Erro ao registrar reação: " + error.message);
        }
        return;
      }
    }
    await fetchSupabaseData();
  } else {
    if (existing) {
      state.data.commentReactions = state.data.commentReactions.filter((r) => r !== existing);
    } else {
      if (oppositeExisting) {
        state.data.commentReactions = state.data.commentReactions.filter((r) => r !== oppositeExisting);
      }
      state.data.commentReactions.push({
        id: "rx_" + Date.now(),
        comment_id: commentId,
        user_id: user.id,
        reaction: reactionKey,
        created_at: new Date().toISOString()
      });
    }
    saveDemoState();
  }

  render({ skipUrlSync: true });
}

function renderCommentBodyHtml(comment, compact = false) {
  const bodyHtml = escapeHtml((comment && comment.body) || "");
  const cid = escapeHtml((comment && comment.id) || "");
  const compactCls = compact ? " compact" : "";
  if (comment && comment.has_spoiler) {
    return `
      <div class="comment-spoiler-box${compactCls}" data-spoiler-box="${cid}">
        <span class="spoiler-revealed-tag">⚠️ Contém spoilers</span>
        <div class="comment-body">${bodyHtml}</div>
        <div class="spoiler-overlay">
          <span class="spoiler-warning-label">⚠️ Contém spoilers</span>
          <button type="button" class="btn btn-outline btn-sm spoiler-reveal-btn" data-reveal-spoiler="${cid}">Ver mesmo assim</button>
        </div>
      </div>
    `;
  }
  return `
    <div class="comment-body-wrap${compactCls}">
      <div class="comment-body is-clamped" data-clamp-body="${cid}">${bodyHtml}</div>
      <button type="button" class="btn-read-more" data-toggle-expand="${cid}" hidden>Ler mais</button>
    </div>
  `;
}

function attachCommentDisplayHandlers(container) {
  if (!container) return;

  container.querySelectorAll("[data-reveal-spoiler]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const box = btn.closest("[data-spoiler-box]");
      if (box) box.classList.add("is-revealed");
    });
  });

  container.querySelectorAll("[data-clamp-body]").forEach((bodyEl) => {
    const cid = bodyEl.dataset.clampBody;
    const toggleBtn = container.querySelector(`[data-toggle-expand="${CSS.escape(cid)}"]`);
    if (!toggleBtn) return;

    const checkOverflow = () => {
      if (bodyEl.classList.contains("is-clamped")) {
        toggleBtn.hidden = bodyEl.scrollHeight <= bodyEl.clientHeight + 2;
      }
    };

    checkOverflow();
    requestAnimationFrame(checkOverflow);

    toggleBtn.addEventListener("click", () => {
      const expanded = !bodyEl.classList.toggle("is-clamped");
      toggleBtn.textContent = expanded ? "Ler menos" : "Ler mais";
    });
  });

  container.querySelectorAll("[data-spoiler-switch]").forEach((input) => {
    const label = input.closest(".spoiler-switch");
    const textEl = label ? label.querySelector("[data-spoiler-switch-text]") : null;
    const syncLabel = () => {
      if (label) label.classList.toggle("is-on", input.checked);
      if (textEl) textEl.textContent = input.checked ? "Com spoiler" : "Sem spoiler";
    };
    syncLabel();
    input.addEventListener("change", syncLabel);
  });

  container.querySelectorAll("[data-react-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      handleToggleCommentReaction(btn.dataset.reactComment, btn.dataset.reactKey);
    });
  });
}

async function handlePostComment(bookId, body, parentId = null, hasSpoiler = false) {
  const book = state.data.books.find((b) => b.id === bookId);
  if (isBookLocked(book)) {
    showToast("Este livro está bloqueado pela moderação.");
    return;
  }
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    showToast("Entre com seu e-mail para comentar.");
    return;
  }

  const clean = body.trim();
  if (!clean) return;
  const spoilerFlag = Boolean(hasSpoiler);

  if (USE_SUPABASE) {
    let { error } = await state.supabase
      .from("comments")
      .insert([{ book_id: bookId, user_id: user.id, parent_id: parentId, body: clean, has_spoiler: spoilerFlag }]);
    if (error && !spoilerFlag && /has_spoiler/i.test(error.message || "")) {
      const retry = await state.supabase
        .from("comments")
        .insert([{ book_id: bookId, user_id: user.id, parent_id: parentId, body: clean }]);
      error = retry.error;
    }
    if (error) {
      if (/has_spoiler/i.test(error.message || "")) {
        showToast("Falta criar a coluna has_spoiler na tabela comments do Supabase.");
      } else {
        showToast("Erro ao publicar comentário: " + error.message);
      }
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.comments.push({
      id: "c_" + Date.now(),
      book_id: bookId,
      user_id: user.id,
      parent_id: parentId,
      body: clean,
      has_spoiler: spoilerFlag,
      created_at: new Date().toISOString()
    });
    saveDemoState();
  }

  state.replyingToId = null;
  state.replyingRootId = null;
  state.replyingToName = "";
  showToast(parentId ? "Resposta publicada!" : "Resenha publicada nos comentários!");
  render();
}

function openAddBookModal(book = null) {
  document.getElementById("bookModalTitle").textContent = book
    ? "Editar livro"
    : "Adicionar livro para discussão";
  document.getElementById("bookSubmitBtn").textContent = book ? "Salvar alterações" : "Publicar livro";
  document.getElementById("bookEditId").value = book ? book.id : "";
  document.getElementById("bookTitle").value = book ? book.title : "";
  document.getElementById("bookAuthor").value = book ? book.author : "";
  document.getElementById("bookPublisher").value = book && book.publisher ? book.publisher : "";
  document.getElementById("bookPages").value = book && book.pages ? book.pages : "";
  populateGenreSelect("bookGenre", book ? book.genre : "", false);
  document.getElementById("bookCoverUrl").value = book ? book.cover_url || "" : "";
  document.getElementById("bookCoinName").value = book ? book.coin_name || "" : "";
  document.getElementById("bookCoinImageUrl").value = book ? book.coin_image_url || "" : "";
  document.getElementById("bookSynopsis").value = book ? book.synopsis : "";
  document.getElementById("bookIsLocked").checked = book ? Boolean(book.is_locked) : true;
  document.getElementById("bookIsFeatured").checked = book ? Boolean(book.is_featured) : false;
  document.getElementById("bookIsRead").checked = book ? Boolean(book.is_read) : false;
  openModal("bookModal");
}

function openRecBookModal(book = null) {
  const user = getCurrentUser();
  if (!user) {
    openModal("loginModal");
    showToast("Entre na sua conta para recomendar um livro.");
    return;
  }
  document.getElementById("recBookModalTitle").textContent = book
    ? "Editar recomendação"
    : "Recomendar um livro";
  document.getElementById("recBookSubmitBtn").textContent = book
    ? "Salvar alterações"
    : "Publicar recomendação";
  document.getElementById("recBookEditId").value = book ? book.id : "";
  document.getElementById("recBookTitle").value = book ? book.title || "" : "";
  document.getElementById("recBookAuthor").value = book ? book.author || "" : "";
  document.getElementById("recBookPublisher").value = book ? book.publisher || "" : "";
  document.getElementById("recBookPages").value = book && book.pages ? book.pages : "";
  populateGenreSelect("recBookGenre", book ? book.genre || "" : "", true, "Selecione um gênero...");
  const myScore = book ? getUserRating(book.id, user.id) : null;
  document.getElementById("recBookScore").value =
    myScore !== null && myScore !== undefined ? String(myScore) : "";
  document.getElementById("recBookCoverUrl").value = book ? book.cover_url || "" : "";
  document.getElementById("recBookNotes").value = book ? book.synopsis || "" : "";
  openModal("recBookModal");
}

function renderCatalog() {
  if (state.activeTab === "schedule") {
    renderSchedule();
    return;
  }
  const app = document.getElementById("app");
  const user = getCurrentUser();
  const mod = isModerator(user);

  const isRecsTab = state.activeTab === "recommendations";
  const query = state.search.trim().toLowerCase();
  let books = state.data.books.filter((b) => {
    const sec = b.section || "club";
    if (isRecsTab ? sec !== "recommendations" : sec !== "club") return false;
    if (!query) return true;
    return (
      b.title.toLowerCase().includes(query) ||
      b.author.toLowerCase().includes(query) ||
      (b.publisher || "").toLowerCase().includes(query) ||
      (b.genre || "").toLowerCase().includes(query)
    );
  });

  books = [...books].sort((a, b) => {
    if (state.sort === "rating") {
      const sa = getBookStats(a.id).avg ?? -1;
      const sb = getBookStats(b.id).avg ?? -1;
      return sb - sa;
    }
    if (state.sort === "comments") {
      return getBookStats(b.id).commentsCount - getBookStats(a.id).commentsCount;
    }
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const renderBookCard = (book) => {
    const stats = getBookStats(book.id);
    const avgLabel = stats.avg !== null ? `${stats.avg.toFixed(1)} / 11` : "Sem notas";
    const isPerfect = stats.avg !== null && stats.avg >= 10.5;
    const locked = isBookLocked(book);
    const isRead = Boolean(book.is_read);
    return `
      <article class="book-card ${locked ? "is-locked" : ""}" data-open-book="${escapeHtml(book.id)}">
        <div class="book-cover-banner" style="${coverStyle(book)}">
          ${renderCoverTopMeta(book)}
          ${locked ? lockOverlayHtml() : ""}
          <div class="book-cover-meta">
            <span class="genre-tag">${escapeHtml(book.genre || "Literatura")}</span>
            <span class="score-badge ${isPerfect ? "perfect" : ""}">${avgLabel}</span>
          </div>
        </div>
        <div class="book-card-body">
          <h2 class="book-card-title">${escapeHtml(book.title)}</h2>
          <div class="book-card-author">${formatBookMeta(book)}</div>
          ${
            isRecsTab && book.created_by
              ? `<div class="rec-author-line">Recomendado por <strong>${escapeHtml(getProfile(book.created_by).display_name)}</strong></div>`
              : ""
          }
          <p class="book-card-synopsis">${escapeHtml(book.synopsis)}</p>
          <div class="book-card-footer">
            <span>${stats.count} ${stats.count === 1 ? "avaliação" : "avaliações"}</span>
            <span>${stats.commentsCount} ${stats.commentsCount === 1 ? "comentário" : "comentários"}</span>
          </div>
          ${
            isRecsTab
              ? (() => {
                  const match = user ? getUserRecBookMatch(book, user.id) : null;
                  if (match && match.status === "reading") {
                    return `<div class="rec-start-row"><span class="rec-status-pill is-reading">📖 Em andamento no seu perfil</span></div>`;
                  }
                  if (match) {
                    return `<div class="rec-start-row"><span class="rec-status-pill is-done">✓ Já está na sua estante</span></div>`;
                  }
                  return `<div class="rec-start-row"><button type="button" class="btn btn-primary btn-sm" style="width:100%;" data-start-rec="${escapeHtml(book.id)}">📖 Começar leitura</button></div>`;
                })()
              : ""
          }
          ${
            !isRecsTab && mod
              ? `
                <div class="mod-card-bar">
                  <button type="button" class="btn btn-outline btn-sm" data-toggle-lock="${escapeHtml(book.id)}">${locked ? "🔓 Desbloquear" : "🔒 Bloquear"}</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-toggle-featured="${escapeHtml(book.id)}">★ Destacar</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-toggle-read="${escapeHtml(book.id)}">${isRead ? "↩ Próximos" : "✓ Lido"}</button>
                </div>
              `
              : ""
          }
        </div>
      </article>
    `;
  };

  let mainContentHtml = "";
  if (isRecsTab) {
    const recsCardsHtml = books.length
      ? `<section class="books-grid">${books.map(renderBookCard).join("")}</section>`
      : `<div class="empty-state">${
          query
            ? "Nenhum livro encontrado com esse filtro."
            : "Ainda não há recomendações publicadas. Adicione um livro no seu perfil e clique no botão \"recomendar\" para compartilhar!"
        }</div>`;
    mainContentHtml = recsCardsHtml;
  } else {
    const featuredBook = books.find((b) => Boolean(b.is_featured)) || null;
    const upcomingBooks = books.filter((b) => !b.is_featured && !Boolean(b.is_read));
    const readBooks = books.filter((b) => !b.is_featured && Boolean(b.is_read));

    let featuredInnerHtml = `<div class="club-section-empty">Nenhum livro em destaque no momento.</div>`;
    if (featuredBook) {
      const fStats = getBookStats(featuredBook.id);
      const fAvgLabel = fStats.avg !== null ? `${fStats.avg.toFixed(1)} / 11` : "Sem notas";
      const fPerfect = fStats.avg !== null && fStats.avg >= 10.5;
      const fLocked = isBookLocked(featuredBook);
      featuredInnerHtml = `
        <article class="featured-book-banner ${fLocked ? "is-locked" : ""}" data-open-book="${escapeHtml(featuredBook.id)}">
          <div class="featured-book-cover" style="${coverStyle(featuredBook)}">
            ${renderCoverTopMeta(featuredBook)}
            ${fLocked ? lockOverlayHtml() : ""}
            <div class="book-cover-meta">
              <span class="genre-tag">${escapeHtml(featuredBook.genre || "Literatura")}</span>
              <span class="score-badge ${fPerfect ? "perfect" : ""}">${fAvgLabel}</span>
            </div>
          </div>
          <div class="featured-book-body">
            <div class="featured-badge-row">
              <span class="featured-pill">★ Livro em destaque</span>
              ${fLocked ? `<span class="locked-pill">🔒 Bloqueado</span>` : ""}
            </div>
            <h2 class="featured-book-title">${escapeHtml(featuredBook.title)}</h2>
            <div class="book-card-author">${formatBookMeta(featuredBook)}</div>
            <p class="featured-book-synopsis">${escapeHtml(featuredBook.synopsis)}</p>
            <div class="featured-book-footer">
              <div style="display:flex; gap:1rem; font-size:0.83rem; color:var(--ink-muted);">
                <span>${fStats.count} ${fStats.count === 1 ? "avaliação" : "avaliações"}</span>
                <span>${fStats.commentsCount} ${fStats.commentsCount === 1 ? "comentário" : "comentários"}</span>
              </div>
              <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
                ${
                  mod
                    ? `
                      <button type="button" class="btn btn-outline btn-sm" data-toggle-lock="${escapeHtml(featuredBook.id)}">${fLocked ? "🔓 Desbloquear" : "🔒 Bloquear"}</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-read="${escapeHtml(featuredBook.id)}">✓ Marcar como lido</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-featured="${escapeHtml(featuredBook.id)}">Remover destaque</button>
                    `
                    : ""
                }
                <button type="button" class="btn btn-participate btn-sm ${user && isUserParticipating(featuredBook.id, user.id) ? "active" : ""}" data-participate-book="${escapeHtml(featuredBook.id)}">${user && isUserParticipating(featuredBook.id, user.id) ? "✓ Participando" : "Participar"}</button>
                ${user && isUserParticipating(featuredBook.id, user.id) ? `<button type="button" class="btn btn-ghost btn-sm" data-leave-book="${escapeHtml(featuredBook.id)}" title="Desistir desta leitura e remover do seu perfil">Outra hora</button>` : ""}
                <button type="button" class="btn btn-outline btn-sm" data-open-book="${escapeHtml(featuredBook.id)}">${fLocked ? "Ver detalhes" : "Abrir discussão"}</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }

    const upcomingInnerHtml = upcomingBooks.length
      ? `<div class="books-grid">${upcomingBooks.map(renderBookCard).join("")}</div>`
      : `<div class="club-section-empty">${query ? "Nenhum livro encontrado em Próximos com esse filtro." : "Nenhum livro aguardando leitura em Próximos."}</div>`;

    const readInnerHtml = readBooks.length
      ? `<div class="books-grid">${readBooks.map(renderBookCard).join("")}</div>`
      : `<div class="club-section-empty">${query ? "Nenhum livro encontrado em Lidos com esse filtro." : "Nenhum livro concluído ainda."}</div>`;

    mainContentHtml = `
      <section class="club-section first-section">
        <div class="club-section-header">
          <h2 class="club-section-title">Destaque</h2>
          <span class="club-section-line"></span>
        </div>
        ${featuredInnerHtml}
      </section>

      <section class="club-section">
        <div class="club-section-header">
          <h2 class="club-section-title">Próximos</h2>
          <span class="club-section-line"></span>
        </div>
        ${upcomingInnerHtml}
      </section>

      <section class="club-section">
        <div class="club-section-header">
          <h2 class="club-section-title">Lidos</h2>
          <span class="club-section-line"></span>
        </div>
        ${readInnerHtml}
      </section>
    `;
  }

  app.innerHTML = `
    <section class="catalog-header">
      <div>
        <h1>${isRecsTab ? "Recomendações dos leitores" : "Clube 2027"}</h1>
        ${
          isRecsTab
            ? `<p>Para compartilhar um livro, adicione no seu perfil e clique no botão "recomendar".</p>`
            : ""
        }
      </div>
      ${
        !isRecsTab && mod
          ? `<button type="button" class="btn btn-mod" id="btnAddBookHero">+ Publicar novo livro</button>`
          : ""
      }
    </section>

    ${
      !isRecsTab
        ? (() => {
            const activeAnns = getActiveAnnouncements();
            const totalHistory = (state.data.announcements || []).length;
            if (activeAnns.length) {
              return `
                <section class="announcement-section">
                  ${activeAnns
                    .map((ann) => {
                      const claimed = user && hasUserClaimedAnnouncement(ann.id, user.id);
                      const claimsCount = getAnnouncementClaimsCount(ann.id);
                      return `
                        <article class="announcement-card" style="margin-bottom:0.75rem;">
                          <div class="announcement-top-row">
                            <span class="announcement-pill">📢 Comunicado</span>
                            <span class="announcement-timer">Visível até ${formatDateTimeBR(ann.expires_at)}</span>
                          </div>
                          <h2 class="announcement-title">${escapeHtml(ann.title)}</h2>
                          <p class="announcement-body">${escapeHtml(ann.body)}</p>
                          ${
                            ann.has_coin
                              ? `
                                <div class="announcement-coin-bar">
                                  <div class="announcement-coin-info">
                                    <div class="announcement-coin-art">${renderCoinVisual(ann)}</div>
                                    <div style="font-size:0.84rem; color:var(--ink-soft); line-height:1.35;">
                                      <strong style="color:var(--ink); display:block;">${escapeHtml(getCoinTitle(ann))}</strong>
                                      ${
                                        claimed
                                          ? "Colecionável resgatado e salvo no seu perfil!"
                                          : "Disponível para resgate somente enquanto este comunicado estiver visível."
                                      }${claimsCount ? ` (${claimsCount} ${claimsCount === 1 ? "resgate" : "resgates"})` : ""}
                                    </div>
                                  </div>
                                  <button type="button" class="btn btn-participate btn-sm ${claimed ? "active" : ""}" data-claim-ann-coin="${escapeHtml(ann.id)}" ${claimed ? "disabled" : ""}>
                                    ${claimed ? "✓ Resgatado" : "Resgatar colecionável"}
                                  </button>
                                </div>
                              `
                              : ""
                          }
                          ${
                            mod
                              ? `
                                <div class="announcement-mod-bar">
                                  <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                                    <button type="button" class="btn btn-outline btn-sm" data-edit-ann="${escapeHtml(ann.id)}">Editar comunicado</button>
                                    <button type="button" class="btn btn-ghost btn-sm" data-end-ann="${escapeHtml(ann.id)}">Encerrar agora</button>
                                  </div>
                                  <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                                    <button type="button" class="btn btn-outline btn-sm" data-new-ann>+ Novo comunicado</button>
                                    <button type="button" class="btn btn-ghost btn-sm" data-open-ann-history>📜 Histórico (${totalHistory})</button>
                                  </div>
                                </div>
                              `
                              : ""
                          }
                        </article>
                      `;
                    })
                    .join("")}
                </section>
              `;
            }
            if (mod) {
              return `
                <section class="announcement-section">
                  <div class="mod-announcement-empty">
                    <span style="font-size:0.88rem; color:var(--ink-soft);">
                      <strong>📢 Área de comunicados:</strong> nenhum aviso ativo no momento.
                    </span>
                    <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                      <button type="button" class="btn btn-mod btn-sm" data-new-ann>+ Novo comunicado</button>
                      <button type="button" class="btn btn-outline btn-sm" data-open-ann-history>📜 Histórico (${totalHistory})</button>
                    </div>
                  </div>
                </section>
              `;
            }
            return "";
          })()
        : ""
    }

    ${mainContentHtml}
  `;

  const addHero = document.getElementById("btnAddBookHero");
  if (addHero) addHero.addEventListener("click", () => openAddBookModal());


  app.querySelectorAll("[data-new-ann]").forEach((btn) => {
    btn.addEventListener("click", () => openAnnouncementModal(null));
  });

  app.querySelectorAll("[data-edit-ann]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = (state.data.announcements || []).find((a) => a.id === btn.dataset.editAnn);
      if (found) openAnnouncementModal(found);
    });
  });

  app.querySelectorAll("[data-end-ann]").forEach((btn) => {
    btn.addEventListener("click", () => handleEndAnnouncement(btn.dataset.endAnn));
  });

  app.querySelectorAll("[data-open-ann-history]").forEach((btn) => {
    btn.addEventListener("click", openAnnouncementHistoryModal);
  });

  app.querySelectorAll("[data-claim-ann-coin]").forEach((btn) => {
    btn.addEventListener("click", () => handleClaimAnnouncementCoin(btn.dataset.claimAnnCoin));
  });

  app.querySelectorAll("[data-toggle-lock]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleToggleLock(btn.dataset.toggleLock);
    });
  });

  app.querySelectorAll("[data-toggle-featured]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleToggleFeatured(btn.dataset.toggleFeatured);
    });
  });

  app.querySelectorAll("[data-toggle-read]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleToggleRead(btn.dataset.toggleRead);
    });
  });

  app.querySelectorAll("[data-participate-book]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleToggleParticipation(btn.dataset.participateBook);
    });
  });

  app.querySelectorAll("[data-leave-book]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleLeaveParticipation(btn.dataset.leaveBook);
    });
  });

  app.querySelectorAll("[data-start-rec]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleStartRecReading(btn.dataset.startRec, btn);
    });
  });

  app.querySelectorAll("[data-open-book]").forEach((card) => {
    card.addEventListener("click", () => {
      state.view = "book";
      state.activeBookId = card.dataset.openBook;
      state.replyingToId = null;
      state.confirmDeleteBookId = null;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

function renderBookDetail() {
  const app = document.getElementById("app");
  const book = state.data.books.find((b) => b.id === state.activeBookId);
  if (!book) {
    state.view = "catalog";
    renderCatalog();
    return;
  }

  const user = getCurrentUser();
  const mod = isModerator(user);
  const locked = isBookLocked(book);
  const stats = getBookStats(book.id);
  const myScore = user ? getUserRating(book.id, user.id) : null;

  const allComments = state.data.comments.filter((c) => c.book_id === book.id);
  const topComments = allComments.filter((c) => !c.parent_id);

  const ratingButtonsHtml = Array.from({ length: 12 }, (_, n) => {
    const selected = myScore === n ? "selected" : "";
    const elevenClass = n === 11 ? "eleven" : "";
    return `<button type="button" class="rate-btn ${selected} ${elevenClass}" data-rate="${n}">${n}</button>`;
  }).join("");

  const commentsHtml = topComments.length
    ? topComments
        .map((c) => {
          const author = getProfile(c.user_id);
          const authorScore = getUserRating(book.id, c.user_id);
          const replies = allComments.filter((r) => r.parent_id === c.id);
          const isReplyingToRoot = state.replyingToId === c.id;

          const renderReplyForm = (rootId, targetName, prefillMention = false) => `
            <form class="reply-box" data-reply-form="${escapeHtml(rootId)}">
              <textarea class="textarea" rows="2" required placeholder="Escreva sua resposta para ${escapeHtml(targetName)}...">${
                prefillMention ? `@${escapeHtml(targetName)} ` : ""
              }</textarea>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
                <div style="display:flex; gap:0.5rem;">
                  <button type="submit" class="btn btn-primary btn-sm">Enviar resposta</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-cancel-reply>Cancelar</button>
                </div>
                <label class="spoiler-switch" title="Marcar resposta como contendo spoilers">
                  <input type="checkbox" data-spoiler-switch data-reply-spoiler />
                  <span class="spoiler-switch-track"><span class="spoiler-switch-thumb"></span></span>
                  <span data-spoiler-switch-text>Sem spoiler</span>
                </label>
              </div>
            </form>
          `;

          const repliesHtml = replies.length
            ? `<div class="replies-wrap">
                ${replies
                  .map((rep) => {
                    const repAuthor = getProfile(rep.user_id);
                    const isReplyingToThis = state.replyingToId === rep.id;
                    return `
                      <div class="reply-item">
                        <div class="comment-header">
                          <button type="button" class="user-chip" data-open-profile="${escapeHtml(rep.user_id)}">
                            <span class="avatar">${escapeHtml(getInitials(repAuthor.display_name))}</span>
                            <span class="user-name">${escapeHtml(repAuthor.display_name)}</span>${renderInlinePrimaryCoin(rep.user_id)}
                          </button>
                          <span class="comment-date">${formatDate(rep.created_at)}</span>
                        </div>
                        ${renderCommentBodyHtml(rep, true)}
                        ${renderCommentReactionsHtml(rep.id)}
                        <div class="reply-actions">
                          ${!locked ? `<button type="button" class="btn btn-ghost btn-sm" data-start-reply="${escapeHtml(rep.id)}" data-root-id="${escapeHtml(c.id)}" data-reply-name="${escapeHtml(repAuthor.display_name)}">Responder</button>` : ""}
                          <button type="button" class="btn btn-ghost btn-sm" data-open-profile="${escapeHtml(rep.user_id)}">Ver perfil</button>
                          ${
                            mod
                              ? state.confirmDeleteCommentId === rep.id
                                ? `
                                  <button type="button" class="btn btn-danger btn-sm" data-confirm-del-comment="${escapeHtml(rep.id)}">Confirmar exclusão</button>
                                  <button type="button" class="btn btn-outline btn-sm" data-cancel-del-comment>Cancelar</button>
                                `
                                : `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-ask-del-comment="${escapeHtml(rep.id)}">Excluir</button>`
                              : ""
                          }
                        </div>
                        ${isReplyingToThis ? renderReplyForm(c.id, repAuthor.display_name, true) : ""}
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
            : "";

          const replyBoxHtml = isReplyingToRoot
            ? renderReplyForm(c.id, author.display_name, false)
            : "";

          return `
            <article class="comment-item">
              <div class="comment-header">
                <button type="button" class="user-chip" data-open-profile="${escapeHtml(c.user_id)}" title="Ver perfil e resenhas de ${escapeHtml(author.display_name)}">
                  <span class="avatar">${escapeHtml(getInitials(author.display_name))}</span>
                  <span>
                    <span class="user-name">${escapeHtml(author.display_name)}</span>${renderInlinePrimaryCoin(c.user_id)}
                    ${isModerator(author) ? `<span class="mod-tag" style="margin-left:0.35rem">Mod</span>` : ""}
                  </span>
                </button>
                <div style="display:flex; align-items:center; gap:0.55rem;">
                  ${
                    authorScore !== null
                      ? `<span class="score-badge ${authorScore === 11 ? "perfect" : ""}">Nota ${authorScore}/11</span>`
                      : ""
                  }
                  <span class="comment-date">${formatDate(c.created_at)}</span>
                </div>
              </div>
              ${renderCommentBodyHtml(c, false)}
              ${renderCommentReactionsHtml(c.id)}
              <div class="comment-actions">
                ${!locked ? `<button type="button" class="btn btn-ghost btn-sm" data-start-reply="${escapeHtml(c.id)}" data-root-id="${escapeHtml(c.id)}" data-reply-name="${escapeHtml(author.display_name)}">Responder</button>` : ""}
                <button type="button" class="btn btn-ghost btn-sm" data-open-profile="${escapeHtml(c.user_id)}">Ver perfil</button>
                ${
                  mod
                    ? state.confirmDeleteCommentId === c.id
                      ? `
                        <button type="button" class="btn btn-danger btn-sm" data-confirm-del-comment="${escapeHtml(c.id)}">Confirmar exclusão</button>
                        <button type="button" class="btn btn-outline btn-sm" data-cancel-del-comment>Cancelar</button>
                      `
                      : `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-ask-del-comment="${escapeHtml(c.id)}">Excluir</button>`
                    : ""
                }
              </div>
              ${replyBoxHtml}
              ${repliesHtml}
            </article>
          `;
        })
        .join("")
    : `<div class="empty-state">Ainda não há resenhas para este livro. Seja o primeiro a comentar!</div>`;

  const isRecBook = book.section === "recommendations";
  const recCreator = isRecBook && book.created_by ? getProfile(book.created_by) : null;
  const canManage = canManageBook(book, user);
  const modControlsHtml = canManage
    ? state.confirmDeleteBookId === book.id
      ? `
        <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
          <span style="font-size:0.84rem; color:var(--danger); font-weight:600;">Remover este livro?</span>
          <button type="button" class="btn btn-danger btn-sm" id="btnConfirmDeleteBook">Sim, remover</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnCancelDeleteBook">Cancelar</button>
        </div>
      `
      : `
        <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
          ${
            !isRecBook && mod
              ? `
                <button type="button" class="btn btn-outline btn-sm" id="btnStartDateDetail">📅 Início da leitura</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnReadingStatusDetail">🏷️ Status da leitura</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnToggleLockDetail">${locked ? "🔓 Desbloquear" : "🔒 Bloquear"}</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnToggleFeaturedDetail">${book.is_featured ? "★ Remover destaque" : "★ Destacar"}</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnToggleReadDetail">${book.is_read ? "↩ Mover para Próximos" : "✓ Marcar como lido"}</button>
                <button type="button" class="btn btn-outline btn-sm" id="btnCoinConfigDetail">🪙 Colecionável</button>
              `
              : ""
          }
          <button type="button" class="btn btn-outline btn-sm" id="btnEditBook">Editar livro</button>
          <button type="button" class="btn btn-danger btn-sm" id="btnDeleteBook">Excluir</button>
        </div>
      `
    : "";

  app.innerHTML = `
    <div class="back-row">
      <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" id="btnBackCatalog">← Voltar para ${isRecBook ? "Recomendações" : "o Clube 2027"}</button>
        <button type="button" class="btn btn-outline btn-sm" id="btnCopyBookLink" title="Copiar link direto deste livro">🔗 Copiar link</button>
      </div>
      ${modControlsHtml}
    </div>

    <section class="detail-hero">
      <div class="detail-cover" style="${coverStyle(book)}">${locked ? lockOverlayHtml() : ""}
        <span class="detail-cover-label">${escapeHtml(book.genre || "Literatura")}</span>
      </div>
      <div class="detail-info">
        <div class="detail-top-row">
          <span class="mod-tag">${isRecBook ? "Recomendação da comunidade" : "Clube 2027"}</span>
          ${
            (() => {
              const effectiveStart = getEffectiveReadingStartDate(book);
              if (isRecBook || (!effectiveStart && !(book.reading_status || "").trim())) return "";
              return `
                <div class="detail-status-group">
                  ${effectiveStart ? `<span class="detail-info-pill">Início: ${formatDateBR(effectiveStart)}</span>` : ""}
                  ${(book.reading_status || "").trim() ? `<span class="detail-info-pill status">${escapeHtml(book.reading_status)}</span>` : ""}
                </div>
              `;
            })()
          }
        </div>
        <h1>${escapeHtml(book.title)}</h1>
        <div class="detail-meta">
          <span><strong>Autor(a):</strong> ${escapeHtml(book.author)}</span>
          ${book.publisher ? `<span><strong>Editora:</strong> ${escapeHtml(book.publisher)}</span>` : ""}
          ${book.pages ? `<span><strong>Páginas:</strong> ${escapeHtml(book.pages)}</span>` : ""}
          ${
            recCreator
              ? `<span><strong>Recomendado por:</strong> <button type="button" class="rec-author-link" data-open-profile="${escapeHtml(recCreator.id)}">${escapeHtml(recCreator.display_name)}</button></span>`
              : ""
          }
          <span><strong>Publicado em:</strong> ${formatDate(book.created_at)}</span>
        </div>
        <p>${escapeHtml(book.synopsis)}</p>
        <div class="detail-stats">
          <div class="stat-box">
            <div class="stat-label">Média geral</div>
            <div class="stat-value">${stats.avg !== null ? `${stats.avg.toFixed(1)} / 11` : "—"}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Avaliações</div>
            <div class="stat-value">${stats.count}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Comentários</div>
            <div class="stat-value">${stats.commentsCount}</div>
          </div>
        </div>
        ${
          !isRecBook && book.is_featured
            ? (() => {
                const participating = user && isUserParticipating(book.id, user.id);
                const pCount = getBookParticipantsCount(book.id);
                const monthLbl = getBookScheduleMonthLabel(book.id);
                return `
                  <div class="participate-banner">
                    <div class="participate-banner-info">
                      <div style="width:36px; height:36px; flex-shrink:0;">${renderCoinVisual(book)}</div>
                      <div class="participate-banner-text">
                        <strong>${escapeHtml(getCoinTitle(book))}${monthLbl ? ` · ${escapeHtml(monthLbl)}` : ""}</strong>
                        ${
                          participating
                            ? "Você está participando! O colecionável aparecerá no seu perfil quando este livro for para Lidos."
                            : "Clique em Participar enquanto este livro está em Destaque para garantir o colecionável ao final da leitura."
                        }${pCount ? ` (${pCount} ${pCount === 1 ? "participante" : "participantes"})` : ""}
                      </div>
                    </div>
                    <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
                      <button type="button" class="btn btn-participate btn-sm ${participating ? "active" : ""}" id="btnParticipateDetail">
                        ${participating ? "✓ Participando" : "Participar"}
                      </button>
                      ${participating ? `<button type="button" class="btn btn-ghost btn-sm" id="btnLeaveParticipationDetail" title="Desistir desta leitura e remover do seu perfil">Outra hora</button>` : ""}
                    </div>
                  </div>
                `;
              })()
            : (!isRecBook && !book.is_read && user && isUserParticipating(book.id, user.id))
              ? `
                <div class="participate-banner">
                  <div class="participate-banner-info">
                    <div class="participate-banner-text">
                      <strong>Você está participando desta leitura</strong>
                      Este livro aparece em Leitura em andamento no seu perfil.
                    </div>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" id="btnLeaveParticipationDetail">Outra hora</button>
                </div>
              `
              : isRecBook
                ? (() => {
                    const match = user ? getUserRecBookMatch(book, user.id) : null;
                    return `
                      <div class="participate-banner">
                        <div class="participate-banner-info">
                          <div class="participate-banner-text">
                            <strong>Quer ler esta recomendação?</strong>
                            ${
                              match && match.status === "reading"
                                ? "Este livro já está em Leitura em andamento no seu perfil."
                                : match
                                  ? "Este livro já está registrado na sua Estante."
                                  : "Adicione este livro em Leitura em andamento no seu perfil com um clique."
                            }
                          </div>
                        </div>
                        ${
                          match && match.status === "reading"
                            ? `<span class="rec-status-pill is-reading">📖 Em andamento</span>`
                            : match
                              ? `<span class="rec-status-pill is-done">✓ Na sua estante</span>`
                              : `<button type="button" class="btn btn-primary btn-sm" id="btnStartRecDetail">📖 Começar leitura</button>`
                        }
                      </div>
                    `;
                  })()
                : ""
        }
      </div>
    </section>

    <!-- Avaliação 0 a 11 -->
    <section class="panel">
      <h2 class="panel-title">Avalie este livro (0 a 11)</h2>
      ${
        locked
          ? `
            <div class="locked-notice" style="margin-top:0.65rem;">
              <span class="locked-notice-icon">${lockIconSvg(18)}</span>
              <div>
                <strong>Avaliações bloqueadas pela moderação.</strong><br />
                Assim que o moderador desbloquear este livro, você poderá dar sua nota de 0 a 11.
              </div>
            </div>
          `
          : `
            <p class="panel-sub">Clique em uma nota de 0 a 10 — ou reserve o raro <strong>11</strong> para leituras inesquecíveis.</p>
            <div class="rating-scale">${ratingButtonsHtml}</div>
            <div class="rating-hint">
              <span>${
                myScore !== null
                  ? `Sua nota atual: <strong>${myScore} / 11</strong> (você pode alterar quando quiser).`
                  : user
                  ? "Você ainda não avaliou este livro."
                  : "Faça login com seu e-mail para registrar sua nota."
              }</span>
              <span>0 = não recomendo · 11 = obra-prima</span>
            </div>
          `
      }
    </section>

    <!-- Comentários e Resenhas -->
    <section class="panel">
      <h2 class="panel-title">Resenhas e comentários (${allComments.length})</h2>
      ${
        locked
          ? `
            <div class="locked-notice" style="margin-top:0.65rem; margin-bottom:${allComments.length ? "1rem" : "0"};">
              <span class="locked-notice-icon">${lockIconSvg(18)}</span>
              <div>
                <strong>Comentários bloqueados pela moderação.</strong><br />
                As resenhas e respostas serão liberadas quando o moderador desbloquear este livro.
              </div>
            </div>
          `
          : `
            <p class="panel-sub">Sua resenha também ficará visível no seu perfil público junto com a nota que você deu. Clique no nome de qualquer leitor para visitar o perfil dele.</p>
            ${
              user
                ? `
                  <form class="comment-form" id="newCommentForm">
                    <textarea class="textarea" id="newCommentBody" rows="3" required placeholder="Escreva sua resenha ou opinião sobre ${escapeHtml(book.title)}..."></textarea>
                    <div class="comment-form-footer">
                      <label class="spoiler-switch" title="Marcar se a sua resenha contém spoilers">
                        <input type="checkbox" id="newCommentSpoiler" data-spoiler-switch />
                        <span class="spoiler-switch-track"><span class="spoiler-switch-thumb"></span></span>
                        <span data-spoiler-switch-text>Sem spoiler</span>
                      </label>
                      <button type="submit" class="btn btn-primary">Publicar resenha</button>
                    </div>
                  </form>
                `
                : `
                  <div class="comment-form" style="align-items:flex-start;">
                    <p class="panel-sub" style="margin-bottom:0.2rem;">Entre com seu e-mail para publicar sua resenha e interagir nos comentários.</p>
                    <button type="button" class="btn btn-primary btn-sm" id="btnLoginToComment">Entrar com e-mail</button>
                  </div>
                `
            }
          `
      }

      ${allComments.length || !locked ? `<div class="comment-list">${commentsHtml}</div>` : ""}
    </section>
  `;

  document.getElementById("btnBackCatalog").addEventListener("click", () => {
    state.view = "catalog";
    render();
  });

  const copyBookLinkBtn = document.getElementById("btnCopyBookLink");
  if (copyBookLinkBtn) {
    copyBookLinkBtn.addEventListener("click", () => {
      copyShareLink(buildShareUrl({ livro: book.id }), "Link direto do livro copiado!");
    });
  }

  const startDateBtn = document.getElementById("btnStartDateDetail");
  if (startDateBtn) startDateBtn.addEventListener("click", () => openStartDateModal(book));

  const statusDetailBtn = document.getElementById("btnReadingStatusDetail");
  if (statusDetailBtn) statusDetailBtn.addEventListener("click", () => openReadingStatusModal(book));

  const lockDetailBtn = document.getElementById("btnToggleLockDetail");
  if (lockDetailBtn) lockDetailBtn.addEventListener("click", () => handleToggleLock(book.id));

  const featDetailBtn = document.getElementById("btnToggleFeaturedDetail");
  if (featDetailBtn) featDetailBtn.addEventListener("click", () => handleToggleFeatured(book.id));

  const readDetailBtn = document.getElementById("btnToggleReadDetail");
  if (readDetailBtn) readDetailBtn.addEventListener("click", () => handleToggleRead(book.id));

  const coinConfigBtn = document.getElementById("btnCoinConfigDetail");
  if (coinConfigBtn) coinConfigBtn.addEventListener("click", () => openCoinConfigModal(book));

  const participateDetailBtn = document.getElementById("btnParticipateDetail");
  if (participateDetailBtn) participateDetailBtn.addEventListener("click", () => handleToggleParticipation(book.id));

  const leaveDetailBtn = document.getElementById("btnLeaveParticipationDetail");
  if (leaveDetailBtn) leaveDetailBtn.addEventListener("click", () => handleLeaveParticipation(book.id));

  const startRecDetailBtn = document.getElementById("btnStartRecDetail");
  if (startRecDetailBtn) startRecDetailBtn.addEventListener("click", () => handleStartRecReading(book.id, startRecDetailBtn));

  const editBtn = document.getElementById("btnEditBook");
  if (editBtn) {
    editBtn.addEventListener("click", () => {
      if (book.section === "recommendations") openRecBookModal(book);
      else openAddBookModal(book);
    });
  }

  const delBtn = document.getElementById("btnDeleteBook");
  if (delBtn) {
    delBtn.addEventListener("click", () => {
      state.confirmDeleteBookId = book.id;
      renderBookDetail();
    });
  }

  const confirmDel = document.getElementById("btnConfirmDeleteBook");
  if (confirmDel) confirmDel.addEventListener("click", () => handleDeleteBook(book.id));

  const cancelDel = document.getElementById("btnCancelDeleteBook");
  if (cancelDel) {
    cancelDel.addEventListener("click", () => {
      state.confirmDeleteBookId = null;
      renderBookDetail();
    });
  }

  app.querySelectorAll("[data-rate]").forEach((btn) => {
    btn.addEventListener("click", () => handleRateBook(book.id, Number(btn.dataset.rate)));
  });

  const newCommentForm = document.getElementById("newCommentForm");
  if (newCommentForm) {
    newCommentForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const body = document.getElementById("newCommentBody").value;
      const spoilerEl = document.getElementById("newCommentSpoiler");
      handlePostComment(book.id, body, null, Boolean(spoilerEl && spoilerEl.checked));
    });
  }

  const loginToComment = document.getElementById("btnLoginToComment");
  if (loginToComment) loginToComment.addEventListener("click", () => openModal("loginModal"));

  app.querySelectorAll("[data-start-reply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!getCurrentUser()) {
        openModal("loginModal");
        showToast("Entre com seu e-mail para responder.");
        return;
      }
      state.replyingToId = btn.dataset.startReply;
      state.replyingRootId = btn.dataset.rootId || btn.dataset.startReply;
      state.replyingToName = btn.dataset.replyName || "";
      renderBookDetail();
      const ta = app.querySelector(".reply-box textarea");
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
  });

  app.querySelectorAll("[data-ask-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteCommentId = btn.dataset.askDelComment;
      renderBookDetail();
    });
  });

  app.querySelectorAll("[data-cancel-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.confirmDeleteCommentId = null;
      renderBookDetail();
    });
  });

  app.querySelectorAll("[data-confirm-del-comment]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteComment(btn.dataset.confirmDelComment));
  });

  app.querySelectorAll("[data-cancel-reply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.replyingToId = null;
      state.replyingRootId = null;
      state.replyingToName = "";
      renderBookDetail();
    });
  });

  app.querySelectorAll("[data-reply-form]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const textarea = form.querySelector("textarea");
      const spoilerEl = form.querySelector("[data-reply-spoiler]");
      handlePostComment(book.id, textarea.value, form.dataset.replyForm, Boolean(spoilerEl && spoilerEl.checked));
    });
  });

  attachCommentDisplayHandlers(app);

  app.querySelectorAll("[data-open-profile]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = "profile";
      state.activeProfileId = btn.dataset.openProfile;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}
