// Skipped bus trips. Live: the school server. Demo: kept in memory.
import { api, live } from './api';

let skips = [];
export const busData = live
  ? { mine: () => api.mySkips(), set: (trip) => api.setTrip(trip), all: () => api.busSkips() }
  : {
    mine: async () => [...skips],
    set: async ({ on_date, trip, riding }) => {
      skips = skips.filter((s) => s.on_date !== on_date || s.trip !== trip);
      if (!riding) skips = [...skips, { on_date, trip }];
    },
    all: async () => skips.map((s) => ({ ...s, student_id: '14', student: 'Aarav Sharma', cls: 'Class 8 B', route: 'Route 7' })),
  };
