'use client';

import {
  createOrganisationRequestSchema,
  platformOrganisationSchema,
  type PlatformOrganisation,
} from '@dpms/contracts';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useToast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { apiFetch } from '@/lib/api';
import { describeError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

const listSchema = z.array(platformOrganisationSchema);

export default function PlatformPage() {
  const { state, refresh } = useSession();
  const router = useRouter();
  const { notify } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const result = useApi(
    (signal) => apiFetch('/platform/organisations', listSchema, { signal }),
    [],
  );
  const allowed = state.status === 'authenticated' && can(state.user, 'platform.manage');

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const parsed = createOrganisationRequestSchema.safeParse({
      name: new FormData(e.currentTarget).get('name'),
    });
    if (!parsed.success) return setFormError(parsed.error.issues.map((i) => i.message).join('; '));
    try {
      await apiFetch('/platform/organisations', platformOrganisationSchema, {
        method: 'POST',
        body: parsed.data,
      });
      notify('success', 'Organisation created.');
      setShowForm(false);
      result.reload();
    } catch (err) {
      setFormError(describeError(err));
    }
  }

  async function enter(o: PlatformOrganisation) {
    setBusy(o.id);
    try {
      await apiFetch(`/platform/organisations/${o.id}/enter`, null, { method: 'POST' });
      await refresh();
      notify('success', o.isHome ? 'Back in your own organisation.' : `Now acting in ${o.name}.`);
      router.push('/');
    } catch (err) {
      notify('error', describeError(err));
    } finally {
      setBusy(null);
    }
  }

  if (state.status === 'authenticated' && !allowed)
    return <p className="text-sm text-muted-foreground">You do not have access to this page.</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Organisations</h1>
          <p className="text-sm text-muted-foreground">
            Every client organisation on the platform. Entering one is recorded in its audit trail.
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : 'Add organisation'}
        </Button>
      </div>
      {showForm && (
        <Card>
          <form onSubmit={create} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field id="name" label="Organisation name">
              <Input id="name" name="name" required />
            </Field>
            {formError && (
              <p
                role="alert"
                className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger sm:col-span-2"
              >
                {formError}
              </p>
            )}
            <div className="sm:col-span-2">
              <Button type="submit">Create organisation</Button>
            </div>
          </form>
        </Card>
      )}
      <Card>
        {result.status === 'loading' && (
          <div className="space-y-3 p-5" aria-busy="true">
            <span className="sr-only">Loading organisations</span>
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        )}
        {result.status === 'error' && <ErrorState error={result.error} onRetry={result.reload} />}
        {result.status === 'success' && result.data.length === 0 && (
          <EmptyState title="No organisations" description="Add the first client organisation." />
        )}
        {result.status === 'success' && result.data.length > 0 && (
          <table className="w-full text-sm">
            <caption className="sr-only">Organisations</caption>
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Name
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Practices
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Users
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {result.data.map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3 font-medium">{o.name}</td>
                  <td className="px-5 py-3">{o.practiceCount}</td>
                  <td className="px-5 py-3">{o.userCount}</td>
                  <td className="space-x-2 px-5 py-3">
                    {o.isHome && <Badge tone="neutral">Your organisation</Badge>}
                    {o.isActive && <Badge tone="success">Acting here</Badge>}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={o.isActive || busy !== null}
                      onClick={() => void enter(o)}
                    >
                      {o.isHome ? 'Return home' : 'Enter'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
