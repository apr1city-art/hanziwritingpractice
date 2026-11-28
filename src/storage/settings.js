import { defaultOptions } from "../state.js";

const SETTINGS_KEY = "hanzi-notebook-settings-v1";
const PROGRESS_KEY = "hanzi-notebook-progress-v1";
const STARRED_WORDS_KEY = "hanzi-notebook-starred-words-v1";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (error) {
    console.error(`保存データを読み込めませんでした (${key})`, error);
    return fallback;
  }
}

export function loadSettings() {
  const saved = readJson(SETTINGS_KEY, {});
  return saved && typeof saved === "object" && !Array.isArray(saved)
    ? { ...defaultOptions, ...saved }
    : { ...defaultOptions };
}

export function saveSettings(options) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(options));
}

function loadStarredWordMap() {
  const saved = readJson(STARRED_WORDS_KEY, {});
  return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
}

export function getStarredWordKey(word) {
  return JSON.stringify([word.hanzi, word.pinyin, word.meaning]);
}

export function loadStarredWordKeys(setId) {
  const keys = loadStarredWordMap()[setId];
  return Array.isArray(keys) ? keys.filter((key) => typeof key === "string") : [];
}

export function getStarredWords(setId, words) {
  const starredKeys = new Set(loadStarredWordKeys(setId));
  return words.filter((word) => starredKeys.has(getStarredWordKey(word)));
}

export function toggleStarredWord(setId, word) {
  const starredWordMap = loadStarredWordMap();
  const savedKeys = starredWordMap[setId];
  const starredKeys = new Set(
    Array.isArray(savedKeys) ? savedKeys.filter((key) => typeof key === "string") : [],
  );
  const key = getStarredWordKey(word);
  const isStarred = !starredKeys.has(key);

  if (isStarred) {
    starredKeys.add(key);
  } else {
    starredKeys.delete(key);
  }

  starredWordMap[setId] = [...starredKeys];
  localStorage.setItem(STARRED_WORDS_KEY, JSON.stringify(starredWordMap));
  return isStarred;
}

export function loadProgress() {
  const progress = readJson(PROGRESS_KEY, {});
  return progress && typeof progress === "object" && !Array.isArray(progress) ? progress : {};
}

export function recordSession(setId, answers) {
  if (answers.length === 0) return;

  const progress = loadProgress();
  const current = progress[setId] ?? {
    sessions: 0,
    answered: 0,
    trackedSessions: 0,
    totalMistakes: 0,
    hints: 0,
  };

  progress[setId] = {
    sessions: current.sessions + 1,
    answered: current.answered + answers.length,
    trackedSessions: (current.trackedSessions ?? 0) + 1,
    totalMistakes:
      (current.totalMistakes ?? 0) +
      answers.reduce((sum, answer) => sum + answer.totalMistakes, 0),
    hints:
      (current.hints ?? 0) +
      answers.reduce((sum, answer) => sum + answer.hintCount, 0),
    lastPracticed: new Date().toISOString(),
  };

  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}
