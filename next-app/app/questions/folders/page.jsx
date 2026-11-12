import { Suspense } from 'react';
import QuestionFolderList from '../../../components/QuestionFolderList';

export default function QuestionFoldersPage() {
    return (
        <Suspense fallback={null}>
            <QuestionFolderList />
        </Suspense>
    );
}
