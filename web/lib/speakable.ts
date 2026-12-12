// Tahtaya yazılan matematik gösterimini sesli okunacak Türkçeye çevirir: "3^5 · 3 ≠ 3^15" → "3 üssü 5 çarpı 3 eşit değildir 3 üssü 15".
// Ses motorları "^", "·", "≠" gibi işaretleri okuyamıyor ya da tuhaf okuyor.
const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

export function toSpoken(input: string): string {
  let s = input;
  // Üst simgeler: x² → x^2
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => "^" + [...m].map((c) => SUP[c]).join(""));
  // (2^3)^3 → parantez içinde 2^3, parantezin ^3
  for (let i = 0; i < 3; i++) s = s.replace(/\(([^()]+)\)\s*\^/g, " parantez içinde $1, parantezin ^");
  // Üsler: 2^(-4), 2^-4, 2^n
  s = s.replace(/\^\s*\(\s*([-−]?\s*[\p{L}\d.,/+]+)\s*\)/gu, " üssü $1 ");
  s = s.replace(/\^\s*([-−]?[\p{L}\d.,]+)/gu, " üssü $1 ");
  s = s.replace(/√\s*\(([^()]+)\)/g, " karekök $1 ").replace(/√/g, " karekök ");
  s = s.replace(/%\s*(\d)/g, "yüzde $1");
  s = s.replace(/≠/g, " eşit değildir ").replace(/≈/g, " yaklaşık eşittir ");
  s = s.replace(/≤|<=/g, " küçük eşittir ").replace(/≥|>=/g, " büyük eşittir ");
  s = s.replace(/(?<=[\d\p{L})\s])<(?=[\s\d\p{L}(])/gu, " küçüktür ").replace(/(?<=[\d\p{L})\s])>(?=[\s\d\p{L}(])/gu, " büyüktür ");
  s = s.replace(/=/g, " eşittir ");
  s = s.replace(/[·×∙⋅]|(?<=[\d)\s])\*(?=[\s\d(])/g, " çarpı ").replace(/÷/g, " bölü ");
  // Kesir: 3/4, a/b, (..)/(..) ; "ve/veya" gibi kelimelere dokunmaz
  s = s.replace(/(?<=[\d)]|(?<!\p{L})\p{L})\s*\/\s*(?=[\d(]|\p{L}(?!\p{L}))/gu, " bölü ");
  s = s.replace(/\+/g, " artı ");
  // Eksi: sayılar arasında ve işlemlerden sonra gelen negatif sayı
  s = s.replace(/(?<=[\d)])\s*[-−]\s*(?=[\d(])/g, " eksi ");
  s = s.replace(/(^|[\s(,]|üssü|eşittir|çarpı|bölü|artı)\s*[-−]\s*(?=[\d\p{L}(])/gu, "$1 eksi ");
  s = s.replace(/[()]/g, " ");
  return s.replace(/\s+([.,;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
}
