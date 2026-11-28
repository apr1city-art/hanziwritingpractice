import HanziWriter from "hanzi-writer";

const characterDataCache = new Map();

export function loadCharacterData(character) {
  if (!characterDataCache.has(character)) {
    const dataPromise = HanziWriter.loadCharacterData(character).catch((error) => {
      characterDataCache.delete(character);
      throw error;
    });
    characterDataCache.set(character, dataPromise);
  }

  return characterDataCache.get(character);
}

export function createHanziQuizCell(target, character, characterData, callbacks) {
  const writer = HanziWriter.create(target, character, {
    width: 280,
    height: 280,
    padding: 18,
    charDataLoader: () => characterData,
    showCharacter: false,
    showOutline: false,
    showHintAfterMisses: false,
    highlightOnComplete: false,
  });

  const ready = writer.quiz({
    showHintAfterMisses: false,
    onMistake: callbacks.onMistake,
    onCorrectStroke: callbacks.onCorrectStroke,
    onComplete: callbacks.onComplete,
  });

  return { writer, ready };
}
