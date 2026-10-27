'use client';

import React, { Suspense } from 'react';
import BatchManagement from '../../components/BatchManagement';

const BatchManagementPage = () => {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={
                <div className="p-10 text-center text-slate-500">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    Loading batches...
                </div>
            }>
                <BatchManagement />
            </Suspense>
        </div>
    );
};

export default BatchManagementPage;
