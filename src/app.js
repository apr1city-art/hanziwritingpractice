import { sets } from "./data/sets.js";
import { createHanziQuizCell, loadCharacterData } from "./recognition/hanzi-writer.js";
import { createSession, initialState, reducer } from "./state.js";
import {
  loadHiddenSetIds,
  loadImportedSets,
  removeImportedSet,
  saveHiddenSetIds,
  saveImportedSet,
} from "./storage/imported-sets.js";
import {
  getStarredWordKey,
  getStarredWords,
  loadProgress,
  loadSettings,
  loadStarredWordKeys,
  recordSession,
  saveSettings,
  toggleStarredWord,
} from "./storage/settings.js";

const COMPLETION_TOAST_DURATION = 800;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function parseImportedWords(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(`JSONを読み込めませんでした: ${error.message}`);
  }

  const words = Array.isArray(parsed) ? parsed : parsed?.words;
  if (!Array.isArray(words) || words.length === 0) {
    throw new Error("JSONには1語以上の words 配列が必要です。");
  }

  return words.map((word, index) => {
    const hanzi = typeof word?.hanzi === "string" ? word.hanzi.trim() : "";
    const pinyin = typeof word?.pinyin === "string" ? word.pinyin.trim() : "";
    const meaning = typeof word?.meaning === "string" ? word.meaning.trim() : "";
    if (!hanzi || !pinyin || !meaning) {
      throw new Error(`${index + 1}語目に hanzi・pinyin・meaning が必要です。`);
    }
    return { hanzi, pinyin, meaning };
  });
}

function selectedSet(state, availableSets = sets) {
  return availableSets.find((set) => set.id === state.selectedSetId);
}

function currentQuestion(state) {
  return state.session?.questions[state.session.currentIndex];
}

function homeScreen(availableSets, importFeedback, confirmDeleteSet, deleteError) {
  const progress = loadProgress();
  return `
    <section class="screen">
      <header class="page-heading">
        <p class="eyebrow">HANZI NOTEBOOK</p>
        <h1>中国語を書いて覚えよう</h1>
        <p class="muted">練習するセットを選んでください。</p>
      </header>
      <div class="home-actions">
        <button class="import-button" data-action="choose-import">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v11m0 0 4-4m-4 4-4-4" />
            <path d="M4 16v4h16v-4" />
          </svg>
          <span>問題セットをインポート</span>
        </button>
        <input id="import-file" type="file" accept=".json,application/json" hidden />
      </div>
      ${importFeedback
        ? `<p class="import-feedback ${importFeedback.type}" role="status">${escapeHtml(importFeedback.message)}</p>`
        : ""}
      <div class="set-grid">
        ${availableSets.map((set) => {
          const stats = progress[set.id];
          return `
            <article class="set-card">
              <button class="set-card-main" data-action="select-set" data-set-id="${escapeHtml(set.id)}">
                <span class="card-mark" aria-hidden="true">${escapeHtml(set.icon ?? "文")}</span>
                <span class="set-card-content">
                  <strong>${escapeHtml(set.title)}</strong>
                  ${set.description ? `<span>${escapeHtml(set.description)}</span>` : ""}
                  <span class="card-meta">
                    ${set.words.length}語
                    <span>${stats
                      ? `${stats.sessions}回練習 · 記録 ${stats.trackedSessions ?? 0}回分：ミス ${stats.totalMistakes ?? 0}回・ヒント ${stats.hints ?? 0}回`
                      : "未学習"}</span>
                  </span>
                </span>
                <span class="card-arrow" aria-hidden="true">›</span>
              </button>
              <button
                class="delete-set-button"
                data-action="request-delete"
                data-set-id="${escapeHtml(set.id)}"
                aria-label="「${escapeHtml(set.title)}」を削除"
                title="「${escapeHtml(set.title)}」を削除"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 6 18 18M18 6 6 18" />
                </svg>
              </button>
            </article>
          `;
        }).join("")}
      </div>
      ${confirmDeleteSet
        ? `
          <div class="delete-modal-backdrop">
            <section class="delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title" tabindex="-1">
              <h2 id="delete-modal-title">この問題セットを削除しますか？</h2>
              <p>「${escapeHtml(confirmDeleteSet.title)}」</p>
              ${deleteError ? `<p class="form-error" role="alert">${escapeHtml(deleteError)}</p>` : ""}
              <div class="delete-modal-actions">
                <button class="secondary-button delete-cancel-button" data-action="cancel-delete">キャンセル</button>
                <button class="primary-button danger-button" data-action="confirm-delete">削除する</button>
              </div>
            </section>
          </div>
        `
        : ""}
      <p class="privacy-note">筆画の照合はこのブラウザー内で行います。漢字データは必要時に読み込みます。</p>
    </section>
  `;
}

