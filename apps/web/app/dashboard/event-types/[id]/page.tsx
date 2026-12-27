import type { Metadata } from 'next';
import { apiFetch } from '@/lib/api';
import { EventTypeForm } from '@/components/event-type-form';
import type { EventType } from '@/lib/types';
import { updateEventType, type FormState } from '../../actions';

export const metadata: Metadata = { title: 'Edit event type' };

export default async function EditEventTypePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const eventTypes = await apiFetch<EventType[]>('/event-types');
  const eventType = eventTypes.find((e) => e.id === id);
  if (!eventType) {
    return <div className="card error">Event type not found.</div>;
  }

  // Bind the id so the form action matches the (state, formData) signature.
  const action = async (state: FormState, formData: FormData): Promise<FormState> => {
    'use server';
    return updateEventType(id, state, formData);
  };

  return (
    <>
      <h1 className="page-title">Edit event type</h1>
      <EventTypeForm action={action} initial={eventType} />
    </>
  );
}
