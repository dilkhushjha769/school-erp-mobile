// Ink navy for text, indigo for actions, school-bus yellow for "right now".
export const C = {
  bg: '#F3F5FA', card: '#FFFFFF', ink: '#151D45', mute: '#6B7294', line: '#E4E7F2',
  primary: '#3546D0', soft: '#E9ECFC', bus: '#FFC629', good: '#13875F', bad: '#D63F35', warn: '#B86E00',
};
// One colour per subject, used everywhere, so a subject is recognised without reading.
export const SUBJECTS = {
  math: { name: 'Maths', color: '#3546D0', tint: '#E9ECFC', icon: 'calculator' },
  sci: { name: 'Science', color: '#13875F', tint: '#DFF4EC', icon: 'flask' },
  eng: { name: 'English', color: '#C23A78', tint: '#FBE7F0', icon: 'book' },
  sst: { name: 'Social studies', color: '#B86E00', tint: '#FFF0D6', icon: 'earth' },
  comp: { name: 'Computer', color: '#0E7C99', tint: '#DCF2F7', icon: 'desktop' },
  pun: { name: 'Punjabi', color: '#7A45C4', tint: '#F0E8FB', icon: 'language' },
  brk: { name: 'Break', color: '#6B7294', tint: '#ECEEF5', icon: 'cafe' },
};
export const F = { r: 'Lexend_400Regular', m: 'Lexend_500Medium', b: 'Lexend_600SemiBold' };

// One colour and icon per feature, keyed by screen title: the dashboard tile, its label and the screen header match.
export const FEATURES = {
  Attendance: { icon: 'calendar-clear', color: '#13875F', tint: '#DFF4EC' },
  Assignments: { icon: 'document-text', color: '#3546D0', tint: '#E9ECFC' },
  Marks: { icon: 'ribbon', color: '#B86E00', tint: '#FFF0D6' },
  'Academic calendar': { icon: 'calendar', color: '#C23A78', tint: '#FBE7F0' },
  Fees: { icon: 'wallet', color: '#C4500F', tint: '#FDE9DC' },
  Documents: { icon: 'folder-open', color: '#7A45C4', tint: '#F0E8FB' },
  Leave: { icon: 'airplane', color: '#0E7C99', tint: '#DCF2F7' },
  Help: { icon: 'chatbubbles', color: '#D63F35', tint: '#FCE5E3' },
};
