import type { ClassSession, OnDutyEntry, Subject, TimetableSlot } from '../types/database';

function escapeCsv(value: string | number | null | undefined) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function calcPct(num: number, den: number) {
  if (den <= 0) return '0.0%';
  return `${(Math.round((num / den) * 1000) / 10).toFixed(1)}%`;
}

export function exportAttendanceCsv(
  subjects: Subject[],
  slots: TimetableSlot[],
  sessions: ClassSession[],
  odEntries: OnDutyEntry[]
) {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const odByDate = new Map<string, OnDutyEntry[]>();

  for (const od of odEntries) {
    const list = odByDate.get(od.od_date) ?? [];
    list.push(od);
    odByDate.set(od.od_date, list);
  }

  const lines: string[] = [];
  lines.push('SUBJECT SUMMARY');
  lines.push('Subject,Type,Held,Present,Approved OD,Pending OD,Without OD %,Approved OD %,All OD %');

  for (const subject of subjects) {
    const list = sessions.filter((s) => s.subject_id === subject.id && s.status !== 'cancelled');
    const held = list.length;
    let present = 0;
    let approvedOd = 0;
    let pendingOd = 0;

    for (const s of list) {
      if (s.status === 'present') {
        present += 1;
      } else if (s.status === 'absent' && s.slot_id) {
        const slot = slotMap.get(s.slot_id);
        const ods = odByDate.get(s.session_date) ?? [];
        if (slot && ods.length > 0) {
          if (ods.some((o) => o.status === 'approved' && slot.start_time < o.end_time && slot.end_time > o.start_time)) {
            approvedOd += 1;
          } else if (ods.some((o) => o.status === 'unapproved' && slot.start_time < o.end_time && slot.end_time > o.start_time)) {
            pendingOd += 1;
          }
        }
      }
    }

    lines.push(
      [
        escapeCsv(subject.name),
        escapeCsv(subject.type),
        held,
        present,
        approvedOd,
        pendingOd,
        calcPct(present, held),
        calcPct(present + approvedOd, held),
        calcPct(present + approvedOd + pendingOd, held),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('SESSION LOG');
  lines.push('Date,Subject,Type,Status');
  const sortedSessions = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  for (const s of sortedSessions) {
    const subj = subjectMap.get(s.subject_id);
    lines.push(
      [
        escapeCsv(s.session_date),
        escapeCsv(subj?.name ?? 'Unknown'),
        escapeCsv(subj?.type ?? ''),
        escapeCsv(s.status),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('ON-DUTY LOG');
  lines.push('Date,Start Time,End Time,Status,Reason');
  for (const od of [...odEntries].sort((a, b) => a.od_date.localeCompare(b.od_date))) {
    lines.push(
      [
        escapeCsv(od.od_date),
        escapeCsv(od.start_time),
        escapeCsv(od.end_time),
        escapeCsv(od.status),
        escapeCsv(od.reason ?? ''),
      ].join(',')
    );
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attendance-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportAttendancePrintReport(
  subjects: Subject[],
  slots: TimetableSlot[],
  sessions: ClassSession[],
  odEntries: OnDutyEntry[]
) {
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const odByDate = new Map<string, OnDutyEntry[]>();

  for (const od of odEntries) {
    const list = odByDate.get(od.od_date) ?? [];
    list.push(od);
    odByDate.set(od.od_date, list);
  }

  const rowsHtml = subjects
    .map((subject) => {
      const list = sessions.filter((s) => s.subject_id === subject.id && s.status !== 'cancelled');
      const held = list.length;
      let present = 0;
      let approvedOd = 0;
      let pendingOd = 0;

      for (const s of list) {
        if (s.status === 'present') {
          present += 1;
        } else if (s.status === 'absent' && s.slot_id) {
          const slot = slotMap.get(s.slot_id);
          const ods = odByDate.get(s.session_date) ?? [];
          if (slot && ods.length > 0) {
            if (ods.some((o) => o.status === 'approved' && slot.start_time < o.end_time && slot.end_time > o.start_time)) {
              approvedOd += 1;
            } else if (ods.some((o) => o.status === 'unapproved' && slot.start_time < o.end_time && slot.end_time > o.start_time)) {
              pendingOd += 1;
            }
          }
        }
      }

      return `
        <tr>
          <td>${subject.name}</td>
          <td style="text-transform:capitalize">${subject.type}</td>
          <td style="text-align:center">${present}/${held}</td>
          <td style="text-align:center">${calcPct(present, held)}</td>
          <td style="text-align:center">${calcPct(present + approvedOd, held)}</td>
          <td style="text-align:center">${calcPct(present + approvedOd + pendingOd, held)}</td>
        </tr>
      `;
    })
    .join('');

  const printWin = window.open('', '_blank', 'width=900,height=700');
  if (!printWin) return;

  printWin.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Attendance Report</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; }
          h1 { margin: 0 0 4px; font-size: 22px; }
          p { margin: 0 0 20px; font-size: 12px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; }
          th { background: #f1f5f9; text-align: left; }
        </style>
      </head>
      <body>
        <h1>Attendance Summary Report</h1>
        <p>Generated on ${new Date().toLocaleDateString('en-US', { dateStyle: 'long' })}</p>
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Type</th>
              <th style="text-align:center">Present / Held</th>
              <th style="text-align:center">Without OD</th>
              <th style="text-align:center">Approved OD</th>
              <th style="text-align:center">All OD</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
    </html>
  `);
  printWin.document.close();
  printWin.focus();
  printWin.print();
}