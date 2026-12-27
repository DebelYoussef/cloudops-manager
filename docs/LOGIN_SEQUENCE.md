# Login sequence

```mermaid
sequenceDiagram
    actor U as User
    participant W as Web (Next.js)
    participant A as API (NestJS)
    participant D as PostgreSQL

    U->>W: Submit email and password
    W->>A: POST /api/v1/auth/login
    A->>D: Find user by email
    D-->>A: User or nothing
    alt Unknown, inactive or wrong password
        A->>D: AuditLog LOGIN_FAILED
        A-->>W: 401 Invalid email or password
        W-->>U: Show the error
    else Valid credentials
        A->>D: AuditLog LOGIN_SUCCESS
        A-->>W: 201 user + HTTP-only access_token cookie
        W-->>U: Redirect to /dashboard
        W->>A: Later request with the cookie
        A->>A: Verify the JWT
        A->>D: Load user and memberships
        A->>A: Check active, role and project access
        A-->>W: Data, or 401 / 403
    end
```
