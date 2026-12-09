import type { Language } from "@/types";

const TAMIL_NAME_MAP: Record<string, string> = {
  "sarash akka": "சரஸ் அக்கா",
  rubi: "ரூபி",
  niju: "நிஜு",
  "rithu rani": "ரிது ராணி",
  sanjana: "சஞ்சனா",
  usha: "உஷா",
  roshini: "ரோஷினி",
  "sangeetha i": "சங்கீதா I",
  periyanga: "பெரியங்கா",
  kanjan: "காஞ்சன்",
  akshara: "அக்ஷரா",
  "arukani amma": "அறுகாணி அம்மா",
  karanthi: "கரந்தி",
  bindhu: "பிந்து",
  angeetha: "அங்கீதா",
  kuspuu: "குஷ்பு",
  "rani akka": "ராணி அக்கா",
  gungun: "குங்குன்",
  sudha: "சுதா",
  rathiga: "ராதிகா",
  rakhi: "ராக்கி",
  karina: "கரீனா",
  baby: "பேபி",
  sumadhevi: "சுமதேவி",
  lakshmi: "லட்சுமி",
  seetha: "சீதா",
  vanthana: "வந்தனா",
  rina: "ரீனா",
  "sangeetha ii": "சங்கீதா II",
  "soni ii": "சோனி II",
  poongodi: "பூங்கொடி",
  subbamma: "சுப்பம்மா",
  ratha: "ராதா",
  nirmala: "நிர்மலா",
  rohini: "ரோகிணி",
  kusi: "குஷி",
  pooja: "பூஜா",
  mantha: "மந்தா",
  sanddheui: "சந்தேவி",
  pauitha: "பவிதா",
  sanju: "சஞ்சு",
  rani: "ராணி",
  sawithri: "சாவித்திரி",
  poolmadhi: "பூல்மதி",
  lalitha: "லலிதா",
  prema: "பிரேமா",
  muscan: "முஸ்கான்",
  nisha: "நிஷா",
  riyaa: "ரியா",
  jiyaa: "ஜியா",
  "riya 2": "ரியா 2",
  naina: "நைனா",
  kalyani: "கல்யாணி",
  "shankar mama": "சங்கர் மாமா",
  navanithan: "நவநீதன்",
  suthir: "சுதிர்",
  chottan: "சோட்டான்",
  kamalesh: "கமலேஷ்",
  abthesh: "அப்தேஷ்",
  "alam bhai": "ஆலம் பாய்",
  sarmesh: "சர்மேஷ்",
  groutham: "கௌதம்",
  raj: "ராஜ்",
  sumithra: "சுமித்ரா",
  anitha: "அனிதா",
  "senthil kumar": "செந்தில் குமார்",
  "kavitha devi": "கவிதா தேவி",
};

const ADDRESS_PHRASE_MAP: Array<[RegExp, string]> = [
  [/Avinashi Road,\s*Tiruppur/gi, "அவிநாசி சாலை, திருப்பூர்"],
  [/Palladam Road,\s*Tiruppur/gi, "பல்லடம் சாலை, திருப்பூர்"],
  [/Mangalam Road,\s*Tiruppur/gi, "மங்கலம் சாலை, திருப்பூர்"],
  [/Kangeyam Cross Road,\s*Tiruppur/gi, "காங்கேயம் குறுக்கு சாலை, திருப்பூர்"],
  [/Dharapuram Road,\s*Tiruppur/gi, "தாராபுரம் சாலை, திருப்பூர்"],
  [/PN Road,\s*Tiruppur/gi, "பி.என். சாலை, திருப்பூர்"],
  [/Veerapandi,\s*Tiruppur/gi, "வீரபாண்டி, திருப்பூர்"],
  [/Perumanallur,\s*Tiruppur/gi, "பெருமாநல்லூர், திருப்பூர்"],
  [/Factory Main Gate/gi, "தொழிற்சாலை முதன்மை நுழைவாயில்"],
  [/Tiruppur/gi, "திருப்பூர்"],
  [/Tamil Nadu/gi, "தமிழ்நாடு"],
];

const DEVICE_NAME_MAP: Record<string, string> = {
  "main gate essl terminal": "முதன்மை நுழைவாயில் ESSL கருவி",
  "main gate entrance": "முதன்மை நுழைவாயில்",
  "stitching floor a": "தையல் பிரிவு A",
  "cutting & finishing bay": "கட்டிங் & பினிஷிங் பிரிவு",
  "packing & warehouse gate": "பேக்கிங் & கிடங்கு வாயில்",
};

