const IMPORTED_SETS_KEY = "hanzi-notebook-imported-sets-v1";

function isValidImportedSet(set) {
  return set &&
    typeof set.id === "string" &&
    typeof set.title === "string" &&
    typeof set.description === "string" &&
    Array.from(set.icon ?? "").length === 1 &&
    Array.isArray(set.words) &&
    set.words.length > 0 &&
    set.words.every((word) =>
      word &&
      typeof word.hanzi === "string" &&
      typeof word.pinyin === "string" &&
      typeof word.meaning === "string"
    );
}

export function loadImportedSets() {
  const raw = localStorage.getItem(IMPORTED_SETS_KEY);
  if (!raw) return [];

  const importedSets = JSON.parse(raw);
  if (!Array.isArray(importedSets) || !importedSets.every(isValidImportedSet)) {
    throw new Error("保存済みの問題セットデータが正しくありません。");
  }

  return importedSets;
}

export function saveImportedSet(set) {
  const importedSets = loadImportedSets();
  if (!isValidImportedSet(set)) {
    throw new Error("問題セットの内容が正しくありません。");
  }

  const updatedSets = [...importedSets, set];
  localStorage.setItem(IMPORTED_SETS_KEY, JSON.stringify(updatedSets));
  return updatedSets;
}
