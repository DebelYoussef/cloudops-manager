# Use cases

```mermaid
flowchart LR
    Visitor([Visitor])
    Viewer([Viewer])
    DevOps([DevOps])
    Admin([Admin])

    Visitor --> A1(Register)
    Visitor --> A2(Sign in)
    Viewer --> V1(View projects, servers and applications)
    Viewer --> V2(View metrics, alert rules and incidents)
    Viewer --> V3(Read own notifications)
    DevOps --> D1(Manage servers and applications)
    DevOps --> D2(Manage server alert rules)
    DevOps --> D3(Acknowledge and resolve incidents)
    Admin --> M1(Manage projects, members and environments)
    Admin --> M2(Manage users)
    Admin --> M3(Manage global alert rules)
    Admin --> M4(Read the audit log)

    DevOps -. inherits .-> Viewer
    Admin -. inherits .-> DevOps
```

DevOps and Viewer only reach the projects they belong to.
These use cases describe the API; not all of them have a web page yet.
