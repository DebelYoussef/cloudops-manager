# Entity relationship diagram

```mermaid
erDiagram
    User ||--o{ ProjectMember : has
    Project ||--o{ ProjectMember : has
    Project ||--o{ Environment : contains
    Environment ||--o{ Server : hosts
    Server ||--o{ Application : runs
    Server ||--o{ Metric : reports
    Server |o--o{ AlertRule : targets
    Server ||--o{ Incident : has
    AlertRule ||--o{ Incident : triggers
    User |o--o{ AlertRule : creates
    User |o--o{ Incident : acknowledges
    User ||--o{ Notification : receives
    Incident |o--o{ Notification : causes
    User |o--o{ AuditLog : performs

    User {
        uuid id PK
        string email UK
        string passwordHash
        string firstName
        string lastName
        Role role
        boolean isActive
        datetime createdAt
    }
    Project {
        uuid id PK
        string name
        string description "optional"
        ProjectStatus status
        datetime createdAt
    }
    ProjectMember {
        uuid id PK
        uuid userId FK
        uuid projectId FK
        string projectRole
        datetime assignedAt
    }
    Environment {
        uuid id PK
        uuid projectId FK
        EnvType name
    }
    Server {
        uuid id PK
        uuid environmentId FK
        string name
        string provider
        string region
        int cpuCores
        int ramGb
        int storageGb
        string ipAddress
        ServerStatus status
        datetime createdAt
    }
    Application {
        uuid id PK
        uuid serverId FK
        string name
        string version
        AppStatus status
        datetime createdAt
    }
    Metric {
        uuid id PK
        uuid serverId FK
        float cpuUsage
        float ramUsage
        datetime timestamp
    }
    AlertRule {
        uuid id PK
        uuid serverId FK "optional, empty = global"
        uuid createdById FK "optional"
        string name
        MetricType metricType
        string operator
        float threshold
        Severity severity
        boolean isActive
        datetime createdAt
    }
    Incident {
        uuid id PK
        uuid ruleId FK
        uuid serverId FK
        uuid acknowledgedById FK "optional"
        string message
        float valueAtTrigger
        Severity severity
        IncidentStatus status
        datetime openedAt
        datetime acknowledgedAt "optional"
        datetime resolvedAt "optional"
    }
    Notification {
        uuid id PK
        uuid userId FK
        uuid incidentId FK "optional"
        string title
        string message
        boolean isRead
        datetime createdAt
    }
    AuditLog {
        uuid id PK
        uuid userId FK "optional"
        string action
        string entityType
        string entityId "optional"
        json details "optional"
        datetime createdAt
    }
```

## Enums

| Enum | Values |
|---|---|
| Role | ADMIN, DEVOPS, VIEWER |
| ProjectStatus | ACTIVE, ARCHIVED |
| EnvType | DEV, STAGING, PROD |
| ServerStatus | ONLINE, OFFLINE, MAINTENANCE |
| AppStatus | RUNNING, STOPPED, FAILED |
| MetricType | CPU, RAM |
| Severity | LOW, MEDIUM, HIGH, CRITICAL |
| IncidentStatus | OPEN, ACKNOWLEDGED, RESOLVED |
