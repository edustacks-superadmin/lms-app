import { prisma } from '../prisma.js';
import { callAI } from './aiExamService.js';

/**
 * Normalizes options list from various DB formats into a unified array.
 */
export function normalizeOptions(rawOptions, rawQuestionOptions = [], answerKey = '') {
  let list = [];
  if (Array.isArray(rawOptions) && rawOptions.length > 0) {
    list = rawOptions;
  } else if (typeof rawOptions === 'string') {
    try {
      const parsed = JSON.parse(rawOptions);
      if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
    } catch (_) {}
  }

  // Fallback to question_options table rows
  if (list.length === 0 && Array.isArray(rawQuestionOptions) && rawQuestionOptions.length > 0) {
    list = rawQuestionOptions.map((o) => ({
      id: o.id,
      option_label: o.option_label,
      option_text: o.option_text,
      is_correct: o.is_correct
    }));
  }

  const normalizedAnswerKey = (answerKey || '').trim().toLowerCase();

  return list.map((opt, idx) => {
    const label = (opt.option_label || opt.label || String.fromCharCode(97 + idx)).toLowerCase().trim();
    const rawText = opt.option_text !== undefined ? opt.option_text : (opt.text !== undefined ? opt.text : '');
    const isCorrect = opt.is_correct !== undefined
      ? Boolean(opt.is_correct)
      : (normalizedAnswerKey ? label === normalizedAnswerKey : false);

    return {
      id: opt.id,
      option_label: label,
      option_text: String(rawText).trim(),
      is_correct: isCorrect
    };
  });
}

/**
 * Analyzes options for common giveaway tells (length asymmetry, "or" bridges, parenthetical shields).
 */
export function analyzeOptionFlaws(options = []) {
  if (!options || options.length < 2) return { hasFlaws: false, flaws: [] };

  const correctOpt = options.find(o => o.is_correct);
  if (!correctOpt) return { hasFlaws: false, flaws: [] };

  const correctText = (correctOpt.option_text || '').replace(/<[^>]*>/g, '').trim();
  const wrongOpts = options.filter(o => !o.is_correct);
  const wrongTexts = wrongOpts.map(o => (o.option_text || '').replace(/<[^>]*>/g, '').trim());

  const flaws = [];
  const avgWrongLen = wrongTexts.reduce((acc, t) => acc + t.length, 0) / (wrongTexts.length || 1);
  const correctLen = correctText.length;

  // 1. Length Asymmetry: correct option is 2x+ longer than wrong options
  if (correctLen >= 2.0 * avgWrongLen && correctLen >= 25 && avgWrongLen <= 30) {
    flaws.push(`Length Asymmetry: Correct answer (${correctLen} chars) is ${(correctLen / (avgWrongLen || 1)).toFixed(1)}x longer than distractors (avg ${Math.round(avgWrongLen)} chars).`);
  }

  // 2. Conjunction "Or / And" Bridge
  const hasOrInCorrect = /\b(or)\b/i.test(correctText);
  const hasOrInWrong = wrongTexts.some(wt => /\b(or)\b/i.test(wt));
  if (hasOrInCorrect && !hasOrInWrong) {
    flaws.push('Conjunction Giveaway: Correct answer uses an "or" bridge, while distractors are single isolated terms.');
  }

  // 3. Parenthetical Shield
  const hasParenInCorrect = /\([^)]+\)/.test(correctText);
  const hasParenInWrong = wrongTexts.some(wt => /\([^)]+\)/.test(wt));
  if (hasParenInCorrect && !hasParenInWrong) {
    flaws.push('Parenthetical Shield: Correct answer has qualifying brackets "(...)" giving away examiner hesitation.');
  }

  // 4. Option Bloat: Options contain full definitions or trailing clauses
  const hasDefinitionBloat = options.some(o => {
    const t = (o.option_text || '').replace(/<[^>]*>/g, '').trim();
    return t.length > 45 && (/, (the|a|an|which|where|as|is|in|for)\b/i.test(t) || /\b(is defined as|refers to|is a process of|constructed with)\b/i.test(t));
  });
  if (hasDefinitionBloat) {
    flaws.push('Option Bloat: Options contain embedded definitions, trailing clauses, or explanatory sentences rather than concise competitive exam terms.');
  }

  return {
    hasFlaws: flaws.length > 0,
    flaws,
    correctOptionLabel: correctOpt.option_label.toUpperCase(),
    ratio: avgWrongLen > 0 ? (correctLen / avgWrongLen).toFixed(1) : 1
  };
}

/**
 * Balances MCQ distractors using AI, preserving the correct answer and question text.
 */
