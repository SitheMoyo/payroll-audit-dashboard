import { NextRequest, NextResponse } from 'next/server';
import { getDistrictsWithTotals, getDailyTotals, getDailyLog, getUploadDates, initializeDatabase } from '@/lib/db';

export async function GET(request: NextRequest) {
    try {
        await initializeDatabase();

        const { searchParams } = new URL(request.url);
        const view = searchParams.get('view') || 'dashboard';
        const date = searchParams.get('date') || undefined;
        const month = searchParams.get('month') || undefined;

        if (view === 'dashboard') {
            const districts = await getDistrictsWithTotals(date);
            const dailyTotals = await getDailyTotals(month);
            const uploadDates = await getUploadDates();

            return NextResponse.json({
                districts,
                dailyTotals,
                uploadDates,
            });
        }

        if (view === 'daily-log') {
            const log = await getDailyLog(month);
            return NextResponse.json({ log });
        }

        return NextResponse.json({ error: 'Unknown view' }, { status: 400 });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Failed to fetch data';
        console.error('Dashboard API error:', error);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
