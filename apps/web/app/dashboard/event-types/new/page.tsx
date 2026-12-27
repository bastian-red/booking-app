import type { Metadata } from 'next';
import { EventTypeForm } from '@/components/event-type-form';
import { createEventType } from '../../actions';

export const metadata: Metadata = { title: 'New event type' };

export default function NewEventTypePage() {
  return (
    <>
      <h1 className="page-title">New event type</h1>
      <EventTypeForm action={createEventType} />
    </>
  );
}
