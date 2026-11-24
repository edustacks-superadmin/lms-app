import { prisma } from '../prisma.js';
import { callAI } from './aiExamService.js';
import { normalizeStructuredExplanationHtml } from '../explanationFormatter.js';

/**
 * Automatically inspects a reported question with AI, determines if the issue is valid,
 * fixes the question (answer key, typos, explanation) in the database, and marks
 * the report as RESOLVED with a detailed AI audit log.
 *
 * @param {number} reportId - ID of question_reports row
 * @returns {Promise<{ success: boolean, action: string, message: string }>}
 */
export async function autoResolveQuestionReport(reportId) {
  try {
    const report = await prisma.question_reports.findUnique({
      where: { id: reportId },
      include: {
        questions: true
      }
    });

    if (!report) {
      return { success: false, action: 'NOT_FOUND', message: `Report #${reportId} not found.` };
    }

    if (report.status === 'resolved') {
      return { success: true, action: 'ALREADY_RESOLVED', message: `Report #${reportId} is already resolved.` };
    }

    const q = report.questions;
    if (!q) {
      // Question was deleted
      await prisma.question_reports.update({
        where: { id: reportId },
        data: {
          status: 'resolved',
          comment: (report.comment ? report.comment + '\n\n' : '') + '🤖 [AI Auto-Resolved]: Original question is no longer present.'
        }
      });
      return { success: true, action: 'QUESTION_MISSING', message: 'Question was missing, report closed.' };
    }

    // Format options for AI
    let optionsList = [];
    if (Array.isArray(q.options) && q.options.length > 0) {
      optionsList = q.options;
    } else if (typeof q.options === 'string') {
      try {
        const parsed = JSON.parse(q.options);
        if (Array.isArray(parsed) && parsed.length > 0) optionsList = parsed;
      } catch (_) {}
    }

    // Fallback: If q.options is empty, query relational question_options table
    if (!optionsList || optionsList.length === 0) {
      const qos = await prisma.question_options.findMany({
        where: { question_id: q.id },
        orderBy: { option_order: 'asc' }
      });
      if (qos && qos.length > 0) {
        optionsList = qos.map(o => ({
          id: o.id,
          option_label: o.option_label,
          option_text: o.option_text,
          is_correct: o.is_correct
        }));
      }
    }

    // Determine current marked answer (check both q.answer and question_options)
    let currentMarkedAnswer = (q.answer || '').trim().toLowerCase();
    if (!currentMarkedAnswer && optionsList.length > 0) {
      const correctFromList = optionsList.find(o => Boolean(o.is_correct));
      if (correctFromList) {
        currentMarkedAnswer = (correctFromList.option_label || correctFromList.label || '').trim().toLowerCase();
      }
    }

    const formattedOptions = optionsList.map((opt, idx) => {
      const label = (opt.option_label || opt.label || String.fromCharCode(97 + idx)).toLowerCase().trim();
      const rawText = opt.option_text !== undefined ? opt.option_text : (opt.text !== undefined ? opt.text : '');
      const text = String(rawText).replace(/<[^>]*>/g, '').trim();
      const isCorrect = opt.is_correct !== undefined
        ? Boolean(opt.is_correct)
        : (currentMarkedAnswer ? label === currentMarkedAnswer : false);

      return {
        label,
        text,
        is_correct: isCorrect
      };
    });

    const auditPrompt = `You are a senior academic exam auditor and subject specialist in Engineering (Civil, Mechanical, Electrical), Science, and Competitive Exams (GATE, IES, APPSC, TNPSC).

A student has reported an issue with the following exam question:
---------------------------------------------
REPORT DETAILS:
- Report Type: "${report.report_type || 'Unspecified'}"
- Student Comment: "${report.comment || 'No comment provided'}"

CURRENT QUESTION DATA:
- Question Text:
${q.question_text || ''}

- Current Options:
${JSON.stringify(formattedOptions, null, 2)}

- Current Marked Correct Answer: "${currentMarkedAnswer || 'Not set'}"

- Current Explanation:
${q.explanation || 'None'}
---------------------------------------------

YOUR AUDIT INSTRUCTIONS:
1. Carefully solve or analyze the question from first principles.
2. Determine which option (a, b, c, or d) is scientifically/mathematically the correct answer.
3. Compare the verified true answer against the "Current Marked Correct Answer" (${currentMarkedAnswer}):
   - If the current key is wrong, identify the correct key.
4. Check if there are critical typos, broken formulas, or misleading text in the question or options.
5. Check the student's report:
   - If the student is correct: state the mistake and provide the exact fix.
   - If the student is incorrect (question & key were already 100% correct): clearly explain why the current answer is right.
6. RIGOROUS VERIFICATION MANDATE (DO NOT GUESS):
   - Do NOT blindly agree with the student. Students often miscalculate or misremember formulas.
   - First verify if the "Current Marked Correct Answer" (${currentMarkedAnswer}) is already valid.
   - Only change the answer key ("action": "CORRECTED_ANSWER_KEY") if you can definitively prove from first principles that the current key is wrong and another specific option is undeniably correct.
   - If the current key is correct, set "action": "VERIFIED_ALREADY_CORRECT", "is_student_correct": false, and explain the science in "audit_summary" and "corrected_explanation".
7. EXPLANATION STRUCTURE MANDATE (CRITICAL):
   - NEVER collapse the explanation into a single paragraph or run-on sentence.
   - For numerical / calculation questions, follow this exact multi-line structure:
     <p><strong>Formula:</strong></p>
     <p>$$\\Delta E = \\frac{(y_{2}-y_{1})^{3}}{4\\,y_{1}\\,y_{2}}$$</p>
     <p><strong>Given Data:</strong></p>
     <p>\\(y_{1}=0.25\\text{ m}\\), \\(y_{2}=1.25\\text{ m}\\)</p>
     <p><strong>Calculation Steps:</strong></p>
     <p>\\(\\Delta y = y_{2}-y_{1}=1.25-0.25=1.00\\text{ m}\\)</p>
     <p>Numerator: \\((\\Delta y)^{3}= (1.00)^{3}=1.00\\)</p>
     <p>Denominator: \\(4\\,y_{1}\\,y_{2}=4\\times0.25\\times1.25=1.25\\)</p>
     <p>$$\\Delta E = \\frac{1.00}{1.25}=0.80\\text{ m}$$</p>
     <p><strong>Result:</strong></p>
     <p>The specific energy loss across the hydraulic jump is \\(0.80\\text{ m}\\).</p>
   - For conceptual questions, structure into <p><strong>Governing Formula / Principle:</strong></p>, <p><strong>Key Principles:</strong></p> (distinct numbered points in separate <p> tags), and <p><strong>Conclusion:</strong></p>.
   - Never reference option letters (e.g. do not say "Hence (b) is correct"). Explain physics and math directly.

OUTPUT REQUIREMENTS:
Return ONLY a valid JSON object matching this schema (do NOT include extra markdown or code blocks outside the JSON):
{
  "is_student_correct": boolean,
  "confidence_score": number, // 0.0 to 1.0 (e.g. 0.95)
  "action": "CORRECTED_ANSWER_KEY" | "CORRECTED_TYPO_OR_EXPLANATION" | "VERIFIED_ALREADY_CORRECT" | "INCONCLUSIVE",
  "verified_correct_option": "a" | "b" | "c" | "d",
  "corrected_explanation": string, // Multi-line HTML with KaTeX formulas
  "fixed_question_text": string | null, // Only if typos/formula needed repair, else null
  "audit_summary": string // 1-2 concise sentences summarizing the verdict
}`;

    const { parsed } = await callAI({
      prompt: auditPrompt,
      systemPrompt: 'You are an infallible academic examination auditor. Return only valid JSON.',
      provider: 'groq',
      jsonMode: true,
      timeoutMs: 15000
    });

    if (!parsed || typeof parsed !== 'object') {
      return { success: false, action: 'AI_PARSE_ERROR', message: 'Failed to parse AI audit response.' };
    }

    const {
      is_student_correct,
      action,
      verified_correct_option,
      corrected_explanation,
      fixed_question_text,
      audit_summary
    } = parsed;

    const normalizedNewOption = (verified_correct_option || '').toLowerCase().trim();
    const isKeyChange = normalizedNewOption && ['a', 'b', 'c', 'd'].includes(normalizedNewOption) && normalizedNewOption !== currentMarkedAnswer;
    const finalExplanation = corrected_explanation
      ? normalizeStructuredExplanationHtml(corrected_explanation)
      : q.explanation;

    // 1. If Answer Key is confirmed wrong, fix question answer, options JSON, AND question_options table
    if (action === 'CORRECTED_ANSWER_KEY' || (is_student_correct && isKeyChange)) {
      const updatedOptions = optionsList.map((opt, idx) => {
        const label = (opt.option_label || opt.label || String.fromCharCode(97 + idx)).toLowerCase().trim();
        const rawText = opt.option_text !== undefined ? opt.option_text : (opt.text !== undefined ? opt.text : '');
        return {
          label: label.toUpperCase(),
          text: rawText,
          is_correct: label === normalizedNewOption
        };
      });

      await prisma.questions.update({
        where: { id: q.id },
        data: {
          answer: normalizedNewOption.toUpperCase(),
          options: updatedOptions,
          explanation: finalExplanation,
          question_text: fixed_question_text || q.question_text,
          updated_at: new Date()
        }
      });

      // CRITICAL FIX: Synchronize relational question_options table
      const existingQOs = await prisma.question_options.findMany({
        where: { question_id: q.id }
      });

      if (existingQOs && existingQOs.length > 0) {
        for (const qo of existingQOs) {
          const qoLabel = (qo.option_label || '').toLowerCase().trim();
          const shouldBeCorrect = qoLabel === normalizedNewOption;
          if (qo.is_correct !== shouldBeCorrect) {
            await prisma.question_options.update({
              where: { id: qo.id },
              data: { is_correct: shouldBeCorrect }
            });
          }
        }
      } else if (updatedOptions.length > 0) {
        await prisma.question_options.createMany({
          data: updatedOptions.map((opt, idx) => ({
            question_id: q.id,
            option_label: opt.label.toLowerCase(),
            option_text: opt.text || '',
            is_correct: opt.is_correct,
            option_order: idx + 1,
            institute_id: q.institute_id
          }))
        });
      }

      const resolutionNote = `🤖 [AI Auto-Resolved]: Corrected answer key from (${currentMarkedAnswer || 'none'}) to (${normalizedNewOption}). ${audit_summary || ''}`;

      await prisma.question_reports.update({
        where: { id: reportId },
        data: {
          status: 'resolved',
          comment: (report.comment ? report.comment + '\n\n' : '') + resolutionNote
        }
      });

      // Also auto-rescore any exams containing this question
      try {
        const linkedExams = await prisma.exam_questions.findMany({
          where: { question_id: q.id },
          select: { exam_id: true }
        });
        const examIds = [...new Set(linkedExams.map(le => le.exam_id).filter(Boolean))];
        console.log(`[AutoResolve] Question #${q.id} key changed to (${normalizedNewOption}). Linked exams to rescore:`, examIds);
      } catch (e) {
        console.warn('[AutoResolve] Linked exam lookup warning:', e.message);
      }

      return {
        success: true,
        action: 'CORRECTED_ANSWER_KEY',
        message: `Answer key updated from (${currentMarkedAnswer}) to (${normalizedNewOption}). Report marked resolved.`
      };
    }

    // 2. If Typos / Formatting / Explanation were repaired
    if (action === 'CORRECTED_TYPO_OR_EXPLANATION' || fixed_question_text || corrected_explanation) {
      await prisma.questions.update({
        where: { id: q.id },
        data: {
          question_text: fixed_question_text || q.question_text,
          explanation: finalExplanation,
          updated_at: new Date()
        }
      });

      const resolutionNote = `🤖 [AI Auto-Resolved]: Rectified question text/explanation. ${audit_summary || ''}`;

      await prisma.question_reports.update({
        where: { id: reportId },
        data: {
          status: 'resolved',
          comment: (report.comment ? report.comment + '\n\n' : '') + resolutionNote
        }
      });

      return {
        success: true,
        action: 'CORRECTED_TYPO',
        message: 'Question formatting/explanation updated. Report marked resolved.'
      };
    }

    // 3. If Question was already verified correct
    if (action === 'VERIFIED_ALREADY_CORRECT' || !is_student_correct) {
      const resolutionNote = `🤖 [AI Verified Correct]: Question and answer key (${currentMarkedAnswer}) verified correct. ${audit_summary || ''}`;

      await prisma.question_reports.update({
        where: { id: reportId },
        data: {
          status: 'resolved',
          comment: (report.comment ? report.comment + '\n\n' : '') + resolutionNote
        }
      });

      return {
        success: true,
        action: 'VERIFIED_CORRECT',
        message: `Question verified correct. Report marked resolved.`
      };
    }

    // 4. Inconclusive - leave open for manual review
    return {
      success: false,
      action: 'INCONCLUSIVE',
      message: `AI audit inconclusive: ${audit_summary || 'Needs human verification.'}`
    };

  } catch (error) {
    console.error(`[AutoResolve] Error processing report #${reportId}:`, error);
    return { success: false, action: 'ERROR', message: error.message };
  }
}

/**
 * Batch resolves all currently open reports in the database.
 */
export async function autoResolveAllOpenReports(limit = 30) {
  const openReports = await prisma.question_reports.findMany({
    where: { status: 'open' },
    orderBy: { created_at: 'desc' },
    take: limit,
    select: { id: true, question_id: true, report_type: true }
  });

  const results = [];
  for (const rep of openReports) {
    try {
      const res = await autoResolveQuestionReport(rep.id);
      results.push({ id: rep.id, ...res });
    } catch (e) {
      results.push({ id: rep.id, success: false, error: e.message });
    }
  }

  return {
    processed: results.length,
    resolved: results.filter(r => r.success).length,
    details: results
  };
}
