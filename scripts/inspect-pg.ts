// فحص لحظي: ماذا يعمل الآن في قاعدة البيانات وأي قفل غير ممنوح يعطّل؟
import { db } from '../src/lib/db';

const busy = await db.$queryRaw<{ pid: number; state: string; wait: string | null; dur: string; q: string }[]>`
  SELECT pid, state,
         COALESCE(wait_event_type || '/' || wait_event, '-') AS wait,
         (now() - query_start)::text AS dur,
         left(regexp_replace(query, '\\s+', ' ', 'g'), 160) AS q
  FROM pg_stat_activity
  WHERE datname = current_database() AND state <> 'idle'
  ORDER BY (now() - query_start) DESC
  LIMIT 30`;
console.log('== active queries ==');
for (const r of busy) console.log(r.pid, r.state, r.wait, r.dur, '::', r.q);

const locks = await db.$queryRaw<{ pid: number; mode: string; rel: string; granted: boolean }[]>`
  SELECT l.pid, l.mode::text AS mode, COALESCE(c.relname, '—') AS rel, l.granted
  FROM pg_locks l LEFT JOIN pg_class c ON c.oid = l.relation
  WHERE NOT l.granted LIMIT 30`;
console.log('== ungranted locks ==');
console.log(locks);

const blocked = await db.$queryRaw<{ blocked: number; blocking: number; q: string }[]>`
  SELECT blocked.pid AS blocked, blocking.pid AS blocking,
         left(regexp_replace(blocking.query, '\\s+', ' ', 'g'), 100) AS q
  FROM pg_stat_activity blocked
  JOIN pg_locks bl ON bl.pid = blocked.pid AND NOT bl.granted
  JOIN pg_locks gl ON gl.locktype = bl.locktype AND gl.relation IS NOT DISTINCT FROM bl.relation
        AND gl.granted
  JOIN pg_stat_activity blocking ON blocking.pid = gl.pid
  LIMIT 10`;
console.log('== blocked -> blocking ==');
console.log(blocked);
await db.$disconnect();
