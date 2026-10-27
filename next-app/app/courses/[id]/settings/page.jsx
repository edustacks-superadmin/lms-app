'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import CourseSettings from '../../../../components/CourseSettings';

const CourseSettingsPage = ({ params }) => {
    const routeParams = useParams();
    let id = routeParams?.id;
    if (!id && params) {
        try {
            const resolvedParams = params.then ? React.use(params) : params;
            id = resolvedParams?.id;
        } catch (e) {
            // fallback
        }
    }

    return (
        <CourseSettings courseId={id} />
    );
};

export default CourseSettingsPage;
