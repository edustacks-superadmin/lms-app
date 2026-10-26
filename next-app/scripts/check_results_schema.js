
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://xalbtjoykovnlbjeddtv.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkResultsSchema() {
    const { data, error } = await supabase
        .from('external_exam_results')
        .select('*')
        .limit(1);

    if (error) {
        console.error('Error fetching results:', error);
    } else {
        console.log('Columns in external_exam_results:', Object.keys(data[0] || {}));
    }
}

checkResultsSchema();
