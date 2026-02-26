import { NextRequest, NextResponse } from 'next/server';
import { parseCSV } from '@/lib/csv';
import { upsertDistrict, logDailyEntry, initializeDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
    try {
        await initializeDatabase();

        const formData = await request.formData();
        const file = formData.get('file') as File | null;
        const dateStr = formData.get('date') as string | null;

        if (!file) {
            return NextResponse.json({ error: 'No file provided' }, { status: 400 });
        }

        const uploadDate = dateStr || new Date().toISOString().split('T')[0];
        const text = await file.text();
        const parsed = parseCSV(text);

        if (parsed.length === 0) {
            return NextResponse.json(
                { error: 'Could not parse CSV. Expected headers: District, Team, Target, Target 2, Today' },
                { status: 400 }
            );
        }

        // Upsert each district and log today's entry
        for (const row of parsed) {
            await upsertDistrict(row.id, row.name, row.team, row.target, row.target2);
            await logDailyEntry(row.id, uploadDate, row.today);
        }

        return NextResponse.json({
            success: true,
            message: `Uploaded ${parsed.length} districts for ${uploadDate}`,
            date: uploadDate,
            count: parsed.length,
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Upload failed';
        console.error('Upload error:', error);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
