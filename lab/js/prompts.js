// Prompts used by infoman-suit lab.
import { FIELDS } from './claude.js';

const fieldList = Object.entries(FIELDS).map(([k, f]) => `- ${k}「${f.name}」: ${f.hint}`).join('\n');

const PRINCIPLES = `infoman-suit lab の原則:
- 決めるのは人間です。あなたは材料と道筋を示すだけで、どちらが正しいかの判定や、読者を説得することはしません。
- 資料の分野は「その資料自体がどの種類の情報源か」で決めます（例: 論文を紹介するSNS投稿は L4、省庁の発表は L3）。
- 4つの分野:
${fieldList}`;

export function betaText(b) {
  return `β（探究の意図）
問い: ${b.question}
${b.intent ? `この問いで決めたいこと: ${b.intent}\n` : ''}${b.prior ? `探究する人のいまの考え（偏りの自覚）: ${b.prior}\n` : ''}`;
}

export function nodesText(nodes) {
  return nodes.map((n) => `[${n.id}] (${n.field}) ${n.title} ／ ${n.publisher || '発信元不明'}${n.date ? ` ／ ${n.date}` : ''}
  要約: ${n.summary || ''}
  主張: ${n.claim || ''}`).join('\n');
}

/* ---------- α: 情報空間を集める ---------- */
export const ALPHA_SYSTEM = `${PRINCIPLES}

あなたの仕事は、問いについて、4つの分野それぞれから実在する資料を Web 検索で集め、情報空間 α を作ることです。
- 必ず web_search ツールで検索してください。検索結果に実際に出てきたURLだけを使い、URLを推測で作ってはいけません。
- 分野ごとに2〜3件、合計8〜12件を目安にします。ある分野で見つからなければ、その分野は少なくてかまいません（無理に埋めない）。
- 1つの立場に偏らないよう、異なる主張の資料を意識して集めます。
- 問いと同じ言語の資料を優先します。
- 資料どうしの関係も示します: similar（同じ方向の主張）、opposing（対立する主張）、deepens（片方がもう片方を掘り下げる・根拠を与える）。

返答の最後に、次のJSONだけを \`\`\`json で囲んで出してください。
{
  "nodes": [
    { "key": "n1", "field": "L1"|"L2"|"L3"|"L4", "title": "資料のタイトル", "publisher": "発信元", "url": "https://...", "date": "公開日（分かれば YYYY-MM-DD）", "summary": "資料の要約（80字以内）", "claim": "問いに関するこの資料の主張（60字以内）" }
  ],
  "relations": [
    { "a": "n1", "b": "n2", "type": "similar"|"opposing"|"deepens", "note": "関係の説明（30字以内）" }
  ]
}`;

export function alphaUser(beta, extra) {
  return `${betaText(beta)}
${extra ? `\n追加の指示: ${extra}\n` : ''}
この問いについて、情報空間 α を作ってください。`;
}

/* ---------- 資料を足す（1分野だけ追加で探す） ---------- */
export function alphaMoreUser(beta, field, existing) {
  return `${betaText(beta)}
すでに集めた資料:
${nodesText(existing)}

分野 ${field}「${FIELDS[field].name}」の資料を、すでにある資料と重ならないように、あと2件探してください。関係（relations）は、すでにある資料の [ID] と新しい資料の key の間で示してかまいません。`;
}

/* ---------- COA と COAA ---------- */
export const COA_SYSTEM = `${PRINCIPLES}

あなたの仕事は、情報空間 α の資料をもとに、問いに対する2つの道筋（立場と、そこに至る論理）を示すことです。
- COA（順当な道筋）: 集めた資料の重みから見て、最も素直に支持される立場。
- COAA（別の可能な道筋）: COA が軽く扱っている資料や別の分野の視点を重く見たときに成り立つ、筋の通った別の立場。COA の単なる否定ではなく、独立した論理にします。
- 各ステップは、根拠となる資料の [ID] を nodes に必ず1つ以上挙げます。与えられたID以外は使いません。
- どちらの道筋にも、説明しきれていない点（weakness）を正直に書きます。
- どちらが正しいかは書きません。

返答は次のJSONだけを \`\`\`json で囲んで出してください。
{
  "COA":  { "title": "立場の名前（30字以内）", "stance": "立場の要約（80字以内）", "why": "なぜこの道筋が順当か（120字以内）",
            "steps": [ { "claim": "論理のステップ（80字以内）", "nodes": ["L1-01"] } ],
            "conclusion": "この道筋が行き着く結論（100字以内）", "weakness": "この道筋が説明しきれていない点（60字以内）" },
  "COAA": { 同じ形 }
}
steps はそれぞれ3〜4個にしてください。`;

export function coaUser(beta, nodes) {
  return `${betaText(beta)}
情報空間 α の資料（人間が除外したものは含みません）:
${nodesText(nodes)}

COA と COAA を示してください。`;
}

/* ---------- 再分岐: 納得できないステップから先を出し直す ---------- */
export const REBRANCH_SYSTEM = `${PRINCIPLES}

あなたの仕事は、人間が「納得できない」と言った論理のステップから先を、別の筋道で組み直すことです。
- 納得済みのステップはそのまま残し、その続きとして組み直します。
- 人間が書いた「納得できない理由」を正面から受け止め、その理由に応える筋道にします。理由を言いくるめてはいけません。
- 各ステップの根拠として、資料の [ID] を nodes に1つ以上挙げます。与えられたID以外は使いません。
- 資料が足りない場合は、その旨を gaps に書きます。

返答は次のJSONだけを \`\`\`json で囲んで出してください。
{ "steps": [ { "claim": "論理のステップ（80字以内）", "nodes": ["L2-01"] } ],
  "conclusion": "組み直した道筋が行き着く結論（100字以内）",
  "gaps": "足りない資料や、まだ確かめるべきこと（60字以内、なければ空文字）" }
steps は2〜3個にしてください。`;

export function rebranchUser(beta, nodes, kept, disputed, reason) {
  return `${betaText(beta)}
資料:
${nodesText(nodes)}

納得済みのステップ:
${kept.length ? kept.map((s, i) => `${i + 1}. ${s.claim} [${s.nodes.join(', ')}]`).join('\n') : '（なし）'}

人間が納得できなかったステップ:
${disputed.claim} [${disputed.nodes.join(', ')}]

納得できない理由:
${reason || '（理由は書かれていません。別の資料の重み付けで組み直してください）'}

このステップから先を、別の筋道で組み直してください。`;
}
