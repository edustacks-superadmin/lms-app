'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import Sidebar from '../../components/Sidebar';
import CourseList from '../../components/CourseList';
import { useCourses } from '../../context/CourseContext';

const CoursesPage = () => {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const [sortBy, setSortBy] = useState('');
    const { fetchCourses } = useCourses();

    const paramsTags = searchParams.get('tags');
    const selectedTags = useMemo(() => {
        return paramsTags ? paramsTags.split(',').map(Number).filter(Boolean) : [];
    }, [paramsTags]);

    const accessFilter = searchParams.get('access') || 'all';

    // Track initial mount to prevent double fetching (CourseList handles init)
    const isFirstRun = React.useRef(true);

    // Trigger server-side filter when tags or access change (via URL)
    useEffect(() => {
        if (isFirstRun.current) {
            isFirstRun.current = false;
            return;
        }
        fetchCourses(1, undefined, undefined, selectedTags, false, accessFilter);
    }, [selectedTags, accessFilter]);

    const handleTagsChange = (newTags) => {
        const params = new URLSearchParams(searchParams.toString());
        if (newTags.length === 0) {
            params.delete('tags');
        } else {
            params.set('tags', newTags.join(','));
        }
        params.delete('page');
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleAccessChange = (newAccess) => {
        const params = new URLSearchParams(searchParams.toString());
        if (!newAccess || newAccess === 'all') {
            params.delete('access');
        } else {
            params.set('access', newAccess);
        }
        params.delete('page');
        router.push(`${pathname}?${params.toString()}`);
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <Sidebar
                selectedTags={selectedTags}
                onTagsChange={handleTagsChange}
                sortBy={sortBy}
                onSortChange={setSortBy}
                accessFilter={accessFilter}
                onAccessChange={handleAccessChange}
            />
            <main className="lg:ml-64 p-8">
                <CourseList
                    sortBy={sortBy}
                    accessFilter={accessFilter}
                    onAccessChange={handleAccessChange}
                />
            </main>
        </div>
    );
};

export default CoursesPage;
