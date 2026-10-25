'use client';

import React from 'react';
import TwoFactorAuthSettings from '../../../components/TwoFactorAuthSettings';

const SecuritySettingsPage = () => {
    return (
        <div className="p-8 max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500">
            <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Security & Authentication</h1>
                <p className="text-sm text-slate-500 mt-1">Manage Two-Factor Authentication (2FA) and account login protection.</p>
            </div>

            <TwoFactorAuthSettings />
        </div>
    );
};

export default SecuritySettingsPage;
