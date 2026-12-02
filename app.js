(() => {
  const STORAGE_KEY = "tea-lane-food-journal-v1";
  const SHOP_PROFILES_KEY = "tea-lane-shop-profiles-v1";
  const form = document.querySelector("#entry-form");
  const searchInput = document.querySelector("#search-input");
  const entriesList = document.querySelector("#entries-list");
  const storeSearchInput = document.querySelector("#store-search");
  const storeList = document.querySelector("#store-list");
  const storeDetailEmpty = document.querySelector("#store-detail-empty");
  const storeDetailContent = document.querySelector("#store-detail-content");
  const storesLayout = document.querySelector("#stores-layout");
  const toast = document.querySelector("#toast");
  const dateInput = document.querySelector("#date");
  const moneyFormat = new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    maximumFractionDigits: 2,
  });
  let records = loadRecords();
  let profiles = loadProfiles();
  let activeShopKey = null;
  let toastTimer;
  let imageProcessing = false;

  function localDateValue(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function loadRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((record) =>
        record && typeof record.id === "string" &&
        typeof record.shop === "string" && typeof record.food === "string" &&
        Number.isFinite(Number(record.price)) && typeof record.date === "string"
      ).map((record) => {
        const rating = Number(record.rating);
        return { ...record, rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null };
      });
    } catch (error) {
      console.warn("無法讀取食物日記資料", error);
      return [];
    }
  }

  function loadProfiles() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SHOP_PROFILES_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      console.warn("無法讀取店家資訊", error);
      return {};
    }
  }

  function saveRecords(nextRecords = records) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecords));
      records = nextRecords;
      return true;
    } catch (error) {
      console.error("無法保存食物日記資料", error);
      showToast("這個瀏覽器目前無法保存資料，請檢查儲存空間設定。");
      return false;
    }
  }

  function saveProfiles(nextProfiles) {
    try {
      localStorage.setItem(SHOP_PROFILES_KEY, JSON.stringify(nextProfiles));
      profiles = nextProfiles;
      return true;
    } catch (error) {
      console.error("無法保存店家資料", error);
      showToast("店家資料沒有存下來；若有上傳菜單圖，請改用較小的圖片再試一次。");
      return false;
    }
  }

  function formatMoney(value) {
    return moneyFormat.format(Number(value) || 0);
  }

  function formatDateParts(value) {
    const parts = String(value || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
      return { day: "—", monthYear: "日期未明" };
    }
    const [year, month, day] = parts;
    return { day: String(day).padStart(2, "0"), monthYear: `${year}年 ${month}月` };
  }

  function formatFullDate(value) {
    const parts = String(value || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return "日期未明";
    return `${parts[0]}年 ${parts[1]}月 ${parts[2]}日`;
  }

  function normalizeShopName(name) {
    return String(name || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("zh-TW");
  }

  function starText(rating) {
    const value = Number(rating);
    if (!Number.isInteger(value) || value < 1 || value > 5) return "尚未評分";
    return `${"★".repeat(value)}${"☆".repeat(5 - value)}`;
  }

  function updateSummary() {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const thisMonth = records.filter((record) => record.date.startsWith(monthPrefix));
    const spend = thisMonth.reduce((sum, record) => sum + Number(record.price), 0);
    document.querySelector("#total-count").innerHTML = `${records.length} <small>篇</small>`;
    document.querySelector("#month-spend").textContent = formatMoney(spend);
    document.querySelector("#month-count").textContent = `本月 ${thisMonth.length} 餐`;
    document.querySelector("#today-label").textContent = new Intl.DateTimeFormat("zh-TW", {
      year: "numeric", month: "long", day: "numeric", weekday: "short",
    }).format(now);
    document.querySelector("#year-label").textContent = now.getFullYear();
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function makeEmptyState(hasQuery, title, description) {
    const empty = makeElement("div", "empty-state");
    const bowl = makeElement("div", "empty-bowl", hasQuery ? "⌕" : "❋");
    bowl.setAttribute("aria-hidden", "true");
    empty.append(bowl);
    empty.append(
      makeElement("h3", "", title || (hasQuery ? "還沒找到這張食箋" : "這一頁，等你來寫下第一餐")),
      makeElement("p", "", description || (hasQuery
        ? "換個店家或食物名稱試試看，說不定記憶就浮上來了。"
        : "記下店家、今天吃的美味和價格，讓日常的小確幸有跡可循。"))
    );
    return empty;
  }

  function createEntryCard(record) {
    const card = makeElement("article", "entry-card");
    card.id = `entry-${record.id}`;
    card.dataset.recordId = record.id;
    const date = formatDateParts(record.date);
    const dateBox = makeElement("div", "entry-date");
    dateBox.append(makeElement("span", "month-day", date.day));
    dateBox.append(makeElement("span", "year-month", date.monthYear));
    const main = makeElement("div", "entry-main");
    const shop = makeElement("div", "entry-shop");
    shop.append(makeElement("span", "", "⌂"));
    const shopText = makeElement("span", "entry-shop-text", record.shop);
    shopText.title = record.shop;
    shop.append(shopText);
    main.append(shop, makeElement("h3", "entry-food", record.food));
    if (record.rating) main.append(makeElement("p", "entry-rating", `${starText(record.rating)}　${record.rating} 分`));
    if (record.note) main.append(makeElement("p", "entry-note", record.note));
    const priceColumn = makeElement("div", "entry-price-col");
    priceColumn.append(makeElement("strong", "entry-price", formatMoney(record.price)));
    const removeButton = makeElement("button", "delete-entry", "刪除");
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `刪除 ${record.shop} 的 ${record.food} 紀錄`);
    removeButton.addEventListener("click", () => removeRecord(record.id));
    priceColumn.append(removeButton);
    card.append(dateBox, main, priceColumn);
    return card;
  }

  function renderJournal() {
    const query = searchInput.value.trim().toLocaleLowerCase("zh-TW");
    const filtered = records
      .filter((record) => [record.shop, record.food, record.note || "", record.date]
        .some((value) => String(value).toLocaleLowerCase("zh-TW").includes(query)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));

    entriesList.replaceChildren();
    if (filtered.length === 0) entriesList.append(makeEmptyState(query.length > 0));
    else filtered.forEach((record) => entriesList.append(createEntryCard(record)));
    document.querySelector("#result-count").textContent = query
      ? `找到 ${filtered.length} 篇`
      : `${records.length} 篇記錄`;
    updateSummary();
  }

  function sortedRecordsNewestFirst(items) {
    return [...items].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  function getShopGroups() {
    const groups = new Map();
    for (const record of sortedRecordsNewestFirst(records)) {
      const key = normalizeShopName(record.shop);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, { key, name: record.shop.trim(), records: [] });
      groups.get(key).records.push(record);
    }
    return [...groups.values()].sort((a, b) =>
      (b.records[0]?.date || "").localeCompare(a.records[0]?.date || "") || a.name.localeCompare(b.name, "zh-TW")
    );
  }

  function renderStoreList(groups = getShopGroups()) {
    const query = storeSearchInput.value.trim().toLocaleLowerCase("zh-TW");
    document.querySelector("#store-count").textContent = String(groups.length);
    storeList.replaceChildren();
    const filtered = groups.filter((group) => {
      const profile = profiles[group.key] || {};
      const haystack = [group.name, profile.address || "", profile.phone || ""]
        .join(" ").toLocaleLowerCase("zh-TW");
      return haystack.includes(query);
    });

    if (filtered.length === 0) {
      if (groups.length === 0) {
        const empty = makeEmptyState(false, "日記裡還沒有店家", "先記下一次用餐，店家就會自動收進這裡。你也可以先到食物日記留下一餐。 ");
        const goButton = makeElement("button", "text-action store-empty-action", "前往食物日記 →");
        goButton.type = "button";
        goButton.addEventListener("click", () => switchView("journal"));
        empty.append(goButton);
        storeList.append(empty);
      } else {
        storeList.append(makeEmptyState(true, "找不到這間店", "試試店名、地址或電話的其他關鍵字。"));
      }
      return;
    }

    for (const group of filtered) {
      const selected = group.key === activeShopKey;
      const button = makeElement("button", `store-list-card${selected ? " selected" : ""}`);
      button.type = "button";
      button.setAttribute("aria-label", `查看 ${group.name} 店家詳情，共 ${group.records.length} 筆用餐紀錄`);
      const top = makeElement("span", "store-card-topline");
      top.append(makeElement("span", "store-pin", "⌂"));
      top.append(makeElement("span", "store-visits", `${group.records.length} 次到訪`));
      const body = makeElement("span", "store-card-body");
      body.append(makeElement("strong", "store-card-name", group.name));
      const profile = profiles[group.key] || {};
      body.append(makeElement("span", "store-card-address", profile.address || "尚未填寫店址"));
      const lastRecord = group.records[0];
      const bottom = makeElement("span", "store-card-bottom");
      bottom.append(makeElement("span", "store-last-visit", `最近到訪 ${formatFullDate(lastRecord.date)}`));
      bottom.append(makeElement("span", "store-card-arrow", "→"));
      button.append(top, body, bottom);
      button.addEventListener("click", () => {
        if (imageProcessing) {
          showToast("菜單圖片處理完成前，請留在這個店家頁面。");
          return;
        }
        activeShopKey = group.key;
        renderStoreView();
      });
      storeList.append(button);
    }
  }

  function safeHttpUrl(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    try {
      const url = new URL(text);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function createStoreFacts(group, profile) {
    const facts = makeElement("div", "store-facts-card");
    const addressRow = makeElement("div", "store-fact-row");
    addressRow.append(makeElement("span", "fact-icon", "⌖"));
    const addressBlock = makeElement("div", "store-fact-copy");
    addressBlock.append(makeElement("span", "store-fact-label", "店址"));
    if (profile.address) {
      const mapLink = makeElement("a", "store-fact-value", profile.address);
      mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(profile.address)}`;
      mapLink.target = "_blank";
      mapLink.rel = "noopener noreferrer";
      addressBlock.append(mapLink);
    } else {
      addressBlock.append(makeElement("span", "store-fact-value fact-missing", "尚未填寫"));
    }
    addressRow.append(addressBlock);

    const hoursRow = makeElement("div", "store-fact-row");
    hoursRow.append(makeElement("span", "fact-icon", "◷"));
    const hoursBlock = makeElement("div", "store-fact-copy");
    hoursBlock.append(makeElement("span", "store-fact-label", "營業時間"));
    hoursBlock.append(makeElement("span", `store-fact-value${profile.hours ? " preserve-lines" : " fact-missing"}`, profile.hours || "尚未填寫"));
    hoursRow.append(hoursBlock);

    const phoneRow = makeElement("div", "store-fact-row");
    phoneRow.append(makeElement("span", "fact-icon", "☎"));
    const phoneBlock = makeElement("div", "store-fact-copy");
    phoneBlock.append(makeElement("span", "store-fact-label", "聯絡電話"));
    if (profile.phone) {
      const phone = makeElement("a", "store-fact-value", profile.phone);
      phone.href = `tel:${profile.phone.replace(/[^+\d]/g, "")}`;
      phoneBlock.append(phone);
    } else {
      phoneBlock.append(makeElement("span", "store-fact-value fact-missing", "尚未填寫"));
    }
    phoneRow.append(phoneBlock);

    const platforms = makeElement("div", "delivery-status-row");
    const delivery = profile.delivery || {};
    for (const [key, label] of [["foodpanda", "Foodpanda"], ["uberEats", "Uber Eats"]]) {
      const enabled = Boolean(delivery[key]?.available);
      const badge = makeElement("span", `delivery-badge${enabled ? " available" : ""}`,
        `${label} · ${enabled ? "可外送" : "未提供"}`);
      if (enabled && safeHttpUrl(delivery[key]?.url)) {
        const link = makeElement("a", "delivery-badge available", `${label} · 開啟外送 ↗`);
        link.href = safeHttpUrl(delivery[key].url);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        platforms.append(link);
      } else {
        platforms.append(badge);
      }
    }

    facts.append(addressRow, hoursRow, phoneRow, platforms);
    return facts;
  }

  function createProfileEditor(group, profile) {
    const template = document.createElement("template");
    template.innerHTML = `
      <section class="store-profile-card">
        <div class="store-subsection-heading">
          <div><p class="section-kicker">STORE DETAILS</p><h3>店家資訊</h3></div>
          <span class="editable-hint">可隨時編輯</span>
        </div>
        <form id="shop-profile-form" class="shop-profile-form">
          <div class="profile-field-grid">
            <div class="profile-field full-width">
              <label for="profile-address">店址</label>
              <input id="profile-address" name="address" type="text" maxlength="160" placeholder="輸入完整地址，點店址可開啟地圖" />
            </div>
            <div class="profile-field">
              <label for="profile-phone">聯絡電話</label>
              <input id="profile-phone" name="phone" type="tel" maxlength="40" placeholder="例如：02-1234-5678" />
            </div>
            <div class="profile-field">
              <label for="profile-hours">營業時間</label>
              <textarea id="profile-hours" name="hours" rows="2" maxlength="240" placeholder="例如：週一至週日 11:30–21:00"></textarea>
            </div>
          </div>
          <fieldset class="delivery-fieldset">
            <legend>外送服務</legend>
            <div class="delivery-editor-grid">
              <div class="platform-editor">
                <label class="check-line"><input id="foodpanda-enabled" name="foodpandaEnabled" type="checkbox" /><span class="platform-dot foodpanda-dot"></span><strong>Foodpanda</strong><span class="check-caption">有外送</span></label>
                <input id="foodpanda-url" name="foodpandaUrl" type="url" maxlength="300" placeholder="外送連結（選填）" />
              </div>
              <div class="platform-editor">
                <label class="check-line"><input id="ubereats-enabled" name="uberEatsEnabled" type="checkbox" /><span class="platform-dot uber-dot"></span><strong>Uber Eats</strong><span class="check-caption">有外送</span></label>
                <input id="ubereats-url" name="uberEatsUrl" type="url" maxlength="300" placeholder="外送連結（選填）" />
              </div>
            </div>
          </fieldset>
          <div class="menu-upload-block">
            <div class="menu-upload-copy"><label for="menu-image-input">菜單圖片</label><small>從手機選取或拍攝菜單；圖片會縮小後存在這台裝置。</small></div>
            <label class="upload-button" for="menu-image-input"><span aria-hidden="true">＋</span> 選擇圖片</label>
            <input id="menu-image-input" class="visually-hidden" type="file" accept="image/*" />
          </div>
          <div class="menu-image-preview-wrap" id="menu-image-preview-wrap" hidden>
            <img id="menu-image-preview" alt="店家菜單預覽" />
            <button id="remove-menu-image" class="remove-menu-button" type="button">移除圖片</button>
          </div>
          <div class="profile-save-row">
            <span class="form-hint"><span aria-hidden="true">✦</span> 店家資料保存在這個瀏覽器</span>
            <button class="submit-button" type="submit"><span aria-hidden="true">✓</span> 儲存店家資料</button>
          </div>
        </form>
      </section>`;

    const card = template.content.firstElementChild;
    const form = card.querySelector("#shop-profile-form");
    form.elements.address.value = profile.address || "";
    form.elements.phone.value = profile.phone || "";
    form.elements.hours.value = profile.hours || "";
    form.elements.foodpandaEnabled.checked = Boolean(profile.delivery?.foodpanda?.available);
    form.elements.foodpandaUrl.value = profile.delivery?.foodpanda?.url || "";
    form.elements.uberEatsEnabled.checked = Boolean(profile.delivery?.uberEats?.available);
    form.elements.uberEatsUrl.value = profile.delivery?.uberEats?.url || "";

    let draftMenuImage = profile.menuImage || "";
    const imageWrap = card.querySelector("#menu-image-preview-wrap");
    const imagePreview = card.querySelector("#menu-image-preview");
    const imageInput = card.querySelector("#menu-image-input");
    const removeImageButton = card.querySelector("#remove-menu-image");
    const saveProfileButton = form.querySelector('button[type="submit"]');
    const showImage = (src) => {
      imageWrap.hidden = !src;
      if (src) imagePreview.src = src;
      else imagePreview.removeAttribute("src");
    };
    showImage(draftMenuImage);

    imageInput.addEventListener("change", async () => {
      const file = imageInput.files?.[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        showToast("請選擇圖片檔案。");
        imageInput.value = "";
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        showToast("圖片太大了，請選擇 15 MB 以下的檔案。");
        imageInput.value = "";
        return;
      }
      imageProcessing = true;
      imageInput.disabled = true;
      removeImageButton.disabled = true;
      saveProfileButton.disabled = true;
      try {
        showToast("正在縮小菜單圖片⋯");
        draftMenuImage = await compressMenuImage(file);
        showImage(draftMenuImage);
        showToast("圖片已準備好，記得儲存店家資料。");
      } catch (error) {
        console.error("菜單圖片處理失敗", error);
        showToast("圖片處理失敗，請試試其他圖片。");
      } finally {
        imageProcessing = false;
        imageInput.disabled = false;
        removeImageButton.disabled = false;
        saveProfileButton.disabled = false;
      }
    });

    removeImageButton.addEventListener("click", () => {
      if (!draftMenuImage) return;
      if (!window.confirm("要移除這張菜單圖片嗎？按「儲存店家資料」後才會正式移除。")) return;
      draftMenuImage = "";
      imageInput.value = "";
      showImage("");
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (imageProcessing) {
        showToast("請等菜單圖片處理完成後再儲存店家資料。");
        return;
      }
      const deliveryUrl = (value) => {
        const text = String(value || "").trim();
        if (!text) return "";
        return safeHttpUrl(text) || "invalid";
      };
      const fpUrl = deliveryUrl(form.elements.foodpandaUrl.value);
      const ueUrl = deliveryUrl(form.elements.uberEatsUrl.value);
      if (fpUrl === "invalid" || ueUrl === "invalid") {
        showToast("外送連結請以 http:// 或 https:// 開頭。");
        return;
      }
      const nextProfiles = {
        ...profiles,
        [group.key]: {
          address: form.elements.address.value.trim(),
          hours: form.elements.hours.value.trim(),
          phone: form.elements.phone.value.trim(),
          delivery: {
            foodpanda: { available: form.elements.foodpandaEnabled.checked, url: fpUrl },
            uberEats: { available: form.elements.uberEatsEnabled.checked, url: ueUrl },
          },
          menuImage: draftMenuImage,
        },
      };
      if (saveProfiles(nextProfiles)) {
        showToast("店家資料已收進小冊。");
        renderStoreView();
      }
    });
    return card;
  }

  function compressMenuImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("無法讀取圖片"));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error("圖片格式無法辨識"));
        image.onload = () => {
          const dimensions = [
            { width: 1400, height: 1800, quality: 0.82 },
            { width: 1100, height: 1500, quality: 0.76 },
            { width: 900, height: 1300, quality: 0.68 },
          ];
          for (const option of dimensions) {
            const scale = Math.min(1, option.width / image.naturalWidth, option.height / image.naturalHeight);
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext("2d");
            if (!context) return reject(new Error("無法縮小圖片"));
            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const compressed = canvas.toDataURL("image/jpeg", option.quality);
            if (compressed.length <= 900_000) return resolve(compressed);
          }
          reject(new Error("菜單圖片壓縮後仍太大"));
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function createDishList(group) {
    const list = makeElement("div", "shop-food-list");
    list.id = "shop-food-list";
    const dishes = sortedRecordsNewestFirst(group.records);
    if (dishes.length === 0) {
      list.append(makeEmptyState(false, "還沒記下在這裡吃過什麼", "在上方填入餐點、日期、價格和評分，這筆用餐也會同步出現在食物日記。"));
      return list;
    }

    for (const record of dishes) {
      const card = makeElement("article", "shop-dish-card");
      const dateBlock = makeElement("div", "dish-date-block");
      const parts = formatDateParts(record.date);
      dateBlock.append(makeElement("strong", "dish-day", parts.day), makeElement("span", "dish-month", parts.monthYear));

      const main = makeElement("div", "dish-card-main");
      const titleButton = makeElement("button", "dish-title-link", record.food);
      titleButton.type = "button";
      titleButton.setAttribute("aria-label", `查看 ${formatFullDate(record.date)} 的 ${record.food} 食物日記`);
      titleButton.addEventListener("click", () => openDiaryEntry(record.id));
      const meta = makeElement("div", "dish-subline");
      meta.append(makeElement("span", "dish-rating-text", record.rating ? `${starText(record.rating)}　${record.rating} 分` : "尚未評分"));
      if (record.note) meta.append(makeElement("span", "dish-note-snippet", record.note));
      main.append(titleButton, meta);

      const side = makeElement("div", "dish-card-side");
      side.append(makeElement("strong", "dish-price", formatMoney(record.price)));
      const ratingSelect = makeElement("select", "rating-select");
      ratingSelect.setAttribute("aria-label", `設定 ${record.food} 評分`);
      const unset = document.createElement("option");
      unset.value = "";
      unset.textContent = "評分";
      ratingSelect.append(unset);
      for (let value = 5; value >= 1; value -= 1) {
        const option = document.createElement("option");
        option.value = String(value);
        option.textContent = `${"★".repeat(value)} ${value} 分`;
        ratingSelect.append(option);
      }
      ratingSelect.value = record.rating ? String(record.rating) : "";
      ratingSelect.addEventListener("change", () => updateRecordRating(record.id, ratingSelect.value));
      side.append(ratingSelect);
      card.append(dateBlock, main, side);
      list.append(card);
    }
    return list;
  }

  function createAddDishCard(group) {
    const template = document.createElement("template");
    template.innerHTML = `
      <section class="add-dish-card">
        <div class="store-subsection-heading">
          <div><p class="section-kicker">A BITE TO REMEMBER</p><h3>在這裡吃過的餐點</h3></div>
          <span class="dish-count">${group.records.length} 筆</span>
        </div>
        <p class="dish-form-intro">新增一筆餐點，也會同步記進同一天的食物日記。</p>
        <form id="shop-food-form" class="shop-food-form">
          <div class="profile-field full-width">
            <label for="dish-food">餐點名稱 <span class="required-mark">*</span></label>
            <input id="dish-food" name="food" type="text" maxlength="100" placeholder="例如：招牌牛肉麵" required />
          </div>
          <div class="dish-input-grid">
            <div class="profile-field">
              <label for="dish-price">價格（NT$） <span class="required-mark">*</span></label>
              <input id="dish-price" name="price" type="number" inputmode="decimal" min="0" max="9999999" step="0.01" placeholder="0" required />
            </div>
            <div class="profile-field">
              <label for="dish-date">用餐日期 <span class="required-mark">*</span></label>
              <input id="dish-date" name="date" type="date" required />
            </div>
            <div class="profile-field">
              <label for="dish-rating">餐點評分 <span class="required-mark">*</span></label>
              <select id="dish-rating" name="rating" required>
                <option value="" disabled selected>選擇星等</option>
                <option value="5">★★★★★　5 分</option>
                <option value="4">★★★★☆　4 分</option>
                <option value="3">★★★☆☆　3 分</option>
                <option value="2">★★☆☆☆　2 分</option>
                <option value="1">★☆☆☆☆　1 分</option>
              </select>
            </div>
          </div>
          <div class="profile-field">
            <label for="dish-note">餐後小記 <span class="optional-mark">選填</span></label>
            <input id="dish-note" name="note" type="text" maxlength="240" placeholder="味道、份量，或是下次想試的菜⋯" />
          </div>
          <div class="dish-submit-row">
            <span class="form-hint"><span aria-hidden="true">✦</span> 這筆也會出現在食物日記</span>
            <button class="submit-button" type="submit"><span aria-hidden="true">＋</span> 記下餐點</button>
          </div>
        </form>
        <div class="shop-dishes-heading"><span>吃過的味道</span><span>按餐點名稱回看那天的日記 →</span></div>
        <div id="shop-food-list" class="shop-food-list"></div>
      </section>`;
    const card = template.content.firstElementChild;
    const dishForm = card.querySelector("#shop-food-form");
    dishForm.elements.date.value = localDateValue();
    dishForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!dishForm.reportValidity()) return;
      const values = new FormData(dishForm);
      const food = String(values.get("food")).trim();
      const price = Number(values.get("price"));
      const rating = Number(values.get("rating"));
      const date = String(values.get("date"));
      if (!food || !Number.isFinite(price) || price < 0 || !date || rating < 1 || rating > 5) {
        showToast("請填寫餐點、價格、日期和 1–5 分評分。");
        return;
      }
      const record = {
        id: typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        shop: group.name,
        food,
        price,
        date,
        rating,
        note: String(values.get("note")).trim(),
        createdAt: new Date().toISOString(),
      };
      records.unshift(record);
      if (!saveRecords()) {
        records.shift();
        return;
      }
      dishForm.reset();
      dishForm.elements.date.value = localDateValue();
      activeShopKey = group.key;
      renderJournal();
      renderStoreList();
      const list = card.querySelector("#shop-food-list");
      list.replaceWith(createDishList({ ...group, records: records.filter((item) => normalizeShopName(item.shop) === group.key) }));
      card.querySelector(".dish-count").textContent = `${records.filter((item) => normalizeShopName(item.shop) === group.key).length} 筆`;
      showToast("餐點與當天的日記都已收好。");
    });
    card.querySelector("#shop-food-list").replaceWith(createDishList(group));
    return card;
  }

  function buildStoreDetails(group) {
    const wrapper = makeElement("div", "shop-detail-content");
    const top = makeElement("div", "shop-detail-topline");
    const back = makeElement("button", "store-back-button", "← 回店家列表");
    back.type = "button";
    back.addEventListener("click", () => {
      if (imageProcessing) {
        showToast("菜單圖片處理完成前，請留在這個店家頁面。");
        return;
      }
      activeShopKey = null;
      renderStoreView();
    });
    top.append(back, makeElement("span", "detail-private-label", "本機小冊"));

    const profile = profiles[group.key] || {};
    const heading = makeElement("header", "shop-detail-heading");
    heading.append(makeElement("span", "shop-detail-kicker", "A PLACE TO RETURN TO"));
    heading.append(makeElement("h2", "", group.name));
    heading.append(makeElement("p", "", `去過 ${group.records.length} 次・最近一次 ${formatFullDate(group.records[0]?.date)}`));

    wrapper.append(top, heading, createStoreFacts(group, profile), createProfileEditor(group, profile), createAddDishCard(group));
    return wrapper;
  }

  function renderStoreView() {
    const groups = getShopGroups();
    if (activeShopKey && !groups.some((group) => group.key === activeShopKey)) activeShopKey = null;
    renderStoreList(groups);
    const group = groups.find((item) => item.key === activeShopKey);
    if (!group) {
      storeDetailContent.replaceChildren();
      storeDetailContent.hidden = true;
      storeDetailEmpty.hidden = false;
      storesLayout.classList.remove("showing-detail");
      return;
    }
    storeDetailEmpty.hidden = true;
    storeDetailContent.hidden = false;
    storesLayout.classList.add("showing-detail");
    storeDetailContent.replaceChildren(buildStoreDetails(group));
  }

  function renderAll() {
    renderJournal();
    renderStoreView();
  }

  function switchView(view) {
    if (imageProcessing) {
      showToast("菜單圖片處理完成前，請留在這個店家頁面。");
      return;
    }
    const showingStores = view === "stores";
    const storesWereVisible = !document.querySelector("#stores-view").hidden;
    if (showingStores && !storesWereVisible && window.matchMedia("(max-width: 820px)").matches) {
      activeShopKey = null;
    }
    document.querySelector("#journal-view").hidden = showingStores;
    document.querySelector("#stores-view").hidden = !showingStores;
    document.querySelectorAll("[data-view]").forEach((button) => {
      const active = button.dataset.view === view;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    if (showingStores) renderStoreView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDiaryEntry(id) {
    switchView("journal");
    searchInput.value = "";
    renderJournal();
    window.requestAnimationFrame(() => {
      const card = document.getElementById(`entry-${id}`);
      if (!card) return;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("linked-highlight");
      window.setTimeout(() => card.classList.remove("linked-highlight"), 2600);
    });
  }

  function updateRecordRating(id, value) {
    const record = records.find((item) => item.id === id);
    if (!record) return;
    const oldRating = record.rating;
    const parsed = Number(value);
    record.rating = Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : null;
    if (!saveRecords()) {
      record.rating = oldRating;
      return;
    }
    renderJournal();
    renderStoreList();
    const group = getShopGroups().find((item) => item.key === activeShopKey);
    if (group) {
      const oldList = document.querySelector("#shop-food-list");
      if (oldList) oldList.replaceWith(createDishList(group));
    }
    showToast(record.rating ? `已更新為 ${record.rating} 分。` : "已清除這筆餐點評分。");
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2600);
  }

  function removeRecord(id) {
    const record = records.find((item) => item.id === id);
    if (!record) return;
    if (!window.confirm(`要刪除「${record.food}」這筆食物日記嗎？`)) return;
    const nextRecords = records.filter((item) => item.id !== id);
    if (saveRecords(nextRecords)) {
      renderAll();
      showToast("這張食箋已收起來了。");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const ratingValue = Number(values.get("rating"));
    const record = {
      id: typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      shop: String(values.get("shop")).trim(),
      food: String(values.get("food")).trim(),
      price: Number(values.get("price")),
      date: String(values.get("date")),
      rating: Number.isInteger(ratingValue) && ratingValue >= 1 && ratingValue <= 5 ? ratingValue : null,
      note: String(values.get("note")).trim(),
      createdAt: new Date().toISOString(),
    };
    if (!record.shop || !record.food || !Number.isFinite(record.price) || record.price < 0 || !record.date) {
      showToast("請確認店家、食物、價格與用餐日期都已填寫。");
      return;
    }
    records.unshift(record);
    if (!saveRecords()) {
      records.shift();
      return;
    }
    form.reset();
    dateInput.value = localDateValue();
    renderAll();
    showToast("這一餐，已收進你的食箋。 ");
    document.querySelector("#journal").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
  searchInput.addEventListener("input", renderJournal);
  storeSearchInput.addEventListener("input", () => renderStoreList());
  document.querySelector("#browse-journal-button").addEventListener("click", () => switchView("journal"));

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (document.querySelector("#stores-view").hidden) searchInput.focus();
      else storeSearchInput.focus();
    }
    if (event.key === "Escape") {
      if (document.activeElement === searchInput) {
        searchInput.value = "";
        renderJournal();
        searchInput.blur();
      } else if (document.activeElement === storeSearchInput) {
        storeSearchInput.value = "";
        renderStoreList();
        storeSearchInput.blur();
      }
    }
  });

  dateInput.value = localDateValue();
  renderAll();
})();
