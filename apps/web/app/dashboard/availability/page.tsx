import type { Metadata } from 'next';
import { apiFetch } from '@/lib/api';
import { AvailabilityEditor } from '@/components/availability-editor';
import type { Availability } from '@/lib/types';

export const metadata: Metadata = { title: 'Availability' };

export default async function AvailabilityPage() {
  const availability = await apiFetch<Availability>('/availability');
  return (
    <>
      <h1 className="page-title">Availability</h1>
      <AvailabilityEditor initial={availability} />
    </>
  );
}
