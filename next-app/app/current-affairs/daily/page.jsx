import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function CurrentAffairsDailyRedirect() {
    const todayIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    redirect(`/current-affairs/daily/${todayIst}`);
}