function importScreen(words, formError) {
  const firstCharacter = Array.from(words[0]?.hanzi ?? "")[0] ?? "文";
  return `
    <section class="screen narrow-screen">
      <button class="text-button back-button" data-action="cancel-import">‹ セット選択へ</button>
      <header class="page-heading compact-heading">
        <p class="eyebrow">IMPORT SET</p>
        <h1>セット情報</h1>
        <p class="muted">${words.length}語のJSONを読み込みました。</p>
        <p class="import-help">各語に hanzi・pinyin・meaning が必要です。</p>
      </header>
      <form class="options-form" id="import-set-form">
        <label class="field">
          <span>セット名 <small>必須</small></span>
          <input name="title" type="text" maxlength="60" required autocomplete="off" />
        </label>
        <label class="field">
          <span>説明 <small>任意</small></span>
          <textarea name="description" rows="2" maxlength="160"></textarea>
        </label>
        <label class="field">
          <span>アイコンの一文字</span>
          <input name="icon" type="text" maxlength="2" value="${escapeHtml(firstCharacter)}" required autocomplete="off" />
        </label>
        <p class="form-error" id="import-error" role="alert">${formError ? escapeHtml(formError) : ""}</p>
        <button class="primary-button full-button" type="submit">セットを追加</button>
      </form>
    </section>
  `;
}

function optionsScreen(state, availableSets) {
  const set = selectedSet(state, availableSets);
  if (!set) return homeScreen(availableSets, null);
  const options = state.options;
  const starredCount = getStarredWords(set.id, set.words).length;
  const starredOnly = Boolean(options.starredOnly && starredCount > 0);
  const availableCount = starredOnly ? starredCount : set.words.length;

  return `
    <section class="screen narrow-screen">
      <button class="text-button back-button" data-action="home">‹ セット選択へ</button>
      <header class="page-heading compact-heading">
        <p class="eyebrow">START OPTIONS</p>
        <h1>${escapeHtml(set.title)}</h1>
        <p class="muted" id="question-availability">${availableCount}語から出題します。</p>
      </header>
      <form class="options-form" id="options-form">
        <label class="field">
          <span>出題順</span>
          <select name="order">
            <option value="sequential" ${options.order === "sequential" ? "selected" : ""}>セット順</option>
            <option value="shuffled" ${options.order === "shuffled" ? "selected" : ""}>ランダム</option>
          </select>
        </label>
        <label class="field">
          <span>出題数 <small id="question-count-max">最大 ${availableCount} 問</small></span>
          <input name="questionCount" type="number" min="1" max="${availableCount}" value="${Math.min(options.questionCount, availableCount)}" />
        </label>
        <label class="starred-only-option ${starredCount === 0 ? "is-disabled" : ""}">
          <input name="starredOnly" type="checkbox" ${starredOnly ? "checked" : ""} ${starredCount === 0 ? "disabled" : ""} />
          <span>スターした語のみ <small>${starredCount}語</small></span>
        </label>
        <p class="form-error" id="options-error" role="alert"></p>
        <button class="primary-button full-button" type="button" data-action="start-session">練習を始める</button>
      </form>
    </section>
  `;
}

