// combobox.js — dependency-free ARIA autocomplete
function initCombobox(input, listbox, { source, onSelect } = {}) {
  let items = [];
  let activeIndex = -1;

  const close = () => {
    listbox.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
    items = [];
  };

  const render = (results) => {
    items = results;
    if (!results.length) {
      listbox.innerHTML = `<li class="combo-empty" role="presentation">No stations match.</li>`;
    } else {
      listbox.innerHTML = results
        .map(
          (r, i) => `
        <li role="option" id="${listbox.id}-opt-${i}" data-index="${i}" aria-selected="false">
          <span class="combo-id">${escapeHTML(r.id)}</span>
          <span class="combo-name">${escapeHTML(r.station.name)}</span>
          <span class="combo-meta">${escapeHTML(r.station.brand || r.station.road || "")}</span>
        </li>`,
        )
        .join("");
    }
    listbox.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  const setActive = (i) => {
    const opts = listbox.querySelectorAll('[role="option"]');
    opts.forEach((o, j) => o.setAttribute("aria-selected", String(j === i)));
    if (i >= 0 && opts[i]) {
      activeIndex = i;
      input.setAttribute("aria-activedescendant", opts[i].id);
      opts[i].scrollIntoView({ block: "nearest" });
    } else {
      activeIndex = -1;
      input.removeAttribute("aria-activedescendant");
    }
  };

  const choose = (i) => {
    if (!items[i]) return;
    input.value = items[i].id;
    input.dataset.resolvedId = items[i].id;
    close();
    if (onSelect) onSelect(items[i]);
  };

  input.addEventListener("input", () => {
    input.dataset.resolvedId = "";
    const q = input.value;
    if (q.trim().length < 1) return close();
    render(source(q));
    setActive(0);
  });

  input.addEventListener("keydown", (e) => {
    if (listbox.hidden) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(Math.min(activeIndex + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(activeIndex - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      choose(activeIndex);
    } else if (e.key === "Escape") {
      close();
    }
  });

  input.addEventListener("blur", () => setTimeout(close, 150));

  listbox.addEventListener("mousedown", (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) {
      e.preventDefault();
      choose(Number(li.dataset.index));
    }
  });

  return { close };
}
