'use client';

import React from 'react';
import ExamStatistics from '../../../../components/ExamStatistics';

const ExamStatisticsPage = ({ params }) => {
    const resolvedParams = React.use(params);
    return (
        <div className="bg-slate-50 min-h-screen w-full">
            <ExamStatistics examId={resolvedParams.id} />
        </div>
    );
};

export default ExamStatisticsPage;