function practiceScreen(state, availableSets) {
  const question = currentQuestion(state);
  if (!question) return `<section class="screen"><p>出題データがありません。</p></section>`;
  const session = state.session;
  const answer = session.answers.at(-1);
  const answeredCurrent = session.answers.length > 0 &&
    session.answers.length > session.currentIndex;
  const characters = Array.from(question.hanzi);
  const fourGrid = characters.length >= 3 && characters.length <= 4;
  const gridCellCount = fourGrid ? 4 : characters.length;
  const gridColumns = fourGrid ? 2 : characters.length;
  const writingAreaClass = characters.length === 1
    ? "single-writing-area"
    : fourGrid
      ? "four-writing-area"
      : "multi-writing-area";
  const gridClass = characters.length === 1
    ? "single-character"
    : fourGrid
      ? "four-character-grid"
      : "multi-character";
  const resultMarkup = answeredCurrent && answer
    ? `
      <div class="result-panel" aria-live="polite">
        <div class="result-title">練習完了</div>
      </div>
    `
    : "";

  return `
    <section class="screen practice-screen">
      <div class="practice-topbar">
        <button class="text-button" data-action="finish">途中終了</button>
        <span>${session.currentIndex + 1} / ${session.questions.length}</span>
        <span class="eyebrow">${escapeHtml(selectedSet(state, availableSets)?.title ?? "")}</span>
      </div>
      <header class="prompt-card">
        <p class="eyebrow">意味に合う中国語を書いてください</p>
        <h1 class="prompt-meaning">${escapeHtml(question.meaning)}</h1>
        <p class="prompt-pinyin">${escapeHtml(question.pinyin)}</p>
      </header>
        ${answeredCurrent ? "" : `
        <p id="quiz-load-status" class="quiz-load-status" role="status">
          ${state.quizError ? escapeHtml(state.quizError) : "漢字データを読み込んでいます…"}
        </p>
      `}
      <div
        class="writing-area ${writingAreaClass}"
        style="--character-count: ${gridColumns}"
      >
        <div
          class="character-quiz-grid ${gridClass}"
        >
          ${Array.from({ length: gridCellCount }, (_, index) => {
            if (index >= characters.length) {
              return '<article class="character-quiz-cell empty-character-cell" aria-hidden="true"></article>';
            }
            if (answeredCurrent) {
              const result = answer.characterResults[index];
              return `
                <article class="character-quiz-cell completed-cell">
                  <div class="completed-character">${escapeHtml(result.character)}</div>
                </article>
              `;
            }
            return `
              <article class="character-quiz-cell">
                <div id="hanzi-cell-${index}" class="hanzi-writer-target" aria-label="手書き枠"></div>
                <p id="cell-status-${index}" class="cell-status" role="status" hidden></p>
              </article>
            `;
          }).join("")}
        </div>
        ${answeredCurrent ? "" : `
          <button
            class="erase-button"
            data-action="clear"
            aria-label="手書きを消して最初からやり直す"
            title="消しゴム"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="m3.7 14.3 9.9-9.9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8l-7.5 7.5H7.5l-3.8-3.6a2 2 0 0 1 0-2.8Z" />
              <path d="m8 18 7-7" />
            </svg>
          </button>
        `}
      </div>
      ${answeredCurrent ? "" : `
        <div
          class="hint-controls ${characters.length === 1 ? "single-hint-controls" : fourGrid ? "four-hint-controls" : "multi-hint-controls"}"
          style="--character-count: ${gridColumns}"
        >
          ${characters.map((_, index) => `
            <button class="hint-button" data-action="hint" data-cell-index="${index}">ヒント</button>
          `).join("")}
        </div>
        <div class="skip-action-row ${characters.length === 1 ? "single-skip-action-row" : "multi-skip-action-row"}">
          <button class="skip-action" data-action="skip" aria-label="この問題をスキップ">スキップ</button>
        </div>
      `}
      ${answeredCurrent
        ? `<div class="canvas-actions"><button class="primary-button" data-action="next">${session.currentIndex + 1 === session.questions.length ? "復習へ" : "次へ"}</button></div>`
        : ""}
      ${resultMarkup}
    </section>
  `;
}

