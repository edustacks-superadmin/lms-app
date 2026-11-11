/**
 * Reconstructs exam question items in the exact order shown to the student.
 * Uses saved `questionOrder` first, with a fallback to `exam_answers` order
 * for legacy randomized mobile attempts recorded before `question_order` existed.
 */
export function orderExamItems(
  items = [],
  {
    questionOrder = null,
    answers = null,
    randomizeQuestions = false,
    getQuestionId = (item) => item?.question_id ?? item?.id,
  } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return items || [];

  let preferredIds = null;
  if (Array.isArray(questionOrder) && questionOrder.length > 0) {
    preferredIds = questionOrder;
  } else if (randomizeQuestions && Array.isArray(answers) && answers.length > 0) {
    preferredIds = answers.map((a) => a?.question_id).filter((v) => v != null);
  }

  if (!preferredIds || preferredIds.length === 0) {
    return items;
  }

  const byQuestionId = new Map();
  for (const item of items) {
    const qId = Number(getQuestionId(item));
    if (!Number.isNaN(qId) && !byQuestionId.has(qId)) {
      byQuestionId.set(qId, item);
    }
  }

  const ordered = [];
  const usedIds = new Set();
  for (const rawId of preferredIds) {
    const qId = Number(rawId);
    if (Number.isNaN(qId) || usedIds.has(qId)) continue;
    const match = byQuestionId.get(qId);
    if (match) {
      ordered.push(match);
      usedIds.add(qId);
    }
  }

  for (const item of items) {
    const qId = Number(getQuestionId(item));
    if (Number.isNaN(qId) || !usedIds.has(qId)) {
      ordered.push(item);
      if (!Number.isNaN(qId)) usedIds.add(qId);
    }
  }

  return ordered;
}
