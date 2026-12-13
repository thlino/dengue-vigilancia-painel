export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

export function getSaoPauloDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getSaoPauloTimeString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  let hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  if (hour === '24') hour = '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

function hasTimezoneSuffix(value: string): boolean {
  return /(Z|[+-]\d{2}:?\d{2}|GMT)$/i.test(value.trim());
}

export function parseRegistrationDateAndTime(
  rawDate: unknown,
  rawTime: unknown
): { registrationDate: string; registrationTime: string } {
  let registrationDate = getSaoPauloDateString(new Date());
  let fallbackTimeFromDate = '';

  if (rawDate !== undefined && rawDate !== null && String(rawDate).trim() !== '') {
    const dateStr = String(rawDate).trim();

    if (hasTimezoneSuffix(dateStr)) {
      const normalizedIso = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
      const parsed = new Date(normalizedIso);
      if (!Number.isNaN(parsed.getTime())) {
        registrationDate = getSaoPauloDateString(parsed);
        fallbackTimeFromDate = getSaoPauloTimeString(parsed);
      }
    } else {
      const [datePart, timePart] = dateStr.split(/[T\s]+/);
      if (timePart) {
        const match = timePart.match(/(\d{1,2}):(\d{2})/);
        if (match) {
          fallbackTimeFromDate = `${match[1].padStart(2, '0')}:${match[2]}`;
        }
      }

      if (datePart.includes('-')) {
        const parts = datePart.split('-');
        if (parts.length === 3 && parts[0].length === 4) {
          registrationDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else {
          registrationDate = datePart;
        }
      } else if (datePart.includes('/')) {
        const parts = datePart.split('/');
        if (parts.length === 3) {
          const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
          registrationDate = `${year}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        } else if (parts.length === 2) {
          const currentYear = getSaoPauloDateString(new Date()).slice(0, 4);
          registrationDate = `${currentYear}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
    }
  }

  let registrationTime = fallbackTimeFromDate || '00:00';

  if (rawTime !== undefined && rawTime !== null && String(rawTime).trim() !== '') {
    const timeStr = String(rawTime).trim();

    if (hasTimezoneSuffix(timeStr)) {
      const isoCandidate = /\d{4}-\d{2}-\d{2}/.test(timeStr)
        ? (timeStr.includes('T') ? timeStr : timeStr.replace(' ', 'T'))
        : `${registrationDate}T${timeStr}`;
      const parsed = new Date(isoCandidate);
      if (!Number.isNaN(parsed.getTime())) {
        registrationTime = getSaoPauloTimeString(parsed);
      } else {
        const match = timeStr.match(/(\d{1,2}):(\d{2})/);
        if (match) {
          registrationTime = `${match[1].padStart(2, '0')}:${match[2]}`;
        }
      }
    } else if (timeStr.includes('T')) {
      const timeOnly = timeStr.split('T')[1] || '';
      const match = timeOnly.match(/(\d{1,2}):(\d{2})/);
      if (match) {
        registrationTime = `${match[1].padStart(2, '0')}:${match[2]}`;
      }
    } else {
      const match = timeStr.match(/(\d{1,2}):(\d{2})/);
      if (match) {
        registrationTime = `${match[1].padStart(2, '0')}:${match[2]}`;
      }
    }
  }

  return { registrationDate, registrationTime };
}

export function formatDateDDMM(dateStr: string): string {
  const clean = (dateStr || '').split(/[T\s]+/)[0].trim();
  if (!clean) return '--/--';

  if (clean.includes('-')) {
    const parts = clean.split('-');
    if (parts.length === 3) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}`;
    }
  }

  if (clean.includes('/')) {
    const parts = clean.split('/');
    if (parts.length >= 2) {
      return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}`;
    }
  }

  return clean;
}

export function formatTimeHHmm(timeStr: string): string {
  const clean = (timeStr || '').trim();
  if (!clean) return '00:00';

  if (hasTimezoneSuffix(clean)) {
    const isoCandidate = /\d{4}-\d{2}-\d{2}/.test(clean)
      ? (clean.includes('T') ? clean : clean.replace(' ', 'T'))
      : `2026-01-01T${clean}`;
    const parsed = new Date(isoCandidate);
    if (!Number.isNaN(parsed.getTime())) {
      return getSaoPauloTimeString(parsed);
    }
  }

  const timePart = clean.includes('T') ? clean.split('T')[1] || clean : clean;
  const match = timePart.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  return '00:00';
}

export function formatDateTimeBR(dateStr: string, timeStr: string): string {
  return `${formatDateDDMM(dateStr)} ${formatTimeHHmm(timeStr)}`;
}