function reviewScreen(state, bookmarkError) {
  const answers = state.session?.answers ?? [];
  const starredWordKeys = new Set(
    state.session ? loadStarredWordKeys(state.session.setId) : [],
  );
  const reviewTargets = answers.filter((answer) => answer.totalMistakes > 0 || answer.hintCount > 0);
  const totalMistakes = answers.reduce((sum, answer) => sum + answer.totalMistakes, 0);
  const totalHints = answers.reduce((sum, answer) => sum + answer.hintCount, 0);

  return `
    <section class="screen narrow-screen">
      <header class="page-heading review-heading">
        <p class="eyebrow">SESSION REVIEW</p>
        <h1>練習のまとめ</h1>
        <p class="review-count"><strong>${answers.length}</strong> 問を練習</p>
        <p class="review-totals">ミス ${totalMistakes}回 · ヒント ${totalHints}回</p>
      </header>
      ${answers.length === 0
        ? `<p class="empty-state">今回は回答がありませんでした。</p>`
        : `<div class="review-list">
            ${answers.map((answer, index) => {
              const isStarred = starredWordKeys.has(getStarredWordKey(answer.question));
              const starAction = isStarred ? "スターを外す" : "スターを付ける";
              return `
                <article class="review-item">
                  <span class="review-mark">${index + 1}</span>
                  <div>
                    <strong class="review-hanzi">${escapeHtml(answer.question.hanzi)}</strong>
                    <span class="review-detail">ミス ${answer.totalMistakes}回 · ヒント ${answer.hintCount}回</span>
                  </div>
                  <button
                    class="star-toggle ${isStarred ? "is-starred" : ""}"
                    data-action="toggle-star"
                    data-answer-index="${index}"
                    aria-label="${starAction}: ${escapeHtml(answer.question.hanzi)}"
                    aria-pressed="${isStarred}"
                    title="${starAction}"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path d="m12 3 2.76 5.59 6.17.9-4.47 4.36 1.06 6.15L12 17.1l-5.52 2.9 1.06-6.15-4.47-4.36 6.17-.9L12 3Z" />
                    </svg>
                  </button>
                </article>
              `;
            }).join("")}
          </div>`
      }
      ${state.storageError ? `<p class="error-message storage-error" role="alert">${escapeHtml(state.storageError)}</p>` : ""}
      ${bookmarkError ? `<p class="error-message storage-error" role="alert">${escapeHtml(bookmarkError)}</p>` : ""}
      <div class="review-actions">
        <button class="primary-button" data-action="retry-missed" ${reviewTargets.length === 0 ? "disabled" : ""}>ミス・ヒントのあった問題を再練習 (${reviewTargets.length})</button>
        <button class="secondary-button" data-action="home">セット選択へ戻る</button>
      </div>
    </section>
  `;
}

function screenMarkup(
  state,
  availableSets,
  importFeedback,
  pendingImportWords,
  importFormError,
  confirmDeleteSet,
  deleteError,
  bookmarkError,
) {
  switch (state.screen) {
    case "import":
      return importScreen(pendingImportWords, importFormError);
    case "options":
      return optionsScreen(state, availableSets);
    case "practice":
      return practiceScreen(state, availableSets);
    case "review":
      return reviewScreen(state, bookmarkError);
    default:
      return homeScreen(availableSets, importFeedback, confirmDeleteSet, deleteError);
  }
}

