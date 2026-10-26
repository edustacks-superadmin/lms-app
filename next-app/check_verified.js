
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://xalbtjoykovnlbjeddtv.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkVerifiedStatus() {
    console.log("Checking is_verified stats...");

    // Just select the column
    const { data, error } = await supabase
        .from('external_exam_results')
        .select('is_verified')
        .limit(100);

    if (error) {
        console.error(error);
        return;
    }

    // Group by is_verified
    const stats = {};
    data.forEach(r => {
        const key = String(r.is_verified);
        stats[key] = (stats[key] || 0) + 1;
    });

    console.log("Status counts (Sample 100):", stats);
}

checkVerifiedStatus();
