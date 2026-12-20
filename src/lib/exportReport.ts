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

function formatTime12(time: string) {
  const [hStr, mStr] = time.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

function resolveSessionStatus(
  session: ClassSession,
  slot: TimetableSlot | undefined,
  odByDate: Map<string, OnDutyEntry[]>
): string {
  if (session.status === 'present') return 'Present';
  if (session.status === 'cancelled') return 'Cancelled';

  if (session.status === 'absent' && slot) {
    const ods = odByDate.get(session.session_date) ?? [];
    if (
      ods.some(
        (o) =>
          o.status === 'approved' &&
          slot.start_time < o.end_time &&
          slot.end_time > o.start_time
      )
    ) {
      return 'Absent (Approved OD)';
    }
    if (
      ods.some(
        (o) =>
          o.status === 'unapproved' &&
          slot.start_time < o.end_time &&
          slot.end_time > o.start_time
      )
    ) {
      return 'Absent (Pending OD)';
    }
  }
  return 'Absent';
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

  // Group sessions by YYYY-MM
  const byMonth = new Map<string, ClassSession[]>();
  for (const s of sessions) {
    const monthKey = s.session_date.slice(0, 7);
    const list = byMonth.get(monthKey) ?? [];
    list.push(s);
    byMonth.set(monthKey, list);
  }

  const sortedMonths = Array.from(byMonth.keys()).sort();
  const lines: string[] = [];

  for (const monthKey of sortedMonths) {
    const [yearStr, mStr] = monthKey.split('-');
    const monthLabel = new Date(Number(yearStr), Number(mStr) - 1, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const monthSessions = byMonth.get(monthKey) ?? [];

    // Unique time windows sorted chronologically (e.g., "09:00-10:00")
    const timeKeySet = new Map<string, { start: string; end: string; label: string }>();
    for (const s of monthSessions) {
      const slot = s.slot_id ? slotMap.get(s.slot_id) : undefined;
      if (slot) {
        const key = `${slot.start_time}-${slot.end_time}`;
        if (!timeKeySet.has(key)) {
          timeKeySet.set(key, {
            start: slot.start_time,
            end: slot.end_time,
            label: `${formatTime12(slot.start_time)} - ${formatTime12(slot.end_time)}`,
          });
        }
      }
    }

    const sortedTimes = Array.from(timeKeySet.entries()).sort((a, b) =>
      a[1].start.localeCompare(b[1].start)
    );

    lines.push(`MONTH: ${monthLabel}`);
    lines.push(
      ['Date', ...sortedTimes.map(([, t]) => escapeCsv(t.label)), 'Day %'].join(',')
    );

    // Group month sessions by date
    const byDate = new Map<string, ClassSession[]>();
    for (const s of monthSessions) {
      const list = byDate.get(s.session_date) ?? [];
      list.push(s);
      byDate.set(s.session_date, list);
    }

    const sortedDates = Array.from(byDate.keys()).sort();
    for (const dateStr of sortedDates) {
      const dayList = byDate.get(dateStr) ?? [];
      const rowCells: string[] = [dateStr];

      let held = 0;
      let present = 0;

      for (const s of dayList) {
        if (s.status !== 'cancelled') {
          held += 1;
          if (s.status === 'present') present += 1;
        }
      }

      for (const [timeKey] of sortedTimes) {
        const matches = dayList.filter((s) => {
          const slot = s.slot_id ? slotMap.get(s.slot_id) : undefined;
          return slot && `${slot.start_time}-${slot.end_time}` === timeKey;
        });

        if (matches.length === 0) {
          rowCells.push('-');
        } else {
          const cellText = matches
            .map((s) => {
              const slot = s.slot_id ? slotMap.get(s.slot_id) : undefined;
              const subj = subjectMap.get(s.subject_id)?.name ?? 'Class';
              const status = resolveSessionStatus(s, slot, odByDate);
              return `${subj}: ${status}`;
            })
            .join(' | ');
          rowCells.push(escapeCsv(cellText));
        }
      }

      rowCells.push(held > 0 ? calcPct(present, held) : '-');
      lines.push(rowCells.join(','));
    }

    lines.push('');
  }

  // Fallback if no sessions exist yet
  if (sortedMonths.length === 0) {
    lines.push('No attendance sessions recorded yet.');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attendance-monthly-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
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
      const list = sessions.filter(
        (s) => s.subject_id === subject.id && s.status !== 'cancelled'
      );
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
            if (
              ods.some(
                (o) =>
                  o.status === 'approved' &&
                  slot.start_time < o.end_time &&
                  slot.end_time > o.start_time
              )
            ) {
              approvedOd += 1;
            } else if (
              ods.some(
                (o) =>
                  o.status === 'unapproved' &&
                  slot.start_time < o.end_time &&
                  slot.end_time > o.start_time
              )
            ) {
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

  const html = `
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
          <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center">No subjects found</td></tr>'}</tbody>
        </table>
      </body>
    </html>
  `;

  // Hidden iframe avoids browser popup blockers completely
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1000);
  }, 250);
}