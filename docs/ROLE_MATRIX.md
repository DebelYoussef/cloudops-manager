# Role and permission matrix

"Own projects" means projects where the user is a member.

| Action | ADMIN | DEVOPS | VIEWER |
|---|---|---|---|
| Read projects, environments, servers, applications | All | Own projects | Own projects |
| Read metrics and availability | All | Own projects | Own projects |
| Read alert rules and incidents | All | Own projects | Own projects |
| Create, update, delete servers, applications, alert rules | All | Own projects | No |
| Send metrics | All | Own projects | No |
| Acknowledge or resolve incidents | All | Own projects | No |
| Manage projects, members, environments | Yes | No | No |
| View or manage global alert rules | Yes | No | No |
| Manage users, read the audit log | Yes | No | No |
| List and mark notifications as read | Own | Own | Own |

## Public routes

`GET /api/v1`, `POST /api/v1/auth/register` (always creates a VIEWER) and
`POST /api/v1/auth/login`. Every other route requires authentication.

## How it is enforced

1. `JwtAuthGuard`: authentication (deactivated users are refused).
2. `RolesGuard`: the user's global role.
3. `ProjectAccessGuard`: project membership (ADMIN bypasses it).

List endpoints filter results by membership inside the services.

The `projectRole` stored on a membership is not used for authorization.
