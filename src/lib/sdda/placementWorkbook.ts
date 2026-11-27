import XLSX from 'xlsx-js-style';

export type SddaPlacementRow = {
  dayNumber: number;
  trialDate?: string | null;
  category: 'Scent' | 'Game' | 'Host award';
  className: string;
  stream?: string | null;
  placement: number;
  dogName: string;
  dogNumber?: string | null;
  handlerName: string;
  result: string;
  score?: number | null;
  timeSeconds?: number | null;
};

const fill = (rgb: string) => ({ patternType: 'solid', fgColor: { rgb } });
const border = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

function safeSheetName(value: string) {
  return value.replace(/[\\/?*\[\]:]/g, '-').slice(0, 31) || 'Placements';
}

function formatTime(seconds: number | null | undefined) {
  if (seconds == null) return '';
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(2).padStart(5, '0')}`;
}

export function buildSddaPlacementWorkbook(trialName: string, rows: SddaPlacementRow[]) {
  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Author: 'SDDA TrialDesk',
    Company: 'SDDA',
    Title: `${trialName} placement posting`,
  };

  const dayNumbers = [...new Set(rows.map((row) => row.dayNumber))].sort((a, b) => a - b);
  for (const dayNumber of dayNumbers) {
    const dayRows = rows.filter((row) => row.dayNumber === dayNumber);
    const date = dayRows.find((row) => row.trialDate)?.trialDate || '';
    const output: (string | number)[][] = [
      [`${trialName} — Day ${dayNumber} Placements`],
      [date ? `Trial date: ${date}` : '', '', '', '', '', '', '', 'Provisional until score sheets are verified'],
      [],
    ];
    const merges: XLSX.Range[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
      { s: { r: 1, c: 4 }, e: { r: 1, c: 7 } },
    ];
    const sectionRows: number[] = [];
    const headerRows: number[] = [];
    const groups = new Map<string, SddaPlacementRow[]>();
    for (const row of dayRows) {
      const key = `${row.category}|${row.className}|${row.stream || ''}`;
      groups.set(key, [...(groups.get(key) || []), row]);
    }
    for (const [key, group] of groups) {
      const [category, className, stream] = key.split('|');
      const section = output.length;
      sectionRows.push(section);
      output.push([`${category}: ${className}${stream ? ` — ${stream}` : ''}`]);
      merges.push({ s: { r: section, c: 0 }, e: { r: section, c: 7 } });
      const header = output.length;
      headerRows.push(header);
      output.push(['Place', 'Dog', 'SDDA #', 'Handler', 'Result', 'Score', 'Time', 'Class / stream']);
      for (const row of group.sort((a, b) => a.placement - b.placement || a.dogName.localeCompare(b.dogName))) {
        output.push([
          row.placement,
          row.dogName,
          row.dogNumber || '',
          row.handlerName,
          row.result,
          row.score ?? '',
          formatTime(row.timeSeconds),
          `${row.className}${row.stream ? ` · ${row.stream}` : ''}`,
        ]);
      }
      output.push([]);
    }

    const sheet = XLSX.utils.aoa_to_sheet(output);
    sheet['!merges'] = merges;
    sheet['!cols'] = [8, 22, 12, 24, 15, 10, 12, 30].map((wch) => ({ wch }));
    sheet['!rows'] = output.map(() => ({ hpt: 20 }));
    sheet['!rows'][0] = { hpt: 32 };
    sheet['!freeze'] = { xSplit: 0, ySplit: 3 };
    sheet['!sheetViews'] = [{ showGridLines: false, pane: { ySplit: 3, state: 'frozen' } }];
    sheet['!pageSetup'] = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    sheet['!margins'] = { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };
    sheet['!headerFooter'] = { oddFooter: '&LSDDA TrialDesk placement posting&CPage &P of &N&RProvisional until verified' };

    for (let r = 0; r < output.length; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        if (!cell) continue;
        cell.s = {
          font: { name: 'Arial', sz: 10, color: { rgb: '17212B' } },
          alignment: { vertical: 'center', wrapText: true },
        };
      }
    }
    sheet.A1.s = { fill: fill('294F73'), font: { name: 'Georgia', sz: 20, bold: true, color: { rgb: 'FFFFFF' } }, alignment: { vertical: 'center' } };
    for (const r of sectionRows) {
      sheet[XLSX.utils.encode_cell({ r, c: 0 })].s = { fill: fill('DBEAFE'), font: { name: 'Georgia', sz: 14, bold: true, color: { rgb: '294F73' } }, alignment: { vertical: 'center' } };
    }
    for (const r of headerRows) {
      for (let c = 0; c < 8; c += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })];
        cell.s = { fill: fill('E2E8F0'), font: { name: 'Arial', sz: 9, bold: true, color: { rgb: '334155' } }, alignment: { vertical: 'center' }, border };
      }
      let dataRow = r + 1;
      while (dataRow < output.length && output[dataRow].length) {
        for (let c = 0; c < 8; c += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: dataRow, c })];
          if (cell) cell.s = { ...cell.s, border };
        }
        dataRow += 1;
      }
    }
    XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(`Day ${dayNumber} Placements`));
  }

  if (!dayNumbers.length) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['No placement-eligible results']]), 'Placements');
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}
