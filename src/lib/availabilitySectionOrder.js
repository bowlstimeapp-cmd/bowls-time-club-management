/**
 * Storage helpers for the section order on the My Availability page.
 *
 * The order is saved on the member's account (availability_section_order) so it
 * follows them between devices, with localStorage as a fallback.
 */

import { base44 } from '@/api/base44Client';

export const DEFAULT_AVAILABILITY_ORDER = ['matches', 'fixtures', 'matchTypes', 'holidays'];

const localKey = (userEmail) => `bowlstime_availability_order_${userEmail || 'anon'}`;

/** Keeps any saved ids that still exist, then appends new sections in their default place. */
export function normalizeOrder(saved) {
  const list = Array.isArray(saved) ? saved.filter(id => DEFAULT_AVAILABILITY_ORDER.includes(id)) : [];
  return [...list, ...DEFAULT_AVAILABILITY_ORDER.filter(id => !list.includes(id))];
}

export function getStoredAvailabilityOrder(user) {
  const fromAccount = user?.availability_section_order || [];
  if (fromAccount.length > 0) return normalizeOrder(fromAccount);
  try {
    const raw = localStorage.getItem(localKey(user?.email));
    return normalizeOrder(raw ? JSON.parse(raw) : []);
  } catch {
    return [...DEFAULT_AVAILABILITY_ORDER];
  }
}

export async function saveAvailabilityOrder(order, userEmail) {
  try {
    localStorage.setItem(localKey(userEmail), JSON.stringify(order));
  } catch {
    // storage can be unavailable in private browsing
  }
  await base44.auth.updateMe({ availability_section_order: order });
}