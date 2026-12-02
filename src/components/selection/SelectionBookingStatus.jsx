import React from 'react';

export default function SelectionBookingStatus({ feedback }) {
  if (!feedback) return null;
  return (
    <p
      role={feedback.type === 'error' ? 'alert' : 'status'}
      className={feedback.type === 'error' ? 'text-sm text-destructive' : 'text-sm text-foreground'}
    >
      {feedback.message}
    </p>
  );
}