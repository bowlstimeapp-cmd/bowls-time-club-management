import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Squads: named groups of club members a selector can pick a team from.
// Selector/admin (or platform admin) only — checked on every action.
// ClubSquad RLS is closed, so all access goes through this function.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { club_id, action = 'list', squad_id, name, member_ids } = await req.json().catch(() => ({}));
    if (!club_id) return Response.json({ error: 'Missing club_id' }, { status: 400 });

    let allowed = user.role === 'admin';
    if (!allowed) {
      const memberships = await base44.asServiceRole.entities.ClubMembership.filter({
        club_id, user_email: user.email, status: 'approved',
      });
      const role = memberships[0]?.role;
      allowed = role === 'admin' || role === 'selector';
    }
    if (!allowed) return Response.json({ error: 'Forbidden: selector access required' }, { status: 403 });

    const sr = base44.asServiceRole.entities;

    if (action === 'list') {
      const squads = await sr.ClubSquad.filter({ club_id });
      squads.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
      return Response.json({ success: true, squads });
    }

    if (action === 'create' || action === 'update') {
      const cleanName = String(name || '').trim();
      if (!cleanName) return Response.json({ error: 'Squad name is required' }, { status: 400 });

      const wanted = Array.isArray(member_ids) ? member_ids.filter(Boolean) : [];
      let validIds = [];
      if (wanted.length > 0) {
        const memberships = await sr.ClubMembership.filter({ club_id, status: 'approved' });
        const valid = new Set(memberships.map((m) => m.id));
        validIds = [...new Set(wanted.filter((id) => valid.has(id)))];
      }

      if (action === 'create') {
        const squad = await sr.ClubSquad.create({ club_id, name: cleanName, member_ids: validIds });
        return Response.json({ success: true, squad });
      }

      if (!squad_id) return Response.json({ error: 'Missing squad_id' }, { status: 400 });
      const existing = await sr.ClubSquad.filter({ id: squad_id, club_id });
      if (!existing[0]) return Response.json({ error: 'Squad not found' }, { status: 404 });
      const squad = await sr.ClubSquad.update(squad_id, { name: cleanName, member_ids: validIds });
      return Response.json({ success: true, squad });
    }

    if (action === 'delete') {
      if (!squad_id) return Response.json({ error: 'Missing squad_id' }, { status: 400 });
      await sr.ClubSquad.delete(squad_id);
      await sr.TeamSelection.updateMany({ club_id, squad_id }, { $set: { squad_id: null } });
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('manageSquads error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}