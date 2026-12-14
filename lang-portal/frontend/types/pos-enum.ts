export enum PartOfSpeech {
  NOUN = "noun",
  VERB = "verb",
  ADJECTIVE = "adjective",
  ADVERB = "adverb",
  PARTICLE = "particle",
  CONJUNCTION = "conjunction",
  INTERJECTION = "interjection",
  AUXILIARY = "auxiliary",
  PREFIX = "prefix",
  SUFFIX = "suffix",
  COUNTER = "counter",
  EXPRESSION = "expression",
  UNCLASSIFIED = "unclassified",
}

export const PARTS_OF_SPEECH = Object.values(PartOfSpeech)

export const PART_OF_SPEECH_LABELS: Record<PartOfSpeech, string> = {
  [PartOfSpeech.NOUN]: "Noun",
  [PartOfSpeech.VERB]: "Verb",
  [PartOfSpeech.ADJECTIVE]: "Adjective",
  [PartOfSpeech.ADVERB]: "Adverb",
  [PartOfSpeech.PARTICLE]: "Particle",
  [PartOfSpeech.CONJUNCTION]: "Conjunction",
  [PartOfSpeech.INTERJECTION]: "Interjection",
  [PartOfSpeech.AUXILIARY]: "Auxiliary",
  [PartOfSpeech.PREFIX]: "Prefix",
  [PartOfSpeech.SUFFIX]: "Suffix",
  [PartOfSpeech.COUNTER]: "Counter",
  [PartOfSpeech.EXPRESSION]: "Expression",
  [PartOfSpeech.UNCLASSIFIED]: "Unclassified",
}

export function isValidPartOfSpeech(value: string): value is PartOfSpeech {
  return Object.values(PartOfSpeech).includes(value as PartOfSpeech)
}
