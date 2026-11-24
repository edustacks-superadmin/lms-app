import { NextResponse } from 'next/server';
import {
  balanceQuestionOptions,
  applyBalancedOptions,
  analyzeOptionFlaws
} from '@/lib/server/aiOptionBalancerService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      questionId,
      questionIds,
      questionData,
      provider = 'groq',
      apply = false,
      balancedOptions
    } = body;

    // Case 1: Directly applying pre-reviewed balanced options for a single question
    if (apply && questionId && Array.isArray(balancedOptions) && balancedOptions.length > 0) {
      await applyBalancedOptions(questionId, balancedOptions);
      return NextResponse.json({
        success: true,
        message: `Options successfully balanced and applied to question #${questionId}.`
      });
    }

    // Case 2: Batch processing multiple question IDs
    if (Array.isArray(questionIds) && questionIds.length > 0) {
      const results = [];
      for (const qId of questionIds) {
        try {
          const res = await balanceQuestionOptions({
            questionId: qId,
            provider,
            apply
          });
          results.push({ questionId: qId, ...res });
        } catch (err) {
          results.push({ questionId: qId, success: false, error: err.message });
        }
      }

      const successful = results.filter(r => r.success);
      return NextResponse.json({
        success: true,
        total: questionIds.length,
        processed: successful.length,
        results
      });
    }

    // Case 3: Single question (either by questionId or in-memory questionData)
    const result = await balanceQuestionOptions({
      questionId,
      questionData,
      provider,
      apply
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json(result);

  } catch (error) {
    console.error('API Error in ai-balance-options:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
