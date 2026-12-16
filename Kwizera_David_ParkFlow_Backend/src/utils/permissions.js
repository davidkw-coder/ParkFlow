export const ROLES = Object.freeze(['OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER']);

const managerCreatableRoles = new Set(['ATTENDANT', 'CASHIER']);

export function canCreateRole(actorRole, requestedRole) {
  if (!ROLES.includes(requestedRole)) {
    return false;
  }
  if (actorRole === 'OWNER') {
    return true;
  }
  return actorRole === 'MANAGER' && managerCreatableRoles.has(requestedRole);
}

export function hasFacilityAccess(user, requestedFacilityIds) {
  if (!user || !Array.isArray(user.facilityIds) || !Array.isArray(requestedFacilityIds)) {
    return false;
  }
  const assignedIds = new Set(user.facilityIds.map(String));
  return requestedFacilityIds.length > 0
    && requestedFacilityIds.every((id) => assignedIds.has(String(id)));
}
