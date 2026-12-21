import { File, Paths } from "expo-file-system";
export const read = () => {
  const f = new File(Paths.document, "courtlens.json");
  return f.exists ? f.textSync() : null;
};
export const save = (value) =>
  new File(Paths.document, "courtlens.json").write(value);
