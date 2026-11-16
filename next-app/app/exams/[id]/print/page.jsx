import React from 'react';
import PrintExam from '../../../../components/PrintExam';

const PrintExamPage = ({ params }) => {
    const resolvedParams = React.use(params);

    return (
        <div className="bg-[#f0f2f5] min-h-screen p-0 print:bg-white print:min-h-0 print:p-0 print:m-0">
            <PrintExam examId={resolvedParams.id} />
        </div>
    );
};

export default PrintExamPage;
