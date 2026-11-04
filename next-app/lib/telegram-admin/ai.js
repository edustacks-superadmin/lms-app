import { DEEPSEEK_API_KEY } from './config';

export async function parseIntentWithDeepSeek(userText, currentInstituteName) {
    try {
        if (!DEEPSEEK_API_KEY) return null;

        const response = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    {
                        role: 'system',
                        content: `You are an AI Orchestration Layer for an LMS Admin managing institutes including "${currentInstituteName}".
Given a natural language user query, detect the exact admin intent and extract search parameters in JSON format.
Valid intents:
- "search_courses": user wants to list, search, or view courses, study material, notes, or test packages (e.g. "List all the appsc enotes courses", "show courses with civil", "find test series courses", "courses list") -> extract "query"
- "search_batches": user wants to list, filter, find, or search batches/cohorts (e.g. "batch names list needed with text 443", "find 2026 batches", "show me civil batch", "list batches") -> extract "query"
- "search_students": user wants to lookup/find a student by name, phone, or email -> extract "query"
- "get_revenue": user asks about revenue, collections, sales, admissions, money -> extract "period" ("today" or "week")
- "get_exams": user asks about tests, exams, mock series, question papers
- "reset_device": user wants to clear or reset a student's device lock or session -> extract "query" (student phone/name/email)
- "create_batch": user wants to create a new batch -> extract "batch_name"
- "add_to_batch": user wants to add/enroll a student into a batch -> extract "student_query" and "batch_id"
- "switch_institute": user wants to switch between Mahesh IES Academy and TNPSC -> extract "target_id" (10 or 13)
- "general_chat": general greetings or questions -> extract "reply"

Output strictly valid JSON with no markdown wrapping:
{"intent": "...", "query": "...", "batch_name": "...", "student_query": "...", "batch_id": "...", "target_id": 10, "reply": "..."}`
                    },
                    { role: 'user', content: userText }
                ],
                response_format: { type: 'json_object' }
            })
        });

        if (!response.ok) return null;
        const data = await response.json();
        const content = data.choices?.[0]?.message?.content;
        return JSON.parse(content);
    } catch (err) {
        console.error('[DeepSeek Intent Error]:', err);
        return null;
    }
}
