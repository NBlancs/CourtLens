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
