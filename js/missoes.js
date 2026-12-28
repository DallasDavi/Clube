/* Sistema de missões, cálculo de progresso, medalhas e colecionáveis */

function isValidCoinPng(url) {
  const clean = String(url || "").trim();
  if (!clean) return true;
  return /\.png(\?.*)?$/i.test(clean);
}

function defaultCoinSvg(tier = "gold") {
  const palettes = {
    bronze: { outer: "#C9854B", stroke: "#8C5222", inner: "#DF9E64", dash: "#9A5E2B", left: "#6E3E16", right: "#874F20" },
    silver: { outer: "#C4C9CE", stroke: "#7F8790", inner: "#E1E5E9", dash: "#949CA4", left: "#5A626A", right: "#717A83" },
    gold: { outer: "#E8B949", stroke: "#B7811A", inner: "#F6D478", dash: "#C58E22", left: "#9A6612", right: "#B77E1A" }
  };
  const p = palettes[tier] || palettes.gold;
  return `<svg class="coin-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="${p.outer}" stroke="${p.stroke}" stroke-width="4"/>
    <circle cx="32" cy="32" r="22" fill="${p.inner}" stroke="${p.dash}" stroke-width="2" stroke-dasharray="3 2"/>
    <path d="M22 24C22 22.9 22.9 22 24 22H30C31.1 22 32 22.9 32 24V42C32 40.9 31.1 40 30 40H24C22.9 40 22 39.1 22 38V24Z" fill="${p.left}"/>
    <path d="M42 24C42 22.9 41.1 22 40 22H34C32.9 22 32 22.9 32 24V42C32 40.9 32.9 40 34 40H40C41.1 40 42 39.1 42 38V24Z" fill="${p.right}"/>
  </svg>`;
}

function getGenreTierInfo(achievedLevel) {
  if (achievedLevel <= 5) {
    return { tier: "bronze", label: "Bronze", defaultImage: "moedas/medalha-bronze.png" };
  }
  if (achievedLevel <= 12) {
    return { tier: "silver", label: "Prata", defaultImage: "moedas/medalha-prata.png" };
  }
  return { tier: "gold", label: "Ouro", defaultImage: "moedas/medalha-ouro.png" };
}

function inferCoinTierFromItem(book) {
  const text = `${book && book.coin_name ? book.coin_name : ""} ${book && book.coin_image_url ? book.coin_image_url : ""}`.toLowerCase();
  if (text.includes("bronze")) return "bronze";
  if (text.includes("prata") || text.includes("silver")) return "silver";
  return "gold";
}

function getCollectibleCategory(item) {
  const name = String(getCoinTitle(item) || "").trim();
  if (!name) return "Outros";
  const firstWord = name.split(/\s+/)[0].replace(/[:\-–—.,!?;()\[\]]+$/g, "").trim();
  if (!firstWord) return "Outros";
  const key = firstWord.toLowerCase();
  if (KNOWN_COLLECTIBLE_PLURALS[key]) return KNOWN_COLLECTIBLE_PLURALS[key];
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
}

function getCoinTitle(book) {
  if (!book) return "Colecionável do Clube";
  const custom = (book.coin_name || "").trim();
  return custom || `Moeda — ${book.title}`;
}

function renderCoinVisual(book) {
  const url = book && book.coin_image_url ? String(book.coin_image_url).trim() : "";
  const tier = inferCoinTierFromItem(book);
  if (url) {
    return `<span style="display:inline-flex; width:100%; height:100%; align-items:center; justify-content:center;"><img class="coin-img" src="${escapeHtml(url)}" alt="${escapeHtml(getCoinTitle(book))}" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='block';" /><span style="display:none; width:100%; height:100%;">${defaultCoinSvg(tier)}</span></span>`;
  }
  return defaultCoinSvg(tier);
}

function getCoinTooltipHtml(item) {
  const coinTitle = getCoinTitle(item);
  const monthLabel = item.monthLabel !== undefined ? item.monthLabel : getBookScheduleMonthLabel(item.id);
  const subBase = item.kind === "announcement" ? `Comunicado: ${item.title}` : item.kind === "mission" ? `Missão: ${item.title}` : item.title;
  const subLine = monthLabel ? `${subBase} · ${monthLabel}` : subBase;
  return `<span class="coin-tooltip"><strong>${escapeHtml(coinTitle)}</strong>${escapeHtml(subLine)}</span>`;
}

