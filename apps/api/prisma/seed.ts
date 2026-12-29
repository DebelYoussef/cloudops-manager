import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  Role,
  EnvType,
  ServerStatus,
  AppStatus,
  MetricType,
  Severity,
} from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  // Base propre (enfants avant parents)
  await prisma.notification.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.alertRule.deleteMany();
  await prisma.metric.deleteMany();
  await prisma.application.deleteMany();
  await prisma.server.deleteMany();
  await prisma.environment.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.user.deleteMany();

  // Utilisateurs
  const passwordHash = await bcrypt.hash('Password123!', 10);
  const admin = await prisma.user.create({
    data: { email: 'admin@cloudops.com', passwordHash, firstName: 'Alice', lastName: 'Admin', role: Role.ADMIN },
  });
  const devops = await prisma.user.create({
    data: { email: 'devops@cloudops.com', passwordHash, firstName: 'Dave', lastName: 'Ops', role: Role.DEVOPS },
  });
  const viewer = await prisma.user.create({
    data: { email: 'viewer@cloudops.com', passwordHash, firstName: 'Vic', lastName: 'Viewer', role: Role.VIEWER },
  });

  // 2 projets, chacun avec un environnement et des serveurs (3 + 2 = 5)
  const servers: { id: string }[] = [];
  const projects = [
    { name: 'Shop Platform', description: 'E-commerce platform', serverCount: 3 },
    { name: 'Internal Tools', description: 'Internal tooling', serverCount: 2 },
  ];

  for (const [i, p] of projects.entries()) {
    const project = await prisma.project.create({
      data: { name: p.name, description: p.description },
    });
    await prisma.projectMember.create({
      data: { userId: devops.id, projectId: project.id, projectRole: 'DEVOPS' },
    });
    if (i === 0) await prisma.projectMember.create({ data: { userId: viewer.id, projectId: project.id, projectRole: 'VIEWER' } });
    const env = await prisma.environment.create({
      data: { name: EnvType.PROD, projectId: project.id },
    });
    for (let k = 1; k <= p.serverCount; k++) {
      servers.push(
        await prisma.server.create({
          data: {
            name: `srv-${i + 1}-${k}`,
            provider: 'AWS',
            region: 'eu-west-3',
            cpuCores: 4,
            ramGb: 16,
            storageGb: 200,
            ipAddress: `10.0.${i}.${k}`,
            status: ServerStatus.ONLINE,
            environmentId: env.id,
          },
        }),
      );
    }
  }

  // 8 applications
  for (let n = 0; n < 8; n++) {
    await prisma.application.create({
      data: {
        name: `app-${n + 1}`,
        version: `1.${n}.0`,
        status: AppStatus.RUNNING,
        serverId: servers[n % servers.length].id,
      },
    });
  }

    // 24 h de métriques (1 point toutes les 15 s par serveur, comme le simulateur)
  const now = Date.now();
  const metrics: { serverId: string; cpuUsage: number; ramUsage: number; timestamp: Date }[] = [];
  for (const s of servers) {
    let cpu = 30;
    let ram = 50;
    for (let t = 5760; t >= 0; t--) {
      cpu = Math.min(100, Math.max(1, cpu + (Math.random() - 0.5) * 10 + (35 - cpu) * 0.1));
      ram = Math.min(100, Math.max(1, ram + (Math.random() - 0.5) * 4 + (55 - ram) * 0.05));
      metrics.push({ serverId: s.id, cpuUsage: cpu, ramUsage: ram, timestamp: new Date(now - t * 15_000) });
    }
  }
  // insertion par lots pour éviter une requête trop volumineuse
  for (let i = 0; i < metrics.length; i += 5000) {
    await prisma.metric.createMany({ data: metrics.slice(i, i + 5000) });
  }

  // 2 règles d'alerte
  const cpuRule = await prisma.alertRule.create({
    data: { name: 'CPU high', metricType: MetricType.CPU, operator: '>', threshold: 85, severity: Severity.HIGH },
  });
  await prisma.alertRule.create({
    data: { name: 'RAM critical', metricType: MetricType.RAM, operator: '>', threshold: 90, severity: Severity.CRITICAL },
  });

  // 1 incident + notifications pour Admin et DevOps
  const incident = await prisma.incident.create({
    data: {
      ruleId: cpuRule.id,
      serverId: servers[0].id,
      message: 'CPU high: CPU > 85 (value 92.0)',
      valueAtTrigger: 92,
      severity: Severity.HIGH,
    },
  });
  await prisma.notification.createMany({
    data: [admin, devops].map((u) => ({
      userId: u.id,
      incidentId: incident.id,
      title: 'Incident HIGH',
      message: incident.message,
    })),
  });

  console.log('Seed done: 3 users, 2 projects, 5 servers, 8 apps, metrics, 2 rules, 1 incident');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());