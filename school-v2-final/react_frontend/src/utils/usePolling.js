// utils/usePolling.js — Real-time data sync via version polling (Improvement #1)
// Polls getDataVersion every 60s; when a version stamp changes, busts
// the relevant cache keys so next read fetches fresh data automatically.

import { useEffect, useRef, useCallback } from 'react';

const POLL_INTERVAL = 60_000; // 60 seconds

export function useDataPolling(api, onVersionChange) {
  const lastVersions = useRef({});
  const timerRef = useRef(null);
  const apiRef = useRef(api);
  apiRef.current = api;

  const poll = useCallback(async () => {
    try {
      const r = await apiRef.current.call('getDataVersion', {});
      if (!r || !r.success || !r.data) return;
      const v = r.data;
      const changed = [];
      Object.keys(v).forEach(key => {
        if (key === 'ts') return;
        if (lastVersions.current[key] && lastVersions.current[key] !== v[key]) {
          changed.push(key);
        }
        lastVersions.current[key] = v[key];
      });
      if (changed.length > 0 && onVersionChange) {
        onVersionChange(changed);
      }
    } catch (e) {
      // non-fatal — silent failure is fine for polling
    }
  }, [onVersionChange]);

  useEffect(() => {
    // Initial fetch to seed versions (no notification on first load)
    apiRef.current.call('getDataVersion', {}).then(r => {
      if (r && r.success && r.data) lastVersions.current = r.data;
    }).catch(() => {});

    timerRef.current = setInterval(poll, POLL_INTERVAL);
    return () => clearInterval(timerRef.current);
  }, [poll]);
}

// Version key → cache action name mapping
export const VERSION_TO_CACHE = {
  students: ['getStudents', 'getStudentsByClass', 'getStudentsPaged'],
  teachers: ['getTeachers', 'getTeachersPaged'],
  exams:    ['getExams', 'getSchedule'],
  notices:  ['getNotices'],
  fees:     ['getStudentLedger', 'getPendingSummary', 'getTransactions'],
  marks:    ['getMarks', 'getBulkReportCardData'],
};
