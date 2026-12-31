// Class lists and report card photos. Live: the school server. Demo: kept in memory.
import { api, live } from './api';
import { staff, today } from './staff';
import { dayIso } from './ui/dates';

const cards = []; // { id, student, term, uri }
const mineOf = (id) => cards.filter((c) => c.student === id).map(({ id: card, term }) => ({ id: card, term }));

export const classData = live
  ? {
    list: (cls) => api.classList(cls),
    upload: (student, term, file) => api.addReportCard(student, { term, file }),
    remove: (id) => api.removeReportCard(id),
    link: async (id) => (await api.reportLink(id)).url,
    mine: () => api.myReportCards(),
  }
  : {
    list: async (cls) => (await staff.roster(cls, dayIso(today()))).students.map((s) => ({ id: s.id, name: s.name, roll: s.roll, cards: mineOf(s.id) })),
    upload: async (student, term, file) => {
      const old = cards.findIndex((c) => c.student === student && c.term === term);
      if (old >= 0) cards.splice(old, 1);
      cards.unshift({ id: `r${Date.now()}`, student, term, uri: file.uri });
    },
    remove: async (id) => { cards.splice(cards.findIndex((c) => c.id === id), 1); },
    link: async (id) => cards.find((c) => c.id === id)?.uri,
    mine: async () => mineOf('14'),
  };
