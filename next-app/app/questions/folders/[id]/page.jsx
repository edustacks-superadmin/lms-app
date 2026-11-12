import { Suspense } from 'react';
import FolderQuestions from '../../../../components/FolderQuestions';

export default function FolderQuestionsPage() {
    return (
        <Suspense fallback={null}>
            <FolderQuestions />
        </Suspense>
    );
}
