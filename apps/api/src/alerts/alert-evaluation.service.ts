import { Injectable, Logger } from '@nestjs/common';
import { Incident, Metric, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const compare = (v: number, op: string, t: number) =>
  op === '>'
    ? v > t
    : op === '>='
      ? v >= t
      : op === '<'
        ? v < t
        : op === '<='
          ? v <= t
          : false;

@Injectable()
export class AlertEvaluationService {
  private readonly logger = new Logger(AlertEvaluationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async evaluate(metric: Metric): Promise<void> {
    const rules = await this.prisma.alertRule.findMany({
      where: {
        isActive: true,
        OR: [{ serverId: metric.serverId }, { serverId: null }],
      },
    });

    for (const rule of rules) {
      const value =
        rule.metricType === 'CPU' ? metric.cpuUsage : metric.ramUsage;
      if (!compare(value, rule.operator, rule.threshold)) continue;

      let incident: Incident;
      try {
        incident = await this.prisma.incident.create({
          data: {
            ruleId: rule.id,
            serverId: metric.serverId,
            message: `${rule.name}: ${rule.metricType} ${rule.operator} ${rule.threshold} (value ${value.toFixed(1)})`,
            valueAtTrigger: value,
            severity: rule.severity,
            status: 'OPEN',
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          continue;
        }
        throw error;
      }

      this.logger.warn(`Incident ${incident.id} opened`);
      await this.notifications.createForIncident(incident);
    }
  }
}
