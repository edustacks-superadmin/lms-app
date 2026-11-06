'use client';

import React from 'react';
import ExamQuestions from '../../../../components/ExamQuestions';

const ExamQuestionsPage = ({ params }) => {
    const resolvedParams = React.use(params);
    return (
        <div className="w-full min-w-0 bg-white">
            <ExamQuestions examId={resolvedParams.id} />
        </div>
    );
};

export default ExamQuestionsPage;
