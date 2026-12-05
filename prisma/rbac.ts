import type { PrismaClient } from "../src/generated/prisma/client";
import { PERMISSIONS, ROLE_KEYS, ROLE_LABELS, ROLE_PERMISSIONS } from "../src/server/authorization/permissions";

/** Writes roles, permissions and the role–permission matrix. Safe to run in every environment. */
export async function seedRbac(prisma: PrismaClient) {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
  }
  for (const key of ROLE_KEYS) {
    const role = await prisma.role.upsert({
      where: { key },
      create: { key, name: ROLE_LABELS[key] },
      update: { name: ROLE_LABELS[key] },
    });
    const wanted = await prisma.permission.findMany({ where: { key: { in: ROLE_PERMISSIONS[key] } }, select: { id: true } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: { notIn: wanted.map((p) => p.id) } } });
    await prisma.rolePermission.createMany({
      data: wanted.map((p) => ({ roleId: role.id, permissionId: p.id })),
      skipDuplicates: true,
    });
  }
}
