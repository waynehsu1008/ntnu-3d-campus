// 新生任務：走到指定建築附近就算抵達。
// mode "all"：所有目標都要去過；mode "any"：去過其中一個即可。

/**
 * @param {{targets:string[], mode?:'all'|'any'}} quest
 * @param {Set<string>|string[]} visited 已抵達過的地點 id
 */
export function isQuestComplete(quest, visited) {
  const set = visited instanceof Set ? visited : new Set(visited);
  if (!quest.targets.length) return false;
  return quest.mode === 'any' ? quest.targets.some((t) => set.has(t)) : quest.targets.every((t) => set.has(t));
}

/** 回傳任務進度 {done, total} */
export function questProgress(quest, visited) {
  const set = visited instanceof Set ? visited : new Set(visited);
  if (quest.mode === 'any') return { done: isQuestComplete(quest, set) ? 1 : 0, total: 1 };
  return { done: quest.targets.filter((t) => set.has(t)).length, total: quest.targets.length };
}

/**
 * 玩家抵達某地點後，回傳「這次新完成」的任務
 * @returns {{visited:Set<string>, newlyCompleted:object[]}}
 */
export function visitPlace(quests, visited, placeId) {
  const before = new Set(visited);
  const after = new Set(visited);
  after.add(placeId);
  const newlyCompleted = quests.filter((q) => !isQuestComplete(q, before) && isQuestComplete(q, after));
  return { visited: after, newlyCompleted };
}

/** 下一個尚未完成的任務；全部完成回傳 null */
export function nextQuest(quests, visited) {
  return quests.find((q) => !isQuestComplete(q, visited)) ?? null;
}
