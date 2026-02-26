// CSV parsing utility
export function parseCSV(text: string) {
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length < 2) return [];

    const parseRow = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') { inQuotes = !inQuotes; }
            else if (ch === ',' && !inQuotes) { result.push(current.trim()); current = ''; }
            else { current += ch; }
        }
        result.push(current.trim());
        return result;
    };

    const headers = parseRow(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

    // Flexible column mapping
    const mappings: Record<string, string[]> = {
        district: ['district', 'districtname', 'name', 'region', 'area', 'location'],
        team: ['team', 'teamname', 'teamno', 'teamnumber', 'group', 'unit'],
        target: ['target', 'targetrecords', 'targetheadcount', 'goal', 'target1'],
        target2: ['target2', 'targetadjusted', 'adjustedtarget'],
        today: ['today', 'completedtoday', 'todaycount', 'daily', 'dailycount'],
    };

    const colMap: Record<string, number> = {};
    for (const [field, aliases] of Object.entries(mappings)) {
        const idx = headers.findIndex(h => aliases.includes(h));
        if (idx !== -1) colMap[field] = idx;
    }

    if (colMap.district === undefined) colMap.district = 0;

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = parseRow(lines[i]);
        if (cols.length < 2) continue;

        const distName = cols[colMap.district] || `District ${i}`;
        const id = distName.toLowerCase().replace(/\s+district\s*/i, '').replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
        const tgt = colMap.target !== undefined ? parseInt(cols[colMap.target], 10) || 0 : 0;

        rows.push({
            id,
            name: distName.includes('District') ? distName : distName + ' District',
            team: colMap.team !== undefined ? cols[colMap.team] : `${i}`,
            target: tgt,
            target2: colMap.target2 !== undefined ? parseInt(cols[colMap.target2], 10) || tgt : tgt,
            today: colMap.today !== undefined ? parseInt(cols[colMap.today], 10) || 0 : 0,
        });
    }

    return rows;
}
