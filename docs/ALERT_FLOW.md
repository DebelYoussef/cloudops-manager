# Alert flow

```mermaid
sequenceDiagram
    participant S as Metrics simulator
    participant M as MonitoringService
    participant E as AlertEvaluationService
    participant N as NotificationsService
    participant D as PostgreSQL

    loop Every 15 seconds, for each ONLINE server
        S->>M: CPU and RAM values
        M->>D: Save metric
        S->>E: Evaluate metric
        E->>D: Load active rules (this server and global)
        opt Threshold crossed and no open or acknowledged incident
            E->>D: Create incident (OPEN)
            E->>N: Notify
            N->>D: Find active admins and project DevOps
            N->>D: Create in-app notifications
        end
    end
```

The simulator also switches servers between ONLINE and OFFLINE at random.
Metrics older than 7 days are purged every hour.
