// 路人對話：依路人與聊天次數挑一句話。有進行中的任務時，第一句優先給任務提示。

/**
 * 稱呼依路人模型的性別挑（男生叫學長、女生叫學姊），roles 分成 m／f 兩組。
 * @param {{roles:{m:string[], f:string[]}, greetings:string[], tips:string[]}} data
 * @param {{npcSeed:number, talkCount:number, gender?:'m'|'f', quest?:{title:string, hint:string}|null}} ctx
 * @returns {{speaker:string, text:string}}
 */
export function pickLine(data, { npcSeed, talkCount, gender = 'm', quest = null }) {
  const n = Math.abs(Math.floor(npcSeed));
  const roles = data.roles[gender === 'f' ? 'f' : 'm'];
  const speaker = roles[n % roles.length];
  // 每個路人第一次聊天：打招呼＋目前任務提示
  if (talkCount === 0 && quest) {
    const hi = data.greetings[n % data.greetings.length];
    return { speaker, text: `${hi}你在找「${quest.title.replace(/^找到/, '')}」嗎？${quest.hint}` };
  }
  // 之後輪流講小提示；不同路人從不同的地方開始，比較不會重複
  const tip = data.tips[(n * 7 + talkCount) % data.tips.length];
  return { speaker, text: tip };
}
