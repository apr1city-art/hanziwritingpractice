const IMPORTED_SETS_KEY = "hanzi-notebook-imported-sets-v1";
const HIDDEN_SET_IDS_KEY = "hanzi-notebook-hidden-set-ids-v1";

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

export function removeImportedSet(setId) {
  const updatedSets = loadImportedSets().filter((set) => set.id !== setId);
  localStorage.setItem(IMPORTED_SETS_KEY, JSON.stringify(updatedSets));
  return updatedSets;
}

export function loadHiddenSetIds() {
  const raw = localStorage.getItem(HIDDEN_SET_IDS_KEY);
  if (!raw) return [];

  const setIds = JSON.parse(raw);
  if (!Array.isArray(setIds) || !setIds.every((setId) => typeof setId === "string")) {
    throw new Error("非表示の問題セットデータが正しくありません。");
  }

  return setIds;
}

export function saveHiddenSetIds(setIds) {
  if (!Array.isArray(setIds) || !setIds.every((setId) => typeof setId === "string")) {
    throw new Error("問題セットの削除情報が正しくありません。");
  }
  localStorage.setItem(HIDDEN_SET_IDS_KEY, JSON.stringify(setIds));
}
