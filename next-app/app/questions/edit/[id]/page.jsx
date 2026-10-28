'use client';

import React, { Suspense } from 'react';
import CreateQuestion from '../../../../components/CreateQuestion';
import { useParams } from 'next/navigation';

const EditQuestionPage = () => {
    const params = useParams();
    const id = params?.id;

    return (
        <div style={{ backgroundColor: 'white', minHeight: '100vh', padding: '20px' }}>
            <Suspense fallback={
                <div className="max-w-5xl mx-auto p-12 text-center text-gray-500 flex flex-col items-center justify-center gap-3">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm font-medium">Loading question...</p>
                </div>
            }>
                <CreateQuestion questionId={id} />
            </Suspense>
        </div>
    );
};

export default EditQuestionPage;
