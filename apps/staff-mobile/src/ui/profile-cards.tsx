import { router } from 'expo-router';
import type { Dossier } from '@/lib/athletes';
import { day } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { statusLabel, statusTone } from '@/lib/format';
import { REQUEST_STATUS, REQUESTS, type RequestList } from '@/lib/requests';
import type { ApplicationList } from '@/lib/scholarships';
import { useApi } from '@/lib/use-api';
import { Card, NavRow, Row } from './components';

type Line = [label: string, value: string | null | undefined | false];

/** Rows for what was filled in; empty answers are left out, and a card without any is not shown. */
function Facts({ title, lines }: { title: string; lines: Line[] }) {
  const shown = lines.filter((l): l is [string, string] => !!l[1]);
  if (!shown.length) return null;
  return (
    <Card title={title}>
      {shown.map(([label, value], i) => (
        <Row key={label} label={label} value={value} last={i === shown.length - 1} />
      ))}
    </Card>
  );
}

const LEVEL: Record<string, string> = { HIGH_SCHOOL: '10th class', INTERMEDIATE: '12th class', GRADUATION: 'Graduation' };
const unit = (v: string | number | null, u: string) => v !== null && v !== '' && `${Number(v)} ${u}`;

/** What the athlete filled in about sport, studies and the people who can speak for them. */
export function ProfileCards({ profile: p }: { profile: Dossier['profile'] }) {
  const s = p.sports;
  return (
    <>
      {s ? (
        <Facts
          title="Sport"
          lines={[
            ['Sport', s.primarySport],
            ['Club or academy', s.currentClub],
            ['Coach', [s.coachName, s.coachContact].filter(Boolean).join(', ')],
            ['Training', s.yearsOfTraining !== null && `${s.yearsOfTraining} years`],
            ['Ranking', [s.rankingLevel && s.rankingLevel !== 'NONE' ? statusLabel(s.rankingLevel) : null, s.rankingValue].filter(Boolean).join(', ')],
            ['Age group', s.ageGroup && (s.ageGroup === 'SENIOR' ? 'Senior' : s.ageGroup)],
            ['Best performance', s.bestPerformance],
            ['Medals', [s.medalsGold && `${s.medalsGold} gold`, s.medalsSilver && `${s.medalsSilver} silver`, s.medalsBronze && `${s.medalsBronze} bronze`].filter(Boolean).join(', ')],
            ['International', s.internationalParticipation && (s.internationalDetails || 'Yes')],
            ['Height', unit(s.heightCm, 'cm')],
            ['Weight', unit(s.weightKg, 'kg')],
            ['Wingspan', unit(s.wingspanCm, 'cm')],
            ['Chest', unit(s.chestCm, 'cm')],
            ['Waist', unit(s.waistCm, 'cm')],
            ['Body fat', unit(s.bodyFatPct, '%')],
            ['Fitness', s.fitnessLevel && statusLabel(s.fitnessLevel)],
            ['Injuries', s.previousInjuries ? [s.injuryDetails, s.recoveryStatus].filter(Boolean).join(', ') || 'Yes' : 'None'],
          ]}
        />
      ) : null}
      {p.academics.map((a) => (
        <Facts
          key={a.id}
          title={LEVEL[a.level] ?? statusLabel(a.level)}
          lines={[
            ['School or college', a.institutionName],
            ['Board or university', a.boardOrUniversity],
            ['Subject', [a.degree, a.major, a.stream].filter(Boolean).join(', ')],
            ['Passed', a.yearOfPassing !== null && `${a.yearOfPassing}${a.isExpectedYear ? ' (expected)' : ''}`],
            ['Result', a.scoreValue && `${a.scoreValue}${a.scoreType === 'PERCENTAGE' ? '%' : a.scoreType === 'CGPA' ? ' CGPA' : ''}`],
          ]}
        />
      ))}
      {p.references.map((r) => (
        <Facts
          key={r.id}
          title={`Reference: ${r.name}`}
          lines={[
            ['Job', statusLabel(r.designation)],
            ['Works at', r.organization],
            ['Knows the athlete as', r.relationship],
            ['Phone', r.phone ? prettyPhone(r.phone) : null],
            ['Email', r.email],
          ]}
        />
      ))}
    </>
  );
}

/** Where this athlete has applied: scholarship applications and requests to universities. */
export function AthleteWork({ userId, applications, requests }: { userId?: string; applications: boolean; requests: boolean }) {
  const apps = useApi<ApplicationList>(userId && applications ? '/applications' : null, { athleteUserId: userId, pageSize: 50 });
  const reqs = useApi<RequestList>(userId && requests ? REQUESTS : null, { athleteUserId: userId, pageSize: 50 });
  const list = { paddingHorizontal: 0, paddingBottom: 0 };
  return (
    <>
      {apps.data?.items.length ? (
        <Card title="Applications" style={list}>
          {apps.data.items.map((a, i) => (
            <NavRow key={a.id} first={i === 0} title={a.universityName} sub={`${statusLabel(a.status)} · ${a.programName}`} onPress={() => router.push({ pathname: '/applications/[id]', params: { id: a.id } })} />
          ))}
        </Card>
      ) : null}
      {reqs.data?.items.length ? (
        <Card title="University requests" style={list}>
          {reqs.data.items.map((r, i) => (
            <NavRow key={r.id} first={i === 0} title={r.universityName} sub={`${REQUEST_STATUS[r.status].label} · applied ${day(r.requestedAt)}`} onPress={() => router.push({ pathname: '/requests/[id]', params: { id: r.id } })} />
          ))}
        </Card>
      ) : null}
    </>
  );
}
