
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://xalbtjoykovnlbjeddtv.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkConfig() {
    const { data, error } = await supabase
        .from('exam_configurations')
        .select('*')
        .eq('exam_tag', 'TNPSC_AE_2024');

    if (error) {
        console.error('Error fetching config:', error);
        return;
    }

    console.log('Current Exam Configurations:');
    console.log(JSON.stringify(data, null, 2));
}

checkConfig();
