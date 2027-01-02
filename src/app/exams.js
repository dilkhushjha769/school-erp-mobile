// A student's exams. From the day before, each one shows the room, the bench and a picture of where to sit.
import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T, Button, st } from '../ui/kit';
import { C } from '../ui/theme';
import { Loading, Soft, useLoad, niceDay } from '../ui/teacher';
import { Appear } from '../ui/motion';
import { ExamHall, SeatMap, Legend, classColors } from '../ui/examArt';
import { slipPdf } from '../ui/examPdf';
import { school } from '../examData';
import { useStore } from '../store';

export default function MyExams() {
  const { profile } = useStore();
  const { data, error, load } = useLoad(school.myExams);
  const [chosen, setChosen] = useState(null);
  const first = data?.papers.find((p) => p.seat)?.date;

  return (
    <Screen title="My exams" back>
      <View style={{ alignItems: 'center' }}><ExamHall /></View>
      <Loading data={data} error={error} onRetry={load} />
      {data?.papers.map((p, i) => {
        const { seat } = p;
        const open = seat && (chosen ?? first) === p.date;
        const colors = seat ? classColors([...new Set(seat.others.map((x) => x.cls))]) : {};
        return (
          <Appear key={p.date} delay={i * 60}>
            <Card style={{ gap: 12 }}>
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <T w="b">{p.subject}</T>
                  <T s={12} c={C.mute}>{`${niceDay(p.date)} · ${p.start}`}</T>
                </View>
                <T s={12} w="m" c={seat ? C.good : C.mute}>{seat ? 'Seat ready' : 'Seat comes 1 day before'}</T>
              </View>
              {seat && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[['Room', seat.room], ['Bench', seat.bench + 1], ['Seat', seat.per === 1 ? 'Alone' : seat.side === 0 ? 'Left' : 'Right']].map(([label, value]) => (
                    <View key={label} style={{ flex: 1, alignItems: 'center', backgroundColor: C.soft, borderRadius: 14, padding: 10 }}>
                      <T s={11} c={C.mute}>{label}</T>
                      <T s={18} w="b" numberOfLines={1} adjustsFontSizeToFit>{value}</T>
                    </View>
                  ))}
                </View>
              )}
              {open && (
                <>
                  <SeatMap benches={seat.benches} per={seat.per} seats={seat.others} mine={seat} colors={colors} columns={data.columns} />
                  <Legend colors={colors} />
                  <Button icon="download" title="Save PDF" onPress={() => slipPdf(profile.name, profile.cls, p, data.columns)} />
                </>
              )}
              {seat && !open && <Soft title="Show where I sit" onPress={() => setChosen(p.date)} />}
            </Card>
          </Appear>
        );
      })}
      {data && !data.papers.length && <Card><T c={C.mute}>No exams yet.</T></Card>}
    </Screen>
  );
}