// Simple phonetic Latin -> Tamil fallback for newly added custom employee names
const CONSONANT_DIGRAPHS: Array<[string, string]> = [
  ["sh", "ஷ"],
  ["th", "த"],
  ["dh", "த"],
  ["ch", "ச"],
  ["bh", "ப"],
  ["ph", "ப"],
  ["kh", "க"],
  ["gh", "க"],
  ["ng", "ங"],
  ["nj", "ஞ"],
  ["zh", "ழ"],
  ["k", "க"],
  ["g", "க"],
  ["c", "க"],
  ["s", "ச"],
  ["j", "ஜ"],
  ["t", "ட"],
  ["d", "ட"],
  ["n", "ந"],
  ["p", "ப"],
  ["b", "ப"],
  ["m", "ம"],
  ["y", "ய"],
  ["r", "ர"],
  ["l", "ல"],
  ["v", "வ"],
  ["w", "வ"],
  ["h", "ஹ"],
  ["z", "ஜ"],
  ["f", "ப"],
];

const VOWEL_SIGNS: Array<[string, string, string]> = [
  ["aa", "ஆ", "ா"],
  ["ai", "ஐ", "ை"],
  ["au", "ஔ", "ௌ"],
  ["ou", "ஔ", "ௌ"],
  ["ee", "ஈ", "ீ"],
  ["oo", "ஊ", "ூ"],
  ["a", "அ", ""],
  ["i", "இ", "ி"],
  ["u", "உ", "ு"],
  ["e", "எ", "ெ"],
  ["o", "ஒ", "ொ"],
];

function transliterateWordToTamil(word: string): string {
  if (!word) return word;
  // Preserve numerals, Roman numerals (I, II), and existing Tamil text
  if (/^([IVX]+|\d+)$/i.test(word) || /[\u0B80-\u0BFF]/.test(word)) {
    return word;
  }

  const lower = word.toLowerCase();
  let i = 0;
  let out = "";

  while (i < lower.length) {
    let matchedConsonant: [string, string] | null = null;
    for (const entry of CONSONANT_DIGRAPHS) {
      if (lower.startsWith(entry[0], i)) {
        matchedConsonant = entry;
        break;
      }
    }

    if (matchedConsonant) {
      let base = matchedConsonant[1];
      i += matchedConsonant[0].length;
      if (base === "ந" && i > matchedConsonant[0].length) {
        base = "ன";
      }

      let matchedVowel: [string, string, string] | null = null;
      for (const v of VOWEL_SIGNS) {
        if (lower.startsWith(v[0], i)) {
          matchedVowel = v;
          break;
        }
      }

      if (matchedVowel) {
        out += base + matchedVowel[2];
        i += matchedVowel[0].length;
      } else {
        out += base + "்";
      }
      continue;
    }

    let matchedVowel: [string, string, string] | null = null;
    for (const v of VOWEL_SIGNS) {
      if (lower.startsWith(v[0], i)) {
        matchedVowel = v;
        break;
      }
    }
    if (matchedVowel) {
      out += matchedVowel[1];
      i += matchedVowel[0].length;
      continue;
    }

    out += word[i];
    i += 1;
  }

  return out;
}

export function transliterateToTamil(text: string): string {
  return text
    .split(/(\s+)/)
    .map((part) => (/^\s+$/.test(part) ? part : transliterateWordToTamil(part)))
    .join("");
}

export function getLocalizedName(
  name: string,
  language: Language,
  explicitTamilName?: string
): string {
  if (!name) return name;
  if (language === "en") return name;
  if (explicitTamilName?.trim()) return explicitTamilName.trim();
  if (/[\u0B80-\u0BFF]/.test(name)) return name;

  const exact = TAMIL_NAME_MAP[name.trim().toLowerCase()];
  if (exact) return exact;

  return transliterateToTamil(name);
}

export function getLocalizedAddress(
  address: string,
  language: Language
): string {
  if (!address || language === "en") return address;
  let result = address;
  for (const [pattern, replacement] of ADDRESS_PHRASE_MAP) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export function getLocalizedDeviceName(
  deviceName: string,
  language: Language
): string {
  if (!deviceName || language === "en") return deviceName;
  return DEVICE_NAME_MAP[deviceName.trim().toLowerCase()] || deviceName;
}

export function matchesNameSearch(
  englishName: string,
  query: string,
  explicitTamilName?: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (englishName.toLowerCase().includes(q)) return true;
  const tamilName = getLocalizedName(englishName, "ta", explicitTamilName);
  return tamilName.toLowerCase().includes(q);
}
