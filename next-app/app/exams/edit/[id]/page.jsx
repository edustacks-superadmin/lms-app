'use client';

import React from 'react';
import CreateExam from '../../../../components/CreateExam';

const EditExamPage = ({ params }) => {
    const resolvedParams = React.use(params);
    return (
        <div className="bg-slate-50 min-h-screen w-full">
            <CreateExam examId={resolvedParams.id} />
        </div>
    );
};

export default EditExamPage;
