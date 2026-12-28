# Deployment (Docker Compose)

```mermaid
flowchart LR
    B[Browser]
    subgraph Host[Docker host]
        N[nginx :80]
        W[web: Next.js :3000]
        A[api: NestJS :3001]
        P[(db: PostgreSQL :5432)]
        V[(Volume)]
    end

    B -- "HTTP :8080" --> N
    N -- "/" --> W
    N -- "/api/" --> A
    A --> P
    P --- V
```

The database is also published on host port 5434 for local development.
Deployment to a VM is not set up yet.
