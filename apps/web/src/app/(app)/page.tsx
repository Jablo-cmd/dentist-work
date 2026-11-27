'use client';

import {
  appointmentSchema,
  auditEventSchema,
  financialSummarySchema,
  operationalSummarySchema,
  paginatedSchema,
  practiceSchema,
} from '@dpms/contracts';
import { Banknote, CalendarCheck, Receipt, Search, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BarRow, DonutChart } from '@/components/charts';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/brand';
import { fetchLiveness, fetchReadiness } from '@/lib/health';
import { rand } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useSession } from '@/lib/session';
import { APPOINTMENT_LABEL, APPOINTMENT_TONE } from '@/lib/status';
import { addDays, formatTime, sastDate, sastInstant } from '@/lib/time';
import { useApi } from '@/lib/use-api';

const sum = (xs: (number | null)[]) =>
  xs.every((x) => x === null) ? null : xs.reduce<number>((a, b) => a + (b ?? 0), 0);

export default function OverviewPage() {
  const { state } = useSession();
  const user = state.status === 'authenticated' ? state.user : null;
  const today = sastDate(new Date());
  const monthAgo = addDays(today, -30);
  const dayFrom = sastInstant(today, '00:00');
  const dayTo = sastInstant(addDays(today, 1), '00:00');

  const practices = useApi((s) =>
    apiFetch('/practices?pageSize=100', paginatedSchema(practiceSchema), { signal: s }),
  );
  const schedule = useApi(
    async (s) =>
      user && can(user, 'appointment.read')
        ? apiFetch(
            `/appointments?from=${encodeURIComponent(dayFrom)}&to=${encodeURIComponent(dayTo)}`,
            z.array(appointmentSchema),
            { signal: s },
          )
        : null,
    [!!user, dayFrom],
  );
  const operational = useApi(
    async (s) =>
      user && can(user, 'appointment.read')
        ? apiFetch(
            `/reports/operational-summary?from=${monthAgo}&to=${today}`,
            operationalSummarySchema,
            { signal: s },
          )
        : null,
    [!!user, today],
  );
  const financial = useApi(
    async (s) =>
      user && can(user, 'financial_report.read')
        ? apiFetch(
            `/reports/financial-summary?from=${monthAgo}&to=${today}`,
            financialSummarySchema,
            { signal: s },
          )
        : null,
    [!!user, today],
  );
  const activity = useApi(
    async (s) =>
      user && can(user, 'audit.read')
        ? apiFetch('/audit-events?page=1&pageSize=6', paginatedSchema(auditEventSchema), {
            signal: s,
          })
        : null,
    [!!user],
  );

  if (!user) return null;
  const practiceName = (id: string | null) =>
    id === null
      ? 'All practices'
      : practices.status === 'success'
        ? (practices.data.data.find((p) => p.id === id)?.name ?? 'Practice')
        : '…';
  const seeAppointments = can(user, 'appointment.read');
  const seeFinance = can(user, 'financial_report.read');
  const hasKpis = seeAppointments || seeFinance;
  const todayList = schedule.status === 'success' && schedule.data ? schedule.data : [];
  const newPatients =
    operational.status === 'success' && operational.data
      ? sum(operational.data.perPractice.map((p) => p.newPatients))
      : null;

  const kpi = (loading: boolean, value: string | number | null) =>
    loading ? <Skeleton className="mt-1 h-7 w-20" /> : value === null ? '—' : value;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-forest via-[hsl(178_48%_18%)] to-blue-deep p-6 text-white shadow-pop sm:p-8">
        <svg
          aria-hidden
          viewBox="0 0 400 200"
          className="pointer-events-none absolute -right-10 -top-16 h-72 w-[28rem] max-w-none"
          fill="none"
        >
          <g stroke="hsl(153 63% 37%)" strokeOpacity="0.28">
            <circle cx="300" cy="80" r="50" />
            <circle cx="300" cy="80" r="95" />
            <circle cx="300" cy="80" r="140" />
            <circle cx="300" cy="80" r="185" />
          </g>
          <circle cx="300" cy="80" r="50" fill="hsl(207 76% 55%)" fillOpacity="0.18" />
        </svg>
        <div className="relative">
          <p className="text-sm font-medium text-white/70">
            {new Intl.DateTimeFormat('en-ZA', {
              timeZone: 'Africa/Johannesburg',
              dateStyle: 'full',
            }).format(new Date())}
          </p>
          <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
            Welcome back, {user.displayName}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/75">
            Figures cover only the practices you are authorised for, straight from live records.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {can(user, 'patient.create') && (
              <Link
                href="/patients/new"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-forest shadow-card transition hover:bg-accent"
              >
                <UserPlus className="h-4 w-4" aria-hidden /> Register patient
              </Link>
            )}
            {seeAppointments && (
              <Link
                href="/appointments"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden /> Open calendar
              </Link>
            )}
            {can(user, 'patient.read') && (
              <Link
                href="/patients"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <Search className="h-4 w-4" aria-hidden /> Find a patient
              </Link>
            )}
          </div>
        </div>
      </section>

      {hasKpis && (
        <section
          aria-label="Key figures"
          className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
        >
          {seeAppointments && (
            <StatCard
              label="Today's appointments"
              icon={CalendarCheck}
              tone="info"
              value={kpi(
                schedule.status === 'loading',
                schedule.status === 'success' ? todayList.length : null,
              )}
              hint={
                schedule.status === 'success'
                  ? `${todayList.filter((a) => a.status === 'CHECKED_IN').length} checked in · ${todayList.filter((a) => a.status === 'COMPLETED').length} completed`
                  : undefined
              }
            />
          )}
          {seeAppointments && newPatients !== null && (
            <StatCard
              label="New patients"
              icon={UserPlus}
              value={newPatients}
              hint="Registered in the last 30 days"
            />
          )}
          {seeFinance && (
            <StatCard
              label="Outstanding invoices"
              icon={Receipt}
              tone="warning"
              value={kpi(
                financial.status === 'loading',
                financial.status === 'success' && financial.data
                  ? rand(financial.data.totals.outstandingInvoices)
                  : null,
              )}
              hint="Posted invoices still unpaid, as at now"
            />
          )}
          {seeFinance && (
            <StatCard
              label="Payments received"
              icon={Banknote}
              tone="info"
              value={kpi(
                financial.status === 'loading',
                financial.status === 'success' && financial.data
                  ? rand(financial.data.totals.paymentsReceived)
                  : null,
              )}
              hint={
                financial.status === 'success' && financial.data
                  ? `Last 30 days · ${rand(financial.data.totals.invoiced)} invoiced`
                  : undefined
              }
            />
          )}
        </section>
      )}

      {(seeAppointments || seeFinance) && (
        <section aria-label="Last 30 days" className="grid gap-4 lg:grid-cols-2">
          {seeAppointments && (
            <Card>
              <CardHeader>
                <CardTitle>Appointments · last 30 days</CardTitle>
                <CardDescription>By outcome, across your practices.</CardDescription>
              </CardHeader>
              <CardContent>
                {operational.status === 'loading' && <Skeleton className="h-40 w-full" />}
                {operational.status === 'error' && (
                  <ErrorState error={operational.error} onRetry={operational.reload} />
                )}
                {operational.status === 'success' && operational.data && (
                  <AppointmentDonut perPractice={operational.data.perPractice} />
                )}
              </CardContent>
            </Card>
          )}
          {seeFinance && (
            <Card>
              <CardHeader>
                <CardTitle>Finances · last 30 days</CardTitle>
                <CardDescription>Invoiced, received and outstanding, per practice.</CardDescription>
              </CardHeader>
              <CardContent>
                {financial.status === 'loading' && <Skeleton className="h-40 w-full" />}
                {financial.status === 'error' && (
                  <ErrorState error={financial.error} onRetry={financial.reload} />
                )}
                {financial.status === 'success' && financial.data && (
                  <FinanceBars perPractice={financial.data.perPractice} name={practiceName} />
                )}
              </CardContent>
            </Card>
          )}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {seeAppointments && (
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <CardTitle>Today&apos;s schedule</CardTitle>
                <CardDescription>All practices you can access.</CardDescription>
              </div>
              <Link
                href="/appointments"
                className="text-sm font-medium text-primary hover:underline"
              >
                Open calendar
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {schedule.status === 'loading' && (
                <div className="space-y-3 p-5" aria-busy="true">
                  <span className="sr-only">Loading today&apos;s schedule</span>
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </div>
              )}
              {schedule.status === 'error' && (
                <ErrorState error={schedule.error} onRetry={schedule.reload} />
              )}
              {schedule.status === 'success' && todayList.length === 0 && (
                <EmptyState
                  title="No appointments today"
                  description="Nothing is booked for today across your practices."
                />
              )}
              {schedule.status === 'success' && todayList.length > 0 && (
                <ul className="divide-y">
                  {todayList.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex items-center gap-4 px-5 py-3 text-sm">
                      <span className="w-14 shrink-0 font-medium tabular-nums">
                        {formatTime(a.startsAt)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {a.patientName ?? 'Patient'}
                        </span>
                        <span className="block truncate text-muted-foreground">
                          {a.practitionerName}
                          {a.reason ? ` · ${a.reason}` : ''}
                        </span>
                      </span>
                      <Badge tone={APPOINTMENT_TONE[a.status]}>{APPOINTMENT_LABEL[a.status]}</Badge>
                    </li>
                  ))}
                  {todayList.length > 8 && (
                    <li className="px-5 py-3 text-sm text-muted-foreground">
                      + {todayList.length - 8} more today
                    </li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Your access</CardTitle>
              <CardDescription>
                Granted by your administrator, enforced by the server.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {practices.status === 'error' ? (
                <ErrorState error={practices.error} onRetry={practices.reload} />
              ) : (
                <ul className="space-y-2 text-sm">
                  {user.assignments.map((a) => (
                    <li
                      key={`${a.role}-${a.practiceId}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="font-medium">{ROLE_LABEL[a.role] ?? a.role}</span>
                      <Badge tone="brand">{practiceName(a.practiceId)}</Badge>
                    </li>
                  ))}
                  {user.assignments.length === 0 && (
                    <li className="text-muted-foreground">
                      No roles assigned. Contact your administrator.
                    </li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
          <SystemStatus />
        </div>
      </div>

      {seeAppointments && operational.status === 'success' && operational.data && (
        <Card>
          <CardHeader>
            <CardTitle>Practice performance · last 30 days</CardTitle>
            <CardDescription>Straight from live records; no estimates.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR>
                  <TH>Practice</TH>
                  <TH numeric>Appointments</TH>
                  <TH numeric>Completed</TH>
                  <TH numeric>No-shows</TH>
                  <TH numeric>New patients</TH>
                  {seeFinance && <TH numeric>Payments received</TH>}
                  {seeFinance && <TH numeric>Outstanding</TH>}
                </TR>
              </THead>
              <TBody>
                {operational.data.perPractice.map((p) => {
                  const total = Object.values(p.appointments).reduce((a, b) => a + b, 0);
                  const fin =
                    financial.status === 'success' && financial.data
                      ? financial.data.perPractice.find((x) => x.practiceId === p.practiceId)
                      : undefined;
                  return (
                    <TR key={p.practiceId}>
                      <TD className="font-medium">{practiceName(p.practiceId)}</TD>
                      <TD numeric>{total}</TD>
                      <TD numeric>{p.appointments.COMPLETED ?? 0}</TD>
                      <TD numeric>{p.appointments.NO_SHOW ?? 0}</TD>
                      <TD numeric>{p.newPatients ?? '—'}</TD>
                      {seeFinance && <TD numeric>{fin ? rand(fin.paymentsReceived) : '—'}</TD>}
                      {seeFinance && <TD numeric>{fin ? rand(fin.outstandingInvoices) : '—'}</TD>}
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activity.status === 'success' && activity.data && activity.data.data.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>
                Latest audited actions. Never includes clinical content.
              </CardDescription>
            </div>
            <Link href="/audit" className="text-sm font-medium text-primary hover:underline">
              Open audit trail
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y">
              {activity.data.data.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{e.action}</span>
                    <span className="text-muted-foreground"> · {e.actorName ?? 'System'}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {sastDate(e.occurredAt)} {formatTime(e.occurredAt)}
                    </span>
                    <Badge
                      tone={
                        e.outcome === 'SUCCESS'
                          ? 'success'
                          : e.outcome === 'DENIED'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {e.outcome.toLowerCase()}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SystemStatus() {
  const live = useApi((s) => fetchLiveness(s));
  const ready = useApi((s) => fetchReadiness(s));
  return (
    <Card>
      <CardHeader>
        <CardTitle>System status</CardTitle>
        <CardDescription>Live checks against the API and database.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <Row label="API">
          {live.status === 'loading' ? (
            <Skeleton className="h-5 w-16" />
          ) : live.status === 'error' ? (
            <Badge tone="danger">Unreachable</Badge>
          ) : (
            <Badge tone="success">Online · v{live.data.version}</Badge>
          )}
        </Row>
        <Row label="Database">
          {ready.status === 'loading' ? (
            <Skeleton className="h-5 w-16" />
          ) : ready.status === 'error' ? (
            <Badge tone="warning">Unknown</Badge>
          ) : ready.data.checks.database.status === 'up' ? (
            <Badge tone="success">Connected</Badge>
          ) : (
            <Badge tone="danger">Unavailable</Badge>
          )}
        </Row>
      </CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

const STATUS_SLICES: { key: string; label: string; color: string }[] = [
  { key: 'COMPLETED', label: 'Completed', color: 'hsl(150 55% 38%)' },
  { key: 'SCHEDULED', label: 'Scheduled', color: 'hsl(var(--blue))' },
  { key: 'CHECKED_IN', label: 'Checked in', color: 'hsl(38 92% 50%)' },
  { key: 'NO_SHOW', label: 'No-show', color: 'hsl(2 72% 52%)' },
  { key: 'CANCELLED', label: 'Cancelled', color: 'hsl(var(--muted-foreground) / 0.45)' },
];

function AppointmentDonut({
  perPractice,
}: {
  perPractice: { appointments: Record<string, number> }[];
}) {
  const slices = STATUS_SLICES.map((s) => ({
    label: s.label,
    color: s.color,
    value: perPractice.reduce((a, p) => a + (p.appointments[s.key] ?? 0), 0),
  }));
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (total === 0)
    return (
      <EmptyState
        title="No appointments yet"
        description="Bookings from the last 30 days will appear here."
      />
    );
  const summary = `${total} appointments in the last 30 days: ${slices
    .filter((s) => s.value > 0)
    .map((s) => `${s.value} ${s.label.toLowerCase()}`)
    .join(', ')}.`;
  return (
    <DonutChart
      slices={slices}
      centre={{ value: String(total), label: 'appointments' }}
      summary={summary}
    />
  );
}

function FinanceBars({
  perPractice,
  name,
}: {
  perPractice: {
    practiceId: string;
    netInvoiced: string;
    paymentsReceived: string;
    outstandingInvoices: string;
  }[];
  name: (id: string | null) => string;
}) {
  const max = Math.max(
    0,
    ...perPractice.flatMap((p) => [
      Number(p.netInvoiced),
      Number(p.paymentsReceived),
      Number(p.outstandingInvoices),
    ]),
  );
  if (perPractice.length === 0 || max === 0)
    return (
      <EmptyState
        title="No financial activity yet"
        description="Invoices and payments from the last 30 days will appear here."
      />
    );
  return (
    <div className="space-y-5">
      {perPractice.map((p) => (
        <div key={p.practiceId} className="space-y-2.5">
          <p className="text-sm font-semibold">{name(p.practiceId)}</p>
          <BarRow
            label="Invoiced"
            value={Number(p.netInvoiced)}
            display={rand(p.netInvoiced)}
            max={max}
            className="bg-blue"
          />
          <BarRow
            label="Received"
            value={Number(p.paymentsReceived)}
            display={rand(p.paymentsReceived)}
            max={max}
            className="bg-brand"
          />
          <BarRow
            label="Outstanding"
            value={Number(p.outstandingInvoices)}
            display={rand(p.outstandingInvoices)}
            max={max}
            className="bg-[hsl(38_92%_50%)]"
          />
        </div>
      ))}
    </div>
  );
}
