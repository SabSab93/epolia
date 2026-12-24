import { Permission } from '@prisma/client';

export function validPermissions(value: unknown): value is Permission[] {
  return (
    Array.isArray(value) &&
    value.every((p) => Object.values(Permission).includes(p)) &&
    value.length === new Set(value).size &&
    (!value.includes('FULL') || value.length === 1)
  );
}
