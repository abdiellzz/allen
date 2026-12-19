"""Role requirements for authenticated cloud requests only."""

ROLE_RANK = {"student": 1, "teacher": 2, "admin": 3}


def required_role(path: str, method: str) -> str | None:
    if path.startswith("/api/system/") or (
        path == "/api/settings" and method in {"PUT", "PATCH"}
    ):
        return "admin"
    if (path.startswith(("/api/teacher/", "/api/backup/", "/api/recovery/"))
            or path == "/api/fair/exit"
            or (path.startswith("/api/profiles/") and method == "DELETE")):
        return "teacher"
    return None


def denied_role(path: str, method: str, role: str) -> str | None:
    minimum = required_role(path, method)
    if minimum and ROLE_RANK.get(role, 0) < ROLE_RANK[minimum]:
        return minimum
    return None
