// OpenAI/DeepSeek Compatible Tool Definitions for LMS Admin

export const LMS_TOOLS = [
    {
        type: "function",
        function: {
            name: "lookup_student",
            description: "Look up a student's profile, enrolled batches, accessible courses, and status using their email, phone number, or name. Use this tool whenever the admin asks about a SPECIFIC student — their courses, batches, subscription, status, or profile. Also use when admin says 'this member active courses', 'show courses for <email>', or asks what courses/batches a particular student has access to. Do NOT use this tool if the admin asks to enroll/add a student to a batch, or to unlock/reset their device lock.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Student's email address, 10-digit phone number, or student name."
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
            description: "Search or list ALL storefront commercial packages, combos, test series products, and merchandise with prices available for purchase. Use when admin asks to list, show, or browse products in the store — even without a specific keyword. For curriculum, syllabus, or study courses, use search_courses instead. Do NOT use when admin asks about a specific student's courses or purchases — use lookup_student for that.",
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
            description: "Search or list ALL internal LMS curriculum courses, study material, question banks, or e-booklets by keyword or visibility (public vs private). Use when admin asks to list/show/browse courses in the institute — even without a keyword. Do NOT use when admin asks about a SPECIFIC student's courses — use lookup_student for that instead.",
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
    },
    {
        type: "function",
        function: {
            name: "get_batch_students",
            description: "List the students enrolled in a specific batch or cohort using the batch name or batch ID. Use when admin asks who is in a batch, or asks for the student list of a batch.",
            parameters: {
                type: "object",
                properties: {
                    batch: {
                        type: "string",
                        description: "Batch name (e.g. 'AE 2028', 'edustacks') or numerical batch ID."
                    }
                },
                required: ["batch"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "create_batch",
            description: "Create a new student cohort or batch in the LMS. Use when admin asks to create, start, or add a new batch.",
            parameters: {
                type: "object",
                properties: {
                    name: {
                        type: "string",
                        description: "Name of the new batch (e.g. 'APPSC Mains 2027', 'RRB JE Civil 2026')."
                    }
                },
                required: ["name"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "enroll_student_in_batch",
            description: "Enroll, add, or assign a student into a batch or cohort using student's phone number or email, and batch ID or batch name (e.g. 'enroll viki123@gmail.com into AE 2028', 'add 9840123456 to batch 14'). Always use this tool when admin asks to enroll or add a student to a batch.",
            parameters: {
                type: "object",
                properties: {
                    student_query: {
                        type: "string",
                        description: "Student's phone number, email, or ID."
                    },
                    batch: {
                        type: "string",
                        description: "Batch ID or batch name to enroll student into."
                    }
                },
                required: ["student_query", "batch"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "reset_student_device",
            description: "Clear or reset device session lock for a student so they can log in on a new device. Always choose this tool whenever the admin asks to unlock a student, unlock a device, clear device lock, or reset login session.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                        description: "Student's phone number, email, or name."
                    }
                },
                required: ["query"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_recent_admissions",
            description: "List the most recently registered students/signups in the institute. Use when admin asks who joined recently, latest admissions, or new signups.",
            parameters: {
                type: "object",
                properties: {
                    limit: {
                        type: "number",
                        description: "Number of recent students to retrieve (default 6, max 15)."
                    }
                }
            }
        }
    }
];
