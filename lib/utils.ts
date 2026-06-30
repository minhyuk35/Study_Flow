import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const questionNoisePhrases = [
  "에대해서",
  "에대해",
  "대해서",
  "대해",
  "설명해줘",
  "설명해주세요",
  "설명",
  "알려줘",
  "알려주세요",
  "정리해줘",
  "정리해주세요",
  "정리",
  "뭐야",
  "뭔데",
  "뭔지",
  "무엇",
  "뭐",
  "의미",
  "뜻",
  "종류",
  "차이",
  "비교",
  "좀",
  "줘",
  "해줘",
];

const trailingParticlesPattern =
  /(에서|으로|로|까지|부터|보다|처럼|같이|이나|나|은|는|이|가|을|를|의|에|와|과|도|만|요)$/u;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalizeQuestion(input: string) {
  let normalized = input.toLowerCase().normalize("NFKC");

  for (const phrase of questionNoisePhrases.sort(
    (left, right) => right.length - left.length
  )) {
    normalized = normalized.replaceAll(phrase, "");
  }

  normalized = normalized
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/\s+/g, "");

  while (trailingParticlesPattern.test(normalized)) {
    normalized = normalized.replace(trailingParticlesPattern, "");
  }

  return normalized.trim();
}