export function startApp(root) {
  if (!root) throw new Error("アプリの表示先 #app が見つかりません。");

  let importedSets = [];
  let hiddenSetIds = new Set();
  let importFeedback = null;
  let pendingImportWords = null;
  let importFormError = null;
  let confirmDeleteSet = null;
  let deleteError = null;
  let bookmarkError = null;
  const setLoadErrors = [];
  try {
    importedSets = loadImportedSets();
  } catch (error) {
    console.error("保存済みの問題セットを読み込めませんでした", error);
    setLoadErrors.push(`保存済みの問題セットを読み込めませんでした: ${error.message}`);
  }
  try {
    hiddenSetIds = new Set(loadHiddenSetIds());
  } catch (error) {
    console.error("削除済みの問題セット情報を読み込めませんでした", error);
    setLoadErrors.push(`削除済みの問題セット情報を読み込めませんでした: ${error.message}`);
  }
  if (setLoadErrors.length > 0) {
    importFeedback = { type: "error", message: setLoadErrors.join(" ") };
  }

  let state = {
    ...initialState,
    options: loadSettings(),
  };
  let quizWriters = [];
  let quizHintHandlers = [];
  let quizRenderId = 0;

  function getAvailableSets() {
    return [...sets, ...importedSets].filter((set) => !hiddenSetIds.has(set.id));
  }

  function hasCurrentAnswer() {
    return state.session &&
      state.session.answers.length > state.session.currentIndex;
  }

  function render() {
    quizRenderId += 1;
    for (const writer of quizWriters) writer.cancelQuiz();
    quizWriters = [];
    quizHintHandlers = [];

    const renderId = quizRenderId;
    const shouldMountQuiz = state.screen === "practice" && state.session && !hasCurrentAnswer();
    if (shouldMountQuiz) {
      state = reducer(state, { type: "SET_QUIZ_STATUS", status: "loading" });
    }

    root.innerHTML = screenMarkup(
      state,
      getAvailableSets(),
      importFeedback,
      pendingImportWords,
      importFormError,
      confirmDeleteSet,
      deleteError,
      bookmarkError,
    );
    if (confirmDeleteSet) {
      root.querySelector(".delete-cancel-button")?.focus({ preventScroll: true });
    }
    if (shouldMountQuiz) mountQuiz(currentQuestion(state), renderId);
  }

  function dispatch(action) {
    state = reducer(state, action);
    render();
  }

  async function mountQuiz(question, renderId) {
    const characters = Array.from(question.hanzi);
    const status = root.querySelector("#quiz-load-status");

    try {
      const characterData = await Promise.all(characters.map(loadCharacterData));
      if (renderId !== quizRenderId) return;

      const completedResults = new Array(characters.length);
      const currentStrokeIndices = characters.map(() => 0);
      const hintCounts = characters.map(() => 0);
      const hintPending = characters.map(() => false);
      let isSubmitting = false;

      const mountedCells = characters.map((character, index) => {
        const target = root.querySelector(`#hanzi-cell-${index}`);
        const cellStatus = root.querySelector(`#cell-status-${index}`);
        const hintButton = root.querySelector(`[data-cell-index="${index}"]`);

        if (!target || !cellStatus || !hintButton) {
          throw new Error(`書き取り枠を作成できませんでした (${index + 1})`);
        }

        return createHanziQuizCell(target, character, characterData[index], {
          onCorrectStroke(data) {
            if (renderId !== quizRenderId) return;
            currentStrokeIndices[index] = data.strokeNum + 1;
          },
          onComplete(summary) {
            if (renderId !== quizRenderId || completedResults[index]) return;

            completedResults[index] = {
              character,
              totalMistakes: summary.totalMistakes,
              strokeCount: characterData[index].strokes.length,
              hintCount: hintCounts[index],
            };
            hintButton.disabled = true;

            const completedCount = completedResults.filter(Boolean).length;
            if (completedCount === characters.length && !isSubmitting) {
              isSubmitting = true;
              const answer = {
                question,
                characterResults: completedResults,
                totalMistakes: completedResults.reduce((sum, result) => sum + result.totalMistakes, 0),
                totalStrokes: completedResults.reduce((sum, result) => sum + result.strokeCount, 0),
                hintCount: hintCounts.reduce((sum, count) => sum + count, 0),
              };
              state = reducer(state, { type: "SUBMIT_ANSWER", answer });

              const overlay = document.createElement("div");
              overlay.className = "completion-overlay";
              overlay.setAttribute("role", "status");
              overlay.innerHTML = '<span class="completion-check">⭕️</span>';
              root.querySelector(".practice-screen").append(overlay);
              for (const control of root.querySelectorAll("button")) control.disabled = true;

              window.setTimeout(() => {
                if (renderId !== quizRenderId) return;
                if (state.session.currentIndex + 1 >= state.session.questions.length) {
                  showReview();
                } else {
                  dispatch({ type: "NEXT_QUESTION" });
                }
              }, COMPLETION_TOAST_DURATION);
            }
          },
        });
      });

      quizWriters = mountedCells.map(({ writer }) => writer);
      quizHintHandlers = mountedCells.map(({ writer }, index) => async () => {
        if (
          renderId !== quizRenderId ||
          hintPending[index] ||
          completedResults[index]
        ) return;

        const strokeIndex = currentStrokeIndices[index];
        if (strokeIndex >= characterData[index].strokes.length) return;

        const hintButton = root.querySelector(`[data-cell-index="${index}"]`);
        const target = root.querySelector(`#hanzi-cell-${index}`);
        hintPending[index] = true;
        if (hintButton) hintButton.disabled = true;
        if (target) target.style.pointerEvents = "none";

        try {
          await writer.highlightStroke(strokeIndex);
          if (renderId !== quizRenderId) return;
          hintCounts[index] += 1;
        } catch (error) {
          console.error("次の画のヒントを表示できませんでした", error);
          const cellStatus = root.querySelector(`#cell-status-${index}`);
          if (cellStatus) {
            cellStatus.hidden = false;
            cellStatus.textContent = "ヒントを表示できませんでした。もう一度お試しください。";
          }
        } finally {
          hintPending[index] = false;
          if (renderId === quizRenderId) {
            if (hintButton && !completedResults[index]) hintButton.disabled = false;
            if (target) target.style.pointerEvents = "";
          }
        }
      });

      await Promise.all(mountedCells.map(({ ready }) => ready));
      if (renderId === quizRenderId && status) {
        state = reducer(state, { type: "SET_QUIZ_STATUS", status: "ready" });
        if (!hasCurrentAnswer()) status.remove();
      }
    } catch (error) {
      if (renderId !== quizRenderId) return;
      for (const writer of quizWriters) writer.cancelQuiz();
      quizWriters = [];

      const message = error instanceof Error ? error.message : String(error);
      state = reducer(state, {
        type: "SET_QUIZ_STATUS",
        status: "error",
        error: message,
      });
      if (status) status.textContent = `漢字データを読み込めませんでした: ${message}`;
      console.error("Hanzi Writerのクイズを初期化できませんでした", error);
    }
  }

  function updateQuestionLimit() {
    const form = root.querySelector("#options-form");
    const set = selectedSet(state, getAvailableSets());
    if (!form || !set) return;

    const starredOnly = form.elements.namedItem("starredOnly").checked;
    const availableCount = starredOnly
      ? getStarredWords(set.id, set.words).length
      : set.words.length;
    const questionCount = form.elements.namedItem("questionCount");
    questionCount.max = String(Math.max(availableCount, 1));
    if (Number(questionCount.value) > availableCount) {
      questionCount.value = String(availableCount);
    }

    root.querySelector("#question-count-max").textContent = `最大 ${availableCount} 問`;
    root.querySelector("#question-availability").textContent = `${availableCount}語から出題します。`;
  }

  function updateOptionsFromForm() {
    const form = root.querySelector("#options-form");
    if (!form) return;

    const set = selectedSet(state, getAvailableSets());
    const data = new FormData(form);
    const starredOnly = data.get("starredOnly") === "on";
    const words = starredOnly ? getStarredWords(set.id, set.words) : set.words;
    if (words.length === 0) {
      root.querySelector("#options-error").textContent = "スターした語がありません。レビュー画面でスターを付けてください。";
      return false;
    }

    const questionCount = Number(data.get("questionCount"));
    if (!Number.isInteger(questionCount) || questionCount < 1) {
      root.querySelector("#options-error").textContent = "出題数は1以上の整数にしてください。";
      return false;
    }

    const options = {
      order: data.get("order"),
      questionCount: Math.min(questionCount, words.length),
      starredOnly,
    };

    try {
      saveSettings(options);
      dispatch({ type: "UPDATE_OPTIONS", options });
      return true;
    } catch (error) {
      root.querySelector("#options-error").textContent = `設定を保存できませんでした: ${error.message}`;
      return false;
    }
  }

  function showReview() {
    let storageError = null;
    try {
      if (state.session) recordSession(state.session.setId, state.session.answers);
    } catch (error) {
      console.error("練習結果を保存できませんでした", error);
      storageError = "練習結果をこの端末に保存できませんでした。";
    }
    dispatch({ type: "SHOW_REVIEW", storageError });
  }

  function saveImportForm() {
    const form = root.querySelector("#import-set-form");
    if (!form || !pendingImportWords) return;

    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const icon = String(data.get("icon") ?? "").trim();

    if (!title) {
      importFormError = "セット名を入力してください。";
    } else if (Array.from(icon).length !== 1) {
      importFormError = "アイコンは一文字で入力してください。";
    } else {
      const importedSet = {
        id: `imported-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        title,
        description,
        icon,
        words: pendingImportWords,
      };

      try {
        importedSets = saveImportedSet(importedSet);
        pendingImportWords = null;
        importFormError = null;
        importFeedback = { type: "success", message: `「${title}」を追加しました。` };
        state = { ...state, screen: "home" };
        render();
        return;
      } catch (error) {
        importFormError = `保存できませんでした: ${error.message}`;
      }
    }

    const errorElement = root.querySelector("#import-error");
    if (errorElement) errorElement.textContent = importFormError;
  }

  function closeDeleteDialog() {
    const setId = confirmDeleteSet?.id;
    confirmDeleteSet = null;
    deleteError = null;
    render();
    const deleteButton = [...root.querySelectorAll('[data-action="request-delete"]')]
      .find((button) => button.dataset.setId === setId);
    deleteButton?.focus({ preventScroll: true });
  }

  function deleteConfirmedSet() {
    if (!confirmDeleteSet) return;

    try {
      if (sets.some((set) => set.id === confirmDeleteSet.id)) {
        const updatedIds = new Set(hiddenSetIds);
        updatedIds.add(confirmDeleteSet.id);
        saveHiddenSetIds([...updatedIds]);
        hiddenSetIds = updatedIds;
      } else {
        importedSets = removeImportedSet(confirmDeleteSet.id);
      }

      importFeedback = {
        type: "success",
        message: `「${confirmDeleteSet.title}」を削除しました。`,
      };
      confirmDeleteSet = null;
      deleteError = null;
    } catch (error) {
      deleteError = `削除できませんでした: ${error.message}`;
    }
    render();
  }

  root.addEventListener("change", async (event) => {
    if (event.target.id === "import-file") {
      const input = event.target;
      const file = input.files?.[0];
      if (!file) return;

      try {
        pendingImportWords = parseImportedWords(await file.text());
        importFormError = null;
        importFeedback = null;
        state = { ...state, screen: "import" };
      } catch (error) {
        pendingImportWords = null;
        importFeedback = {
          type: "error",
          message: error instanceof Error ? error.message : String(error),
        };
        state = { ...state, screen: "home" };
      } finally {
        input.value = "";
      }

      render();
      return;
    }

    if (event.target.closest("#options-form")) {
      if (event.target.name === "starredOnly") updateQuestionLimit();
      updateOptionsFromForm();
    }
  });

  root.addEventListener("submit", (event) => {
    if (event.target.id !== "import-set-form") return;
    event.preventDefault();
    saveImportForm();
  });

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && confirmDeleteSet) {
      event.preventDefault();
      closeDeleteDialog();
    }
  });

  root.addEventListener("click", async (event) => {
    if (confirmDeleteSet && event.target.classList.contains("delete-modal-backdrop")) {
      closeDeleteDialog();
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;

    switch (button.dataset.action) {
      case "select-set":
        dispatch({ type: "SELECT_SET", setId: button.dataset.setId });
        break;
      case "home":
        bookmarkError = null;
        dispatch({ type: "GO_HOME" });
        break;
      case "choose-import":
        root.querySelector("#import-file")?.click();
        break;
      case "cancel-import":
        pendingImportWords = null;
        importFormError = null;
        state = { ...state, screen: "home" };
        render();
        break;
      case "request-delete": {
        const set = getAvailableSets().find((item) => item.id === button.dataset.setId);
        if (set) {
          confirmDeleteSet = { id: set.id, title: set.title };
          deleteError = null;
          render();
        }
        break;
      }
      case "cancel-delete":
        closeDeleteDialog();
        break;
      case "confirm-delete":
        deleteConfirmedSet();
        break;
      case "finish":
        showReview();
        break;
      case "start-session": {
        if (!updateOptionsFromForm()) return;
        const set = selectedSet(state, getAvailableSets());
        const words = state.options.starredOnly
          ? getStarredWords(set.id, set.words)
          : set.words;
        bookmarkError = null;
        dispatch({
          type: "START_SESSION",
          session: createSession(set.id, words, state.options),
        });
        break;
      }
      case "clear":
        render();
        break;
      case "hint": {
        const cellIndex = Number(button.dataset.cellIndex);
        if (Number.isInteger(cellIndex)) await quizHintHandlers[cellIndex]?.();
        break;
      }
      case "toggle-star": {
        const answerIndex = Number(button.dataset.answerIndex);
        const answer = state.session?.answers[answerIndex];
        if (!Number.isInteger(answerIndex) || !answer) break;

        try {
          toggleStarredWord(state.session.setId, answer.question);
          bookmarkError = null;
        } catch (error) {
          console.error("スター状態を保存できませんでした", error);
          bookmarkError = "スター状態を保存できませんでした。";
        }
        render();
        break;
      }
      case "skip":
        if (state.session.currentIndex + 1 >= state.session.questions.length) {
          showReview();
        } else {
          dispatch({ type: "NEXT_QUESTION" });
        }
        break;
      case "next":
        if (state.session.currentIndex + 1 >= state.session.questions.length) {
          showReview();
        } else {
          dispatch({ type: "NEXT_QUESTION" });
        }
        break;
      case "retry-missed": {
        const missed = state.session.answers
          .filter((answer) => answer.totalMistakes > 0 || answer.hintCount > 0)
          .map((answer) => answer.question);
        if (missed.length > 0) {
          dispatch({
            type: "RETRY_MISSED",
            session: createSession(state.session.setId, missed, {
              ...state.options,
              order: "shuffled",
            }),
          });
        }
        break;
      }
    }
  });

  render();
}
