'use client';

import React from 'react';
import ExamResults from '../../../../components/ExamResults';

const ExamAttemptResultsPage = ({ params }) => {
    const resolvedParams = React.use ? React.use(params) : params;
    return (
        <div className="p-4 sm:p-6 bg-gray-50 min-h-screen">
            <ExamResults attemptId={resolvedParams.id} />
        </div>
    );
};

export default ExamAttemptResultsPage;