function getCoinTooltipPlain(item) {
  const coinTitle = getCoinTitle(item);
  const monthLabel = item.monthLabel !== undefined ? item.monthLabel : getBookScheduleMonthLabel(item.id);
  const subBase = item.kind === "announcement" ? `Comunicado: ${item.title}` : item.kind === "mission" ? `Missão: ${item.title}` : item.title;
  return monthLabel ? `${coinTitle} — ${subBase} (${monthLabel})` : `${coinTitle} — ${subBase}`;
}

function getUserCompletedReadingStats(userId) {
  const personal = (state.data.userBooks || []).filter((b) => b.user_id === userId);
  const userParts = (state.data.participations || []).filter((p) => p.user_id === userId);
  const clubReadBooks = [];
  const seenClubIds = new Set();
  for (const p of userParts) {
    if (seenClubIds.has(p.book_id)) continue;
    const b = (state.data.books || []).find(
      (bk) => bk.id === p.book_id && (bk.section || "club") === "club" && Boolean(bk.is_read)
    );
    if (b) {
      seenClubIds.add(b.id);
      clubReadBooks.push(b);
    }
  }

  const uniqueMap = new Map();
  for (const ub of personal) {
    const key = `${stripAccents((ub.title || "").trim().toLowerCase())}__${stripAccents((ub.author || "").trim().toLowerCase())}`;
    uniqueMap.set(key, { pages: Number(ub.pages) || 0, genre: normalizeGenre(ub.genre) });
  }
  for (const cb of clubReadBooks) {
    const key = `${stripAccents((cb.title || "").trim().toLowerCase())}__${stripAccents((cb.author || "").trim().toLowerCase())}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, { pages: Number(cb.pages) || 0, genre: normalizeGenre(cb.genre) });
    }
  }

  const allBooks = Array.from(uniqueMap.values());
  const genreCounts = {};
  CLUB_GENRES.forEach((g) => { genreCounts[g] = 0; });
  let totalPages = 0;
  for (const b of allBooks) {
    totalPages += b.pages;
    genreCounts[b.genre] = (genreCounts[b.genre] || 0) + 1;
  }

  return {
    totalBooks: allBooks.length,
    totalPages,
    clubReadCount: clubReadBooks.length,
    genreCounts
  };
}

function getUserMissionClaims(userId) {
  return (state.data.missionClaims || []).filter((c) => c.user_id === userId);
}

function hasClaimedMission(userId, missionKey) {
  return getUserMissionClaims(userId).some((c) => c.mission_key === missionKey);
}

function getMissionOverride(missionKey) {
  return (state.data.customMissions || []).find((m) => m.mission_key === missionKey) || null;
}

function getCustomUniqueMissions() {
  return (state.data.customMissions || []).filter(
    (m) => !String(m.mission_key || "").startsWith("pag_") &&
           !String(m.mission_key || "").startsWith("liv_") &&
           !String(m.mission_key || "").startsWith("gen_img_")
  );
}

function getProgressForMetric(stats, metric, genre) {
  if (metric === "paginas") return stats.totalPages;
  if (metric === "livros_total") return stats.totalBooks;
  if (metric === "clube") return stats.clubReadCount;
  if (metric === "genero") return stats.genreCounts[normalizeGenre(genre)] || 0;
  return 0;
}

function getTrackCurrentState(userId, baseList, currentVal) {
  const enriched = baseList.map((m) => {
    const ov = getMissionOverride(m.key);
    return {
      ...m,
      title: ov && ov.title ? ov.title : m.title,
      desc: ov && ov.description ? ov.description : m.desc,
      target: ov && Number(ov.target_value) ? Number(ov.target_value) : m.target,
      collectible_name: ov && ov.collectible_name ? ov.collectible_name : m.collectible_name,
      collectible_image_url: ov && ov.collectible_image_url ? ov.collectible_image_url : ""
    };
  });

  let prevTarget = 0;
  for (let i = 0; i < enriched.length; i++) {
    const item = enriched[i];
    const claimed = hasClaimedMission(userId, item.key);
    if (!claimed) {
      return {
        item,
        levelIndex: i,
        totalLevels: enriched.length,
        prevTarget,
        currentVal,
        canClaim: currentVal >= item.target,
        allDone: false
      };
    }
    prevTarget = item.target;
  }
  const last = enriched[enriched.length - 1];
  return {
    item: last,
    levelIndex: enriched.length,
    totalLevels: enriched.length,
    prevTarget: last.target,
    currentVal,
    canClaim: false,
    allDone: true
  };
}

function getGenreMissionState(userId, genre, count) {
  const slug = genreSlug(genre);
  const ov = getMissionOverride(`gen_img_${slug}`);
  let level = 0;
  while (hasClaimedMission(userId, `gen_${slug}_lv_${level}`)) {
    level++;
  }
  const prevTarget = level * 5;
  const target = (level + 1) * 5;
  const nextAchievedLevel = level + 1;
  const tierInfo = getGenreTierInfo(nextAchievedLevel);
  const missionKey = `gen_${slug}_lv_${level}`;
  return {
    genre,
    slug,
    level,
    tierInfo,
    missionKey,
    prevTarget,
    target,
    currentVal: count,
    canClaim: count >= target,
    collectible_name: ov && ov.collectible_name
      ? `${ov.collectible_name} ${tierInfo.label} Nv. ${nextAchievedLevel}`
      : `Medalha ${tierInfo.label} ${genre} Nv. ${nextAchievedLevel}`,
    collectible_image_url: ov && ov.collectible_image_url ? ov.collectible_image_url : tierInfo.defaultImage
  };
}

function getUserClaimableMissionsCount(userId) {
  if (!userId) return 0;
  const stats = getUserCompletedReadingStats(userId);
  let count = 0;
  if (getTrackCurrentState(userId, DEFAULT_PAGE_MISSIONS, stats.totalPages).canClaim) count++;
  if (getTrackCurrentState(userId, DEFAULT_BOOK_MISSIONS, stats.totalBooks).canClaim) count++;
  CLUB_GENRES.forEach((g) => {
    if (getGenreMissionState(userId, g, stats.genreCounts[g] || 0).canClaim) count++;
  });
  getCustomUniqueMissions().forEach((m) => {
    const val = getProgressForMetric(stats, m.metric_type, m.genre);
    if (!hasClaimedMission(userId, m.mission_key) && val >= Number(m.target_value || 1)) count++;
  });
  return count;
}

function getUserEarnedCoins(userId) {
  if (!userId) return [];
  const earned = [];
  const seen = new Set();

  // 1. Moedas de livros lidos do Clube 2027
  const userParts = (state.data.participations || []).filter((p) => p.user_id === userId);
  for (const p of userParts) {
    if (seen.has(p.book_id)) continue;
    const book = (state.data.books || []).find(
      (b) => b.id === p.book_id && (b.section || "club") === "club" && Boolean(b.is_read)
    );
    if (book) {
      seen.add(p.book_id);
      earned.push({
        coinKey: book.id,
        kind: "book",
        id: book.id,
        title: book.title,
        coin_name: book.coin_name || "",
        coin_image_url: book.coin_image_url || "",
        monthLabel: getBookScheduleMonthLabel(book.id)
      });
    }
  }

  // 2. Moedas resgatadas em comunicados
  const userClaims = (state.data.announcementClaims || []).filter((c) => c.user_id === userId);
  for (const c of userClaims) {
    const key = `ann:${c.announcement_id}`;
    if (seen.has(key)) continue;
    const ann = (state.data.announcements || []).find((a) => a.id === c.announcement_id && Boolean(a.has_coin));
    if (ann) {
      seen.add(key);
      earned.push({
        coinKey: key,
        kind: "announcement",
        id: ann.id,
        title: ann.title,
        coin_name: ann.coin_name || `Moeda — ${ann.title}`,
        coin_image_url: ann.coin_image_url || "",
        monthLabel: getMonthLabelFromIso(ann.created_at || ann.expires_at)
      });
    }
  }

  // 3. Colecionáveis resgatados em Missões (trilhas progressivas exibem apenas a mais recente)
  const mClaims = getUserMissionClaims(userId);
  const bestByTrack = new Map();
  const customClaims = [];

  for (const mc of mClaims) {
    const rawKey = String(mc.mission_key || "");
    if (rawKey.startsWith("pag_")) {
      const rank = DEFAULT_PAGE_MISSIONS.findIndex((m) => m.key === rawKey);
      const fallbackNum = Number(rawKey.replace("pag_", "")) || 0;
      const score = rank !== -1 ? rank : fallbackNum;
      const prev = bestByTrack.get("track_pag");
      if (!prev || score > prev.score) {
        bestByTrack.set("track_pag", { mc, score, trackKey: "mis:track_pag" });
      }
    } else if (rawKey.startsWith("liv_")) {
      const rank = DEFAULT_BOOK_MISSIONS.findIndex((m) => m.key === rawKey);
      const fallbackNum = Number(rawKey.replace("liv_", "")) || 0;
      const score = rank !== -1 ? rank : fallbackNum;
      const prev = bestByTrack.get("track_liv");
      if (!prev || score > prev.score) {
        bestByTrack.set("track_liv", { mc, score, trackKey: "mis:track_liv" });
      }
    } else if (rawKey.startsWith("gen_") && rawKey.includes("_lv_")) {
      const parts = rawKey.split("_lv_");
      const gSlug = parts[0].replace(/^gen_/, "");
      const lv = Number(parts[1]) || 0;
      const mapKey = `track_gen_${gSlug}`;
      const prev = bestByTrack.get(mapKey);
      if (!prev || lv > prev.score) {
        bestByTrack.set(mapKey, { mc, score: lv, trackKey: `mis:${mapKey}`, gSlug });
      }
    } else {
      customClaims.push(mc);
    }
  }

  for (const { mc, score, trackKey, gSlug } of bestByTrack.values()) {
    if (seen.has(trackKey)) continue;
    seen.add(trackKey);
    const rawKey = String(mc.mission_key || "");
    let imgUrl = mc.collectible_image_url || "";
    let cName = mc.collectible_name || "Medalha do Clube";
    let subTitle = mc.mission_title || "Missão";
    if (gSlug) {
      const tierInfo = getGenreTierInfo((Number(score) || 0) + 1);
      const ov = getMissionOverride(`gen_img_${gSlug}`);
      if (ov && ov.collectible_image_url) imgUrl = ov.collectible_image_url;
      else if (!imgUrl) imgUrl = tierInfo.defaultImage;
    } else {
      const ov = getMissionOverride(rawKey);
      if (ov && ov.collectible_image_url) imgUrl = ov.collectible_image_url;
      if (ov && ov.collectible_name) cName = ov.collectible_name;
    }
    earned.push({
      coinKey: trackKey,
      kind: "mission",
      id: mc.mission_key,
      title: subTitle,
      coin_name: cName,
      coin_image_url: imgUrl,
      monthLabel: getMonthLabelFromIso(mc.claimed_at)
    });
  }

  for (const mc of customClaims) {
    const rawKey = String(mc.mission_key || "");
    const key = `mis:${rawKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const ov = getMissionOverride(rawKey);
    earned.push({
      coinKey: key,
      kind: "mission",
      id: rawKey,
      title: mc.mission_title || "Missão",
      coin_name: (ov && ov.collectible_name) ? ov.collectible_name : (mc.collectible_name || "Medalha do Clube"),
      coin_image_url: (ov && ov.collectible_image_url) ? ov.collectible_image_url : (mc.collectible_image_url || ""),
      monthLabel: getMonthLabelFromIso(mc.claimed_at)
    });
  }

  return earned;
}

function getUserFeaturedCoins(userId) {
  const earned = getUserEarnedCoins(userId);
  if (!earned.length) return [];
  const profile = getProfile(userId);
  const savedIds = Array.isArray(profile.featured_coin_ids) ? profile.featured_coin_ids : [];
  const earnedMap = new Map(earned.map((c) => [c.coinKey, c]));
  const chosen = [];
  for (const id of savedIds) {
    if (earnedMap.has(id) && chosen.length < 10) {
      chosen.push(earnedMap.get(id));
      earnedMap.delete(id);
    }
  }
  if (chosen.length > 0) return chosen;
  return earned.slice(0, 10);
}

function getUserPrimaryCoin(userId) {
  const featured = getUserFeaturedCoins(userId);
  return featured.length ? featured[0] : null;
}

function renderInlinePrimaryCoin(userId, large = false) {
  const coinBook = getUserPrimaryCoin(userId);
  if (!coinBook) return "";
  return `<span class="inline-primary-coin ${large ? "lg" : ""}" title="${escapeHtml(getCoinTooltipPlain(coinBook))}">${renderCoinVisual(coinBook)}${getCoinTooltipHtml(coinBook)}</span>`;
}

/* ================= MISSÕES (SIDEBAR E PAINEL MOD) ================= */
function openMissionsDrawer(profileId) {
  state.missionsDrawerProfileId = profileId;
  renderMissionsDrawer();
  document.getElementById("missionsDrawerBackdrop").classList.add("open");
  document.getElementById("missionsDrawer").classList.add("open");
}

function closeMissionsDrawer() {
  document.getElementById("missionsDrawerBackdrop").classList.remove("open");
  document.getElementById("missionsDrawer").classList.remove("open");
}

async function handleClaimMission(missionKey, missionTitle, collectibleName, collectibleImageUrl) {
  const user = getCurrentUser();
  if (!user) return;
  if (hasClaimedMission(user.id, missionKey)) {
    showToast("Você já resgatou essa recompensa!");
    return;
  }

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("mission_claims")
      .insert([{
        mission_key: missionKey,
        user_id: user.id,
        mission_title: missionTitle,
        collectible_name: collectibleName,
        collectible_image_url: collectibleImageUrl || ""
      }]);
    if (error) {
      showToast("Erro ao resgatar recompensa: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    if (!Array.isArray(state.data.missionClaims)) state.data.missionClaims = [];
    state.data.missionClaims.push({
      mission_key: missionKey,
      user_id: user.id,
      mission_title: missionTitle,
      collectible_name: collectibleName,
      collectible_image_url: collectibleImageUrl || "",
      claimed_at: new Date().toISOString()
    });
    saveDemoState();
  }

  showToast(`🎉 Resgatado! "${collectibleName}" entrou nos seus Colecionáveis.`);
  renderMissionsDrawer();
  render();
}

function renderMissionCardHtml({ key, title, desc, levelLabel, prevTarget, currentVal, target, canClaim, allDone, isOwn, rewardName, rewardImg }) {
  const span = Math.max(1, target - prevTarget);
  const pct = allDone ? 100 : Math.max(0, Math.min(100, ((currentVal - prevTarget) / span) * 100));
  const progressLabel = allDone
    ? `Concluída! (${currentVal.toLocaleString("pt-BR")})`
    : `${currentVal.toLocaleString("pt-BR")} / ${target.toLocaleString("pt-BR")}`;

  return `
    <div class="mission-card ${canClaim && isOwn ? "claimable" : ""}">
      <div class="mission-card-top">
        <div>
          <div class="mission-title">${escapeHtml(title)}</div>
          ${desc ? `<div class="mission-desc">${escapeHtml(desc)}</div>` : ""}
        </div>
        ${levelLabel ? `<span class="mission-level-pill">${escapeHtml(levelLabel)}</span>` : ""}
      </div>
      <div class="mission-progress-track">
        <div class="mission-progress-fill ${allDone ? "done" : ""}" style="width:${pct.toFixed(1)}%;"></div>
      </div>
      <div class="mission-card-footer">
        <span class="mission-progress-text">${escapeHtml(progressLabel)}</span>
        <div style="display:flex; align-items:center; gap:0.5rem;">
          <span class="mission-reward-preview" title="${escapeHtml(rewardName)}">
            <span class="mission-reward-art">${renderCoinVisual({ coin_image_url: rewardImg, coin_name: rewardName, title: rewardName })}</span>
            <span>${escapeHtml(rewardName)}</span>
          </span>
          ${
            canClaim && isOwn && !allDone
              ? `<button type="button" class="btn btn-primary btn-sm" data-claim-mission="${escapeHtml(key)}" data-claim-title="${escapeHtml(title)}" data-claim-name="${escapeHtml(rewardName)}" data-claim-img="${escapeHtml(rewardImg || "")}">Resgatar</button>`
              : ""
          }
        </div>
      </div>
    </div>
  `;
}

function renderMissionsDrawer() {
  const body = document.getElementById("missionsDrawerBody");
  const titleEl = document.getElementById("missionsDrawerTitle");
  const modBtn = document.getElementById("btnOpenMissionsManagerFromDrawer");
  if (!body || !state.missionsDrawerProfileId) return;

  const profile = getProfile(state.missionsDrawerProfileId);
  const currentUser = getCurrentUser();
  const isOwn = Boolean(currentUser && currentUser.id === profile.id);
  const mod = isModerator(currentUser);
  if (modBtn) modBtn.style.display = mod ? "inline-flex" : "none";
  titleEl.textContent = `Missões de ${profile.display_name}`;

  const stats = getUserCompletedReadingStats(profile.id);
  const pageState = getTrackCurrentState(profile.id, DEFAULT_PAGE_MISSIONS, stats.totalPages);
  const bookState = getTrackCurrentState(profile.id, DEFAULT_BOOK_MISSIONS, stats.totalBooks);

  const generalHtml =
    renderMissionCardHtml({
      key: pageState.item.key,
      title: pageState.item.title,
      desc: pageState.item.desc,
      levelLabel: pageState.allDone ? "Máximo" : `Etapa ${pageState.levelIndex + 1}/${pageState.totalLevels}`,
      prevTarget: pageState.prevTarget,
      currentVal: stats.totalPages,
      target: pageState.item.target,
      canClaim: pageState.canClaim,
      allDone: pageState.allDone,
      isOwn,
      rewardName: pageState.item.collectible_name,
      rewardImg: pageState.item.collectible_image_url
    }) +
    renderMissionCardHtml({
      key: bookState.item.key,
      title: bookState.item.title,
      desc: bookState.item.desc,
      levelLabel: bookState.allDone ? "Máximo" : `Etapa ${bookState.levelIndex + 1}/${bookState.totalLevels}`,
      prevTarget: bookState.prevTarget,
      currentVal: stats.totalBooks,
      target: bookState.item.target,
      canClaim: bookState.canClaim,
      allDone: bookState.allDone,
      isOwn,
      rewardName: bookState.item.collectible_name,
      rewardImg: bookState.item.collectible_image_url
    });

  const uniqueList = getCustomUniqueMissions();
  const uniqueHtml = uniqueList.length
    ? `
      <div class="missions-section-block">
        <div class="missions-section-head">
          <h3>Missões especiais</h3>
          <span class="line"></span>
        </div>
        ${uniqueList
          .map((m) => {
            const claimed = hasClaimedMission(profile.id, m.mission_key);
            const val = getProgressForMetric(stats, m.metric_type, m.genre);
            const target = Math.max(1, Number(m.target_value) || 1);
            return renderMissionCardHtml({
              key: m.mission_key,
              title: m.title,
              desc: m.description || "",
              levelLabel: claimed ? "Concluída" : "Única",
              prevTarget: 0,
              currentVal: val,
              target,
              canClaim: !claimed && val >= target,
              allDone: claimed,
              isOwn,
              rewardName: m.collectible_name || "Medalha Especial",
              rewardImg: m.collectible_image_url || ""
            });
          })
          .join("")}
      </div>
    `
    : "";

  const genresSorted = CLUB_GENRES.slice().sort((a, b) => {
    const ca = stats.genreCounts[a] || 0;
    const cb = stats.genreCounts[b] || 0;
    if (cb !== ca) return cb - ca;
    return a.localeCompare(b, "pt-BR");
  });

  const genresHtml = genresSorted
    .map((g) => {
      const gs = getGenreMissionState(profile.id, g, stats.genreCounts[g] || 0);
      return renderMissionCardHtml({
        key: gs.missionKey,
        title: g,
        desc: `${gs.prevTarget} → ${gs.target} livros de ${g}`,
        levelLabel: `Nível ${gs.level}`,
        prevTarget: gs.prevTarget,
        currentVal: gs.currentVal,
        target: gs.target,
        canClaim: gs.canClaim,
        allDone: false,
        isOwn,
        rewardName: gs.collectible_name,
        rewardImg: gs.collectible_image_url
      });
    })
    .join("");

  body.innerHTML = `
    <div class="missions-section-block">
      <div class="missions-section-head">
        <h3>Gerais</h3>
        <span class="line"></span>
      </div>
      ${generalHtml}
    </div>
    ${uniqueHtml}
    <div class="missions-section-block">
      <div class="missions-section-head">
        <h3>Por gênero</h3>
        <span class="line"></span>
      </div>
      ${genresHtml}
    </div>
  `;

  body.querySelectorAll("[data-claim-mission]").forEach((btn) => {
    btn.addEventListener("click", () => {
      handleClaimMission(
        btn.dataset.claimMission,
        btn.dataset.claimTitle,
        btn.dataset.claimName,
        btn.dataset.claimImg
      );
    });
  });
}

function openMissionsManagerModal() {
  const user = getCurrentUser();
  if (!isModerator(user)) return;
  populateGenreSelect("missionGenreSelect", "Fantasia", false);
  resetMissionForm();
  renderMissionsManagerList();
  openModal("missionsManagerModal");
}

function resetMissionForm() {
  document.getElementById("missionEditKey").value = "";
  document.getElementById("missionEditIsDb").value = "";
  document.getElementById("missionFormTitle").textContent = "Nova missão única / personalizada";
  document.getElementById("missionSubmitBtn").textContent = "+ Salvar missão";
  document.getElementById("btnResetMissionForm").style.display = "none";
  document.getElementById("missionTitleInput").value = "";
  document.getElementById("missionDescInput").value = "";
  document.getElementById("missionMetricSelect").value = "livros_total";
  document.getElementById("missionGenreGroup").style.display = "none";
  document.getElementById("missionTargetInput").value = "";
  document.getElementById("missionCollectibleName").value = "";
  document.getElementById("missionCollectibleImg").value = "";
}

function loadMissionIntoForm(m) {
  document.getElementById("missionEditKey").value = m.mission_key;
  document.getElementById("missionEditIsDb").value = m.isDb ? "1" : "";
  document.getElementById("missionFormTitle").textContent = `Editando: ${m.title}`;
  document.getElementById("missionSubmitBtn").textContent = "Salvar alterações";
  document.getElementById("btnResetMissionForm").style.display = "inline-flex";
  document.getElementById("missionTitleInput").value = m.title || "";
  document.getElementById("missionDescInput").value = m.description || "";
  document.getElementById("missionMetricSelect").value = m.metric_type || "livros_total";
  document.getElementById("missionGenreGroup").style.display = m.metric_type === "genero" ? "block" : "none";
  populateGenreSelect("missionGenreSelect", m.genre || "Fantasia", false);
  document.getElementById("missionTargetInput").value = m.target_value || 1;
  document.getElementById("missionCollectibleName").value = m.collectible_name || "";
  document.getElementById("missionCollectibleImg").value = m.collectible_image_url || "";
}

async function handleSaveMission(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!isModerator(user)) return;

  const existingKey = document.getElementById("missionEditKey").value.trim();
  const missionKey = existingKey || `custom_${Date.now()}`;
  const title = document.getElementById("missionTitleInput").value.trim();
  const description = document.getElementById("missionDescInput").value.trim();
  const metric_type = document.getElementById("missionMetricSelect").value;
  const genre = metric_type === "genero" ? document.getElementById("missionGenreSelect").value : "";
  const target_value = Math.max(1, Number(document.getElementById("missionTargetInput").value) || 1);
  const collectible_name = document.getElementById("missionCollectibleName").value.trim();
  const collectible_image_url = document.getElementById("missionCollectibleImg").value.trim();

  if (!title || !collectible_name) {
    showToast("Preencha o nome da missão e do colecionável.");
    return;
  }
  if (!isValidCoinPng(collectible_image_url)) {
    showToast("A imagem do colecionável precisa ser um arquivo .png (ex.: moedas/medalha.png).");
    return;
  }

  const payload = {
    mission_key: missionKey,
    title,
    description,
    metric_type,
    genre,
    target_value,
    collectible_name,
    collectible_image_url
  };

  if (USE_SUPABASE) {
    const { error } = await state.supabase
      .from("missions")
      .upsert([payload], { onConflict: "mission_key" });
    if (error) {
      showToast("Erro ao salvar missão: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    if (!Array.isArray(state.data.customMissions)) state.data.customMissions = [];
    const idx = state.data.customMissions.findIndex((m) => m.mission_key === missionKey);
    if (idx !== -1) state.data.customMissions[idx] = { ...state.data.customMissions[idx], ...payload };
    else state.data.customMissions.push(payload);
    saveDemoState();
  }

  showToast(existingKey ? "Missão atualizada!" : "Nova missão criada!");
  resetMissionForm();
  renderMissionsManagerList();
  if (state.missionsDrawerProfileId) renderMissionsDrawer();
  render();
}

async function handleDeleteMission(missionKey) {
  const user = getCurrentUser();
  if (!isModerator(user) || !missionKey) return;

  if (USE_SUPABASE) {
    const { error } = await state.supabase.from("missions").delete().eq("mission_key", missionKey);
    if (error) {
      showToast("Erro ao excluir missão: " + error.message);
      return;
    }
    await fetchSupabaseData();
  } else {
    state.data.customMissions = (state.data.customMissions || []).filter((m) => m.mission_key !== missionKey);
    saveDemoState();
  }

  showToast("Missão removida.");
  renderMissionsManagerList();
  if (state.missionsDrawerProfileId) renderMissionsDrawer();
  render();
}

function renderMissionsManagerList() {
  const box = document.getElementById("missionsManagerList");
  if (!box) return;

  const uniques = getCustomUniqueMissions().map((m) => ({ ...m, isDb: true, group: "Especiais" }));
  const pagesAndBooks = [...DEFAULT_PAGE_MISSIONS, ...DEFAULT_BOOK_MISSIONS].map((m) => {
    const ov = getMissionOverride(m.key);
    return {
      mission_key: m.key,
      title: ov && ov.title ? ov.title : m.title,
      description: ov && ov.description ? ov.description : m.desc,
      metric_type: m.metric,
      genre: "",
      target_value: ov && Number(ov.target_value) ? Number(ov.target_value) : m.target,
      collectible_name: ov && ov.collectible_name ? ov.collectible_name : m.collectible_name,
      collectible_image_url: ov && ov.collectible_image_url ? ov.collectible_image_url : "",
      isDb: false,
      group: "Padrão (Planilha)"
    };
  });

  const genreImgs = CLUB_GENRES.map((g) => {
    const slug = genreSlug(g);
    const key = `gen_img_${slug}`;
    const ov = getMissionOverride(key);
    return {
      mission_key: key,
      title: `Gênero: ${g}`,
      description: "Usado em todos os níveis (+5 em +5)",
      metric_type: "genero",
      genre: g,
      target_value: 5,
      collectible_name: ov && ov.collectible_name ? ov.collectible_name : `Medalha ${g}`,
      collectible_image_url: ov && ov.collectible_image_url ? ov.collectible_image_url : "",
      isDb: false,
      group: "Artes dos Gêneros"
    };
  });

  const renderGroup = (label, arr, allowDelete) => {
    if (!arr.length) return "";
    return `
      <div style="margin-top:0.85rem;">
        <div style="font-size:0.78rem; font-weight:700; color:var(--ink-muted); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:0.4rem;">${escapeHtml(label)} (${arr.length})</div>
        ${arr
          .map(
            (m) => `
              <div class="mission-manager-item">
                <div style="display:flex; align-items:center; gap:0.55rem; min-width:0;">
                  <span class="mission-reward-art">${renderCoinVisual({ coin_image_url: m.collectible_image_url, coin_name: m.collectible_name, title: m.title })}</span>
                  <div>
                    <div style="font-size:0.88rem; font-weight:700; color:var(--ink);">${escapeHtml(m.title)}</div>
                    <div style="font-size:0.75rem; color:var(--ink-muted);">${escapeHtml(m.collectible_name)} · Meta: ${escapeHtml(m.target_value)}</div>
                  </div>
                </div>
                <div style="display:flex; gap:0.35rem;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-mission-key="${escapeHtml(m.mission_key)}">Editar / PNG</button>
                  ${allowDelete ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-del-mission-key="${escapeHtml(m.mission_key)}">Excluir</button>` : ""}
                </div>
              </div>
            `
          )
          .join("")}
      </div>
    `;
  };

  const allEditable = [...uniques, ...pagesAndBooks, ...genreImgs];
  box.innerHTML = `<div class="mission-manager-list">
    ${renderGroup("Missões especiais criadas", uniques, true)}
    ${renderGroup("Missões padrão (planilha)", pagesAndBooks, false)}
    ${renderGroup("Artes por gênero (5 em 5)", genreImgs, false)}
  </div>`;

  box.querySelectorAll("[data-edit-mission-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = allEditable.find((x) => x.mission_key === btn.dataset.editMissionKey);
      if (found) loadMissionIntoForm(found);
    });
  });

  box.querySelectorAll("[data-del-mission-key]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteMission(btn.dataset.delMissionKey));
  });
}
