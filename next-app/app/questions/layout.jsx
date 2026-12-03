import QuestionsSidebar from '../../components/QuestionsSidebar';

export default function QuestionsLayout({ children }) {
    return (
        <div className="flex flex-col lg:flex-row min-h-[calc(100vh-var(--header-height,80px))] bg-slate-50 items-start w-full">
            <QuestionsSidebar />
            <main className="flex-1 min-w-0 w-full">
                <div className="p-2.5 sm:p-5 lg:p-8 max-w-[1750px] mx-auto w-full min-w-0">
                    {children}
                </div>
            </main>
        </div>
    );
}
