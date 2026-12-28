// Stable error categories shared by the test review, writing/speaking labs and
// the progress report. The UI translates the key; the database stores the id.
export const ERROR_CATEGORY_LABEL_KEYS = {
  vocab: 'errVocab',
  paraphrase: 'errParaphrase',
  question_misread: 'errQuestionMisread',
  trap: 'errTrap',
  time: 'errTime',
  spelling: 'errSpelling',
  grammar: 'errGrammar',
  understanding: 'errUnderstanding',
  fluency: 'errFluency',
  structure: 'errStructure',
  pronunciation: 'errPronunciation',
  careless: 'errCareless',
  other: 'errOther',
}

export function errorLabelKey(category) {
  return ERROR_CATEGORY_LABEL_KEYS[category] || 'errOther'
}
