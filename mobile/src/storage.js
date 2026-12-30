import { File, Paths } from "expo-file-system";

export const read = () => {
  const f = new File(Paths.document, "courtlens.json");
  return f.exists ? f.textSync() : null;
};

export const save = (value) =>
  new File(Paths.document, "courtlens.json").write(value);

export const readUpdateMemory = () => {
  try {
    const f = new File(Paths.document, "courtlens-updates.json");
    return f.exists ? JSON.parse(f.textSync() || "{}") : {};
  } catch {
    return {};
  }
};

export const saveUpdateMemory = (memory) => {
  try {
    new File(Paths.document, "courtlens-updates.json").write(
      JSON.stringify(memory || {}),
    );
  } catch {}
};

export const readBoardCache = () => {
  try {
    const f = new File(Paths.document, "courtlens-board-cache.json");
    return f.exists ? JSON.parse(f.textSync() || "{}") : {};
  } catch {
    return {};
  }
};

export const saveBoardCache = (cache) => {
  try {
    new File(Paths.document, "courtlens-board-cache.json").write(
      JSON.stringify(cache || {}),
    );
  } catch {}
};

export const readParlayCache = () => {
  try {
    const f = new File(Paths.document, "courtlens-parlay-cache.json");
    return f.exists ? JSON.parse(f.textSync() || "{}") : {};
  } catch {
    return {};
  }
};

export const saveParlayCache = (cache) => {
  try {
    new File(Paths.document, "courtlens-parlay-cache.json").write(
      JSON.stringify(cache || {}),
    );
  } catch {}
};

export const readPredictionHistory = () => {
  try {
    const f = new File(Paths.document, "courtlens-prediction-history.json");
    if (!f.exists) return [];
    const parsed = JSON.parse(f.textSync() || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const savePredictionHistory = (entries) => {
  try {
    new File(Paths.document, "courtlens-prediction-history.json").write(
      JSON.stringify(Array.isArray(entries) ? entries : []),
    );
  } catch {}
};

export const readParlayHistory = () => {
  try {
    const f = new File(Paths.document, "courtlens-parlay-history.json");
    if (!f.exists) return [];
    const parsed = JSON.parse(f.textSync() || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveParlayHistory = (entries) => {
  try {
    new File(Paths.document, "courtlens-parlay-history.json").write(
      JSON.stringify(Array.isArray(entries) ? entries : []),
    );
  } catch {}
};
