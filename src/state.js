export const defaultOptions = {
  order: "sequential",
  questionCount: 10,
  starredOnly: false,
};

export const initialState = {
  screen: "home",
  selectedSetId: null,
  options: defaultOptions,
  quizStatus: "idle",
  quizError: null,
  storageError: null,
  session: null,
};

export function createSession(setId, words, options) {
  const questions = [...words];

  if (options.order === "shuffled") {
    for (let index = questions.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [questions[index], questions[swapIndex]] = [questions[swapIndex], questions[index]];
    }
  }

  return {
    setId,
    questions: questions.slice(0, Math.max(1, options.questionCount)),
    currentIndex: 0,
    answers: [],
  };
}

export function reducer(state, action) {
  switch (action.type) {
    case "SELECT_SET":
      return { ...state, selectedSetId: action.setId, screen: "options" };
    case "UPDATE_OPTIONS":
      return { ...state, options: { ...state.options, ...action.options } };
    case "START_SESSION":
      return {
        ...state,
        screen: "practice",
        session: action.session,
        quizStatus: "idle",
        quizError: null,
      };
    case "SET_QUIZ_STATUS":
      return { ...state, quizStatus: action.status, quizError: action.error ?? null };
    case "SUBMIT_ANSWER":
      if (!state.session) return state;
      return {
        ...state,
        session: {
          ...state.session,
          answers: [...state.session.answers, action.answer],
        },
        quizStatus: "ready",
        quizError: null,
      };
    case "NEXT_QUESTION":
      if (!state.session) return state;
      return {
        ...state,
        session: {
          ...state.session,
          currentIndex: state.session.currentIndex + 1,
        },
        quizStatus: "idle",
        quizError: null,
      };
    case "SHOW_REVIEW":
      return {
        ...state,
        screen: "review",
        quizStatus: "idle",
        quizError: null,
        storageError: action.storageError ?? null,
      };
    case "RETRY_MISSED":
      return {
        ...state,
        screen: "practice",
        session: action.session,
        quizStatus: "idle",
        quizError: null,
      };
    case "GO_HOME":
      return {
        ...state,
        screen: "home",
        selectedSetId: null,
        session: null,
        quizStatus: "idle",
        quizError: null,
      };
    default:
      return state;
  }
}