export async function balanceQuestionOptions({
  questionId,
  questionData,
  provider = 'groq',
  apply = false
}) {
  try {
    let q = questionData;
    let rawQOs = [];

    if (questionId) {
      const dbQ = await prisma.questions.findUnique({
        where: { id: parseInt(questionId, 10) },
        include: { question_options: { orderBy: { option_order: 'asc' } } }
      });
      if (!dbQ) {
        return { success: false, error: `Question #${questionId} not found.` };
      }
      q = dbQ;
      rawQOs = dbQ.question_options || [];
    }

    if (!q) {
      return { success: false, error: 'No question data provided.' };
    }

    const normalizedOpts = normalizeOptions(q.options, rawQOs, q.answer);
    if (!normalizedOpts || normalizedOpts.length < 2) {
      return { success: false, error: 'Question must have at least 2 options to balance.' };
    }

    const correctOpt = normalizedOpts.find(o => o.is_correct);
    if (!correctOpt) {
      return {
        success: false,
        error: 'Cannot balance options: no correct answer key is marked for this question.'
      };
    }

    const cleanQuestionText = (q.question_text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanExplanation = (q.explanation || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const existingFlaws = analyzeOptionFlaws(normalizedOpts);

    const prompt = `You are a premier psychometric exam designer and subject matter expert for high-stakes competitive examinations (GATE, IES, UPSC, SSC JE, State PSCs, TNPSC).

A multiple-choice question (MCQ) currently has poorly balanced distractors (incorrect options) that allow students to guess the correct answer through test-wiseness cues (length asymmetry, giveaway phrasing, parenthetical notes, or lack of plausible depth).

QUESTION DATA:
- Question Text:
${cleanQuestionText}

- Current Options:
${JSON.stringify(normalizedOpts.map(o => ({
  label: o.option_label.toUpperCase(),
  text: o.option_text.replace(/<[^>]*>/g, '').trim(),
  is_correct: o.is_correct
})), null, 2)}

- Verified Correct Option: Option ${correctOpt.option_label.toUpperCase()} (${correctOpt.option_text.replace(/<[^>]*>/g, '').trim()})
- Subject Explanation / Concept:
${cleanExplanation || 'Not provided'}

- Identified Flaws:
${existingFlaws.flaws.length > 0 ? existingFlaws.flaws.join('\n') : 'Distractors are unbalanced in depth/length compared to the correct answer.'}

CRITICAL RULES FOR BALANCING:
1. STRICTLY PRESERVE THE CORRECT OPTION:
   - Option ${correctOpt.option_label.toUpperCase()} MUST remain the correct answer.
   - Do NOT alter the factual or scientific correctness of Option ${correctOpt.option_label.toUpperCase()}.
   - If the correct option currently has explanatory bloat or definitions attached, STRIP the bloat to leave the core term/answer.

2. COMPETITIVE EXAM CONCISENESS & OPTION STRIPPING (MANDATORY):
   - Multiple-choice options in competitive examinations (GATE, ESE, SSC JE, APPSC AEE, TNPSC) MUST be CRISP, DIRECT, and CONCISE: typically 1 to 5 words (or single numbers/formulas/short phrases).
   - NEVER embed definitions, explanatory clauses, or answer rationales into the options (e.g. do NOT say "Eave, the lowest projecting edge of a sloping roof", do NOT say "300 mm, as this depth is sufficient...", do NOT say "Masonry, the art and technique of...").
   - IF EXISTING OPTIONS ARE BLOATED WITH DEFINITIONS OR EXPLANATORY CLAUSES:
     * STRIP THEM DOWN immediately to the pure technical term/value (e.g. "Eave", "Ridge", "Valley", "Hip", "300 mm", "Masonry", "Pointing", "Plastering", "Curing", "Bridges and barrages").
     * Move any valuable definitions into "enriched_explanation" so that the question explanation retains the pedagogical value without bloating the test options!

3. REWRITE & BALANCE ALL INCORRECT DISTRACTORS:
   - Ensure all 4 options are parallel in grammatical form, vocabulary, and technical level.
   - Distractors MUST be plausible and credible to a student who has only partial conceptual understanding.
   - Distractors MUST remain clearly and indisputably INCORRECT from a rigorous engineering/academic standpoint.
   - If the correct option has a conjunction like "or" or compound condition, give the distractors parallel structural phrasing.
   - NEVER inflate distractors into multi-sentence paragraphs to match a long correct option; instead, TRIM the long option to be concise!

4. PRESERVE KA-TEX / LATEX MATH:
   - If equations/numbers are present, format using \\(...\\) for inline math or $$...$$ for block math.

5. FORMAT AS CLEAN HTML:
   - Wrap each option text in <p>...</p>.

OUTPUT FORMAT:
Return ONLY valid JSON matching this schema:
{
  "flaws_detected": string[],
  "balancing_strategy": string,
  "options": [
    {
      "option_label": "a",
      "option_text": "<p>...</p>",
      "is_correct": boolean
    }
  ],
  "enriched_explanation": "optional updated explanation if definitions were stripped from options"
}`;

    const { parsed, provider: usedProvider } = await callAI({
      prompt,
      systemPrompt: 'You are an infallible examination psychometrician and engineering professor. Return valid JSON only.',
      provider,
      jsonMode: true,
      timeoutMs: 18000
    });

    if (!parsed || !Array.isArray(parsed.options) || parsed.options.length !== normalizedOpts.length) {
      return { success: false, error: 'AI failed to produce balanced options.' };
    }

    // Verify safeguard: Ensure the correct option label is STILL marked correct and matches the original
    const resultCorrectOpt = parsed.options.find(o => Boolean(o.is_correct));
    const targetCorrectLabel = correctOpt.option_label.toLowerCase();

    // Re-verify and enforce label alignment
    const finalizedOptions = parsed.options.map((opt, idx) => {
      const orig = normalizedOpts[idx] || {};
      const label = (opt.option_label || orig.option_label || String.fromCharCode(97 + idx)).toLowerCase().trim();
      const shouldBeCorrect = label === targetCorrectLabel;
      return {
        id: orig.id,
        option_label: label,
        option_text: opt.option_text || orig.option_text,
        is_correct: shouldBeCorrect
      };
    });

    // If apply is requested and we have a questionId, persist immediately to DB
    if (apply && questionId) {
      await applyBalancedOptions(questionId, finalizedOptions, parsed.enriched_explanation || null);
    }

    return {
      success: true,
      questionId: questionId ? parseInt(questionId, 10) : null,
      flawsDetected: parsed.flaws_detected || existingFlaws.flaws,
      balancingStrategy: parsed.balancing_strategy || 'Balanced distractor lengths and technical vocabulary.',
      originalOptions: normalizedOpts,
      balancedOptions: finalizedOptions,
      enrichedExplanation: parsed.enriched_explanation || null,
      provider: usedProvider
    };

  } catch (error) {
    console.error('[AIOptionBalancer] Error:', error);
    return { success: false, error: error.message || 'Failed to balance options.' };
  }
}

/**
 * Persists balanced options into both questions table and question_options relational table.
 */
export async function applyBalancedOptions(questionId, balancedOptions, updatedExplanation = null) {
  const qId = parseInt(questionId, 10);
  if (!qId || !Array.isArray(balancedOptions) || balancedOptions.length === 0) {
    throw new Error('Invalid question ID or options array');
  }

  const correctOpt = balancedOptions.find(o => Boolean(o.is_correct));
  const answerKey = correctOpt ? correctOpt.option_label.toUpperCase() : null;

  const formattedJsonOptions = balancedOptions.map((opt, idx) => ({
    label: (opt.option_label || String.fromCharCode(97 + idx)).toUpperCase(),
    text: opt.option_text || ''
  }));

  const updateData = {
    options: formattedJsonOptions,
    answer: answerKey,
    updated_at: new Date()
  };
  if (updatedExplanation && typeof updatedExplanation === 'string' && updatedExplanation.trim().length > 10) {
    updateData.explanation = updatedExplanation.trim();
  }

  // 1. Update questions table
  await prisma.questions.update({
    where: { id: qId },
    data: updateData
  });

  // 2. Synchronize relational question_options table
  const existingQOs = await prisma.question_options.findMany({
    where: { question_id: qId },
    orderBy: { option_order: 'asc' }
  });

  if (existingQOs && existingQOs.length > 0) {
    for (const qo of existingQOs) {
      const qoLabel = (qo.option_label || '').toLowerCase().trim();
      const matchingNewOpt = balancedOptions.find(
        bo => bo.option_label.toLowerCase().trim() === qoLabel
      );

      if (matchingNewOpt) {
        await prisma.question_options.update({
          where: { id: qo.id },
          data: {
            option_text: matchingNewOpt.option_text,
            is_correct: Boolean(matchingNewOpt.is_correct)
          }
        });
      }
    }
  } else {
    // Insert if no question_options existed
    await prisma.question_options.createMany({
      data: balancedOptions.map((opt, idx) => ({
        question_id: qId,
        option_label: opt.option_label.toLowerCase(),
        option_text: opt.option_text || '',
        is_correct: Boolean(opt.is_correct),
        option_order: idx + 1
      }))
    });
  }

  return { success: true };
}
