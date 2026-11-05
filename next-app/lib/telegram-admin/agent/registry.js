// OpenAI/DeepSeek Compatible Tool Definitions for LMS Admin

export const LMS_TOOLS = [
    {
        type: "function",
        function: {
            name: "lookup_student",
            description: "Look up a student's profile, enrolled batches, accessible courses, and device session lock status using their email, phone number, or name. Use this whenever the admin asks about a specific student, what courses/batches they have, or asks to check/unlock a user.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Student's email address (e.g. viki123@gmail.com), 10-digit phone number, or student name."
                    }
                },
                required: ["query"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "search_store_products",
            description: "Search or list public products, combo packages, test series, and e-notes available for purchase on the storefront, including price and published status.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Search keyword in product title, e.g. 'APPSC', 'General Studies', 'Combo', or leave empty to list recent products."
                    },
                    status: {
                        type: "string",
                        enum: ["active", "inactive", "all"],
                        description: "Filter by active (published on storefront) or inactive products. Default is 'active'."
                    }
                }
            }
        }
    },
    {
        type: "function",
        function: {
            name: "search_courses",
            description: "Search or list internal LMS curriculum courses, study material, question banks, or e-booklets by keyword or visibility (public vs private).",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Keyword in course title (e.g. 'civil', 'enotes', 'maths'), or empty to view recent courses."
                    },
                    visibility: {
                        type: "string",
                        enum: ["all", "public", "private"],
                        description: "Filter by public or private courses. Use 'public' when the user asks for public or publicly accessible courses."
                    }
                }
            }
        }
    },
    {
        type: "function",
        function: {
            name: "list_batches",
            description: "List student cohorts/batches with their live enrolled student count, or search for batches containing specific codes or keywords (e.g. '443', '2026').",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Optional batch name or code to filter by (e.g. '443', 'civil', '2026'). Leave empty to list all active batches."
                    }
                }
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_revenue_report",
            description: "Retrieve financial summary, collections, revenue, and admissions count from Razorpay orders for today or the past week.",
            parameters: {
                type: "object",
                properties: {
                    period: {
                        type: "string",
                        enum: ["today", "week"],
                        description: "Time period for the revenue report: 'today' or 'week'."
                    }
                }
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_student_performance",
            description: "Check a student's exam/mock test performance, marks, test history, and average score using their email, phone number, or name. Use whenever the admin asks how a student is performing or about their test results.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Student's email address, phone number, or name."
                    }
                },
                required: ["query"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_pending_payments",
            description: "Retrieve pending or abandoned checkout orders from students who attempted payment but have not completed it yet. Useful for following up on pending fees and lost sales.",
            parameters: {
                type: "object",
                properties: {
                    days: {
                        type: "number",
                        description: "Number of past days to check for pending orders (default is 7)."
                    }
                }
            }
        }
    },
    {
        type: "function",
        function: {
            name: "search_exams",
            description: "Search or list mock tests, online exams, test series, and quizzes with total marks and published status.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Optional exam title keyword (e.g. 'APPSC', 'General Studies', 'Full Mock')."
                    },
                    status: {
                        type: "string",
                        enum: ["all", "published", "draft"],
                        description: "Filter by published or draft exams. Default is 'all'."
                    }
                }
            }
        }
    }
];
