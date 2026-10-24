'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import StudentProgressReport from '../../../../components/StudentProgressReport';

const StudentProgressPage = ({ params }) => {
    const routeParams = useParams();
    let id = routeParams?.id;
    if (!id && params) {
        try {
            const unwrapped = typeof params?.then === 'function' ? React.use(params) : params;
            id = unwrapped?.id;
        } catch (e) {
            id = params?.id;
        }
    }

    return (
        <div className="bg-white min-h-screen">
            <StudentProgressReport studentId={id} />
        </div>
    );
};

export default StudentProgressPage;
