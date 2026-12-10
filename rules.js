// 끝말잇기 판정 — V1(game.js)과 V2(v2/game.js)가 함께 씀.
// V1 game.js 에 있던 코드를 그대로 옮긴 것. 판정 규칙을 바꾸려면 이 파일 하나만 고치면 됨.

// ---------- 한글 처리 ----------
const HANGUL_START = 0xac00;
const isHangulWord = (w) => /^[가-힣]+$/.test(w);

function decompose(ch) {
  const code = ch.charCodeAt(0) - HANGUL_START;
  return { cho: Math.floor(code / 588), jung: Math.floor((code % 588) / 28), jong: code % 28 };
}
function compose({ cho, jung, jong }) {
  return String.fromCharCode(HANGUL_START + cho * 588 + jung * 28 + jong);
}

// 두음법칙: 녀→여, 력→역, 라→나 등
function dueum(ch) {
  const d = decompose(ch);
  const iyVowels = [2, 6, 7, 12, 17, 20]; // ㅑ ㅕ ㅖ ㅛ ㅠ ㅣ
  if (d.cho === 5) return compose({ ...d, cho: iyVowels.includes(d.jung) ? 11 : 2 }); // ㄹ
  if (d.cho === 2 && iyVowels.includes(d.jung)) return compose({ ...d, cho: 11 });     // ㄴ
  return null;
}

function allowedStarts(lastChar) {
  const alt = dueum(lastChar);
  return alt ? [lastChar, alt] : [lastChar];
}

// ---------- 단어 판정 ----------
// 문제가 있으면 안내 문구를, 괜찮으면 null 을 돌려줌. (V1 addWord 의 검사 순서·문구 그대로)

// 단어 자체 검사: 한글인지, 두 글자 이상인지, 이미 쓴 단어인지
function checkWordShape(word, usedWords) {
  if (!isHangulWord(word)) return '한글 단어만 입력할 수 있어요.';
  if (word.length < 2) return '두 글자 이상 입력해 주세요.';
  if (usedWords.includes(word)) return `'${word}'는 이미 사용한 단어예요.`;
  return null;
}

// 끝말 잇기 검사: 앞 단어 끝 글자(두음법칙 포함)로 시작하는지
function checkWordChain(word, prevWord) {
  const starts = allowedStarts(prevWord.slice(-1));
  if (!starts.includes(word[0])) return `'${starts.join("' 또는 '")}'(으)로 시작해야 해요.`;
  return null;
}
