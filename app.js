(() => {
  const STORAGE_KEY = "tea-lane-food-journal-v1";
  const form = document.querySelector("#entry-form");
  const searchInput = document.querySelector("#search-input");
  const entriesList = document.querySelector("#entries-list");
  const toast = document.querySelector("#toast");
  const dateInput = document.querySelector("#date");
  const moneyFormat = new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    maximumFractionDigits: 2,
  });
  let records = loadRecords();
  let toastTimer;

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
      );
    } catch (error) {
      console.warn("無法讀取食物日記資料", error);
      return [];
    }
  }

  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch (error) {
      console.error("無法保存食物日記資料", error);
      showToast("這個瀏覽器目前無法保存資料，請檢查儲存空間設定。");
      return false;
    }
  }

  function formatMoney(value) {
    return moneyFormat.format(Number(value) || 0);
  }

  function formatDateParts(value) {
    const parts = value.split("-").map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
      return { day: "—", monthYear: "日期未明" };
    }
    const [year, month, day] = parts;
    return { day: String(day).padStart(2, "0"), monthYear: `${year}年 ${month}月` };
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

  function makeEmptyState(hasQuery) {
    const empty = makeElement("div", "empty-state");
    const bowl = makeElement("div", "empty-bowl", hasQuery ? "⌕" : "❋");
    bowl.setAttribute("aria-hidden", "true");
    empty.append(bowl);
    const title = makeElement("h3", "", hasQuery ? "還沒找到這張食箋" : "這一頁，等你來寫下第一餐");
    const description = makeElement("p", "", hasQuery
      ? "換個店家或食物名稱試試看，說不定記憶就浮上來了。"
      : "記下店家、今天吃的美味和價格，讓日常的小確幸有跡可循。"
    );
    empty.append(title, description);
    return empty;
  }

  function createEntryCard(record) {
    const card = makeElement("article", "entry-card");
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

  function render() {
    const query = searchInput.value.trim().toLocaleLowerCase("zh-TW");
    const filtered = records
      .filter((record) => [record.shop, record.food, record.note || "", record.date]
        .some((value) => value.toLocaleLowerCase("zh-TW").includes(query)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));

    entriesList.replaceChildren();
    if (filtered.length === 0) entriesList.append(makeEmptyState(query.length > 0));
    else filtered.forEach((record) => entriesList.append(createEntryCard(record)));

    document.querySelector("#result-count").textContent = query
      ? `找到 ${filtered.length} 篇`
      : `${records.length} 篇記錄`;
    updateSummary();
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2400);
  }

  function removeRecord(id) {
    const record = records.find((item) => item.id === id);
    if (!record) return;
    if (!window.confirm(`要刪除「${record.food}」這筆食物日記嗎？`)) return;
    records = records.filter((item) => item.id !== id);
    if (saveRecords()) {
      render();
      showToast("這張食箋已收起來了。");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const record = {
      id: typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      shop: String(values.get("shop")).trim(),
      food: String(values.get("food")).trim(),
      price: Number(values.get("price")),
      date: String(values.get("date")),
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
    render();
    showToast("這一餐，已收進你的食箋。 ");
    document.querySelector("#journal").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  searchInput.addEventListener("input", render);
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      searchInput.focus();
    }
    if (event.key === "Escape" && document.activeElement === searchInput) {
      searchInput.value = "";
      render();
      searchInput.blur();
    }
  });

  dateInput.value = localDateValue();
  render();
})();
