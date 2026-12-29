-- 읽기 전용 진단. 마이그레이션 실행 전후에 SQL Editor에서 실행한다. 고객 데이터는 출력하지 않는다.
with target(rel) as (
  values ('public.pickups'::regclass), ('public.deals'::regclass), ('public.stores'::regclass)
)
select '1. 컬럼' as section, a.attrelid::regclass::text || '.' || a.attname as name,
       format_type(a.atttypid, a.atttypmod) as detail
from pg_attribute a join target t on t.rel = a.attrelid
where a.attnum > 0 and not a.attisdropped

union all
select '2. RLS', c.oid::regclass::text,
       format('enabled=%s, forced=%s, owner=%s', c.relrowsecurity, c.relforcerowsecurity, c.relowner::regrole)
from pg_class c join target t on t.rel = c.oid

union all
select '3. 정책', tablename || ' / ' || policyname,
       format('%s %s to %s using (%s) check (%s)', permissive, cmd, roles, qual, with_check)
from pg_policies
where schemaname = 'public' and tablename in ('pickups', 'deals', 'stores')

union all
select '4. 권한', t.rel::text || ' / ' || r.role,
       format('select=%s, insert=%s, update=%s, delete=%s',
              has_any_column_privilege(r.role, t.rel, 'SELECT'),
              has_any_column_privilege(r.role, t.rel, 'INSERT'),
              has_any_column_privilege(r.role, t.rel, 'UPDATE'),
              has_table_privilege(r.role, t.rel, 'DELETE'))
from target t cross join (values ('anon'), ('authenticated')) r(role)

union all
select '5. 우회 위험', 'authenticated가 deals.store_id를 수정할 권한',
       case when has_column_privilege('authenticated', 'public.deals', 'store_id', 'UPDATE')
            then '있음: 3번의 deals UPDATE/ALL 정책이 본인 가게로 제한되는지 확인 필요' else '없음' end

union all
select '6. pickups 관련 함수', p.oid::regprocedure::text,
       format('%s, owner=%s, anon 실행=%s, authenticated 실행=%s' || chr(10) || '%s',
              case when p.prosecdef then 'SECURITY DEFINER' else 'SECURITY INVOKER' end,
              p.proowner::regrole,
              has_function_privilege('anon', p.oid, 'EXECUTE'),
              has_function_privilege('authenticated', p.oid, 'EXECUTE'),
              pg_get_functiondef(p.oid))
from pg_proc p
where p.prokind in ('f', 'p')
  and p.pronamespace not in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
  and (p.proname ilike '%pickup%' or p.prosrc ilike '%pickups%')

union all
select distinct '7. pickups를 읽는 뷰', v.oid::regclass::text,
       format('owner=%s, options=%s, anon 조회=%s (security_invoker가 아니면 RLS를 우회할 수 있음)',
              v.relowner::regrole, coalesce(v.reloptions::text, '없음'),
              has_table_privilege('anon', v.oid, 'SELECT'))
from pg_depend d
join pg_rewrite w on w.oid = d.objid and d.classid = 'pg_rewrite'::regclass
join pg_class v on v.oid = w.ev_class
where d.refobjid = 'public.pickups'::regclass and v.oid <> d.refobjid

order by section, name;
