export const read = () => localStorage.getItem("courtlens");
export const save = (value) => localStorage.setItem("courtlens", value);

export const readUpdateMemory = () => {
  try {
    return JSON.parse(localStorage.getItem("courtlens-updates") || "{}");
  } catch {
    return {};
  }
};

export const saveUpdateMemory = (memory) => {
  try {
    localStorage.setItem("courtlens-updates", JSON.stringify(memory || {}));
  } catch {}
};

export const readBoardCache = () => {
  try {
    return JSON.parse(localStorage.getItem("courtlens-board-cache") || "{}");
  } catch {
    return {};
  }
};

export const saveBoardCache = (cache) => {
  try {
    localStorage.setItem("courtlens-board-cache", JSON.stringify(cache || {}));
  } catch {}
};

export const readParlayCache = () => {
  try {
    return JSON.parse(localStorage.getItem("courtlens-parlay-cache") || "{}");
  } catch {
    return {};
  }
};

export const saveParlayCache = (cache) => {
  try {
    localStorage.setItem("courtlens-parlay-cache", JSON.stringify(cache || {}));
  } catch {}
};
